"""Uninstall must not leave a dangling ``synapse`` command on Windows.

Every uninstall mode deletes the code checkout, but the launcher copies
staged onto PATH in the managed binary dir (the default Synapse root's
``bin``) live outside it. A surviving launcher makes ``synapse`` in a new
terminal resolve and then error on its missing venv target — worse than
command-not-found. The dir is wholly synapse-owned (pm keeps uv in its own
store entry), so its owning checkout's sweep takes everything in it.
Unrelated source checkouts must preserve these launchers.

Pure cleanup tests inject platform verdicts. Orchestration and native path
comparisons run on Windows without faking the host.
"""

from __future__ import annotations

from pathlib import Path

import pytest

from synapse_cli import _launchers, gui_uninstall, uninstall


def _write_cmd_launcher(bin_dir: Path, name: str, checkout: Path, python: Path) -> None:
    """The ``.cmd`` form ``_launchers`` publishes, starting *checkout*."""
    with pytest.MonkeyPatch.context() as mp:
        # Mint through the real publisher's ``.cmd`` fallback (no distlib).
        mp.setattr(_launchers, "_is_windows", lambda: True)
        mp.setattr(_launchers, "_load_script_maker", lambda: None)
        mp.setattr(_launchers, "_store_script_maker", lambda _python: None)
        assert _launchers.mint_launcher(name, checkout, bin_dir, python, None) is not None


@pytest.fixture
def managed_bin(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Default-root ``bin`` holding launchers of the managed ``<home>/synapse-agent``."""
    home = tmp_path / "synapse"
    bin_dir = home / "bin"
    bin_dir.mkdir(parents=True)
    python = home / "tools" / "python.exe"
    python.parent.mkdir()
    python.write_bytes(b"")
    (bin_dir / "synapse.exe").write_bytes(b"MZ launcher")
    _write_cmd_launcher(bin_dir, "synapse-acp", home / "synapse-agent", python)
    monkeypatch.setenv("SYNAPSE_HOME", str(home))
    return bin_dir


@pytest.mark.parametrize("checkout_name", ["synapse-agent", "renamed-checkout"])
def test_removes_the_whole_managed_bin_dir(managed_bin: Path, checkout_name: str):
    removed = uninstall.remove_windows_bin_launchers(
        managed_bin.parent / checkout_name, windows=True
    )

    assert sorted(p.name for p in removed) == ["synapse-acp.cmd", "synapse.exe"]
    assert not managed_bin.exists()


def test_anchors_on_default_root_not_profile_home(
    managed_bin: Path, monkeypatch: pytest.MonkeyPatch
):
    """The launcher dir is per-machine; a profile SYNAPSE_HOME must not
    redirect the sweep into ``profiles/<name>/bin``."""
    home = managed_bin.parent
    monkeypatch.setenv("SYNAPSE_HOME", str(home / "profiles" / "work"))

    removed = uninstall.remove_windows_bin_launchers(
        home / "synapse-agent", windows=True
    )

    assert sorted(p.name for p in removed) == ["synapse-acp.cmd", "synapse.exe"]
    assert not (managed_bin / "synapse.exe").exists()


def test_noop_on_posix(managed_bin: Path):
    assert (
        uninstall.remove_windows_bin_launchers(
            managed_bin.parent / "synapse-agent", windows=False
        )
        == []
    )
    assert (managed_bin / "synapse.exe").exists()


def test_noop_when_no_bin_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    home = tmp_path / "synapse"
    home.mkdir()
    monkeypatch.setenv("SYNAPSE_HOME", str(home))

    assert (
        uninstall.remove_windows_bin_launchers(home / "synapse-agent", windows=True)
        == []
    )


def test_unrelated_checkout_preserves_managed_bin(managed_bin: Path, tmp_path: Path):
    (managed_bin.parent / "synapse-agent").mkdir()
    assert (
        uninstall.remove_windows_bin_launchers(
            tmp_path / "src" / "synapse-agent", windows=True
        )
        == []
    )
    assert (managed_bin / "synapse.exe").read_bytes() == b"MZ launcher"
    assert (managed_bin / "synapse-acp.cmd").exists()


def test_custom_install_dir_checkout_removes_its_own_launchers(
    managed_bin: Path, tmp_path: Path
):
    # install.ps1 -InstallDir publishes <home>\bin for a checkout outside the home.
    custom = tmp_path / "D" / "dev" / "synapse"
    custom.mkdir(parents=True)
    python = managed_bin.parent / "tools" / "python.exe"
    for name in _launchers.WINDOWS_BIN_LAUNCHERS:
        _write_cmd_launcher(managed_bin, name, custom, python)
    (managed_bin / "synapse.exe").unlink()

    removed = uninstall.remove_windows_bin_launchers(custom, windows=True)

    assert sorted(p.name for p in removed) == ["synapse-acp.cmd", "synapse.cmd"]
    assert not managed_bin.exists()


@pytest.fixture
def isolated_uninstall(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Exercise orchestration with real temporary files, never workstation services."""
    path_calls: list[bool] = []

    def no_subprocess(*args, **kwargs):
        pytest.fail("Uninstall test attempted to operate a real subprocess")

    monkeypatch.setattr(uninstall.subprocess, "run", no_subprocess)
    monkeypatch.setattr(uninstall.subprocess, "Popen", no_subprocess)
    for name in (
        "uninstall_gateway_service",
        "remove_path_from_shell_configs",
        "remove_synapse_env_vars_windows",
        "remove_wrapper_script",
    ):
        monkeypatch.setattr(uninstall, name, list)
    for name in (
        "remove_node_symlinks",
        "remove_portable_tooling_windows",
        "remove_legacy_runtime_trees",
    ):
        monkeypatch.setattr(uninstall, name, lambda _home: [])
    monkeypatch.setattr(uninstall, "remove_desktop_app_leftovers", lambda **kwargs: [])
    monkeypatch.setattr(uninstall, "_xdg_leftover_paths", lambda **kwargs: ([], []))
    monkeypatch.setattr(gui_uninstall, "uninstall_gui", lambda _home, **kwargs: [])
    monkeypatch.setattr(
        gui_uninstall, "desktop_userdata_dir", lambda: tmp_path / "desktop-userdata"
    )

    def remove_path(_home, *, include_managed_bin=False):
        path_calls.append(include_managed_bin)
        return []

    monkeypatch.setattr(uninstall, "remove_path_from_windows_registry", remove_path)
    return path_calls


@pytest.mark.platforms("windows")
@pytest.mark.parametrize("managed,full", [(False, False), (True, False), (True, True)])
def test_uninstall_only_removes_owned_launchers(
    managed_bin: Path,
    tmp_path: Path,
    isolated_uninstall: list[bool],
    managed: bool,
    full: bool,
):
    home = managed_bin.parent
    (home / "synapse-agent").mkdir()
    project_root = home / "synapse-agent" if managed else tmp_path / "src" / "synapse-agent"
    project_root.mkdir(parents=True, exist_ok=True)
    config = home / "config.yaml"
    config.write_text("model: test\n", encoding="utf-8")

    uninstall._perform_uninstall(
        project_root=project_root,
        synapse_home=home,
        full_uninstall=full,
        remove_profiles=False,
        named_profiles=[],
    )

    assert not project_root.exists()
    assert managed_bin.exists() is not managed
    assert config.exists() is not full
    assert isolated_uninstall == [full]
