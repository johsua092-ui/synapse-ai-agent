import type { SynapseConnection } from '@/global'
import { withTimeout } from '@/lib/with-timeout'

function wsUrlOrigin(url: string): null | string {
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

export function fetchPrimaryRouteConnection(
  desktop: NonNullable<Window['synapseDesktop']>,
  primaryConnection: SynapseConnection | null,
  wakeOpts?: { wake?: boolean }
): Promise<SynapseConnection> {
  if (primaryConnection?.registryScoped && primaryConnection.connectionId) {
    return (
      desktop.getConnectionFor?.({
        connectionId: primaryConnection.connectionId,
        profile: primaryConnection.profile,
        ...wakeOpts
      }) ?? Promise.reject(new Error('Registry gateway connection is unavailable'))
    )
  }

  return desktop.getConnection(primaryConnection?.profile, wakeOpts)
}

/**
 * When re-minting the WS URL moved the local canonical gateway onto a new
 * loopback port (#162473), re-read main's refreshed connection descriptor and
 * publish it via `onRefreshed` if the caller's fence still holds.
 */
export async function syncMovedPrimaryConnection(params: {
  budget: () => number
  conn: SynapseConnection
  fetchPrimaryConnection: () => Promise<SynapseConnection>
  isCurrent: () => boolean
  onRefreshed: (conn: SynapseConnection) => void
  wsUrl: string
}): Promise<SynapseConnection> {
  const { budget, conn, fetchPrimaryConnection, isCurrent, onRefreshed, wsUrl } = params
  const mintedOrigin = wsUrlOrigin(wsUrl)

  if (!mintedOrigin || mintedOrigin === wsUrlOrigin(conn.wsUrl)) {
    return conn
  }

  const refreshed = await withTimeout(
    fetchPrimaryConnection(),
    budget(),
    'Timed out refreshing the gateway connection'
  ).catch(() => null)

  if (!refreshed || !isCurrent()) {
    return conn
  }

  onRefreshed(refreshed)

  return refreshed
}
