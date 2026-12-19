// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  getSynapseConfigRecord,
  peekConfigReadOrigin,
  retainConfigReadOrigin,
  saveSynapseConfig,
  setApiRequestConnection,
  setApiRequestProfile
} from '@/synapse'
import type { SynapseConfigRecord } from '@/types/synapse'

describe('config read/write route binding', () => {
  let api: ReturnType<typeof vi.fn>

  beforeEach(() => {
    api = vi.fn(async (request: { method?: string }) =>
      request.method === 'PUT' ? { ok: true } : { model: 'from-read' }
    )
    Object.defineProperty(window, 'synapseDesktop', {
      configurable: true,
      value: { api }
    })
    setApiRequestConnection(null)
    setApiRequestProfile(null)
  })

  afterEach(() => {
    setApiRequestConnection(null)
    setApiRequestProfile(null)
    vi.restoreAllMocks()
    Reflect.deleteProperty(window, 'synapseDesktop')
  })

  it('config record read from A cannot be written to B after primary changes', async () => {
    setApiRequestConnection('connection-a')
    setApiRequestProfile('default')

    const record = await getSynapseConfigRecord()

    expect(peekConfigReadOrigin(record)).toEqual({ connectionId: 'connection-a', profile: 'default' })
    expect(api).toHaveBeenCalledWith(
      expect.objectContaining({ connectionId: 'connection-a', path: '/api/config', profile: 'default' })
    )

    setApiRequestConnection('connection-b')
    await saveSynapseConfig(record)

    const puts = api.mock.calls.filter(call => call[0].method === 'PUT')

    expect(puts).toHaveLength(1)
    expect(puts[0][0]).toEqual(
      expect.objectContaining({
        connectionId: 'connection-a',
        method: 'PUT',
        path: '/api/config',
        profile: 'default'
      })
    )
    expect(puts.filter(call => call[0].connectionId === 'connection-b')).toHaveLength(0)
  })

  it('keeps delayed reads and derived writes isolated for the same profile on two gateways', async () => {
    const readA = Promise.withResolvers<SynapseConfigRecord>()
    const readB = Promise.withResolvers<SynapseConfigRecord>()
    api.mockReturnValueOnce(readA.promise)
    api.mockReturnValueOnce(readB.promise)

    const ownerA = Object.freeze({ connectionId: 'connection-a', profile: 'worker' })
    const ownerB = Object.freeze({ connectionId: 'connection-b', profile: 'worker' })
    const pendingA = getSynapseConfigRecord(ownerA)
    const pendingB = getSynapseConfigRecord(ownerB)
    setApiRequestConnection('unrelated-gateway')
    setApiRequestProfile('unrelated-profile')

    readB.resolve({ model: 'model-b' })
    const recordB = await pendingB
    await saveSynapseConfig(retainConfigReadOrigin({ ...recordB, model: 'updated-b' }, recordB))
    readA.resolve({ model: 'model-a' })
    const recordA = await pendingA
    await saveSynapseConfig(retainConfigReadOrigin({ ...recordA, model: 'updated-a' }, recordA))

    expect(api.mock.calls.map(([request]) => request)).toEqual([
      { ...ownerA, priority: 'foreground', path: '/api/config' },
      { ...ownerB, priority: 'foreground', path: '/api/config' },
      {
        ...ownerB,
        priority: 'foreground',
        path: '/api/config',
        method: 'PUT',
        body: { config: { model: 'updated-b' } }
      },
      {
        ...ownerA,
        priority: 'foreground',
        path: '/api/config',
        method: 'PUT',
        body: { config: { model: 'updated-a' } }
      }
    ])
  })
})
