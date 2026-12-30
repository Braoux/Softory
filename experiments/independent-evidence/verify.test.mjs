import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyEvidence, verifyStdin } from './verify.mjs';
import { executionContext } from './context.mjs';

const change = 'status=ready\n';
const digest = value => createHash('sha256').update(value).digest('hex');
const expected = executionContext('a'.repeat(40));
const check = evidence => verifyEvidence(evidence, expected);
const good = {
  schema: 'softory.fixture.evidence/v2', context: expected, revision: 'fixture:r1', criteria: 'fixture:delivery/v1',
  producer: 'fixture:producer', change, digest: digest(change),
  checks: [{ id: 'check:status-ready', outcome: 'passed' }, { id: 'check:exact-content', outcome: 'passed' }],
};

test('accepts a pinned fixture and rejects tampering even with recalculated digest', () => {
  assert.equal(check(good), null);
  assert.equal(check({ ...good, change: 'status=changed\n' }), 'digest');
  assert.equal(check({ ...good, change: 'status=changed\n', digest: digest('status=changed\n') }), 'checks');
});
test('rejects stale revision or criteria, missing checks, duplicates and extra fields', () => {
  assert.equal(check({ ...good, revision: 'fixture:r2' }), 'baseline');
  assert.equal(check({ ...good, criteria: 'fixture:next' }), 'baseline');
  assert.equal(check({ ...good, checks: good.checks.slice(0, 1) }), 'checks');
  assert.equal(check({ ...good, checks: [good.checks[0], good.checks[0]] }), 'checks');
  assert.equal(check({ ...good, arbitrary: true }), 'schema');
});
test('bounds stream input and rejects invalid encoding and JSON', async () => {
  assert.equal(await verifyStdin([Buffer.alloc(4097)]), 'size');
  assert.equal(await verifyStdin([Buffer.from([0xff])]), 'json');
  assert.equal(await verifyStdin([Buffer.from('{')]), 'json');
});

test('execution metadata must match independent expected checkout, commands and runtime', () => {
  for (const context of [
    { ...expected, checkoutSha: 'b'.repeat(40) },
    { ...expected, node: 'v0.0.0' },
    { ...expected, platform: 'other' },
    { ...expected, arch: 'other' },
    { ...expected, producerCommand: ['node', 'other.mjs'] },
    { ...expected, verifierCommand: ['node', 'other.mjs'] },
    { ...expected, extra: true },
  ]) assert.equal(check({ ...good, context }), 'execution-context');
  assert.equal(verifyEvidence(good), 'execution-context');
  assert.equal(verifyEvidence(good, { ...expected, node: 'v0.0.0' }), 'execution-context');
  assert.equal(executionContext('not-a-sha'), null);
});
