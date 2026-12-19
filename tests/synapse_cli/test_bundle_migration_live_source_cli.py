"""A first bundled launch over a live source install (#125437 facet V), against real processes: only a
dashboard the old install's own spawn-ledger record names is stopped; any other window of the old install
holds the switch untouched, and look-alike command lines are never a reason to signal anything."""

from __future__ import annotations

import contextlib
import os
from pathlib import Path
import subprocess
import sys

import pytest

from synapse_cli.bundle_migration import migrate_from_source
from tests.waiting import wait_until
from tests.synapse_cli.bundle_migration_test_support import _fake_bundle_root, _init_source_repo, _seed_synapse_home

_SLEEPING_MAIN = "import time\n\ndef main():\n    time.sleep(120)\n\nif __name__ == '__main__':\n    main()\n"


def _start(argv: list[str], marker: str, *, program: str | None = None, **kwargs) -> subprocess.Popen:
    import psutil

    proc = subprocess.Popen(argv, stdin=subprocess.PIPE if program else subprocess.DEVNULL,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, text=True, **kwargs)
    if program:  # `python -` runs what it reads from stdin
        assert proc.stdin is not None
        proc.stdin.write(program)
        proc.stdin.close()

    def started() -> bool:  # its argv is readable once the interpreter is up
        try:
            return any(marker in arg for arg in psutil.Process(proc.pid).cmdline())
        except psutil.Error:
            return False

    wait_until(started, timeout=30)
    return proc


def _published_launcher(source_root: Path, synapse_home: Path, command: str) -> subprocess.Popen:
    """``synapse_cli._launchers.runtime_command``: python -I -c "<bootstrap: sys.path.insert(0, checkout)>" <cmd>."""
    from synapse_cli._launchers import runtime_command

    return _start(runtime_command(source_root, (command,), python=sys.executable, home=synapse_home),
                  "synapse_bootstrap")


def _native_launcher(source_root: Path, synapse_home: Path, command: str) -> subprocess.Popen:
    """The checkout's published `synapse` launcher, minted by the real ``_launchers.mint_launcher``: on Windows
    distlib's native synapse.exe, which waits on ``python -I synapse.exe <args>``; elsewhere a shell launcher."""
    from synapse_cli._launchers import mint_launcher

    bin_dir = source_root / "venv" / ("Scripts" if os.name == "nt" else "bin")
    bin_dir.mkdir(parents=True, exist_ok=True)
    launcher = mint_launcher("synapse", source_root, bin_dir, Path(sys.executable), None)
    assert launcher is not None
    return _start([str(launcher), command], command, env={**os.environ, "SYNAPSE_HOME": str(synapse_home)})


def _leaf(proc: subprocess.Popen):
    """The process that actually runs Synapse under its launchers (the one that writes its own record)."""
    import psutil

    def settled():
        node = psutil.Process(proc.pid)
        while children := node.children():
            node = children[0]
        return node if _is_python(node) else None
    wait_until(lambda: settled() is not None, timeout=30)
    return settled()


def _is_python(node) -> bool:
    import psutil

    try:
        return Path(node.exe()).name.lower().startswith("python") and "dashboard" in node.cmdline()
    except psutil.Error:
        return False


def _record_as_the_old_install(proc: subprocess.Popen, source_root: Path, synapse_home: Path) -> int:
    """The entry every `synapse dashboard` writes for itself after binding (web_server → register_self):
    this pid, its exact create time, its checkout's install id and its home. Returns the recorded pid."""
    from synapse_constants import synapse_home_key
    from synapse_cli import process_identity

    pid = _leaf(proc).pid
    entry = process_identity._new_entry(pid, process_identity._process_create_time(pid), "dashboard",
                                        source_root, None, None)
    entry.synapse_home = synapse_home_key(synapse_home)
    assert process_identity._append_entry(entry)
    return pid


def _kill(proc: subprocess.Popen) -> None:
    import psutil

    with contextlib.suppress(psutil.Error):
        for child in psutil.Process(proc.pid).children(recursive=True):
            child.kill()
    proc.kill()
    proc.wait(10)


