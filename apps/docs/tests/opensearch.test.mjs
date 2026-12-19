import assert from 'node:assert/strict';
import test from 'node:test';
import { openSearchXml } from '../src/lib/opensearch.ts';

test('the English descriptor points at the English search page and itself', () => {
  const xml = openSearchXml('en');
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('xmlns="http://a9.com/-/spec/opensearch/1.1/"'));
  assert.ok(xml.includes('xmlns:moz="http://www.mozilla.org/2006/browser/search/"'));
  assert.ok(xml.includes('<ShortName>Synapse Agent</ShortName>'));
  assert.ok(xml.includes('<InputEncoding>UTF-8</InputEncoding>'));
  assert.ok(xml.includes(
    '<Url type="text/html" method="get" template="https://synapseagent.com/docs/search?q={searchTerms}"/>',
  ));
  assert.ok(xml.includes(
    '<Url type="application/opensearchdescription+xml" rel="self" template="https://synapseagent.com/docs/opensearch.xml" />',
  ));
  assert.ok(xml.includes(
    '<Image width="16" height="16" type="image/x-icon">https://synapseagent.com/docs/img/favicon.ico</Image>',
  ));
  assert.ok(xml.includes('<moz:SearchForm>https://synapseagent.com/docs</moz:SearchForm>'));
});

test('the Chinese descriptor localizes search while sharing the canonical icon', () => {
  const xml = openSearchXml('zh-Hans');
  assert.ok(xml.includes(
    '<Url type="text/html" method="get" template="https://synapseagent.com/docs/zh-Hans/search?q={searchTerms}"/>',
  ));
  assert.ok(xml.includes(
    '<Url type="application/opensearchdescription+xml" rel="self" template="https://synapseagent.com/docs/zh-Hans/opensearch.xml" />',
  ));
  assert.ok(xml.includes(
    '<Image width="16" height="16" type="image/x-icon">https://synapseagent.com/docs/img/favicon.ico</Image>',
  ));
  assert.ok(xml.includes('<moz:SearchForm>https://synapseagent.com/docs/zh-Hans</moz:SearchForm>'));
});
