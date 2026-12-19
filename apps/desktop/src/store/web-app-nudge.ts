/**
 * The Welcome screen's "Synapse works in your browser too" nudge (HADESK-525): a cloud machine
 * connected in Desktop already serves the web app at its own address, so the nudge opens that
 * address in the person's own browser, where the machine's sign-in takes over.
 *
 * Only a cloud machine connected in Desktop counts: the live connection first, then Desktop's saved
 * connections (its primary, then the last one used, then any other). A machine only listed in Portal
 * is not one. Dismissing is this device's answer, so the key stays out of the shared preferences.
 */

import { isSynapseCloudUrl } from '@synapse/shared'
import { computed } from 'nanostores'

import type { DesktopConnectionsRegistry, DesktopRegistryConnection, SynapseConnection } from '@/global'
import { Codecs, persistentAtom } from '@/lib/persisted'
import { $connectionsRegistry } from '@/store/connection-registry-state'
import { $connection } from '@/store/session'

export const WEB_APP_NUDGE_DISMISSED_KEY = 'synapse.desktop.webAppNudge.dismissed.v1'

/** Set once the nudge's × is pressed; kept on this device only. */
export const $webAppNudgeDismissed = persistentAtom(WEB_APP_NUDGE_DISMISSED_KEY, false, Codecs.bool)

export function dismissWebAppNudge(): void {
  $webAppNudgeDismissed.set(true)
}

/** The web app's address for a machine's base URL, or null when it is not an http(s) URL. Drops the
 *  query, fragment and trailing slashes the way Electron normalizes a saved remote URL. */
export function webAppUrl(raw: null | string | undefined): null | string {
  const value = typeof raw === 'string' ? raw.trim() : ''

  if (!value) {
    return null
  }

  let parsed: URL

  try {
    parsed = new URL(value)
  } catch {
    return null
  }

  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
    return null
  }

  parsed.hash = ''
  parsed.search = ''
  parsed.pathname = parsed.pathname.replace(/\/+$/, '')

  return parsed.toString().replace(/\/+$/, '')
}

function activeCloudUrl(connection: SynapseConnection | null): null | string {
  if (connection?.mode !== 'remote') {
    return null
  }

  if (connection.remoteKind !== 'cloud' && !isSynapseCloudUrl(connection.baseUrl)) {
    return null
  }

  return webAppUrl(connection.baseUrl)
}

/** A saved cloud machine: a cloud entry, a remote one cloud sync adopted (it keeps `kind: 'remote'`),
 *  or a remote one saved by hand at a Synapse Cloud address. */
function isSavedCloudMachine(entry: DesktopRegistryConnection): boolean {
  return (
    entry.kind === 'cloud' ||
    Boolean(entry.cloudAccountId?.trim() && entry.cloudMachineId?.trim()) ||
    (entry.kind === 'remote' && isSynapseCloudUrl(entry.url))
  )
}

function savedCloudUrl(registry: DesktopConnectionsRegistry | null): null | string {
  const clouds = (registry?.connections ?? []).filter(entry => isSavedCloudMachine(entry) && webAppUrl(entry.url))

  const preferred =
    clouds.find(entry => entry.id === registry?.primary) ??
    clouds.find(entry => entry.id === registry?.lastUsed) ??
    clouds[0]

  return preferred ? webAppUrl(preferred.url) : null
}

/** The connected cloud machine's web app address, or null when Desktop has none connected. */
export function cloudWebAppUrl(
  connection: SynapseConnection | null,
  registry: DesktopConnectionsRegistry | null
): null | string {
  return activeCloudUrl(connection) ?? savedCloudUrl(registry)
}

export const $cloudWebAppUrl = computed([$connection, $connectionsRegistry], cloudWebAppUrl)
