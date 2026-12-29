import assert from 'node:assert/strict';
import test from 'node:test';
import { createFixture, fixtureContractDigest, reserve, markUnknown, recordClosure, reconcile } from '../src/mission.mjs';

const contract = {
  kind: 'fixture:mission-contract', version: 1, policyVersions: { instance: 1, project: 1, mission: 1 },
  scope: { instance: 'i', project: 'p', mission: 'm' },
  goal: 'fixture:goal', criteria: 'fixture:criteria', deliverable: 'fixture:deliverable',
  authority: 'fixture:owner', executor: 'fixture-principal', observer: 'fixture-independent-observer',
  targetDigest: 'canonical-fixture-payload', targetRevision: 'fixture:r1', cap: 100, deadline: 9,
  permissions: { plan: 'simulate:plan', reconcile: 'simulate:reconcile', external: false },
};
const versionOf = (value, stateVersion = 1) => ({ contractVersion: value.version, contractDigest: fixtureContractDigest(value), stateVersion,
  policyVersions: value.policyVersions });
const versions = versionOf(contract);
const fresh = () => createFixture(100, contract, 'active');
const request = {
  principal: 'fixture-principal', instance: 'i', project: 'p', mission: 'm',
  key: 'one', digest: 'canonical-fixture-payload', action: 'simulate:plan', amount: 40,
  sender: 'fixture:sender-a', epoch: 1, revision: contract.targetRevision, ...versions,
};
const layers = ['instance', 'project', 'mission'];
const grants = layers.map((layer, i) => ({
  layer, principal: request.principal, action: request.action, from: 1, until: 10, revoked: false,
  sender: request.sender, epoch: request.epoch, ...versions,
  scope: Object.fromEntries(layers.slice(0, i + 1).map(key => [key, request[key]])),
}));
const revoked = grants.map((grant, i) => ({ ...grant, revoked: i === 1 }));
const observer = { principal: 'fixture-independent-observer', ...versions };
const observerGrants = grants.map(grant => ({ ...grant, principal: observer.principal, action: 'simulate:reconcile' }));
const bound = {
  observer: observer.principal,
  correlation: JSON.stringify([request.principal, 'i', 'p', 'm', 'one']),
  digest: request.digest, sender: request.sender, epoch: request.epoch, closureId: 'fixture:closure-one',
  revision: request.revision, ...versions,
};
const closure = { ...bound, kind: 'fixture:sender-closed', closedAt: 3 };
const evidence = { ...bound, kind: 'fixture:terminal-observation', observedAt: 4, result: 'applied', actual: 15 };
const otherObserver = { principal: 'fixture:other-observer', ...versions };
const otherGrants = observerGrants.map(grant => ({ ...grant, principal: otherObserver.principal }));
const revokedObserverGrants = observerGrants.map((grant, i) => ({ ...grant, revoked: i === 1 }));
const makeUnknown = () => markUnknown(reserve(fresh(), request, grants, 1).state,
  request, grants, 2).state;
const deny = state => ({ state, outcome: 'refused' });

test('deny missing, expired, wrong scope/action and revoked layer; no replay after revocation', () => {
  const empty = fresh();
  const held = reserve(empty, request, grants, 2).state;
  assert.equal(held.reserved, 40);
  for (const [req, auth, now] of [
    [request, grants.slice(1), 2], [request, grants, 10], [request, revoked, 2],
    [{ ...request, project: 'foreign' }, grants, 2],
    [{ ...request, principal: 'another' }, grants, 2],
    [{ ...request, action: 'external:write' }, grants, 2],
    [{ ...request, sender: 'fixture:other-sender' }, grants, 2],
    [{ ...request, epoch: 2 }, grants, 2],
    [request, grants.map((grant, index) => index === 1 ? { ...grant, epoch: 2 } : grant), 2],
    [request, grants.map((grant, index) => index === 1 ? { ...grant, sender: 'other' } : grant), 2],
  ]) assert.deepEqual(reserve(held, req, auth, now), { state: held, outcome: 'refused' });
});

