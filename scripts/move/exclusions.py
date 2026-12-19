"""Sites the move rewrite leaves alone.

``EXCLUDED`` rows are ``(path, anchor, reason)``; ``BY_HAND`` rows are ``(path, anchor)``: a rewrite inside the
anchored site is flagged as ``by-hand`` instead. An excluded site is neither rewritten nor flagged, and the run
prints each reason once with its site count.

``path`` is the file's path before any move; it also matches the file's new path after this move and the moves
already in the compat MOVES table. ``anchor`` is exact source text: every place it occurs is a site, widened to
the whole statement when it starts a ``def``, ``class``, assignment or ``return``. An empty anchor is the whole file. No line
numbers, so a row holds while the lines around the site shift, and a row whose anchor is gone is flagged.
"""
from __future__ import annotations

import ast

SHIPPED = "called by shipped updaters and installers of earlier releases"
PERSISTED = "text persisted into units, launchers, desktop entries and the Codex MCP config that outlive this tree"
IDENTITY = "matches processes started before the move by their old command line"
FROZEN = "frozen code for historical updaters"
TORN_UPDATE = "torn-update fallback that reads the directory a killed update moved aside"
OLD_NAMES = "a test of how old top-level names resolve, so it names them on purpose"
LEGACY_CHECKOUT = "run with a checkout from before the move on PYTHONPATH, so it imports that checkout's names"
KEPT_NAMES = (SHIPPED, PERSISTED, IDENTITY)
"""Reasons whose sites keep module names that tests may mirror: those names are flagged in test argv, not rewritten."""

