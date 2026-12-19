import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { removeSupersededPayloadCopy } from './appimage-payload'
import {
  buildBundleMigrationCliArgs,
  isDurablePayloadForPlan,
  isEphemeralLinuxPayloadPath,
  shouldAttemptSecondaryBundleHandoff
} from './bundle-launch-handoff'
import {
  filterMacBundlePidsFromPsComm,
  refreshLinuxBundledGatewayService,
  repairLinuxBundledGatewayService,
  rewriteSystemdBundlePayloadPaths
} from './bundle-process-handoff'
import type { InstallStamp } from './install-stamp'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'synapse-handoff-'))
  tempDirs.push(dir)

  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

function makeStableStamp(overrides: Partial<InstallStamp> = {}): InstallStamp {
  return {
    schemaVersion: 1,
    distribution: 'desktop-app',
    payload: 'bundled',
    source: 'build',
    tag: 'v0.25.0',
    commit: 'abc1234567890',
    commitDate: 1700000000,
    branch: 'main',
    builtAt: '2026-12-09T00:00:00Z',
    dirty: false,
    baseVersion: '0.25.0',
    displayVersion: '0.25.0',
    distance: 0,
    updateMechanism: 'electron-updater',
    ...overrides
  }
}

describe('shouldAttemptSecondaryBundleHandoff', () => {
  it('triggers on macOS Stable DMG when version differs from /Applications (upgrade or downgrade), not on same version', () => {
    const base = {
      isPackaged: true,
      installStamp: makeStableStamp(),
      platform: 'darwin' as const,
      execPath: '/Volumes/Synapse Agent/Synapse Agent.app/Contents/MacOS/Synapse Agent',
      userDataDir: '/Users/u/Library/Application Support/Synapse Agent',
      appVersion: '0.25.0',
      env: {},
      argv: ['Synapse Agent'],
      access: () => {
        throw Object.assign(new Error('read-only file system'), { code: 'EROFS' })
      },
      exists: (target: string) => target === '/Applications/Synapse Agent.app'
    }

    // Newer DMG (0.25.0 > 0.24.0) -> handoff!
    expect(
      shouldAttemptSecondaryBundleHandoff({
        ...base,
        readBundleVersion: target => (target.startsWith('/Volumes/') ? '0.25.0' : '0.24.0')
      })
    ).toBe(true)

    // Older DMG (0.22.0 < 0.24.0) -> handoff to show downgrade warning!
    expect(
      shouldAttemptSecondaryBundleHandoff({
        ...base,
        readBundleVersion: target => (target.startsWith('/Volumes/') ? '0.22.0' : '0.24.0')
      })
    ).toBe(true)

    // Same version (0.25.0 === 0.25.0) -> normal single-instance focus!
    expect(
      shouldAttemptSecondaryBundleHandoff({
        ...base,
        readBundleVersion: () => '0.25.0'
      })
    ).toBe(false)

    // Canary -> never triggers!
    expect(
      shouldAttemptSecondaryBundleHandoff({
        ...base,
        installStamp: makeStableStamp({ tag: 'v0.25.0-canary.20261209T120000Z' }),
        readBundleVersion: target => (target.startsWith('/Volumes/') ? '0.25.0' : '0.24.0')
      })
    ).toBe(false)
  })

  it('triggers on Linux Stable AppImage only when launched from a different AppImage than the lock owner', () => {
    const base = {
      isPackaged: true,
      installStamp: makeStableStamp(),
      platform: 'linux' as const,
      execPath: '/tmp/.mount_SynapseNew/synapse-desktop',
      userDataDir: '/home/u/.config/synapse-desktop',
      appVersion: '0.25.0',
      env: { APPDIR: '/tmp/.mount_SynapseNew', APPIMAGE: '/home/u/Downloads/Synapse-0.25.0.AppImage' },
      argv: ['synapse-desktop'],
      readLockPid: () => 4242
    }

    expect(
      shouldAttemptSecondaryBundleHandoff({
        ...base,
        readProcessAppImage: () => '/home/u/Apps/Synapse.AppImage'
      })
    ).toBe(true)

    expect(
      shouldAttemptSecondaryBundleHandoff({
        ...base,
        readProcessAppImage: () => '/home/u/Downloads/Synapse-0.25.0.AppImage'
      })
    ).toBe(false)
  })
})

