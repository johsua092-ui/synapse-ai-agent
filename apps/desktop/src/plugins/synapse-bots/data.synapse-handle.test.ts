/**
 * @synapse belongs to the default bot only while its source has no real
 * (pre-reservation) `synapse` profile. With one, the roster shows exactly one
 * @synapse — the real profile — and the default answers to @default, so a
 * typed @synapse reaches the same profile the backend's message_agent does.
 */

import { describe, expect, it, vi } from 'vitest'

import { botHandle, botMentionTag, claimDefaultHandles, mergeMultiSourceRoster, resolveRosterMentions } from './data'
import { previewKind } from './row-helpers'
import type { RosterRow } from './types'

vi.mock('@synapse/plugin-sdk', async () => {
  const { atom } = await import('nanostores')

  return { atom, host: {}, queryClient: undefined, useQuery: vi.fn(), useValue: vi.fn() }
})

vi.mock('./shared', () => ({ getPluginCtx: () => null, ID: 'synapse-bots' }))

function roster(names: string[]): RosterRow[] {
  const local = { profiles: names.map(name => ({ name })) }

  // What Electron's buildAgentRoster reports for a single local source: bare-name handles.
  const union = {
    agents: names.map(profile => ({
      connectionId: 'local',
      connectionKind: 'local' as const,
      connectionLabel: 'This device',
      handle: profile,
      profile,
      targetProfile: profile
    })),
    primaryConnectionId: 'local'
  }

  return mergeMultiSourceRoster(local, union, 'local').profiles as RosterRow[]
}

describe('the @synapse handle', () => {
  it.each([
    [['default', 'researcher'], 'default'],
    [['default', 'synapse', 'researcher'], 'synapse']
  ])('roster %j shows one @synapse and a typed @synapse reaches %s', (names, owner) => {
    const rows = roster(names)
    const handles = rows.map(row => botHandle(row.name, row))

    expect(handles.filter(handle => handle === 'synapse')).toHaveLength(1)
    expect(rows.map(row => botMentionTag(row)).filter(tag => tag === 'synapse')).toHaveLength(1)
    expect(resolveRosterMentions('@synapse ping', rows, { name: 'researcher' }).map(row => row.name)).toEqual([owner])
  })

  it('names the default @default once a real synapse profile holds the handle', () => {
    const rows = roster(['default', 'synapse', 'researcher'])
    const byName = Object.fromEntries(rows.map(row => [row.name, botHandle(row.name, row)]))

    expect(byName).toEqual({ default: 'default', synapse: 'synapse', researcher: 'researcher' })
    expect(resolveRosterMentions('@default ping', rows, { name: 'researcher' }).map(row => row.name)).toEqual(['default'])
  })

  it('keeps each source separate: a remote synapse profile does not rename the local default', () => {
    const rows = claimDefaultHandles<Partial<RosterRow>>([
      { connectionId: 'local', name: 'default' },
      { connectionId: 'mini', name: 'default' },
      { connectionId: 'mini', name: 'synapse' }
    ])

    expect(rows.map(row => botHandle(String(row.name), row))).toEqual(['synapse', 'default', 'synapse'])
  })

  it("never lets a source's stale 'synapse' handle on its default answer @synapse", () => {
    // An older backend labels its default @synapse even beside a real synapse profile.
    const rows = claimDefaultHandles<RosterRow>([
      { connectionId: 'mini', handle: 'synapse', name: 'default', remoteSource: true },
      { connectionId: 'mini', handle: 'synapse', name: 'synapse', remoteSource: true },
      { connectionId: 'local', name: 'researcher' }
    ])

    expect(resolveRosterMentions('@synapse ping', rows, { name: 'researcher' }).map(row => row.name)).toEqual(['synapse'])
  })

  it('names a DM sender in a row preview by its roster handle', () => {
    const rows = claimDefaultHandles<RosterRow>(
      ['default', 'synapse', 'researcher'].map(name => ({ connectionId: 'local', name }))
    )

    const sender = (name: string, list: RosterRow[]) =>
      previewKind(`Message from 🤖 ${name} (@x): hi`, list, 'local').fromBot

    expect([sender('default', rows), sender('synapse', rows)]).toEqual(['default', 'synapse'])
    // No real synapse profile: the default is still @synapse (#89484).
    expect(sender('default', claimDefaultHandles<RosterRow>([{ connectionId: 'local', name: 'default' }]))).toBe(
      'synapse'
    )
  })
})
