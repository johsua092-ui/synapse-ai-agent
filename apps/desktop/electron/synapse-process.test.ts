import { describe, expect, it } from 'vitest'

import { commandLineIsSynapseRuntime } from './synapse-process'

// HX003: process identity comes from a whole argv TOKEN, never an argv substring.
describe('commandLineIsSynapseRuntime (HX003 token matching)', () => {
  it('matches a real Synapse gateway command line', () => {
    expect(commandLineIsSynapseRuntime('synapse\0gateway\0run')).toBe(true)
    expect(commandLineIsSynapseRuntime('synapse gateway run')).toBe(true)
    expect(commandLineIsSynapseRuntime('synapse --profile work gateway run')).toBe(true)
  })

  it('matches a Synapse launched by an interpreter (basename of a path token)', () => {
    expect(commandLineIsSynapseRuntime('/venv/bin/python\0/venv/bin/synapse\0gateway\0run')).toBe(true)
    expect(commandLineIsSynapseRuntime('C:\\Synapse\\synapse.exe gateway run')).toBe(true)
  })

  // The bug this replaces: a bare `.includes('synapse')` matched any of these.
  it('does NOT match an unrelated process whose path merely contains "synapse"', () => {
    expect(commandLineIsSynapseRuntime('vim /home/user/synapse-notes.txt')).toBe(false)
    expect(commandLineIsSynapseRuntime('/opt/synapsebrew/bin/tool --run')).toBe(false)
    expect(commandLineIsSynapseRuntime('node /srv/synapse-dashboard/server.js')).toBe(false)
    expect(commandLineIsSynapseRuntime('cat ~/.synapse/config.yaml')).toBe(false)
  })

  // G2 (#150283): the real unmanaged-gateway launch is `python -m synapse_cli.main … gateway
  // run`, which the executable-basename-only matcher REJECTED — so findRunningGatewayProfiles
  // missed a live gateway at first launch / profile repair. Mirror the canonical Python matcher
  // (gateway.status.looks_like_gateway_command_line): recognize the module entry point, by argv
  // TOKENS not a substring, carrying the gateway subcommand.
  it('matches a module-launched gateway (python -m synapse_cli.main … gateway run)', () => {
    expect(commandLineIsSynapseRuntime('python\0-m\0synapse_cli.main\0-p\0x\0gateway\0run')).toBe(true)
    expect(commandLineIsSynapseRuntime('python -m synapse_cli.main -p x gateway run')).toBe(true)
    expect(commandLineIsSynapseRuntime('/venv/bin/python /venv/lib/synapse_cli/main.py gateway run')).toBe(true)
    expect(commandLineIsSynapseRuntime('python -m synapse_cli.main --profile work gateway run')).toBe(true)
  })

  it('does NOT match a module entry without the gateway subcommand, nor an unrelated synapse-tool path', () => {
    // A synapse_cli.main invocation that is not a gateway (e.g. `chat`) is not a running gateway.
    expect(commandLineIsSynapseRuntime('python -m synapse_cli.main chat')).toBe(false)
    // HX003: no substring; an unrelated tool whose path contains "synapse" is never a runtime.
    expect(commandLineIsSynapseRuntime('/opt/synapse-tool/foo gateway run')).toBe(false)
    // `-p gateway` is a profile value, not a subcommand.
    expect(commandLineIsSynapseRuntime('python -m synapse_cli.main -p gateway chat')).toBe(false)
  })
})