describe('refreshLinuxBundledGatewayService', () => {
  it('updates ExecStart paths pointing to an older unpacked AppImage bundle without touching unrelated services', async () => {
    const homeDir = makeTempDir()
    const unitDir = path.join(homeDir, '.config', 'systemd', 'user')
    fs.mkdirSync(unitDir, { recursive: true })

    const gatewayUnit = path.join(unitDir, 'synapse-gateway.service')
    const otherUnit = path.join(unitDir, 'other-app.service')
    const oldRoot = path.join(homeDir, '.local', 'share', 'synapse', 'bundles', '0.24.0-old', 'agent-payload')
    const newRoot = path.join(homeDir, '.local', 'share', 'synapse', 'bundles', '0.25.0-new', 'agent-payload')

    fs.writeFileSync(
      gatewayUnit,
      `[Service]\nExecStart=${oldRoot}/bin/synapse gateway run\nEnvironment=SYNAPSE_RUNTIME_DIR=${oldRoot}/tools\n`,
      'utf8'
    )
    fs.writeFileSync(otherUnit, `[Service]\nExecStart=${oldRoot}/bin/something\n`, 'utf8')

    const logs: string[] = []
    await refreshLinuxBundledGatewayService(newRoot, {
      homeDir,
      env: {},
      previousPayloadDir: oldRoot,
      reloadDaemon: async () => undefined,
      log: line => logs.push(line)
    })

    const updated = fs.readFileSync(gatewayUnit, 'utf8')
    expect(updated).toContain(`ExecStart=${newRoot}/bin/synapse gateway run`)
    expect(updated).toContain(`SYNAPSE_RUNTIME_DIR=${newRoot}/tools`)
    expect(fs.readFileSync(otherUnit, 'utf8')).toContain(oldRoot)
    expect(logs.some(line => line.includes('updated systemd unit synapse-gateway.service'))).toBe(true)
  })

  it('never rewrites a Canary gateway unit when upgrading Stable', async () => {
    const homeDir = makeTempDir()
    const unitDir = path.join(homeDir, '.config', 'systemd', 'user')
    fs.mkdirSync(unitDir, { recursive: true })

    const oldStable = path.join(homeDir, '.local', 'share', 'synapse', 'bundles', '0.24.0-stable', 'agent-payload')
    const canaryRoot = path.join(homeDir, '.local', 'share', 'synapse', 'bundles', '0.25.0-canary', 'agent-payload')
    const newStable = path.join(homeDir, '.local', 'share', 'synapse', 'bundles', '0.25.0-stable', 'agent-payload')

    const canaryUnit = path.join(unitDir, 'synapse-gateway-canary.service')
    fs.writeFileSync(canaryUnit, `[Service]\nExecStart=${canaryRoot}/bin/synapse gateway run\n`, 'utf8')

    await refreshLinuxBundledGatewayService(newStable, {
      homeDir,
      env: {},
      previousPayloadDir: oldStable,
      log: () => undefined
    })

    expect(fs.readFileSync(canaryUnit, 'utf8')).toContain(canaryRoot)
    expect(fs.readFileSync(canaryUnit, 'utf8')).not.toContain(newStable)
  })

  it('rewrites systemd bundle payload paths containing spaces without truncating the path prefix', () => {
    const oldRoot = '/mnt/User Data/synapse/bundles/0.24.0-old/agent-payload'
    const newRoot = '/mnt/User Data/synapse/bundles/0.25.0-new/agent-payload'
    const unit = [
      '[Service]',
      `ExecStart="${oldRoot}/bin/synapse" gateway run`,
      `WorkingDirectory=${oldRoot}`,
      `Environment="SYNAPSE_RUNTIME_DIR=${oldRoot}/tools"`,
      'Environment=OTHER_VAR=keep-me'
    ].join('\n')

    const rewritten = rewriteSystemdBundlePayloadPaths(unit, newRoot, oldRoot)
    expect(rewritten).toBe(
      [
        '[Service]',
        `ExecStart="${newRoot}/bin/synapse" gateway run`,
        `WorkingDirectory=${newRoot}`,
        `Environment="SYNAPSE_RUNTIME_DIR=${newRoot}/tools"`,
        'Environment=OTHER_VAR=keep-me'
      ].join('\n')
    )
    expect(rewritten).not.toContain('0.24.0-old')
    expect(rewritten).not.toContain('/mnt/User /mnt/User')
  })
})

describe('filterMacBundlePidsFromPsComm', () => {
  it('matches only processes executing inside the target .app bundle and ignores argv mentions', () => {
    const psOutput = [
      '  101 /Applications/Synapse Agent.app/Contents/MacOS/Synapse Agent',
      '  102 /Applications/Synapse Agent.app/Contents/Frameworks/Synapse Agent Helper.app/Contents/MacOS/Synapse Agent Helper',
      '  202 /usr/bin/vim',
      '  303 /bin/zsh',
      '  404 /Applications/Synapse Agent.app/Contents/MacOS/Synapse Agent'
    ].join('\n')

    expect(filterMacBundlePidsFromPsComm(psOutput, '/Applications/Synapse Agent.app', 404)).toEqual([101, 102])
  })

  it('ignores detached runtimes executing from the bundle payload, such as the gateway Python', () => {
    const psOutput = [
      '  101 /Applications/Synapse Agent.app/Contents/MacOS/Synapse Agent',
      '  102 /Applications/Synapse Agent.app/Contents/Frameworks/Synapse Agent Helper (Renderer).app/Contents/MacOS/Synapse Agent Helper (Renderer)',
      '  103 /Applications/Synapse Agent.app/Contents/Frameworks/Electron Framework.framework/Versions/A/Helpers/chrome_crashpad_handler',
      ' 1357 /Applications/Synapse Agent.app/Contents/Resources/agent-payload/tools/python-3.14.9+20261021-darwin-arm64/bin/python3',
      ' 1358 /Applications/Synapse Agent.app/Contents/Resources/agent-payload/tools/uv-0.13.5-darwin-arm64/uv',
      ' 7125 /Volumes/Synapse Agent Installer/Synapse Agent.app/Contents/MacOS/Synapse Agent',
      ' 7200 /Applications/Synapse Agent.app.old/Contents/MacOS/Synapse Agent'
    ].join('\n')

    expect(filterMacBundlePidsFromPsComm(psOutput, '/Applications/Synapse Agent.app', 7125)).toEqual([101, 102, 103])
  })
})

