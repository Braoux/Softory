import assert from 'node:assert/strict';
import test from 'node:test';
import { createGateFixture, reserveGate, departGate, stopGate, recordClosureGate, observeGate, resumeGate } from '../src/gate-fixture.mjs';
import { runSimulation } from '../src/simulation.mjs';

const request = { key: 'fixture:one', digest: 'fixture:digest', amount: 40, epoch: 1, sender: 'fixture:sender-a' };
const proof = { observer: 'fixture:independent-observer', kind: 'fixture:old-sender-closed',
  epoch: 2, oldSender: request.sender, newSender: 'fixture:sender-b' };
const authorization = { kind: 'fixture:resume-authorization', principal: 'fixture:owner', epoch: 2, sender: proof.newSender };
const evidence = { kind: 'fixture:terminal-observation', key: request.key, digest: request.digest, epoch: 1,
  observer: proof.observer, disposition: 'applied', actual: 15 };
const held = () => reserveGate(createGateFixture(), request).state;

test('stop before departure invalidates old generation and releases only unsent intent', () => {
  const reserved = held();
  const stopped = stopGate(reserved);
  assert.equal(stopped.state.epoch, 2);
  assert.equal(reserved.intent.status, 'reserved');
  assert.equal(stopped.state.intent.status, 'refused-before-departure');
  assert.deepEqual(stopped.state.budget, { limit: 100, reserved: 0, spent: 0 });
  assert.equal(departGate(stopped.state, request).outcome, 'refused');
  assert.equal(reserveGate(stopped.state, request).outcome, 'refused');
  assert.deepEqual(stopGate(stopped.state), stopped);
});

test('declare departure uncertainty once; stop retains reservation and blocks replay', () => {
  const declared = departGate(held(), request);
  assert.equal(declared.outcome, 'unknown');
  assert.deepEqual(departGate(declared.state, request), { state: declared.state, outcome: 'refused' });
  const stopped = stopGate(declared.state).state;
  assert.equal(stopped.intent.status, 'unknown');
  assert.equal(stopped.budget.reserved, 40);
  assert.equal(resumeGate(stopped, proof, authorization).outcome, 'refused');
  assert.equal(departGate(stopped, { ...request, epoch: 2 }).outcome, 'refused');
});

test('uncertainty needs correlated distinct evidence, not time or sender', () => {
  const before = stopGate(departGate(held(), request).state).state;
  const noEffect = { ...evidence, disposition: 'known-no-effect', actual: 0 };
  assert.deepEqual(observeGate(before, noEffect), { state: before, outcome: 'refused' });
  assert.deepEqual(observeGate(before, evidence), { state: before, outcome: 'refused' });
  assert.equal(before.budget.reserved, 40);
  const stopped = recordClosureGate(before, proof).state;
  const noEffectSettled = observeGate(stopped, noEffect);
  assert.equal(noEffectSettled.outcome, 'reconciled');
  assert.deepEqual(noEffectSettled.state.budget, { limit: 100, reserved: 0, spent: 0 });
  for (const bad of [undefined, { ...evidence, kind: 'fixture:observation' }, { ...evidence, observer: request.sender }, { ...evidence, epoch: 2 },
    { ...evidence, digest: 'different' }, { ...evidence, key: 'different' },
    { ...evidence, actual: 41 }, { ...evidence, disposition: 'residual' }, { ...evidence, disposition: 'timeout' },
    { ...evidence, disposition: 'known-no-effect' }]) {
    assert.deepEqual(observeGate(stopped, bad), { state: stopped, outcome: 'refused' });
  }
  const settled = observeGate(stopped, evidence);
  assert.equal(settled.outcome, 'reconciled');
  assert.deepEqual(settled.state.budget, { limit: 100, reserved: 0, spent: 15 });
  assert.deepEqual(observeGate(settled.state, evidence), { state: settled.state, outcome: 'refused' });
  assert.equal(stopped.budget.reserved, 40);
});

test('resume requires a correlated closure proof and old sender stays refused', () => {
  const before = stopGate(held()).state;
  assert.deepEqual(resumeGate(before, proof, authorization), { state: before, outcome: 'refused' });
  for (const bad of [undefined, { ...proof, epoch: 1 }, { ...proof, observer: request.sender },
    { ...proof, oldSender: proof.newSender }, { ...proof, newSender: 'fixture:other' }]) {
    assert.deepEqual(recordClosureGate(before, bad), { state: before, outcome: 'refused' });
  }
  const stopped = recordClosureGate(before, proof).state;
  for (const bad of [undefined, { ...proof, epoch: 1 }, { ...proof, observer: request.sender },
    { ...proof, oldSender: proof.newSender }, { ...proof, newSender: 'fixture:other' }]) {
    assert.deepEqual(resumeGate(stopped, bad, authorization), { state: stopped, outcome: 'refused' });
  }
  for (const bad of [undefined, { ...authorization, principal: proof.observer }, { ...authorization, epoch: 1 },
    { ...authorization, sender: request.sender }]) {
    assert.deepEqual(resumeGate(stopped, proof, bad), { state: stopped, outcome: 'refused' });
  }
  const resumed = resumeGate(stopped, proof, authorization);
  assert.equal(resumed.outcome, 'resumed');
  assert.equal(resumed.state.epoch, 2);
  assert.equal(resumed.state.sender, proof.newSender);
  assert.equal(departGate(resumed.state, request).outcome, 'refused');
  assert.equal(departGate(resumed.state, { ...request, epoch: 2 }).outcome, 'refused');
});

test('public simulation entry exposes exactly the three fixed scenarios without real effects', () => {
  const rows = [
    ['stop-before', 'resumed', 'not-attempted', 'resumed', 'refused-before-departure', 0, 0],
    ['stop-after-unknown', 'refused', 'not-attempted', 'refused', 'unknown', 40, 0],
    ['stop-after-observed', 'refused', 'reconciled', 'resumed', 'reconciled', 0, 15],
  ];
  for (const [mode, early, observation, resume, status, reserved, spent] of rows) {
    const reply = runSimulation(['--gate-scenario', mode]);
    assert.equal(reply.code, 0);
    const value = JSON.parse(reply.output);
    assert.deepEqual(value, { mode: 'simulation', operational: false, externalEffects: 0, scenario: mode,
      oldSender: 'refused', closure: 'closed', resumeBeforeClosure: 'refused', resumeWithoutProof: 'refused', resumeWithoutAuthorization: 'refused', resumeBeforeObservation: early,
      observation, resume, status, budget: { limit: 100, reserved, spent }, epoch: 2, stopped: resume === 'refused' });
  }
  assert.equal(runSimulation(['--gate-scenario', 'live']).code, 2);
  assert.equal(runSimulation(['--gate-scenario', 'stop-before', '--repo=real']).code, 2);
});