EXCLUDED: tuple[tuple[str, str, str], ...] = (
    ("synapse_cli/_old_updater.py", "", FROZEN),
    ("tests/compat/old_updater_dependencies.py", "", FROZEN),
    ("tests/gateway/fixtures/legacy_bot_mailbox.py", "", LEGACY_CHECKOUT),
    ("synapse_cli/_launchers.py", "def runtime_command(", PERSISTED),
    ("synapse_cli/_launchers.py", '_CLOSURE_REPAIR = """\\', PERSISTED),
    ("synapse_cli/_launchers.py", "return (\n        # The repair's own stdlib", PERSISTED),
    ("synapse_cli/_launchers.py", "def print_runtime_command(", PERSISTED),
    ("synapse_bootstrap.py", "def _settle_interrupted_update(", TORN_UPDATE),
    (".github/actions/plugin-validate/action.yml", '"$_VALIDATOR_PYTHON" -I -m synapse_cli.main plugins validate "$_PLUGIN_PATH"', SHIPPED),
    ("apps/bootstrap-installer/src-tauri/src/update.rs", 'if install_root.join("synapse_cli/_launchers.py").is_file() {', SHIPPED),
    ("apps/desktop/electron/desktop-uninstall.ts", "return ['-m', 'synapse_cli.uninstall', '--mode', mode]", SHIPPED),
    ("apps/desktop/electron/main.ts", "return directoryExists(root) && fileExists(path.join(root, 'synapse_cli', 'main.py'))", SHIPPED),
    ("apps/desktop/electron/main.ts", "script: path.join(root, 'synapse_cli', 'backup_sqlite.py'),", SHIPPED),
    ("apps/desktop/electron/main.ts", "['-m', 'synapse_cli.main', 'uninstall', '--gui-summary'],", SHIPPED),
    ("apps/desktop/electron/source-backend.ts", "if (!existsSync(path.join(root, 'synapse_cli', 'main.py'))) {", SHIPPED),
    ("apps/desktop/electron/source-backend.ts", "args: ['-m', 'synapse_cli.main', ...args],", SHIPPED),
    ("apps/desktop/electron/updater-process.ts", "if (!stagedFileExists(path.join(updateRoot, 'synapse_cli', '_launchers.py'))) {", SHIPPED),
    ("apps/desktop/electron/updater-process.ts", "if (root && existsSync(path.join(root, 'synapse_cli', 'main.py'))) {", SHIPPED),
    ("apps/desktop/electron/updater/checkout-source.ts", "? ['--run-module', 'synapse_cli.source_check']", SHIPPED),
    ("apps/desktop/electron/updater/checkout-source.ts", "'from pathlib import Path; import runpy; p = Path(\"synapse_cli/source_check.py\"); entry = runpy.run_path(str(p)).get(\"main\") if p.is_file() else None; entry() if callable(entry) else print(\"null\")'", SHIPPED),
    ("apps/desktop/electron/updater/state-db-preflight.ts", "const args: string[] = launcher ? ['--run-module', 'synapse_cli.backup_sqlite', home] : ['-I', '-S', script, home]", SHIPPED),
    ("apps/desktop/electron/windows-synapse-path.ts", "args: ['-m', 'synapse_cli.main', ...backendArgs],", SHIPPED),
    ("apps/desktop/electron/windows-runtime-command.ts", "return [runtime.synapsePath, '--run-module', 'synapse_cli.windows_ssh_runtime', operation, ...args]", SHIPPED),
    ("gateway/status.py", "def _read_process_cmdline(", IDENTITY),
    ("gateway/status.py", "def _record_looks_like_gateway(", IDENTITY),
    ("gateway/status.py", "def profile_flag_value(", IDENTITY),
    ("gateway/status.py", "def _record_matches_live_gateway_pid(", IDENTITY),
    ("synapse_cli/_launchers.py", "def installation_command(", PERSISTED),
    ("synapse_cli/_launchers.py", '"synapse": ("synapse_cli.main", "main"),', PERSISTED),
    ("synapse_cli/_launchers.py", '"synapse-acp": ("acp_adapter.entry", "main"),', PERSISTED),
    ("synapse_cli/_launchers.py", '"        from synapse_cli import _early_recovery\\n"', PERSISTED),
    ("synapse_cli/_launchers.py", '"    from synapse_cli._launchers import print_runtime_command\\n"', PERSISTED),
    ("synapse_cli/_launchers.py", '"    import synapse_bootstrap\\n"', PERSISTED),
    ("synapse_cli/_launchers.py", 'command = ([str(root / ".synapse/bin/synapse"), "--run-module", "run_agent"]', PERSISTED),
    ("synapse_cli/_subprocess_compat.py", "def _text_names_synapse(", IDENTITY),
    ("synapse_cli/codex_runtime_plugin_migration.py", '"args": ["-P", "-m", "agent.transports.synapse_tools_mcp_server"],',
     PERSISTED),
    ("synapse_cli/container_boot.py", 'if any("main-wrapper.sh" in part for part in argv):', IDENTITY),
    ("synapse_cli/dashboard_procs.py", "def _dashboard_subcommand_index(", IDENTITY),
    ("synapse_cli/data_cleanup.py", 'if (canonical / "synapse_cli" / "__init__.py").is_file():', SHIPPED),
    ("synapse_cli/gateway.py", 'if (parent.name() or "").lower() == "services.exe":', IDENTITY),
    ("synapse_cli/gateway.py", "_LEGACY_UNIT_EXECSTART_MARKERS: tuple[str, ...] = (", IDENTITY),
    ("synapse_cli/gateway.py", 'cleanup = installation_command(project_root, module="gateway.cgroup_cleanup",', PERSISTED),
    ("synapse_cli/gateway.py", 'stop_mark = installation_command(project_root, module="gateway.systemd_stop_mark",', PERSISTED),
    ("synapse_cli/gateway_connections_ssh_remote.py", 'raw=open(f"/proc/{{pid}}/cmdline","rb").read()', IDENTITY),
    ("synapse_cli/gateway_launchd.py", 'module="synapse_cli.stderr_timestamp", python=_gw().get_python_path())', PERSISTED),
    ("synapse_cli/gateway_windows.py", 'argv = [python_exe, "-m", "synapse_cli.main"]', PERSISTED),
    ("synapse_cli/linux_desktop_entry.py", 'argv = [interpreter, "-m", "synapse_cli.main", *_desktop_argv_tail(project_root)]', PERSISTED),
    ("synapse_cli/main_dashboard.py", "if cmdline is not None and _norm(list(cmdline)) == _norm(argv):", IDENTITY),
    ("synapse_cli/main_desktop.py", "return release_dir in Path(proc.exe()).resolve().parents", IDENTITY),
    ("synapse_cli/main_desktop.py", 'exe = proc.info.get("exe") or ""', IDENTITY),
    ("synapse_cli/source_completion.py", 'if not (root / "synapse_cli/source_completion.py").is_file():', SHIPPED),
    ("synapse_cli/update_cmd_windows.py", '"synapse_cli.main" in cmdline_low and (root_prefix in cmdline_low or _cwd_prefix(proc).startswith(root_prefix))', IDENTITY),
    ("synapse_cli/update_cmd_windows.py", 'return "synapse_cli.main" in (cmdline or "").lower() and _synapse_holder_subcommand(cmdline) in _BACKEND_PURPOSES', IDENTITY),
    ("synapse_cli/update_completion.py", 'str(root / "synapse_cli/update_completion.py"),', SHIPPED),
    ("synapse_cli/update_handoff.py", 'return [str(post_swap_python()), "-m", "synapse_cli.main", "update", *argv_tail,', SHIPPED),
    ("synapse_cli/update_owning_install.py", 'owner = venv.parent if (venv.parent / "synapse_cli" / "main.py").is_file() else _pm_environment_owner(venv)', SHIPPED),
    ("synapse_cli/update_owning_install.py", 'if install_key(owner) != state.name or not (owner / "synapse_cli" / "main.py").is_file():', SHIPPED),
    ("synapse_cli/update_owning_install.py", 'code = subprocess.call([sys.executable, "-m", "synapse_cli.main", *sys.argv[1:]], cwd=owner, env=env)', SHIPPED),
    ("persistence/sqlite/_state/holders.py", "def _argv_scoped_to_other_home(", IDENTITY),
    ("scripts/code_health/py_rules.py", "def argv_identity(", IDENTITY),
    ("scripts/desktop-update/posix.sh", 'UPDATE_INVOKE=("$bin/python" -m synapse_cli.main)', SHIPPED),
    ("scripts/desktop-update/posix.sh", 'if [ -f "$INSTALL_ROOT/synapse_cli/_launchers.py" ]; then', SHIPPED),
    ("scripts/desktop-update/runtime.ps1", "[string]$Module = 'synapse_cli.main'", SHIPPED),
    ("scripts/desktop-update/runtime.ps1", "if (Test-Path -LiteralPath (Join-Path $InstallRoot 'synapse_cli/_launchers.py') -PathType Leaf) {", SHIPPED),
    ("scripts/desktop-update/windows.ps1", "$verifyCommand = @(Get-SynapseRuntimeCommand -InstallRoot $InstallRoot -Module 'synapse_cli.desktop_update_verify')", SHIPPED),
    ("scripts/install.ps1", "$completionArgs = @('-I', '-B', '-X', 'utf8', 'synapse_cli/source_completion.py', '--source', $InstallDir)", SHIPPED),
    ("scripts/install.ps1", 'Invoke-Logged "Publishing the synapse command" { & $bootPy -I -X utf8 synapse_cli/_launchers.py $binDir }', SHIPPED),
    ("scripts/install.sh", '"$boot_py" -I -B -X utf8 synapse_cli/source_completion.py "${args[@]}") \\', SHIPPED),
    ("setup-synapse.sh", 'if ! "$boot_py" -I -X utf8 synapse_cli/_launchers.py "$bin_dir"; then', SHIPPED),
    ("tests/synapse_cli/test_stale_root_module_bridge.py", "def pre_handoff_purge(", OLD_NAMES),
    ("tests/test_synapse_bootstrap.py", 'program = r"""\nimport importlib.util, os, sys\nfrom importlib.abc import MetaPathFinder', OLD_NAMES),
    ("tools/mcp/lifecycle.py", '"tui_gateway.slash_worker", "tui_gateway.entry",', IDENTITY),
    ("tui_gateway/host_supervisor.py", 'return "tui_gateway.compute_host" in _pid_command(pid)', IDENTITY),
    ("scripts/build/launcher_wrapper.py", 'importlib.import_module("synapse_bootstrap")', PERSISTED),
)

