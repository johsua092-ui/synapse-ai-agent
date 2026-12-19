# shellcheck shell=sh
# Installed as /etc/profile.d/synapse.sh. Debian's /etc/profile resets PATH for
# every login shell (`bash -l`, `docker exec <c> bash -l`, ssh, the terminal
# tool's background `bash -lic`), dropping the image's ENV PATH dirs, so bare
# `synapse` exits 127 there. Put them back in the ENV PATH order; dirs a login
# PATH already lists keep their position.
__synapse_dirs="/opt/synapse/.venv/bin /opt/synapse/bin"
# The synapse user's ~/.local/bin (profile wrappers, pip --user, uv tool) lives on
# the synapse-writable data volume: only non-root shells get it, after the venv bin.
[ "$(/usr/bin/id -u)" = 0 ] || __synapse_dirs="/opt/data/.local/bin $__synapse_dirs"
for __synapse_p in $__synapse_dirs; do
    case ":$PATH:" in
        *":$__synapse_p:"*) ;;
        *) PATH="$__synapse_p:$PATH" ;;
    esac
done
unset __synapse_p __synapse_dirs
export PATH
