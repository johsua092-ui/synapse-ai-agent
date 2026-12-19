import assert from 'node:assert/strict';
import test from 'node:test';
import { transformResultUrl } from '../src/lib/search.ts';

test('canonical-origin results become root-relative links that keep query and hash', () => {
  assert.equal(
    transformResultUrl('https://synapseagent.com/docs/user-guide/cli?x=1#setup'),
    '/docs/user-guide/cli?x=1#setup',
  );
  assert.equal(transformResultUrl('https://synapseagent.com/docs/skills/'), '/docs/skills/');
});

test('results indexed under the pre-cutover host still open', () => {
  assert.equal(
    transformResultUrl('https://synapse-agent.nousresearch.com/docs/user-guide/cli#setup'),
    '/docs/user-guide/cli#setup',
  );
});

test('search results reject foreign, malformed and non-docs destinations', () => {
  for (const url of [
    'https://example.com/path?a=1#b', 'not a url', 'javascript:alert(1)',
    'data:text/html,unsafe', '//example.com/path',
    'https://synapseagent.com/docsite/page',
    'https://synapseagent.com/private',
  ]) assert.equal(transformResultUrl(url), null, url);
});
