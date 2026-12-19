"""A Microsoft Store install's sign-in launchers run the package's alias (#154335).

Only the sign-in launchers change: starts made from a running Synapse keep running Python, and an
ordinary install renders the same bytes as before.
"""
import os
from pathlib import PurePosixPath, PureWindowsPath
from types import SimpleNamespace

import pytest

from synapse_cli import gateway_windows
from synapse_cli.gateway_runtime_service_identity import _vbs_identity
from synapse_cli.gateway_windows_store import AliasUnavailable
from tests.synapse_cli.gateway_windows_store.packaged import (
    PER_PACKAGE,
    PYTHON,
    SHARED,
    as_unpackaged,
    settings,
    vbs_lines,
)

pytestmark = pytest.mark.platforms("any")


@pytest.mark.parametrize("found", [{PER_PACKAGE}, {PER_PACKAGE, SHARED}])
def test_the_sign_in_launchers_run_the_package_alias(store, monkeypatch, found):
    store.present.update(found)
    expected = PER_PACKAGE
    lines = vbs_lines(store.home, "--profile work")
    cmd = gateway_windows._build_gateway_cmd_script(*settings(store.home, "--profile work"))

    assert _vbs_identity("\r\n".join(lines))[1] == [expected, "--profile", "work", "gateway", "run"]
    assert f"{expected} --profile work gateway run" in cmd.splitlines()
    # Same env block and the same waiting / exit-code lines as the Python launcher: only the program differs.
    as_unpackaged(monkeypatch)
    python_lines = vbs_lines(store.home, "--profile work")
    # One more line, right before the Run line: the launcher ends quietly once the alias is gone.
    guard = f'If Not CreateObject("Scripting.FileSystemObject").FileExists("{expected}") Then WScript.Quit 0'
    assert lines.index(guard) == python_lines.index(next(line for line in python_lines if line.startswith("code = sh.Run(")))
    lines.remove(guard)
    differ = [line for line, python_line in zip(lines, python_lines) if line != python_line]
    assert len(lines) == len(python_lines) and len(differ) == 1 and differ[0].startswith("code = sh.Run(")
    # The .cmd twin checks the same file before it runs it.
    assert cmd.splitlines().index(f"if not exist {expected} exit /b 0") == len(cmd.splitlines()) - 3


def test_without_the_alias_no_launcher_is_rendered(store):
    with pytest.raises(AliasUnavailable):
        gateway_windows._render_launchers(settings(store.home), store.home / "Synapse_Gateway.cmd")


def test_starts_from_a_running_synapse_keep_running_python(store, monkeypatch):
    """``synapse gateway start``/``restart`` run inside the package already: no alias needed or used."""
    monkeypatch.setattr(gateway_windows, "_assert_windows", lambda: None)
    argv, _cwd, _env = gateway_windows._build_gateway_argv(store.home)
    assert argv[:3] == [PYTHON, "-m", "synapse_cli.main"] and argv[-2:] == ["gateway", "run"]


