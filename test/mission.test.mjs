import assert from 'node:assert/strict';
import test from 'node:test';
import { createFixture, reserve, markUnknown, reconcile } from '../src/mission.mjs';

const request = {
  principal: 'fixture-principal', instance: 'i', project: 'p', mission: 'm',
  key: 'one', digest: 'canonical-fixture-payload', action: 'simulate:plan', amount: 40,
};
const layers = ['instance', 'project', 'mission'];
const grants = layers.map((layer, i) => ({
  layer, principal: request.principal, action: request.action, from: 1, until: 10, revoked: false,
  scope: Object.fromEntries(layers.slice(0, i + 1).map(key => [key, request[key]])),
}));
const revoked = grants.map((grant, i) => ({ ...grant, revoked: i === 1 }));
const observer = { principal: 'fixture-independent-observer' };
const observerGrants = grants.map(grant => ({ ...grant, principal: observer.principal, action: 'simulate:reconcile' }));
const evidence = {
  observer: observer.principal,
  kind: 'fixture:observation', correlation: JSON.stringify([request.principal, 'i', 'p', 'm', 'one']),
  digest: request.digest, result: 'applied', actual: 15,
};

test('deny missing, expired, wrong scope/action and revoked layer; no replay after revocation', () => {
  const empty = createFixture(100);
  const held = reserve(empty, request, grants, 2).state;
  assert.equal(held.reserved, 40);
  for (const [req, auth, now] of [
    [request, grants.slice(1), 2], [request, grants, 10], [request, revoked, 2],
    [{ ...request, project: 'foreign' }, grants, 2],
    [{ ...request, principal: 'another' }, grants, 2],
    [{ ...request, action: 'external:write' }, grants, 2],
  ]) assert.deepEqual(reserve(held, req, auth, now), { state: held, outcome: 'refused' });
});

test('same key and payload is idempotent; another payload or overspend is refused', () => {
  const empty = createFixture(100);
  const held = reserve(empty, request, grants, 2).state;
  assert.equal(empty.reserved, 0);
  assert.deepEqual(reserve(held, request, grants, 2), { state: held, outcome: 'reserved' });
  assert.equal(reserve(held, { ...request, digest: 'different' }, grants, 2).outcome, 'refused');
  assert.equal(reserve(held, { ...request, amount: 41 }, grants, 2).outcome, 'refused');
  assert.equal(reserve(held, { ...request, key: 'two', amount: 61 }, grants, 2).outcome, 'refused');
  assert.equal(reserve(held, { ...request, key: 'two', amount: 0.1 }, grants, 2).outcome, 'refused');
});

test('uncertainty keeps reservation; settlement must correlate evidence and cannot double charge', () => {
  const held = reserve(createFixture(100), request, grants, 2).state;
  const unknown = markUnknown(held, request, grants, 2).state;
  assert.equal(unknown.reserved, 40);
  for (const bad of [undefined, { ...evidence, kind: 'timer' }, { ...evidence, correlation: 'other' },
    { ...evidence, actual: 41 }, { ...evidence, result: 'known-no-effect' }]) {
    assert.deepEqual(reconcile(unknown, request, observer, observerGrants, 3, bad), { state: unknown, outcome: 'refused' });
  }
  assert.equal(reserve(unknown, request, revoked, 3).outcome, 'refused');
  assert.equal(reconcile(unknown, request, observer, grants, 3, evidence).outcome, 'refused');
  assert.equal(reconcile(unknown, request, { principal: request.principal }, observerGrants, 3, evidence).outcome, 'refused');
  const settled = reconcile(unknown, request, observer, observerGrants, 3, evidence);
  assert.equal(settled.outcome, 'reconciled');
  assert.equal(settled.state.reserved, 0);
  assert.equal(settled.state.spent, 15);
  assert.deepEqual(reconcile(settled.state, request, observer, observerGrants, 3, evidence), settled);
});
