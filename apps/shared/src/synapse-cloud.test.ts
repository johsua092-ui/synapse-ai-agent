import { describe, expect, it } from 'vitest'

import { isSynapseCloudUrl } from './synapse-cloud'

describe('isSynapseCloudUrl', () => {
  it('recognises production and staging agent hosts, nothing else', () => {
    expect(isSynapseCloudUrl('https://ares-3009.agents.nousresearch.com')).toBe(true)
    expect(isSynapseCloudUrl('https://ares--app.agents.staging-nousresearch.com/')).toBe(true)
    expect(isSynapseCloudUrl('https://agents.nousresearch.com.evil.example')).toBe(false)
    expect(isSynapseCloudUrl('https://my-box.tailnet.ts.net')).toBe(false)
    expect(isSynapseCloudUrl('not a url')).toBe(false)
    expect(isSynapseCloudUrl(undefined)).toBe(false)
  })
})