describe('isDurablePayloadForPlan and buildBundleMigrationCliArgs', () => {
  it('rejects a FUSE-mount fallback path when an AppImage payload copy plan applies', () => {
    const plan = {
      appimage: '/home/u/Apps/Synapse.AppImage',
      source: '/tmp/.mount_Synapse/resources/agent-payload',
      root: '/home/u/.local/share/synapse/bundles',
      key: '0.25.0-abc'
    }

    expect(isDurablePayloadForPlan('/tmp/.mount_Synapse/resources/agent-payload', plan, 'linux')).toBe(false)
    expect(
      isDurablePayloadForPlan('/home/u/.local/share/synapse/bundles/0.25.0-abc/agent-payload', plan, 'linux')
    ).toBe(true)
    expect(isDurablePayloadForPlan('/Applications/Synapse.app/Contents/Resources/agent-payload', null, 'darwin')).toBe(
      true
    )

    // --appimage-extract-and-run runs from ephemeral appimage_extracted_* with plan=null -> MUST be rejected!
    expect(isEphemeralLinuxPayloadPath('/tmp/appimage_extracted_abcdef/resources/agent-payload', '/tmp')).toBe(true)
    expect(isDurablePayloadForPlan('/tmp/appimage_extracted_abcdef/resources/agent-payload', null, 'linux', '/tmp')).toBe(
      false
    )
    expect(isDurablePayloadForPlan('/opt/synapse/resources/agent-payload', null, 'linux', '/tmp')).toBe(true)
  })

  it('removeSupersededPayloadCopy removes only the superseded build and respects serviceUnitDirs', async () => {
    const homeDir = makeTempDir()
    const bundlesRoot = path.join(homeDir, 'bundles')
    const oldStableDir = path.join(bundlesRoot, '0.24.0-stable')
    const canaryDir = path.join(bundlesRoot, '0.25.0-canary')
    const newStableDir = path.join(bundlesRoot, '0.25.0-stable')
    fs.mkdirSync(path.join(oldStableDir, 'agent-payload'), { recursive: true })
    fs.mkdirSync(path.join(canaryDir, 'agent-payload'), { recursive: true })
    fs.mkdirSync(path.join(newStableDir, 'agent-payload'), { recursive: true })

    const sysUnitDir = path.join(homeDir, 'system-units')
    fs.mkdirSync(sysUnitDir, { recursive: true })
    const unitFile = path.join(sysUnitDir, 'synapse-gateway.service')
    fs.writeFileSync(unitFile, `[Service]\nExecStart=${oldStableDir}/agent-payload/bin/synapse\n`, 'utf8')

    const plan = {
      appimage: '/home/u/Apps/Synapse.AppImage',
      source: '/tmp/.mount_Synapse/resources/agent-payload',
      root: bundlesRoot,
      key: '0.25.0-stable'
    }

    // Stopped system-level gateway unit referencing oldStableDir MUST protect it from removal!
    const keptBecauseUnit = await removeSupersededPayloadCopy(
      {
        plan,
        binDir: path.join(homeDir, '.local', 'bin'),
        serviceUnitDirs: [sysUnitDir],
        livePaths: async () => [],
        log: () => undefined
      },
      '0.24.0-stable'
    )
    expect(keptBecauseUnit).toBe(false)
    expect(fs.existsSync(oldStableDir)).toBe(true)
    expect(fs.existsSync(canaryDir)).toBe(true)

    // Once no unit references oldStableDir, ONLY oldStableDir is removed; Canary stays untouched!
    fs.unlinkSync(unitFile)
    const removedOld = await removeSupersededPayloadCopy(
      {
        plan,
        binDir: path.join(homeDir, '.local', 'bin'),
        serviceUnitDirs: [sysUnitDir],
        livePaths: async () => [],
        log: () => undefined
      },
      '0.24.0-stable'
    )
    expect(removedOld).toBe(true)
    expect(fs.existsSync(oldStableDir)).toBe(false)
    expect(fs.existsSync(canaryDir)).toBe(true)
    expect(fs.existsSync(newStableDir)).toBe(true)
  })

  it('inspects without passing migration flags', () => {
    expect(
      buildBundleMigrationCliArgs('inspect', {
        runningAppPath: '/Apps/Synapse.AppImage',
        bundleVersion: '0.25.0',
        bundleCommit: 'deadbeef',
        bundleCommitDate: 1700000000
      })
    ).toEqual([
      'inspect',
      '--json',
      '--running-app-path',
      '/Apps/Synapse.AppImage',
      '--bundle-version',
      '0.25.0',
      '--bundle-commit',
      'deadbeef',
      '--bundle-commit-date',
      '1700000000'
    ])
  })

  it('keeps the source folder both on the first switch and after confirming a force-stop', () => {
    const sourceRoot = '/home/u/.synapse/synapse-agent'
    const args = buildBundleMigrationCliArgs('migrate', { sourceRoot, forceStop: false })
    const keep = ['migrate', '--yes', '--json', '--source-root', sourceRoot, '--keep-checkout']
    expect(args).toEqual([...keep, '--require-compatible'])
    expect(buildBundleMigrationCliArgs('migrate', { sourceRoot, allowDowngrade: true })).toEqual([
      ...keep,
      '--confirmed-downgrade'
    ])
    expect(buildBundleMigrationCliArgs('migrate', { sourceRoot, forceStop: true })).toEqual([...args, '--force-stop'])
  })

  it('builds a limited launcher repair invocation without a source root or force-stop', () => {
    expect(
      buildBundleMigrationCliArgs('migrate', {
        sourceRoot: '/home/u/.synapse/synapse-agent',
        runningAppPath: 'C:\\Program Files\\Synapse\\Synapse.exe',
        forceStop: true,
        repairDanglingShims: true
      })
    ).toEqual([
      'migrate',
      '--yes',
      '--json',
      '--running-app-path',
      'C:\\Program Files\\Synapse\\Synapse.exe',
      '--keep-checkout',
      '--repair-dangling-shims'
    ])
    expect(buildBundleMigrationCliArgs('inspect', { repairDanglingShims: true })).toEqual(['inspect', '--json'])
  })
})


