// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { deferred } from '@/test/deferred'

vi.mock('@/lib/gateway-rpc', () => ({ isMissingRestEndpoint: () => false }))
vi.mock('@/store/transcript-tail', () => ({
  pageHonorsLatestOrder: () => true,
  recordTranscriptTail: vi.fn()
}))
vi.mock('./client', () => ({
  ambientOwnerConnectionId: vi.fn(() => 'local'),
  capabilityScoped: vi.fn((scope: unknown) => (scope && typeof scope === 'object' ? scope : {})),
  connectionScoped: vi.fn(() => ({ connectionId: 'local' })),
  getApiRequestConnection: vi.fn(() => 'local'),
  getApiRequestProfile: vi.fn(() => 'default'),
  synapseApi: vi.fn(),
  profileScoped: vi.fn(() => ({})),
  sessionMutationOwnerPin: vi.fn(() => ({})),
  sessionReadOwnerPin: vi.fn(() => ({}))
}))

const client = await import('./client')
const { clearLatestSessionMessagesPrefetch, getLatestSessionMessages } = await import('./sessions')

const synapseApi = vi.mocked(client.synapseApi)

const response = (sessionId = 'sess-cache') =>
  ({
    messages: [{ content: 'hello', id: 1, role: 'user', timestamp: 1_000 }],
    pagination: { has_more: false, limit: 120, next_cursor: null, offset: 0, order: 'latest', returned: 1 },
    session_id: sessionId
  }) as never

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000 })
  clearLatestSessionMessagesPrefetch()
  synapseApi.mockReset()
})

afterEach(() => {
  clearLatestSessionMessagesPrefetch()
  vi.useRealTimers()
})

describe('getLatestSessionMessages coalescing (HADESK-427)', () => {
  it('joins the same in-flight read instead of dispatching a duplicate GET', async () => {
    const pending = deferred<never>()
    synapseApi.mockReturnValueOnce(pending.promise)
    const first = getLatestSessionMessages('sess-cache', undefined, { handoff: 'seed' })
    const second = getLatestSessionMessages('sess-cache', undefined, { handoff: 'consume', passive: false })

    expect(synapseApi).toHaveBeenCalledTimes(1)
    pending.resolve(response())
    const [a, b] = await Promise.all([first, second])
    expect(a).toBe(b)
  })

  it('never serves a settled normal read to the next sequential caller', async () => {
    synapseApi.mockResolvedValue(response())
    await getLatestSessionMessages('sess-cache')
    await getLatestSessionMessages('sess-cache')
    expect(synapseApi).toHaveBeenCalledTimes(2)
  })

  it('hands a settled click prefetch to exactly one resume', async () => {
    synapseApi.mockResolvedValue(response())
    await getLatestSessionMessages('sess-cache', undefined, { handoff: 'seed' })
    await getLatestSessionMessages('sess-cache', undefined, { handoff: 'consume' })
    expect(synapseApi).toHaveBeenCalledTimes(1)

    await getLatestSessionMessages('sess-cache', undefined, { handoff: 'consume' })
    expect(synapseApi).toHaveBeenCalledTimes(2)
  })

  it('consumes an in-flight seed so a third read goes to the network', async () => {
    const pending = deferred<never>()
    synapseApi.mockReturnValueOnce(pending.promise)
    const seed = getLatestSessionMessages('sess-cache', undefined, { handoff: 'seed' })
    const consume = getLatestSessionMessages('sess-cache', undefined, { handoff: 'consume' })

    pending.resolve(response())
    await Promise.all([seed, consume])

    synapseApi.mockResolvedValueOnce(response())
    await getLatestSessionMessages('sess-cache', undefined, { handoff: 'consume' })
    expect(synapseApi).toHaveBeenCalledTimes(2)
  })

  it('leaves no settled entry behind for a consumer-only read', async () => {
    synapseApi.mockResolvedValue(response())
    await getLatestSessionMessages('sess-cache', undefined, { handoff: 'consume' })
    await getLatestSessionMessages('sess-cache', undefined, { handoff: 'consume' })
    expect(synapseApi).toHaveBeenCalledTimes(2)
  })

  it('does not let a normal read consume a settled handoff', async () => {
    synapseApi.mockResolvedValue(response())
    await getLatestSessionMessages('sess-cache', undefined, { handoff: 'seed' })
    await getLatestSessionMessages('sess-cache')
    expect(synapseApi).toHaveBeenCalledTimes(2)
  })

  it('isolates different routes with the same stored id', async () => {
    synapseApi.mockResolvedValue(response())
    await getLatestSessionMessages('same-id', { connectionId: 'alpha', profile: 'work' })
    await getLatestSessionMessages('same-id', { connectionId: 'beta', profile: 'work' })
    expect(synapseApi).toHaveBeenCalledTimes(2)
  })

  it('never merges a passive read with a foreground read', async () => {
    synapseApi.mockResolvedValue(response())
    await getLatestSessionMessages('sess-cache', undefined, { passive: true })
    await getLatestSessionMessages('sess-cache')
    expect(synapseApi).toHaveBeenCalledTimes(2)
  })

  it('bypasses the cache for tail-capture reads', async () => {
    const capture = { capture: vi.fn() }
    synapseApi.mockResolvedValue(response())
    await getLatestSessionMessages('sess-cache', undefined, { tailCapture: capture })
    await getLatestSessionMessages('sess-cache', undefined, { tailCapture: capture })
    expect(synapseApi).toHaveBeenCalledTimes(2)
    expect(capture.capture).toHaveBeenCalledTimes(2)
  })

  it('drops a failed read so the next call retries', async () => {
    synapseApi.mockRejectedValueOnce(new Error('network down'))
    await expect(getLatestSessionMessages('sess-cache')).rejects.toThrow('network down')

    synapseApi.mockResolvedValueOnce(response())
    await expect(getLatestSessionMessages('sess-cache')).resolves.toMatchObject({ session_id: 'sess-cache' })
    expect(synapseApi).toHaveBeenCalledTimes(2)
  })

  it('clears settled handoffs on reset', async () => {
    synapseApi.mockResolvedValue(response())
    await getLatestSessionMessages('sess-cache', undefined, { handoff: 'seed' })
    clearLatestSessionMessagesPrefetch()
    await getLatestSessionMessages('sess-cache', undefined, { handoff: 'consume' })
    expect(synapseApi).toHaveBeenCalledTimes(2)
  })
})