test('same key and payload is idempotent; another payload or overspend is refused', () => {
  const empty = fresh();
  const held = reserve(empty, request, grants, 2).state;
  assert.equal(empty.reserved, 0);
  assert.deepEqual(reserve(held, request, grants, 2), { state: held, outcome: 'reserved' });
  assert.equal(reserve(held, { ...request, digest: 'different' }, grants, 2).outcome, 'refused');
  assert.equal(reserve(held, { ...request, amount: 41 }, grants, 2).outcome, 'refused');
  assert.equal(reserve(held, { ...request, sender: 'other' }, grants, 2).outcome, 'refused');
  assert.equal(reserve(held, { ...request, epoch: 2 }, grants, 2).outcome, 'refused');
  assert.equal(reserve(held, { ...request, key: 'two', amount: 61 }, grants, 2).outcome, 'refused');
  assert.equal(reserve(held, { ...request, key: 'two', amount: 0.1 }, grants, 2).outcome, 'refused');
});

test('uncertainty retains the reservation until an explicit, correlated closure is recorded', () => {
  const unknown = makeUnknown();
  assert.equal(unknown.reserved, 40);
  assert.deepEqual(reconcile(unknown, request, observer, observerGrants, 4, evidence), deny(unknown));
  assert.deepEqual(reconcile(unknown, request, observer, observerGrants, 4,
    { ...evidence, result: 'known-no-effect', actual: 0 }), deny(unknown));
  for (const bad of [undefined, { ...closure, kind: 'timer' }, { ...closure, correlation: 'other' },
    { ...closure, sender: 'other' }, { ...closure, epoch: 2 }, { ...closure, digest: 'other' },
    { ...closure, closedAt: 2 }, { ...closure, closedAt: 4 }, { ...closure, closureId: '' }]) {
    assert.deepEqual(recordClosure(unknown, request, observer, observerGrants, 3, bad), deny(unknown));
  }
  const held = reserve(fresh(), request, grants, 1).state;
  assert.deepEqual(recordClosure(held, request, observer, observerGrants, 3, closure), deny(held));
  assert.deepEqual(recordClosure(unknown, request, observer, revokedObserverGrants, 3, closure), deny(unknown));
  assert.deepEqual(recordClosure(unknown, request, observer,
    observerGrants.map(grant => ({ ...grant, epoch: 2 })), 3, closure), deny(unknown));
  assert.deepEqual(recordClosure(unknown, request, { principal: request.principal },
    observerGrants, 3, closure), deny(unknown));
  const closed = recordClosure(unknown, request, observer, observerGrants, 3, closure);
  assert.equal(closed.outcome, 'closed');
  assert.equal(closed.state.reserved, 40);
  assert.equal(closed.state.spent, 0);
  assert.deepEqual(recordClosure(closed.state, request, observer, observerGrants, 4, closure), closed);
  assert.deepEqual(recordClosure(closed.state, request, observer, observerGrants, 4,
    { ...closure, closureId: 'different' }), deny(closed.state));
});

test('a closure fences old fixture sender and epoch, not other epochs; unresolved intentions keep their bounds', () => {
  const unknown = makeUnknown();
  const second = { ...request, key: 'two' };
  const twoHeld = reserve(unknown, second, grants, 2).state;
  assert.equal(twoHeld.reserved, 80);
  const closed = recordClosure(twoHeld, request, observer, observerGrants, 3, closure).state;
  assert.deepEqual(reserve(closed, { ...request, key: 'three', amount: 1 }, grants, 4), deny(closed));
  assert.deepEqual(markUnknown(closed, second, grants, 4), deny(closed));
  assert.deepEqual(markUnknown(closed, request, grants, 4), deny(closed));
  const settled = reconcile(closed, request, observer, observerGrants, 4, evidence).state;
  assert.equal(settled.reserved, 40);
  assert.equal(settled.spent, 15);
  const next = { ...request, key: 'three', amount: 1, epoch: 2 };
  assert.deepEqual(reserve(settled, next, grants, 5), deny(settled));
  assert.deepEqual(reserve(settled, { ...next, epoch: 1, sender: 'fixture:sender-b' }, grants, 5), deny(settled));
  // A new grant set is explicitly fabricated for a different epoch, not derived from closure.
  const nextGrants = grants.map(grant => ({ ...grant, epoch: next.epoch }));
  assert.equal(reserve(settled, next, nextGrants, 5).outcome, 'reserved');
});