// Shape `synapse gateway install` writes on a Linux bundled payload: the private launcher it publishes
// inside that payload's checkout (`<payload>/synapse-agent/.synapse/bin/synapse`), never shipped in an AppImage.
function privateLauncherUnit(root: string, args = '"gateway" "run"'): string {
  const exe = `${root}/synapse-agent/.synapse/bin/synapse`

  return [
    '[Service]',
    'Type=simple',
    `ExecStart="${exe}" ${args}`,
    'WorkingDirectory=/home/u/.synapse',
    'Environment="SYNAPSE_HOME=/home/u/.synapse"',
    'ExecReload=/bin/kill -USR1 $MAINPID',
    `ExecStop=-"${exe}" "--run-module" "gateway.systemd_stop_mark"`,
    `ExecStopPost=-"${exe}" "--run-module" "gateway.cgroup_cleanup"`,
    'TimeoutStopSec=70',
    ''
  ].join('\n')
}

function shippedLauncher(root: string, { runModule = true }: { runModule?: boolean } = {}): string {
  const launcher = path.join(root, 'bin', 'synapse')
  fs.mkdirSync(path.dirname(launcher), { recursive: true })
  // Mirrors scripts/build/launchers.py posix_launcher's --run-module switch.
  const body = runModule
    ? '#!/usr/bin/env bash\nset -eu\nif [ "${1-}" = --run-module ]; then\n    module=$2\nfi\nexec python -P -c x "$@"\n'
    : '#!/usr/bin/env bash\nset -eu\nexec python -P -c x "$@"\n'
  fs.writeFileSync(launcher, body, { mode: 0o755 })

  return launcher
}

function stableStampAt(root: string): void {
  fs.mkdirSync(root, { recursive: true })
  fs.writeFileSync(path.join(path.dirname(root), 'install-stamp.json'), JSON.stringify(makeStableStamp()))
}

