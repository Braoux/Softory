import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyEvidence, verifyStdin } from './verify.mjs';

const change = 'status=ready\n';
const digest = value => createHash('sha256').update(value).digest('hex');
const good = {
  schema: 'softory.fixture.evidence/v1', revision: 'fixture:r1', criteria: 'fixture:delivery/v1',
  producer: 'fixture:producer', change, digest: digest(change),
  checks: [{ id: 'check:status-ready', outcome: 'passed' }, { id: 'check:exact-content', outcome: 'passed' }],
};

test('accepts a pinned fixture and rejects tampering even with recalculated digest', () => {
  assert.equal(verifyEvidence(good), null);
  assert.equal(verifyEvidence({ ...good, change: 'status=changed\n' }), 'digest');
  assert.equal(verifyEvidence({ ...good, change: 'status=changed\n', digest: digest('status=changed\n') }), 'checks');
});
test('rejects stale revision or criteria, missing checks, duplicates and extra fields', () => {
  assert.equal(verifyEvidence({ ...good, revision: 'fixture:r2' }), 'baseline');
  assert.equal(verifyEvidence({ ...good, criteria: 'fixture:next' }), 'baseline');
  assert.equal(verifyEvidence({ ...good, checks: good.checks.slice(0, 1) }), 'checks');
  assert.equal(verifyEvidence({ ...good, checks: [good.checks[0], good.checks[0]] }), 'checks');
  assert.equal(verifyEvidence({ ...good, arbitrary: true }), 'schema');
});
test('bounds stream input and rejects invalid encoding and JSON', async () => {
  assert.equal(await verifyStdin([Buffer.alloc(4097)]), 'size');
  assert.equal(await verifyStdin([Buffer.from([0xff])]), 'json');
  assert.equal(await verifyStdin([Buffer.from('{')]), 'json');
});