test('residual, pre-closure, ambiguous, stale or mismatched observations cannot settle; authority precedes idempotence', () => {
  const unknown = makeUnknown();
  const closed = recordClosure(unknown, request, observer, observerGrants, 3, closure).state;
  for (const bad of [undefined, { ...evidence, kind: 'fixture:observation' }, { ...evidence, correlation: 'other' },
    { ...evidence, sender: 'other' }, { ...evidence, epoch: 2 }, { ...evidence, digest: 'other' },
    { ...evidence, closureId: 'other' }, { ...evidence, observedAt: 2 }, { ...evidence, observedAt: 3 },
    { ...evidence, observedAt: 5 }, { ...evidence, actual: 41 }, { ...evidence, result: 'known-no-effect' },
    { ...evidence, result: 'residual' }, { ...evidence, result: 'unknown' }]) {
    assert.deepEqual(reconcile(closed, request, observer, observerGrants, 4, bad), deny(closed));
  }
  assert.deepEqual(reconcile(closed, request, observer, revokedObserverGrants, 4, evidence), deny(closed));
  assert.deepEqual(reconcile(closed, request, observer,
    observerGrants.map(grant => ({ ...grant, sender: 'other' })), 4, evidence), deny(closed));
  assert.deepEqual(reconcile(closed, request, observer, grants, 4, evidence), deny(closed));
  assert.deepEqual(reconcile(closed, request, { principal: request.principal }, observerGrants, 4, evidence), deny(closed));
  assert.deepEqual(reconcile(closed, request, otherObserver, otherGrants, 4,
    { ...evidence, observer: otherObserver.principal }), deny(closed));
  const settled = reconcile(closed, request, observer, observerGrants, 4, evidence);
  assert.equal(settled.outcome, 'reconciled');
  assert.equal(settled.state.reserved, 0);
  assert.equal(settled.state.spent, 15);
  assert.equal(closed.reserved, 40);
  assert.deepEqual(reconcile(settled.state, request, observer, observerGrants, 5, evidence), settled);
  assert.deepEqual(reconcile(settled.state, request, observer, revokedObserverGrants, 5, evidence), deny(settled.state));
  assert.deepEqual(reconcile(settled.state, request, observer, observerGrants, 5,
    { ...evidence, observedAt: 5 }), deny(settled.state));
  assert.deepEqual(reconcile(settled.state, request, observer, observerGrants, 5,
    { ...evidence, actual: 16 }), deny(settled.state));
  assert.deepEqual(recordClosure(settled.state, request, observer, revokedObserverGrants, 5, closure), deny(settled.state));
});

test('terminal absence after closure releases exactly once; a timeout alone never does', () => {
  const unknown = makeUnknown();
  const closed = recordClosure(unknown, request, observer, observerGrants, 3, closure).state;
  const absence = { ...evidence, result: 'known-no-effect', actual: 0 };
  const settled = reconcile(closed, request, observer, observerGrants, 4, absence);
  assert.equal(settled.outcome, 'reconciled');
  assert.equal(settled.state.reserved, 0);
  assert.equal(settled.state.spent, 0);
  assert.deepEqual(reconcile(settled.state, request, observer, observerGrants, 5, absence), settled);
  assert.deepEqual(reconcile(settled.state, request, observer, observerGrants, 5, evidence), deny(settled.state));
});