describe('refreshLinuxBundledGatewayService private launcher (install-time generated)', () => {
  function setup(bundlesBase = path.join('.local', 'share', 'synapse', 'bundles')) {
    const homeDir = makeTempDir()
    const unitDir = path.join(homeDir, '.config', 'systemd', 'user')
    fs.mkdirSync(unitDir, { recursive: true })
    const bundles = path.join(homeDir, bundlesBase)
    const oldRoot = path.join(bundles, '1.0.2-750c82d8c6ea-2026-12-11T051331.937Z', 'agent-payload')
    const newRoot = path.join(bundles, '1.0.3-8d492ce4c800-2026-12-12T000929.836Z', 'agent-payload')
    stableStampAt(oldRoot)
    stableStampAt(newRoot)
    // The old payload still holds the private launcher its `gateway install` generated.
    fs.mkdirSync(path.join(oldRoot, 'synapse-agent', '.synapse', 'bin'), { recursive: true })
    fs.writeFileSync(path.join(oldRoot, 'synapse-agent', '.synapse', 'bin', 'synapse'), '#!/bin/sh\n', { mode: 0o755 })

    return { homeDir, unitDir, oldRoot, newRoot, unit: path.join(unitDir, 'synapse-gateway.service') }
  }

  it('points every Exec line at the shipped bin/synapse when the new payload has no private launcher', async () => {
    const { homeDir, oldRoot, newRoot, unit } = setup()
    shippedLauncher(newRoot)
    fs.writeFileSync(unit, privateLauncherUnit(oldRoot), 'utf8')
    let reloads = 0

    const ok = await refreshLinuxBundledGatewayService(newRoot, {
      homeDir,
      env: {},
      previousPayloadDir: oldRoot,
      reloadDaemon: async () => {
        reloads += 1
      },
      log: () => undefined
    })

    expect(ok).toBe(true)
    expect(reloads).toBe(1)
    expect(fs.readFileSync(unit, 'utf8')).toBe(privateLauncherUnit(newRoot).replaceAll(`${newRoot}/synapse-agent/.synapse/bin/synapse`, `${newRoot}/bin/synapse`))
  })

  it('keeps profile arguments and handles XDG_CONFIG_HOME and bundle paths with spaces', async () => {
    const { homeDir, oldRoot, newRoot } = setup(path.join('My Data', 'synapse', 'bundles'))
    const xdg = path.join(homeDir, 'xdg config')
    const unitDir = path.join(xdg, 'systemd', 'user')
    fs.mkdirSync(unitDir, { recursive: true })
    const unit = path.join(unitDir, 'synapse-gateway-work.service')
    shippedLauncher(newRoot)
    fs.writeFileSync(unit, privateLauncherUnit(oldRoot, '"--profile" "work" "gateway" "run"'), 'utf8')

    const ok = await refreshLinuxBundledGatewayService(newRoot, {
      homeDir,
      env: { XDG_CONFIG_HOME: xdg },
      previousPayloadDir: oldRoot,
      reloadDaemon: async () => undefined,
      log: () => undefined
    })

    const text = fs.readFileSync(unit, 'utf8')
    expect(ok).toBe(true)
    expect(text).toContain(`ExecStart="${newRoot}/bin/synapse" "--profile" "work" "gateway" "run"`)
    expect(text).toContain(`ExecStop=-"${newRoot}/bin/synapse" "--run-module" "gateway.systemd_stop_mark"`)
    expect(text).toContain(`ExecStopPost=-"${newRoot}/bin/synapse" "--run-module" "gateway.cgroup_cleanup"`)
    expect(text).not.toContain('.synapse/bin/synapse')
    expect(text).not.toContain('1.0.2-')
  })

  it('keeps a private launcher the new payload really has', async () => {
    const { homeDir, oldRoot, newRoot, unit } = setup()
    shippedLauncher(newRoot)
    fs.mkdirSync(path.join(newRoot, 'synapse-agent', '.synapse', 'bin'), { recursive: true })
    fs.writeFileSync(path.join(newRoot, 'synapse-agent', '.synapse', 'bin', 'synapse'), '#!/bin/sh\n', { mode: 0o755 })
    fs.writeFileSync(unit, privateLauncherUnit(oldRoot), 'utf8')

    const ok = await refreshLinuxBundledGatewayService(newRoot, {
      homeDir,
      env: {},
      previousPayloadDir: oldRoot,
      reloadDaemon: async () => undefined,
      log: () => undefined
    })

    expect(ok).toBe(true)
    expect(fs.readFileSync(unit, 'utf8')).toBe(privateLauncherUnit(newRoot))
  })

  it('reports failure and leaves the working unit alone when the new payload ships no bin/synapse', async () => {
    const { homeDir, oldRoot, newRoot, unit } = setup()
    fs.writeFileSync(unit, privateLauncherUnit(oldRoot), 'utf8')
    let reloads = 0

    const ok = await refreshLinuxBundledGatewayService(newRoot, {
      homeDir,
      env: {},
      previousPayloadDir: oldRoot,
      reloadDaemon: async () => {
        reloads += 1
      },
      log: () => undefined
    })

    expect(ok).toBe(false)
    expect(reloads).toBe(0)
    expect(fs.readFileSync(unit, 'utf8')).toBe(privateLauncherUnit(oldRoot))
  })

  it('accepts the generated POSIX launcher with bare or quoted --run-module', async () => {
    const generated = execFileSync(process.env.SYNAPSE_TEST_PYTHON || 'python3', [
      '-B', '-c',
      "from launchers import posix_launcher; print(posix_launcher('synapse', 'synapse_cli.main:main', python='python', repo='repo', site='site', target='linux'))"
    ], { cwd: path.resolve(__dirname, '../../../scripts/build'), encoding: 'utf8' })

    for (const token of ['--run-module', '"--run-module"', "'--run-module'"]) {
      const { homeDir, oldRoot, newRoot, unit } = setup()
      fs.writeFileSync(shippedLauncher(newRoot), generated.replace('--run-module', token))
      fs.writeFileSync(unit, privateLauncherUnit(oldRoot))
      const ok = await refreshLinuxBundledGatewayService(newRoot, {
        homeDir,
        env: {},
        previousPayloadDir: oldRoot,
        reloadDaemon: async () => undefined,
        log: () => undefined
      })

      expect(ok, token).toBe(true)
    }
  })

  it('reports failure when the shipped launcher cannot run the unit --run-module stop hooks', async () => {
    const { homeDir, oldRoot, newRoot, unit } = setup()
    shippedLauncher(newRoot, { runModule: false })
    fs.writeFileSync(unit, privateLauncherUnit(oldRoot), 'utf8')

    const ok = await refreshLinuxBundledGatewayService(newRoot, {
      homeDir,
      env: {},
      previousPayloadDir: oldRoot,
      reloadDaemon: async () => undefined,
      log: () => undefined
    })

    expect(ok).toBe(false)
    expect(fs.readFileSync(unit, 'utf8')).toBe(privateLauncherUnit(oldRoot))
  })

  it('retries daemon-reload once and reports failure when it never succeeds', async () => {
    const { homeDir, oldRoot, newRoot, unit } = setup()
    shippedLauncher(newRoot)
    fs.writeFileSync(unit, privateLauncherUnit(oldRoot), 'utf8')
    let calls = 0

    const ok = await refreshLinuxBundledGatewayService(newRoot, {
      homeDir,
      env: {},
      previousPayloadDir: oldRoot,
      reloadDaemon: async () => {
        calls += 1
        throw new Error('Failed to connect to bus')
      },
      log: () => undefined
    })

    expect(calls).toBe(2)
    expect(ok).toBe(false)
  })
})

