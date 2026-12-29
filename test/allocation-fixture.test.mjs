import assert from 'node:assert/strict';
import test from 'node:test';
import { createAllocationFixture, allocationView, allocateChild, reserveChild,
  markChildUnknown, postChildSettlement, closeChild } from '../src/allocation-fixture.mjs';

const a = 'fixture:child-a', b = 'fixture:child-b';
const request = (key, amount) => ({ key, amount, digest: 'fixture:' + key });
const posting = (child, request, proofId, actual, result = 'applied') => ({
  kind: 'fixture:terminal-accounting-posting', child, key: request.key,
  digest: request.digest, proofId, actual, result,
});
const both = () => allocateChild(allocateChild(createAllocationFixture(), a, 40).state, b, 60).state;

test('two sibling envelopes cannot oversubscribe root or their own caps', () => {
  const root = createAllocationFixture();
  const first = allocateChild(root, a, 40).state;
  assert.deepEqual(allocationView(root), { limit: 100, committed: 0, spent: 0, reserved: 0, available: 100 });
  assert.equal(allocateChild(first, b, 61).outcome, 'refused');
  assert.equal(allocateChild(first, a, 41).outcome, 'refused');
  assert.deepEqual(allocateChild(first, a, 40), { state: first, outcome: 'allocated' });
  const held = both();
  assert.equal(reserveChild(held, a, request('a1', 41)).outcome, 'refused');
  const ar = reserveChild(held, a, request('a1', 40)).state;
  assert.equal(reserveChild(ar, a, request('a2', 1)).outcome, 'refused');
  const br = reserveChild(ar, b, request('b1', 60)).state;
  assert.deepEqual(allocationView(br), { limit: 100, committed: 100, spent: 0, reserved: 100, available: 0 });
  assert.equal(reserveChild(br, b, request('b2', 1)).outcome, 'refused');
  assert.deepEqual(reserveChild(br, a, request('a1', 40)), { state: br, outcome: 'reserved' });
  assert.equal(reserveChild(br, a, { ...request('a1', 40), digest: 'different' }).outcome, 'refused');
});

test('settling 15 inside allocation 40 never double counts; unknown sibling retains its cap', () => {
  const ra = request('a1', 40), rb = request('b1', 60);
  const reserved = reserveChild(reserveChild(both(), a, ra).state, b, rb).state;
  const uncertain = markChildUnknown(markChildUnknown(reserved, a, ra.key).state, b, rb.key).state;
  assert.equal(closeChild(uncertain, a).outcome, 'refused');
  const p = posting(a, ra, 'synthetic-proof-a', 15);
  for (const bad of [{ ...p, kind: 'timer' }, { ...p, result: 'residual' },
    { ...p, actual: 41 }, { ...p, child: b }, { ...p, digest: 'other' }])
    assert.deepEqual(postChildSettlement(uncertain, a, ra.key, bad), { state: uncertain, outcome: 'refused' });
  const posted = postChildSettlement(uncertain, a, ra.key, p).state;
  assert.deepEqual(allocationView(posted), { limit: 100, committed: 100, spent: 15, reserved: 60, available: 0 });
  assert.deepEqual(postChildSettlement(posted, a, ra.key, p), { state: posted, outcome: 'reconciled' });
  assert.equal(postChildSettlement(posted, b, rb.key, posting(b, rb, p.proofId, 0, 'known-no-effect')).outcome, 'refused');
  const closed = closeChild(posted, a).state;
  assert.deepEqual(allocationView(closed), { limit: 100, committed: 75, spent: 15, reserved: 60, available: 25 });
  assert.equal(closeChild(closed, b).outcome, 'refused');
  assert.deepEqual(closeChild(closed, a), { state: closed, outcome: 'closed' });
  assert.equal(allocateChild(closed, a, 1).outcome, 'refused');
  assert.equal(reserveChild(closed, a, request('a2', 1)).outcome, 'refused');
  const finished = postChildSettlement(closed, b, rb.key, posting(b, rb, 'synthetic-proof-b', 0, 'known-no-effect')).state;
  assert.deepEqual(allocationView(closeChild(finished, b).state), { limit: 100, committed: 15, spent: 15, reserved: 0, available: 85 });
});
