import { vi } from 'vitest'

import type { SynapseApiRequest } from '@/global'

/** Install a fake `window.synapseDesktop.api`, the preload bridge every REST helper sends through. */
export function installRestBridge(answer: (request: SynapseApiRequest) => object) {
  const api = vi.fn(async (request: SynapseApiRequest) => answer(request))

  Object.defineProperty(window, 'synapseDesktop', { configurable: true, value: { api }, writable: true })

  return api
}