describe('repairLinuxBundledGatewayService (already-broken upgraded install)', () => {
  it('repairs a unit an earlier upgrade broke without moving another Stable payload', async () => {
    const homeDir = makeTempDir()
    const unitDir = path.join(homeDir, '.config', 'systemd', 'user')
    fs.mkdirSync(unitDir, { recursive: true })
    const newRoot = path.join(homeDir, '.local', 'share', 'synapse', 'bundles', '1.0.3-new', 'agent-payload')
    const otherRoot = path.join(homeDir, '.local', 'share', 'synapse', 'bundles', '1.0.2-old', 'agent-payload')
    stableStampAt(newRoot)
    stableStampAt(otherRoot)
    shippedLauncher(newRoot)
    const unit = path.join(unitDir, 'synapse-gateway.service')
    const unrelated = path.join(unitDir, 'synapse-gateway-other.service')
    fs.writeFileSync(unit, privateLauncherUnit(newRoot), 'utf8')
    fs.writeFileSync(unrelated, privateLauncherUnit(otherRoot), 'utf8')
    let reloads = 0

    const ok = await repairLinuxBundledGatewayService(newRoot, {
      homeDir,
      env: {},
      reloadDaemon: async () => {
        reloads += 1
      },
      log: () => undefined
    })

    expect(ok).toBe(true)
    expect(reloads).toBe(1)
    expect(fs.readFileSync(unit, 'utf8')).toBe(privateLauncherUnit(newRoot).replaceAll(`${newRoot}/synapse-agent/.synapse/bin/synapse`, `${newRoot}/bin/synapse`))
    // Repair never moves another payload's unit (no broad path migration on a normal launch).
    expect(fs.readFileSync(unrelated, 'utf8')).toBe(privateLauncherUnit(otherRoot))
  })

  it('does nothing for a healthy unit', async () => {
    const homeDir = makeTempDir()
    const unitDir = path.join(homeDir, '.config', 'systemd', 'user')
    fs.mkdirSync(unitDir, { recursive: true })
    const root = path.join(homeDir, '.local', 'share', 'synapse', 'bundles', '1.0.3-new', 'agent-payload')
    stableStampAt(root)
    shippedLauncher(root)
    const unit = path.join(unitDir, 'synapse-gateway.service')
    const healthy = `[Service]\nExecStart="${root}/bin/synapse" "gateway" "run"\n`
    fs.writeFileSync(unit, healthy, 'utf8')
    let reloads = 0

    const ok = await repairLinuxBundledGatewayService(root, {
      homeDir,
      env: {},
      reloadDaemon: async () => {
        reloads += 1
      },
      log: () => undefined
    })

    expect(ok).toBe(true)
    expect(reloads).toBe(0)
    expect(fs.readFileSync(unit, 'utf8')).toBe(healthy)
  })
})

