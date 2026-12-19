#!/usr/bin/env bash
# Run a Synapse instance in an isolated sandbox — separate SYNAPSE_HOME,
# separate Electron userData, and a distinct Desktop app name so it doesn't compete
# with your main desktop instance's single-instance lock.
#
# By default the sandbox is throwaway: a temp dir is created and removed on
# exit. Use --persistent to keep the sandbox across restarts (stored under
# .synapse-sandbox/ in the worktree git root).
#
# Usage:
#   scripts/dev-sandbox.sh python -m synapse_cli.main
#   scripts/dev-sandbox.sh synapse desktop
#   scripts/dev-sandbox.sh electron .
#   scripts/dev-sandbox.sh -- pnpm run dev   # from apps/desktop/
#   scripts/dev-sandbox.sh --persistent synapse desktop
#   scripts/dev-sandbox.sh --persistent -- pnpm run dev
#
# Seed the sandbox SYNAPSE_HOME from an existing directory (e.g. your main
# ~/.synapse) so config, sessions, skills, etc. are pre-populated:
#   scripts/dev-sandbox.sh --from ~/.synapse synapse desktop
#
# Override the app name (default: SynapseSandbox):
#   SYNAPSE_DEV_SANDBOX_NAME=Staging scripts/dev-sandbox.sh synapse desktop
#
# Override the persistent sandbox dir name (default: .synapse-sandbox):
#   SYNAPSE_DEV_SANDBOX_DIR=.staging-sandbox scripts/dev-sandbox.sh --persistent synapse desktop

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENTRYPOINT="$(basename "$0")"
# The minimal entrypoint is an alias, but its existing data and app identity stay separate.
if [ "$ENTRYPOINT" = dev-minimal-sandbox.sh ]; then
  DEFAULT_DIR=.synapse-minimal-sandbox
  APP_PREFIX=SynapseMinimalSandbox
  TEMP_PREFIX=synapse-minimal-sandbox
else
  DEFAULT_DIR=.synapse-sandbox
  APP_PREFIX=SynapseSandbox
  TEMP_PREFIX=synapse-sandbox
fi

print_help() {
  cat <<EOF
Usage: $ENTRYPOINT [--persistent] [--from DIR] [--] <command...>

Run a Synapse instance in an isolated sandbox.

Options:
  --persistent    Keep the sandbox dir across restarts (under the worktree
                  git root, in $DEFAULT_DIR/). Without this flag the
                  sandbox is a temp dir that is removed on exit.
  --from DIR      Copy DIR into the sandbox SYNAPSE_HOME as the starting
                  point (config, sessions, skills, etc.).
                  Ignored if the sandbox SYNAPSE_HOME already has content
                  (e.g. reusing a --persistent sandbox) to avoid clobbering.
  --delete        Delete the existing persistent sandbox in $DEFAULT_DIR.
  -h, --help      Show this help message.

Environment:
  SYNAPSE_DEV_SANDBOX_NAME  Override the app name (default prefix: $APP_PREFIX)
  SYNAPSE_DEV_SANDBOX_DIR   Override the persistent dir name (default: $DEFAULT_DIR)

Examples:
  $ENTRYPOINT synapse desktop
  $ENTRYPOINT --persistent synapse desktop
  $ENTRYPOINT --from ~/.synapse synapse desktop
  $ENTRYPOINT -- pnpm run dev
EOF
}

PERSISTENT=false
DELETE=false
SEED_DIR=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --persistent)
      PERSISTENT=true
      shift
      ;;
    --from)
      if [ "$#" -lt 2 ] || [[ "$2" == -* ]]; then
        echo "error: --from requires a directory argument" >&2
        exit 1
      fi
      SEED_DIR="$2"
      shift 2
      ;;
    --from=*)
      SEED_DIR="${1#--from=}"
      if [ -z "$SEED_DIR" ]; then
        echo "error: --from requires a directory argument" >&2
        exit 1
      fi
      shift
      ;;
    --delete)
      DELETE=true
      shift
      ;;
    -h|--help)
      print_help
      exit 0
      ;;
    --)
      shift
      break
      ;;
    *)
      break
      ;;
  esac
done

if [ -n "$SEED_DIR" ]; then
  if [ ! -d "$SEED_DIR" ]; then
    echo "error: --from dir '$SEED_DIR' does not exist" >&2
    exit 1
  fi
  # Resolve to absolute path so it's valid after we cd later.
  SEED_DIR="$(cd "$SEED_DIR" && pwd)"