test('authority for a different sender or generation is never inherited from a closed emitter', () => {
  const unknown = makeUnknown();
  const closed = recordClosure(unknown, request, observer, observerGrants, 3, closure).state;
  const settled = reconcile(closed, request, observer, observerGrants, 4, evidence).state;
  const next = { ...request, key: 'new-intent', amount: 1, sender: 'fixture:sender-b', epoch: 2 };
  assert.deepEqual(reserve(settled, next, grants, 5), deny(settled));
  const nextGrants = grants.map(grant => ({ ...grant, sender: next.sender, epoch: next.epoch }));
  assert.deepEqual(reserve(settled, next, nextGrants.slice(0, 2), 5), deny(settled));
  assert.deepEqual(reserve(settled, next, nextGrants.map((grant, i) => i === 1 ? grants[i] : grant), 5), deny(settled));
  assert.deepEqual(reserve(settled, { ...request, key: 'new-intent', amount: 1 }, grants, 5), deny(settled));
  assert.equal(reserve(settled, next, nextGrants, 5).outcome, 'reserved');
});

test('contract is typed and bounded; no default activation or unapproved phase admits a plan', () => {
  for (const bad of [undefined, {...contract, scope: { ...contract.scope, mission: '' }},
    {...contract, version: 0}, {...contract, policyVersions: { instance: 1, project: 1 }},
    {...contract, permissions: { ...contract.permissions, external: true }},
    {...contract, criteria: ''}, {...contract, authority: contract.executor}, {...contract, cap: 101},
    {...contract, targetRevision: ''}, {...contract, unexpected: true}]) {
    assert.throws(() => createFixture(100, bad, 'active'), RangeError);
  }
  assert.throws(() => createFixture(100, contract, 'invented'), RangeError);
  assert.throws(() => createFixture(100, contract, 'active', 0), RangeError);
  assert.deepEqual(reserve(createFixture(100, contract), request, grants, 1),
    deny(createFixture(100, contract)));
  for (const phase of ['proposed', 'suspended', 'cancelled', 'completed']) {
    const state = createFixture(100, contract, phase);
    assert.deepEqual(reserve(state, request, grants, 1), deny(state));
  }
  const bounded = {...contract, cap: 40};
  const limited = createFixture(100, bounded, 'active');
  const boundRequest = {...request, ...versionOf(bounded)};
  const boundGrants = grants.map(grant => ({...grant, ...versionOf(bounded)}));
  const held = reserve(limited, boundRequest, boundGrants, 1).state;
  assert.equal(held.reserved, 40);
  assert.deepEqual(reserve(held, {...boundRequest, key: 'other', amount: 1}, boundGrants, 2), deny(held));
  assert.deepEqual(reserve(held, {...boundRequest, key: 'other', amount: 41}, boundGrants, 2), deny(held));
});

test('each layer requires exact contract/version/fingerprint and scope before any reservation or receipt', () => {
  const state = fresh();
  const held = reserve(state, request, grants, 1).state;
  assert.equal(held.reserved, 40);
  const variants = [
    { contractVersion: 2 }, { contractDigest: 'other' }, { stateVersion: 2 },
    { policyVersions: {...versions.policyVersions, instance: 2} },
    { policyVersions: {...versions.policyVersions, project: 2} },
    { policyVersions: {...versions.policyVersions, mission: 2} },
    { scope: { ...grants[1].scope, mission: request.mission } },
  ];
  for (const change of variants) {
    const mismatch = grants.map((grant, index) => index === 1 ? {...grant, ...change} : grant);
    assert.deepEqual(reserve(held, request, mismatch, 2), deny(held));
    assert.deepEqual(markUnknown(held, request, mismatch, 2), deny(held));
  }
  for (const change of [{contractVersion: 2}, {contractDigest: 'other'}, {stateVersion: 2}, {revision: 'fixture:r2'},
    {policyVersions: {...versions.policyVersions, project: 2}}, {mission: 'other'}]) {
    assert.deepEqual(reserve(held, {...request, ...change}, grants, 2), deny(held));
  }
  assert.deepEqual(reserve(held, request, grants, 9), deny(held)); // contract deadline, grants still valid
  for (const phase of ['suspended', 'cancelled', 'completed']) {
    // Trusted snapshots simulate changed mission state; no administrative transition is implemented.
    const changed = {...held, phase, stateVersion: 2};
    assert.deepEqual(reserve(changed, request, grants, 2), deny(changed));
    assert.deepEqual(markUnknown(changed, request, grants, 2), deny(changed));
  }
});

