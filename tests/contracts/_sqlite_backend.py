"""The SQLite backend of the contract suites, registered as ``sqlite`` when the ``persistence.sqlite`` package is importable in this tree."""

from __future__ import annotations

import importlib.util
import os
import tempfile
from contextlib import contextmanager
from functools import partial
from pathlib import Path
from typing import TYPE_CHECKING, Callable, Iterator, Sequence

from persistence import ProfileScope

if TYPE_CHECKING:
    from tests.contracts._sqlite_seams import ContractSQLiteBackend


def _sqlite_backend_available() -> bool:
    """Whether the SQLite backend package is importable in this tree."""
    try:
        return importlib.util.find_spec("persistence.sqlite") is not None
    except ImportError:
        return False


@contextmanager
def _open_sqlite_backend(scopes: Sequence[ProfileScope]) -> Iterator[ContractSQLiteBackend]:
    """The SQLite backend over the test scopes, each a profile home under a folder of its own inside the test's SYNAPSE_HOME, so every factory call starts from empty stores; that folder is SYNAPSE_HOME while the backend is open; a profile a suite names beyond the two is served on first open under the same folder, and every handle carries the seeding seams of ``tests/contracts/_sqlite_seams.py``."""
    from synapse_constants import get_synapse_home
    from persistence.sqlite import _registry
    from tests.contracts._sqlite_seams import ContractSQLiteBackend

    root = Path(tempfile.mkdtemp(prefix="sqlite-backend-", dir=get_synapse_home()))
    stores = {}
    for scope in scopes:
        home = root / "profiles" / scope.name
        home.mkdir(parents=True, exist_ok=True)
        stores[scope.synapse_home_key] = home / "state.db"
    # The backend's folder is the Synapse root while it is open: the store derives its owner profile from its path under that root, as the reference derives it from its own.
    previous = os.environ.get("SYNAPSE_HOME")
    os.environ["SYNAPSE_HOME"] = str(root)
    backend = ContractSQLiteBackend(stores, root=root)
    try:
        yield backend
    finally:
        backend.close()
        _registry.close_all()
        if previous is None:
            os.environ.pop("SYNAPSE_HOME", None)
        else:
            os.environ["SYNAPSE_HOME"] = previous


def register(register_backend: Callable[..., None], scopes: Sequence[ProfileScope]) -> None:
    """Register ``sqlite`` over ``scopes`` when the backend package is importable."""
    if _sqlite_backend_available():
        register_backend("sqlite", partial(_open_sqlite_backend, tuple(scopes)))