BY_HAND: tuple[tuple[str, str], ...] = (
    ("cron/lifecycle_guard.py", 'r"|(?:\\b(?:p?kill|taskkill|stop-process)\\b[^\\n]*\\bsynapse\\b[^\\n]*\\bgateway)"'),
    ("cron/lifecycle_guard.py", '_GATEWAY_CMDLINE_TOKEN_RE = re.compile(r"(?i)synapse_cli|\\bsynapse\\b[^\\n]*\\bgateway\\b|\\bgateway\\b[^\\n]*\\bsynapse\\b")'),
    ("gateway/status.py", "def _gateway_command_subcommand("),
    ("gateway/status.py", 'entry = sys.modules.get("synapse_cli.main")'),
    ("gateway/status_inline_source.py", 'r"\\s*from\\s+(?P<target>synapse_cli\\.main)\\s+import\\s+main\\s*;\\s*sys\\.exit\\(\\s*main\\(\\)\\s*\\)")),'),
    ("synapse_cli/gateway_runtime_service_identity.py", "module = next((name for name in ("),
    ("synapse_cli/profiles.py", "_SYNAPSE_ARGV_MARKERS = ("),
    ("synapse_cli/update_cmd_windows.py", "def _is_entry("),
    ("synapse_cli/update_receipt.py", 'if (parent / "synapse_cli" / "main.py").is_file():'),
    ("synapse_cli/windows_ssh_runtime.py", 'launches_module = logical_argv[1:3] == ["-m", "synapse_cli.main"]'),
    ("persistence/sqlite/_state/holders.py", "_SYNAPSE_PYTHON_MODULES = frozenset({"),
    ("tools/skill_lock.py", 'if verb == "synapse" or (verb.startswith("python") and "synapse_cli.main" in args):'),
)


def anchor_spans(source: str, anchor: str) -> list[tuple[int, int]]:
    """First and last line of every site ``anchor`` marks in ``source``."""
    if not anchor:
        return [(1, source.count("\n") + 1)]
    try:
        tree = ast.parse(source)
    except SyntaxError:
        tree = None
    statements: dict[tuple[int, int], int] = {}
    for node in ast.walk(tree) if tree is not None else ():
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Assign, ast.AnnAssign,
                             ast.Return)):
            key = (node.lineno, node.col_offset)
            statements[key] = max(statements.get(key, 0), node.end_lineno or node.lineno)
    spans, at = [], source.find(anchor)
    while at >= 0:
        line = source.count("\n", 0, at) + 1
        column = len(source[source.rfind("\n", 0, at) + 1:at].encode("utf-8"))
        spans.append((line, max(line + anchor.count("\n"), statements.get((line, column), 0))))
        at = source.find(anchor, at + 1)
    return spans