@pytest.mark.live_system_guard_bypass  # every "synapse" here is a sleeping stand-in under tmp_path
@pytest.mark.platforms("any")
def test_the_switch_waits_for_the_old_update_and_stops_only_the_recorded_old_dashboard(tmp_path, monkeypatch):
    import psutil

    _, synapse_home = _seed_synapse_home(tmp_path, monkeypatch)
    source_root = synapse_home / "synapse-agent"
    _init_source_repo(source_root)
    (source_root / "synapse_bootstrap.py").write_text("", encoding="utf-8")
    (source_root / "synapse_cli" / "main.py").write_text(_SLEEPING_MAIN, encoding="utf-8")
    worker = tmp_path / "worker.py"
    worker.write_text("import time\ntime.sleep(120)\n", encoding="utf-8")
    entry_point = str(source_root / "venv" / "bin" / "synapse")
    bundle = _fake_bundle_root(tmp_path)
    env = {**os.environ, "SYNAPSE_HOME": str(synapse_home)}
    dashboard = _native_launcher(source_root, synapse_home, "dashboard")
    recorded = psutil.Process(_record_as_the_old_install(dashboard, source_root, synapse_home))
    unrecorded = _published_launcher(source_root, synapse_home, "dashboard")  # no record: never signalled
    sleep = "import sys, time\n"
    bystanders = [  # nothing here is a recorded Synapse process, whatever its command line says
        _start([sys.executable, str(worker), entry_point, "dashboard"], str(worker), env=env),
        _start([sys.executable, "-", entry_point, "dashboard"], entry_point, env=env, program=sleep + "time.sleep(120)\n"),
        _start([sys.executable, "-c", sleep + f"sys.path.insert(0, {str(source_root)!r})\ntime.sleep(120)\n"],
               "sys.path.insert", env=env),
    ]
    lock = ("import sys, time\nfrom synapse_cli.update_lock import UpdateLock\n"
            "lock = UpdateLock(install_root=sys.argv[1])\nassert lock.acquire_checkout(sys.argv[1])\n"
            "print('held', flush=True)\ntime.sleep(120)\n")
    # The old install's `synapse update`, by its own record: it holds the checkout's updater lock.
    update = subprocess.Popen([sys.executable, "-c", lock, str(source_root)], stdout=subprocess.PIPE, text=True,
                              cwd=Path(__file__).resolve().parents[2])

    def migrate():
        return migrate_from_source(synapse_home=synapse_home, running_bundle_root=bundle, delete_checkout=False)

    def alive(*procs) -> bool:
        return all(proc.poll() is None for proc in procs)
    try:
        assert update.stdout is not None and update.stdout.readline().strip() == "held"
        held = migrate()
        assert (held.ok, held.status) == (False, "refused") and "updating" in (held.error or ""), held
        # The pid named is the lock's recorded holder (under a Windows venv redirector, its child).
        assert alive(dashboard, unrecorded, *bystanders)
        _kill(update)

        switched = migrate()
        assert switched.ok, switched  # an unrecorded process holds nothing up, as on main
        recorded.wait(15)  # the recorded dashboard was stopped, alone (raises if it still runs)
        assert not recorded.is_running()
        assert dashboard.wait(15) is not None  # and its launcher exited by itself
        assert alive(unrecorded, *bystanders)
    finally:
        for proc in (update, dashboard, unrecorded, *bystanders):
            _kill(proc)


@pytest.mark.platforms("posix")
@pytest.mark.parametrize("unopenable", ["git-dir-read-only", "lock-file-unreadable"])
def test_a_lock_that_cannot_be_opened_is_reported_as_such_not_as_an_update(tmp_path, monkeypatch, unopenable):
    from synapse_cli.bundle_migration import inspect_source_install
    from synapse_cli.update_lock import UpdateLock, checkout_lock_path

    if os.geteuid() == 0:
        pytest.skip("root opens any file")
    _, synapse_home = _seed_synapse_home(tmp_path, monkeypatch)
    source_root = synapse_home / "synapse-agent"
    _init_source_repo(source_root)
    bundle = _fake_bundle_root(tmp_path)
    if unopenable == "lock-file-unreadable":  # an earlier update left the lock file; now nobody can read it
        lock = UpdateLock(install_root=source_root)
        assert lock.acquire_checkout(source_root)
        lock.release()
        blocked, mode = checkout_lock_path(source_root), 0o000
    else:  # no update ever ran; the lock file simply cannot be created
        blocked, mode = source_root / ".git", 0o555
    blocked.chmod(mode)
    try:
        report = inspect_source_install(synapse_home, running_bundle_root=bundle)
        refused = migrate_from_source(synapse_home=synapse_home, running_bundle_root=bundle, delete_checkout=False)
    finally:
        blocked.chmod(0o755 if blocked.is_dir() else 0o644)
    assert report.running_update_pids == (), "an unopenable lock is not a running update (Desktop would wait forever)"
    assert (refused.ok, refused.status) == (False, "refused"), refused
    assert "could not lock your previous install" in (refused.error or "") and "updating" not in (refused.error or "")