# Rendered at the base commit on a POSIX host for an ordinary (non-Store) install, with the stubs
# below: the bytes must not change. The stubs take the host's path rules out (venv folder and
# SYNAPSE_HOME spelling, which this change does not touch). The .vbs joins PYTHONPATH with the host's
# ``os.pathsep``, so the test puts the host's separator in before comparing (``_native``).
_PYTHON = r"C:\Users\Sam\AppData\Local\synapse\synapse-agent\venv\Scripts\python.exe"
_VENV = r"C:\Users\Sam\AppData\Local\synapse\synapse-agent\venv"
_WORK = r"C:\Users\Sam\AppData\Local\synapse"
_GOLDEN = {
    '': (
        '@echo off\r\nrem Synapse Agent Gateway - Messaging Platform Integration\r\ncd /d C:\\Users\\Sam\\AppData\\Local\\synapse\r\nset "SYNAPSE_HOME=C:\\Users\\Sam\\AppData\\Local\\synapse"\r\nset "PYTHONIOENCODING=utf-8"\r\nset "SYNAPSE_GATEWAY_DETACHED=1"\r\nset "SYNAPSE_SUPERVISED_CHILD=1"\r\nset "VIRTUAL_ENV=C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent\\venv"\r\nset "PYTHONPATH=C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent;%PYTHONPATH%"\r\nC:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent\\venv\\Scripts\\python.exe -m synapse_cli.main gateway run\r\nexit /b 0\r\n',
        '\' Synapse Agent Gateway - Messaging Platform Integration\r\nOption Explicit\r\nDim sh, env, existing_pp, code\r\nSet sh = CreateObject("WScript.Shell")\r\nSet env = sh.Environment("PROCESS")\r\nenv.Item("SYNAPSE_HOME") = "C:\\Users\\Sam\\AppData\\Local\\synapse"\r\nenv.Item("PYTHONIOENCODING") = "utf-8"\r\nenv.Item("SYNAPSE_GATEWAY_DETACHED") = "1"\r\nenv.Item("SYNAPSE_SUPERVISED_CHILD") = "1"\r\nenv.Item("VIRTUAL_ENV") = "C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent\\venv"\r\nexisting_pp = env.Item("PYTHONPATH")\r\nIf Len(existing_pp) > 0 Then\r\n  env.Item("PYTHONPATH") = "C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent:" & existing_pp\r\nElse\r\n  env.Item("PYTHONPATH") = "C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent"\r\nEnd If\r\nsh.CurrentDirectory = "C:\\Users\\Sam\\AppData\\Local\\synapse"\r\ncode = sh.Run("C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent\\venv\\Scripts\\python.exe -m synapse_cli.main gateway run", 0, True)\r\nIf code = 78 Then code = 0\r\nIf code = 1 And CreateObject("Scripting.FileSystemObject").FileExists("C:\\Users\\Sam\\AppData\\Local\\synapse\\gateway.pid") Then code = 0\r\nWScript.Quit code\r\n',
    ),
    '--profile work': (
        '@echo off\r\nrem Synapse Agent Gateway - Messaging Platform Integration\r\ncd /d C:\\Users\\Sam\\AppData\\Local\\synapse\r\nset "SYNAPSE_HOME=C:\\Users\\Sam\\AppData\\Local\\synapse"\r\nset "PYTHONIOENCODING=utf-8"\r\nset "SYNAPSE_GATEWAY_DETACHED=1"\r\nset "SYNAPSE_SUPERVISED_CHILD=1"\r\nset "VIRTUAL_ENV=C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent\\venv"\r\nset "PYTHONPATH=C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent;%PYTHONPATH%"\r\nC:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent\\venv\\Scripts\\python.exe -m synapse_cli.main --profile work gateway run\r\nexit /b 0\r\n',
        '\' Synapse Agent Gateway - Messaging Platform Integration\r\nOption Explicit\r\nDim sh, env, existing_pp, code\r\nSet sh = CreateObject("WScript.Shell")\r\nSet env = sh.Environment("PROCESS")\r\nenv.Item("SYNAPSE_HOME") = "C:\\Users\\Sam\\AppData\\Local\\synapse"\r\nenv.Item("PYTHONIOENCODING") = "utf-8"\r\nenv.Item("SYNAPSE_GATEWAY_DETACHED") = "1"\r\nenv.Item("SYNAPSE_SUPERVISED_CHILD") = "1"\r\nenv.Item("VIRTUAL_ENV") = "C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent\\venv"\r\nexisting_pp = env.Item("PYTHONPATH")\r\nIf Len(existing_pp) > 0 Then\r\n  env.Item("PYTHONPATH") = "C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent:" & existing_pp\r\nElse\r\n  env.Item("PYTHONPATH") = "C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent"\r\nEnd If\r\nsh.CurrentDirectory = "C:\\Users\\Sam\\AppData\\Local\\synapse"\r\ncode = sh.Run("C:\\Users\\Sam\\AppData\\Local\\synapse\\synapse-agent\\venv\\Scripts\\python.exe -m synapse_cli.main --profile work gateway run", 0, True)\r\nIf code = 78 Then code = 0\r\nIf code = 1 And CreateObject("Scripting.FileSystemObject").FileExists("C:\\Users\\Sam\\AppData\\Local\\synapse\\gateway.pid") Then code = 0\r\nWScript.Quit code\r\n',
    ),
}


