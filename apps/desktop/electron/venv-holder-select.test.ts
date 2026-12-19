import assert from 'node:assert/strict'

import { test } from 'vitest'

import { hasWindowsPathPrefix, isExternalVenvHolder, isSynapseOwnedVenvDaemon } from './venv-holder-select'

const SCRIPTS = 'C:\\Synapse\\venv\\Scripts'

test('matches the hindsight daemon shim (exe under venv Scripts + hindsight cmdline)', () => {
  assert.equal(
    isSynapseOwnedVenvDaemon(
      'C:\\Synapse\\venv\\Scripts\\pythonw.exe',
      'C:\\Synapse\\venv\\Scripts\\pythonw.exe -m hindsight_api.main --daemon --idle-timeout 300 --port 9177',
      SCRIPTS
    ),
    true
  )
})

test('Windows path prefix match is ordinal case-insensitive', () => {
  assert.equal(
    isSynapseOwnedVenvDaemon(
      'c:\\synapse\\venv\\scripts\\python.exe',
      'python.exe -m hindsight_api.main --daemon',
      'C:\\Synapse\\venv\\Scripts'
    ),
    true
  )
})

test('excludes external venv holders that are not the hindsight daemon', () => {
  // a user terminal running the synapse CLI from the venv — must NOT be killed
  assert.equal(isSynapseOwnedVenvDaemon('C:\\Synapse\\venv\\Scripts\\synapse.exe', 'synapse chat -q "hi"', SCRIPTS), false)
  // an unrelated python script using the venv interpreter
  assert.equal(
    isSynapseOwnedVenvDaemon('C:\\Synapse\\venv\\Scripts\\python.exe', 'python C:\\tools\\import.py', SCRIPTS),
    false
  )
})

test('excludes exes outside the venv even when the cmdline mentions hindsight', () => {
  assert.equal(
    isSynapseOwnedVenvDaemon('C:\\Other\\pythonw.exe', 'pythonw -m hindsight_api.main --daemon', SCRIPTS),
    false
  )
})

test('prefix boundary: sibling dirs (ScriptsX) do not match', () => {
  assert.equal(hasWindowsPathPrefix('C:\\Synapse\\venv\\ScriptsX\\python.exe', SCRIPTS), false)
  assert.equal(hasWindowsPathPrefix('C:\\Synapse\\venv\\Scripts\\python.exe', SCRIPTS), true)
})

test('null/undefined fields never match', () => {
  assert.equal(isSynapseOwnedVenvDaemon(null, 'x', SCRIPTS), false)
  assert.equal(isSynapseOwnedVenvDaemon('C:\\Synapse\\venv\\Scripts\\pythonw.exe', null, SCRIPTS), false)
  assert.equal(isSynapseOwnedVenvDaemon(undefined, undefined, SCRIPTS), false)
})

// --- isExternalVenvHolder (#62311) ------------------------------------------

test('matches the autostart gateway shim (synapse.exe under venv Scripts)', () => {
  assert.equal(
    isExternalVenvHolder(
      'C:\\Synapse\\venv\\Scripts\\synapse.exe',
      '"C:\\Synapse\\venv\\Scripts\\synapse.exe" gateway run --external-supervisor',
      SCRIPTS
    ),
    true
  )
})

test('matches the dashboard scheduled task (python -m synapse_cli / -m synapse)', () => {
  assert.equal(
    isExternalVenvHolder(
      'C:\\Synapse\\venv\\Scripts\\python.exe',
      '"C:\\Synapse\\venv\\Scripts\\python.exe" -m synapse_cli.main dashboard',
      SCRIPTS
    ),
    true
  )
  assert.equal(
    isExternalVenvHolder('C:\\Synapse\\venv\\Scripts\\pythonw.exe', 'pythonw.exe -m synapse serve', SCRIPTS),
    true
  )
})

test('never matches an unrelated process that merely borrows the venv interpreter', () => {
  // a user's own script running on the venv python — NOT Synapse, must NOT be killed
  assert.equal(
    isExternalVenvHolder('C:\\Synapse\\venv\\Scripts\\python.exe', 'python C:\\tools\\import.py', SCRIPTS),
    false
  )
  // hindsight daemon is selected by isSynapseOwnedVenvDaemon, not here
  assert.equal(
    isExternalVenvHolder('C:\\Synapse\\venv\\Scripts\\pythonw.exe', 'pythonw -m hindsight_api.main --daemon', SCRIPTS),
    false
  )
})

test('never matches a process outside the venv, even with synapse in the cmdline', () => {
  // an editor / shell whose command line mentions the install root (#62445 regression guard)
  assert.equal(
    isExternalVenvHolder('C:\\Windows\\System32\\cmd.exe', 'cmd /c cd C:\\Synapse\\venv\\Scripts && dir', SCRIPTS),
    false
  )
  assert.equal(isExternalVenvHolder('C:\\Other\\synapse.exe', 'synapse gateway run', SCRIPTS), false)
})

test('sibling-dir and boundary safety for the external selector', () => {
  assert.equal(isExternalVenvHolder('C:\\Synapse\\venv\\ScriptsX\\synapse.exe', 'synapse gateway run', SCRIPTS), false)
  assert.equal(isExternalVenvHolder(null, 'synapse gateway run', SCRIPTS), false)
  assert.equal(isExternalVenvHolder('C:\\Synapse\\venv\\Scripts\\synapse.exe', null, SCRIPTS), false)
})