describe('refreshLinuxBundledGatewayService failed daemon-reload stays retryable', () => {
  function setup() {
    const homeDir = makeTempDir()
    const unitDir = path.join(homeDir, '.config', 'systemd', 'user')
    fs.mkdirSync(unitDir, { recursive: true })
    const bundles = path.join(homeDir, '.local', 'share', 'synapse', 'bundles')
    const oldRoot = path.join(bundles, '1.0.2-old', 'agent-payload')
    const newRoot = path.join(bundles, '1.0.3-new', 'agent-payload')
    stableStampAt(oldRoot)
    stableStampAt(newRoot)
    shippedLauncher(newRoot)
    const units = ['synapse-gateway.service', 'synapse-gateway-work.service'].map(name => path.join(unitDir, name))
    const before = [privateLauncherUnit(oldRoot), privateLauncherUnit(oldRoot, '"--profile" "work" "gateway" "run"')]
    units.forEach((unit, i) => fs.writeFileSync(unit, before[i], 'utf8'))
    const fixed = (text: string) =>
      text.replaceAll(oldRoot, newRoot).replaceAll(`${newRoot}/synapse-agent/.synapse/bin/synapse`, `${newRoot}/bin/synapse`)

    return { homeDir, unitDir, oldRoot, newRoot, units, before, fixed }
  }

  afterEach(() => vi.restoreAllMocks())

  it('restores every rewritten unit on failure, then the next launch rewrites and reloads', async () => {
    const { homeDir, oldRoot, newRoot, units, before, fixed } = setup()
    let fail = true
    let reloads = 0
    // What systemd holds: only updated by a successful daemon-reload.
    let loaded = units.map(unit => fs.readFileSync(unit, 'utf8'))

    const run = () =>
      refreshLinuxBundledGatewayService(newRoot, {
        homeDir,
        env: {},
        previousPayloadDir: oldRoot,
        reloadDaemon: async () => {
          reloads += 1

          if (fail) {
            throw new Error('Failed to connect to bus')
          }

          loaded = units.map(unit => fs.readFileSync(unit, 'utf8'))
        },
        log: () => undefined
      })

    expect(await run()).toBe(false)
    expect(reloads).toBe(2)
    expect(units.map(unit => fs.readFileSync(unit, 'utf8'))).toEqual(before)
    expect(units.map(unit => fs.readFileSync(unit, 'utf8'))).toEqual(loaded)

    fail = false
    reloads = 0
    expect(await run()).toBe(true)
    expect(reloads).toBe(1)
    expect(units.map(unit => fs.readFileSync(unit, 'utf8'))).toEqual(before.map(fixed))
    expect(units.map(unit => fs.readFileSync(unit, 'utf8'))).toEqual(loaded)
  })

  it('keeps an active-build repair retryable after a failed reload', async () => {
    const { homeDir, newRoot, units } = setup()
    const broken = privateLauncherUnit(newRoot)
    fs.writeFileSync(units[0], broken, 'utf8')
    fs.rmSync(units[1])
    let fail = true
    let reloads = 0

    const run = () =>
      repairLinuxBundledGatewayService(newRoot, {
        homeDir,
        env: {},
        reloadDaemon: async () => {
          reloads += 1

          if (fail) {
            throw new Error('Failed to connect to bus')
          }
        },
        log: () => undefined
      })

    expect(await run()).toBe(false)
    expect(fs.readFileSync(units[0], 'utf8')).toBe(broken)
    fail = false
    reloads = 0
    expect(await run()).toBe(true)
    expect(reloads).toBe(1)
    expect(fs.readFileSync(units[0], 'utf8')).toBe(
      broken.replaceAll(`${newRoot}/synapse-agent/.synapse/bin/synapse`, `${newRoot}/bin/synapse`)
    )
  })

  it.each(['replacement', 'trailing directive deletion'])(
    'preserves a %s during failed reload while restoring the untouched unit',
    async edit => {
      const { homeDir, oldRoot, newRoot, units, before, fixed } = setup()
      const userEdit = edit === 'replacement'
        ? '[Service]\nExecStart=/usr/local/bin/synapse gateway run\n'
        : fixed(before[1]).replace('TimeoutStopSec=70\n', '')

      const ok = await refreshLinuxBundledGatewayService(newRoot, {
        homeDir,
        env: {},
        previousPayloadDir: oldRoot,
        reloadDaemon: async () => {
          fs.writeFileSync(units[1], userEdit, 'utf8')
          throw new Error('Failed to connect to bus')
        },
        log: () => undefined
      })

      expect(ok).toBe(false)
      expect(fs.readFileSync(units[0], 'utf8')).toBe(before[0])
      expect(fs.readFileSync(units[1], 'utf8')).toBe(userEdit)
    }
  )

  function failMidWrite(unit: string, text: string) {
    const realWriteFile = fs.promises.writeFile.bind(fs.promises)
    const observed: string[] = []
    vi.spyOn(fs.promises, 'writeFile').mockImplementation((async (file, data, options) => {
      if (data === text) {
        await realWriteFile(file, text.slice(0, 40), options)
        observed.push(fs.readFileSync(unit, 'utf8'))
        throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' })
      }

      return realWriteFile(file, data, options)
    }) as typeof fs.promises.writeFile)

    return observed
  }

  it('keeps the complete rewrite when rollback hits ENOSPC', async () => {
    const { homeDir, unitDir, oldRoot, newRoot, units, before, fixed } = setup()
    const observed = failMidWrite(units[1], before[1])
    const log = vi.fn()
    const ok = await refreshLinuxBundledGatewayService(newRoot, {
      homeDir,
      env: {},
      previousPayloadDir: oldRoot,
      reloadDaemon: async () => {
        throw new Error('bus unavailable')
      },
      log
    })

    expect(ok).toBe(false)
    expect(fs.readFileSync(units[0], 'utf8')).toBe(before[0])
    expect(fs.readFileSync(units[1], 'utf8')).toBe(fixed(before[1]))
    expect(observed).toEqual([fixed(before[1])])
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/could not restore systemd unit synapse-gateway-work.service: .*ENOSPC/))
    expect(fs.readdirSync(unitDir).sort()).toEqual(units.map(unit => path.basename(unit)).sort())
  })

  it('keeps the original unit intact during ENOSPC and retries the rewrite next launch', async () => {
    const { homeDir, unitDir, oldRoot, newRoot, units, before, fixed } = setup()
    const observed = failMidWrite(units[1], fixed(before[1]))
    let reloads = 0
    const run = () =>
      refreshLinuxBundledGatewayService(newRoot, {
        homeDir,
        env: {},
        previousPayloadDir: oldRoot,
        reloadDaemon: async () => {
          reloads += 1
        },
        log: () => undefined
      })

    expect(await run()).toBe(false)
    expect(reloads).toBe(1)
    expect(fs.readFileSync(units[0], 'utf8')).toBe(fixed(before[0]))
    expect(observed).toEqual([before[1]])
    expect(fs.readFileSync(units[1], 'utf8')).toBe(before[1])
    expect(fs.readdirSync(unitDir).sort()).toEqual(units.map(unit => path.basename(unit)).sort())

    vi.restoreAllMocks()
    reloads = 0
    expect(await run()).toBe(true)
    expect(reloads).toBe(1)
    expect(fs.readFileSync(units[1], 'utf8')).toBe(fixed(before[1]))
  })
})

