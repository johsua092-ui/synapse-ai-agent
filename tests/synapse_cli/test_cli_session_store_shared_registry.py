"""The CLI's session store is the gateway's, never a state.db writer in the CLI process.

Main acquired ``synapse_state_registry`` (a writer handle) at startup. Rewired, the gateway is the
single writer: ``_init_session_store`` builds a ``GatewaySessionStore`` and opens no SessionDB.
"""

from types import SimpleNamespace

from cli import SynapseCLI


def test_cli_session_store_is_the_gateway_store_and_opens_no_writer(monkeypatch):
    from synapse_cli.gateway_session_store import GatewaySessionStore
    from persistence.sqlite import _registry

    constructed = []
    monkeypatch.setattr(_registry, "_open_holder", lambda path: constructed.append(path))
    cli = SimpleNamespace()
    SynapseCLI._init_session_store(cli)
    assert isinstance(cli._session_db, GatewaySessionStore) and not cli._session_db_unavailable
    assert constructed == []
