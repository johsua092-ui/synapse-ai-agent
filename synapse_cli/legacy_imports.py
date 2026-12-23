"""Legacy import aliases for third-party plugins written before the rename.

Plugins still import module names such as ``hermes_constants`` and
``hermes_cli.auth``.  Those packages are not shipped any more; this module
installs lazy proxy modules into ``sys.modules`` that forward attribute lookups
to the current ``synapse_*`` modules, so old plugins load without touching
their source.
"""
from __future__ import annotations

import importlib
import sys
import types

# old module name -> current synapse module
_SIMPLE = {
    "hermes_constants": "synapse_constants",
    "hermes_state": "synapse_state",
    "hermes_dir_acl": "synapse_dir_acl",
}

# alias attribute name -> current attribute name, per module
_ATTR_ALIASES = {
    "get_hermes_home": "get_synapse_home",
    "get_process_hermes_home": "get_process_synapse_home",
    "mkdir_under_hermes_home": "mkdir_under_synapse_home",
    "get_hermes_home_override": "get_synapse_home_override",
    "set_hermes_home_override": "set_synapse_home_override",
    "reset_hermes_home_override": "reset_synapse_home_override",
    "hermes_home_key": "synapse_home_key",
    "get_default_hermes_root": "get_default_synapse_root",
    "hermes_user_agent": "synapse_user_agent",
}

# hermes_cli.<sub> -> synapse_cli.<sub>
_CLI_SUBMODULES = (
    "auth",
    "auth_constants",
    "auth_device_flow",
    "auth_oauth_pkce_plugin",
    "cli_output",
    "commands",
    "config",
    "config_providers",
    "gateway",
    "gateway_platform_live",
    "gateway_setup_wizard",
    "plugin_session",
    "plugins",
    "setup",
    "urllib_security",
    "version_info",
    "web_server",
    "web_server_messaging",
)


class _LazyProxy(types.ModuleType):
    """Module whose attributes come from *target* when the real one is absent."""

    def __init__(self, name: str, target: str):
        super().__init__(name)
        self._target = target

    def __getattr__(self, item: str):
        target = importlib.import_module(self._target)
        mapped = _ATTR_ALIASES.get(item, item)
        if hasattr(target, mapped):
            return getattr(target, mapped)
        raise AttributeError(f"module {self.__name__!r} has no attribute {item!r}")


_installed = False


def install() -> None:
    """Register the legacy aliases once per process."""
    global _installed
    if _installed:
        return
    _installed = True

    for old, new in _SIMPLE.items():
        if old not in sys.modules:
            sys.modules[old] = _LazyProxy(old, new)

    user_agent = _LazyProxy("hermes_user_agent", "synapse_cli.version_info")
    sys.modules.setdefault("hermes_user_agent", user_agent)

    pkg = types.ModuleType("hermes_cli")
    pkg.__path__ = []  # mark as a package
    sys.modules.setdefault("hermes_cli", pkg)
    for sub in _CLI_SUBMODULES:
        sys.modules.setdefault(f"hermes_cli.{sub}", _LazyProxy(f"hermes_cli.{sub}", f"synapse_cli.{sub}"))