describe('private launcher retarget touches only the executable field', () => {
  function setup() {
    const homeDir = makeTempDir()
    const unitDir = path.join(homeDir, '.config', 'systemd', 'user')
    fs.mkdirSync(unitDir, { recursive: true })
    const root = path.join(homeDir, 'My Data', 'synapse', 'bundles', '1.0.3-new', 'agent-payload')
    stableStampAt(root)
    shippedLauncher(root)

    return { homeDir, unitDir, root, priv: `${root}/synapse-agent/.synapse/bin/synapse`, pub: `${root}/bin/synapse` }
  }

  async function repair(homeDir: string, root: string) {
    let reloads = 0
    const ok = await repairLinuxBundledGatewayService(root, {
      homeDir,
      env: {},
      reloadDaemon: async () => {
        reloads += 1
      },
      log: () => undefined
    })

    return { ok, reloads }
  }

  it('never rewrites the private path as an argument of another executable, and skips the reload', async () => {
    const { homeDir, unitDir, root, priv } = setup()
    const unit = path.join(unitDir, 'synapse-gateway.service')
    const text = [
      '[Service]',
      'ExecStart=/usr/local/bin/synapse gateway run',
      `ExecStartPre=/usr/bin/test ! -e "${priv}"`,
      `ExecStartPost=-/usr/bin/echo ${priv} "${priv}"`,
      ''
    ].join('\n')
    fs.writeFileSync(unit, text, 'utf8')

    expect(await repair(homeDir, root)).toEqual({ ok: true, reloads: 0 })
    expect(fs.readFileSync(unit, 'utf8')).toBe(text)
  })

  it('retargets only the executable and keeps the same private path repeated as an argument', async () => {
    const { homeDir, unitDir, root, priv, pub } = setup()
    const unit = path.join(unitDir, 'synapse-gateway-work.service')
    const other = path.join(unitDir, 'unrelated.service')
    const otherText = `[Service]\nExecStart="${priv}" "gateway" "run"\n`
    fs.writeFileSync(other, otherText, 'utf8')
    const line = (exe: string) =>
      [
        '[Service]',
        `ExecStart="${exe}" "--profile" "work" "gateway" "run" "${priv}"`,
        `ExecStop=-"${exe}" "--run-module" "gateway.systemd_stop_mark"`,
        `ExecStopPost=-${exe} --run-module gateway.cgroup_cleanup ${priv}`,
        ''
      ].join('\n')
    fs.writeFileSync(unit, line(priv), 'utf8')

    expect(await repair(homeDir, root)).toEqual({ ok: true, reloads: 1 })
    expect(fs.readFileSync(unit, 'utf8')).toBe(line(pub))
    expect(fs.readFileSync(other, 'utf8')).toBe(otherText)
  })
})