@pytest.mark.parametrize("path_rules", [None, PureWindowsPath, PurePosixPath])
@pytest.mark.parametrize("profile", sorted(_GOLDEN))
def test_an_ordinary_install_renders_the_same_bytes(tmp_path, monkeypatch, profile, path_rules):
    monkeypatch.setenv("SYNAPSE_HOME", str(tmp_path))
    monkeypatch.setenv("ProgramFiles", r"C:\Program Files")
    monkeypatch.setenv("LOCALAPPDATA", r"C:\Users\Sam\AppData\Local")
    monkeypatch.setattr(gateway_windows, "project_root_str", lambda: rf"{_WORK}\synapse-agent")
    monkeypatch.setattr(gateway_windows, "_resolve_detached_python", lambda python: (python, _VENV, []))
    monkeypatch.setattr(gateway_windows, "_preserve_synapse_home_path", lambda path: str(path))
    if path_rules is not None:
        monkeypatch.setattr(gateway_windows, "Path", path_rules)
    assert (gateway_windows._build_gateway_cmd_script(_PYTHON, _WORK, _WORK, profile),
            gateway_windows._build_gateway_vbs_script(_PYTHON, _WORK, _WORK, profile)) == _native(*_GOLDEN[profile])


_POSIX_JOIN = 'synapse-agent:" & existing_pp'


def _native(cmd, vbs):
    """The golden pair as this host renders it: ``;`` before ``existing_pp`` on Windows, ``:`` elsewhere."""
    assert vbs.count(_POSIX_JOIN) == 1
    return cmd, vbs.replace(_POSIX_JOIN, f'synapse-agent{os.pathsep}" & existing_pp')


@pytest.fixture
def windows(store, monkeypatch):
    calls = []
    monkeypatch.setattr(gateway_windows, "_assert_windows", lambda: None)
    monkeypatch.setattr(gateway_windows, "get_task_name", lambda: "Synapse_Gateway")
    monkeypatch.setattr(gateway_windows, "_exec_schtasks", lambda args, **_k: calls.append(args) or (1, "", "not found"))
    monkeypatch.setattr(gateway_windows, "_start_or_report_running", lambda *a: calls.append(["start"]))
    monkeypatch.setenv("APPDATA", str(store.home / "AppData"))
    return SimpleNamespace(**vars(store), calls=calls)


@pytest.mark.parametrize("start_now", [False, True])
def test_install_refuses_without_the_alias_and_writes_nothing(windows, capsys, start_now):
    with pytest.raises(SystemExit) as exited:
        gateway_windows.install(start_now=start_now, start_on_login=True)

    assert exited.value.code == 1
    out = capsys.readouterr().out
    assert "✗ Gateway auto-start not installed." in out and "App execution aliases > Synapse" in out
    assert not list((windows.home / "gateway-service").glob("*.vbs"))
    assert not any(call[0] in {"/Create", "/Delete"} for call in windows.calls)
    assert (["start"] in windows.calls) is start_now


def test_repairs_and_drift_report_the_missing_alias_without_raising(windows, monkeypatch, capsys):
    monkeypatch.setattr(gateway_windows, "scheduled_task_drift", lambda _name: ["launcher arguments differs"])
    assert gateway_windows.reconcile_scheduled_task("Synapse_Gateway") is False
    assert "⚠ Windows starts this Microsoft Store install" in capsys.readouterr().out
    assert gateway_windows.launcher_script_drift() == []
    monkeypatch.setattr(gateway_windows, "is_task_registered", lambda: False)
    legacy = gateway_windows._legacy_startup_entry_path()
    legacy.parent.mkdir(parents=True)
    legacy.write_text("@echo off\r\n", encoding="utf-8")
    done, warnings = gateway_windows.reconcile_autostart_launchers()
    assert done == [] and "App execution aliases" in warnings[0]