test('snapshot version change rejects old commands and receipts; only fresh authorized requests use new context', () => {
  const held = reserve(fresh(), request, grants, 1).state;
  const nextContract = {...contract, version: 2, policyVersions: {...contract.policyVersions, project: 2}};
  const nextVersions = versionOf(nextContract, 2);
  const refreshed = {...held, stateVersion: 2, contract: createFixture(100, nextContract, 'active', 2).contract};
  assert.deepEqual(reserve(refreshed, request, grants, 2), deny(refreshed));
  assert.deepEqual(markUnknown(refreshed, request, grants, 2), deny(refreshed));
  const freshRequest = {...request, ...nextVersions};
  const freshGrants = grants.map(grant => ({...grant, ...nextVersions}));
  // A reused key changing versions is a new payload, not a way to retrieve or re-run old work.
  assert.deepEqual(reserve(refreshed, freshRequest, freshGrants, 2), deny(refreshed));
  assert.deepEqual(markUnknown(refreshed, freshRequest, freshGrants, 2), deny(refreshed));
  assert.equal(reserve(refreshed, {...freshRequest, key: 'new-intent'}, freshGrants, 2).outcome, 'reserved');
  // Even an inconsistent snapshot whose contract substance changes without a new version cannot use old grants.
  const changedWithoutVersion = {...held, contract: {...contract, deadline: 8}};
  assert.deepEqual(reserve(changedWithoutVersion, request, grants, 2), deny(changedWithoutVersion));
  const resumedSnapshot = {...held, phase: 'active', stateVersion: 3};
  assert.deepEqual(reserve(resumedSnapshot, request, grants, 2), deny(resumedSnapshot));
  assert.deepEqual(markUnknown(resumedSnapshot, request, grants, 2), deny(resumedSnapshot));
});

test('historical intent stays bound under suspension; only current independent authority may reconcile', () => {
  const unknown = makeUnknown();
  const nextContract = {...contract, version: 2, policyVersions: {...contract.policyVersions, project: 2}, cap: 10};
  const nextVersions = versionOf(nextContract, 2);
  const suspended = {...unknown, phase: 'suspended', stateVersion: 2,
    contract: createFixture(100, nextContract, 'suspended', 2).contract};
  const currentObserver = {...observer, ...nextVersions};
  const currentGrants = observerGrants.map(grant => ({...grant, ...nextVersions}));
  assert.deepEqual(recordClosure(suspended, request, observer, observerGrants, 3, closure), deny(suspended));
  assert.deepEqual(recordClosure(suspended, request, currentObserver, observerGrants, 3, closure), deny(suspended));
  assert.deepEqual(recordClosure(suspended, {...request, ...nextVersions}, currentObserver, currentGrants, 3, closure), deny(suspended));
  assert.deepEqual(recordClosure(suspended, request, currentObserver, currentGrants, 3, {...closure, ...nextVersions}), deny(suspended));
  const closed = recordClosure(suspended, request, currentObserver, currentGrants, 3, closure);
  assert.equal(closed.outcome, 'closed');
  assert.equal(closed.state.reserved, 40);
  assert.deepEqual(reconcile(closed.state, request, observer, observerGrants, 4, evidence), deny(closed.state));
  const settled = reconcile(closed.state, request, currentObserver, currentGrants, 4, evidence);
  assert.equal(settled.outcome, 'reconciled');
  assert.equal(settled.state.phase, 'suspended');
  assert.equal(settled.state.reserved, 0);
  assert.equal(settled.state.spent, 15);
  assert.deepEqual(reconcile(settled.state, request, currentObserver, currentGrants, 5, evidence), settled);
  assert.deepEqual(reconcile(settled.state, request, observer, observerGrants, 5, evidence), deny(settled.state));
});
