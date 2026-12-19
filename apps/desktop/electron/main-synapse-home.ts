// The Synapse home the desktop main process runs against, resolved once at boot.
// Resolving it here also registers it with the file-preview read guard, so the
// home's (and every profile's) credential stores are refused before any IPC
// read can be served.

import { resolveDesktopSynapseHome } from './data-paths'
import { directoryExists } from './fs-probes'
import { setSensitiveSynapseHome } from './hardening'
import { readWindowsUserEnvVar } from './windows-user-env'

export function resolveMainSynapseHome(home: string): string {
  const synapseHome = resolveDesktopSynapseHome({
    home,
    directoryExists,
    readWindowsHome: (): string | null => readWindowsUserEnvVar('SYNAPSE_HOME')
  })

  setSensitiveSynapseHome(synapseHome)

  return synapseHome
}