fi

if [ "$#" -eq 0 ]; then
  print_help >&2
  exit 1
fi


SANDBOX_DIR_NAME="${SYNAPSE_DEV_SANDBOX_DIR:-$DEFAULT_DIR}"
GIT_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || echo "$SCRIPT_DIR/..")"
GIT_ROOT="$(cd "$GIT_ROOT" && pwd)"
PERSISTENT_SANDBOX_ROOT="$GIT_ROOT/$SANDBOX_DIR_NAME"

if [ "$DELETE" = true ]; then
  if [ -d "$PERSISTENT_SANDBOX_ROOT" ]; then
    read -r -p "[sandbox] delete $PERSISTENT_SANDBOX_ROOT? [y/N] " REPLY
    case "$REPLY" in
      [yY]|[yY][eE][sS])
        echo "[sandbox] deleting $PERSISTENT_SANDBOX_ROOT" >&2
        rm -rf -- "$PERSISTENT_SANDBOX_ROOT"
        ;;
      *)
        echo "[sandbox] aborted" >&2
        exit 1
        ;;
    esac
  else
    echo "[sandbox] nothing to delete at $PERSISTENT_SANDBOX_ROOT" >&2
  fi
  exit 0
fi

# Derive a per-worktree app name so multiple checkouts don't collide.
# Each worktree has its own toplevel path even though they share one repo,
# so we hash that path into a short, stable suffix.
WORKTREE_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || echo "$SCRIPT_DIR/..")"
WORKTREE_ROOT="$(cd "$WORKTREE_ROOT" && pwd)"
WORKTREE_HASH="$(printf '%s' "$WORKTREE_ROOT" | cksum | cut -d' ' -f1)"
WORKTREE_NAME="$(basename "$WORKTREE_ROOT")"
DEFAULT_SANDBOX_NAME="${APP_PREFIX}-${WORKTREE_NAME}-${WORKTREE_HASH}"

SANDBOX_NAME="${SYNAPSE_DEV_SANDBOX_NAME:-$DEFAULT_SANDBOX_NAME}"

if [ "$PERSISTENT" = true ]; then
  SANDBOX_ROOT="$PERSISTENT_SANDBOX_ROOT"
else
  SANDBOX_ROOT="$(mktemp -d -t "${TEMP_PREFIX}.XXXXXX")"
fi

export SYNAPSE_HOME="$SANDBOX_ROOT/synapse-home"
export SYNAPSE_DESKTOP_USER_DATA_DIR="$SANDBOX_ROOT/user-data"
export SYNAPSE_DESKTOP_APP_NAME="$SANDBOX_NAME"

mkdir -p "$SYNAPSE_HOME" "$SYNAPSE_DESKTOP_USER_DATA_DIR"

if [ -n "$SEED_DIR" ]; then
  # Only seed when the sandbox SYNAPSE_HOME is empty — avoids clobbering an
  # existing persistent sandbox on re-run.
  if [ -z "$(ls -A "$SYNAPSE_HOME" 2>/dev/null)" ]; then
    echo "[sandbox] seeding SYNAPSE_HOME from $SEED_DIR" >&2
    cp -a "$SEED_DIR/." "$SYNAPSE_HOME/"
  else
    echo "[sandbox] --from ignored: $SYNAPSE_HOME already has content" >&2
  fi
fi

echo "[sandbox] SYNAPSE_HOME=$SYNAPSE_HOME" >&2
echo "[sandbox] userData=$SYNAPSE_DESKTOP_USER_DATA_DIR" >&2
echo "[sandbox] appName=$SYNAPSE_DESKTOP_APP_NAME" >&2
if [ "$PERSISTENT" = true ]; then
  echo "[sandbox] persistent: $SANDBOX_ROOT" >&2
else
  echo "[sandbox] ephemeral (will be cleaned up on exit)" >&2
fi

if [ "$PERSISTENT" = false ]; then
  # shellcheck disable=SC2329  # invoked via trap
  cleanup() {
    chmod -R u+w "$SANDBOX_ROOT"
    rm -rf -- "$SANDBOX_ROOT"
  }
  trap cleanup EXIT
  trap 'cleanup; exit 130' INT TERM
fi

"$@"
rc=$?
exit $rc