import assert from 'node:assert/strict';
import test from 'node:test';
import { createMissionSupervisionFixture, fixtureLifecycleGrant, conversationMissionFixture,
  dashboardMissionFixture, fixtureRecordMissionEvidence } from '../src/mission-supervision-fixture.mjs';

const owner = 'fixture:owner', reader = 'fixture:reader';
const context = (state, principal, action) => ({ principal, project: state.project,
  grant: fixtureLifecycleGrant(state, principal, action) });
const chat = (state, action, principal = owner, grant = context(state, principal, action)) =>
  conversationMissionFixture(state, grant, { type: action === 'read' ? 'mission-read' : 'mission-control',
    action, mission: state.mission, version: state.version });
const dash = (state, action, principal = owner, grant = context(state, principal, action)) =>
  dashboardMissionFixture(state, grant, { ...(action === 'read' ? { view: 'mission' } : { control: 'mission', value: action }),
    id: state.mission, version: state.version });

test('same mission projection via both adapters, wrong scope and read-only control refused', () => {
  const state = createMissionSupervisionFixture();
  const a = chat(state, 'read', reader).response, b = dash(state, 'read', reader).response;
  assert.deepEqual(a, b);
  assert.deepEqual(a.budget, { limit: 100, reserved: 40, spent: 0 });
  assert.equal(a.evidence, 'unknown');
  assert.equal(a.operational, false);
  assert.equal(a.externalEffects, 0);
  assert.equal(a.sender, undefined);
  assert.equal(a.intent, undefined);
  assert.deepEqual(chat(state, 'stop', reader), { state, response: { status: 'refused' } });
  assert.deepEqual(dash(state, 'read', reader, { ...context(state, reader, 'read'), project: 'fixture:other' }).response,
    { status: 'refused' });
  assert.deepEqual(conversationMissionFixture(state, context(state, owner, 'stop'), 'stop maintenant'),
    { state, response: { status: 'clarification-required' } });
});

test('stop with uncertain effect holds budget, stale and premature resume refused, explicit fresh grant needed', () => {
  const before = createMissionSupervisionFixture();
  const stale = context(before, owner, 'resume');
  const stopped = chat(before, 'stop').state;
  assert.equal(stopped.phase, 'stopped');
  assert.equal(stopped.gate.stopped, true);
  assert.equal(stopped.gate.budget.reserved, 40);
  assert.deepEqual(dash(stopped, 'resume', owner, stale), { state: stopped, response: { status: 'refused' } });
  assert.deepEqual(dash(stopped, 'resume'), { state: stopped, response: { status: 'refused' } });
  const closed = fixtureRecordMissionEvidence(stopped, 'unknown').state;
  assert.equal(closed.gate.budget.reserved, 40);
  assert.deepEqual(chat(closed, 'resume'), { state: closed, response: { status: 'refused' } });
  assert.equal(dash(closed, 'read', reader).response.phase, 'stopped');
  const ready = fixtureRecordMissionEvidence(closed, 'applied').state;
  assert.equal(ready.gate.budget.spent, 15);
  assert.equal(ready.gate.budget.reserved, 0);
  const denied = dash(ready, 'resume', owner, {
    ...context(ready, owner, 'resume'), grant: { ...fixtureLifecycleGrant(ready, owner, 'resume'), revoked: true } });
  assert.deepEqual(denied, { state: ready, response: { status: 'refused' } });
  const resumed = dash(ready, 'resume');
  assert.equal(resumed.response.phase, 'active');
  assert.equal(resumed.response.operational, false);
  assert.equal(resumed.response.externalEffects, 0);
  assert.equal(resumed.state.gate.sender, 'fixture:sender-b');
  assert.deepEqual(chat(resumed.state, 'resume', owner, context(ready, owner, 'resume')).response, { status: 'refused' });
  assert.deepEqual(chat(resumed.state, 'read', reader).response.budget, { limit: 100, reserved: 0, spent: 15 });
});

test('suspension before declaration closes prepared reserve and cannot resume before closure', () => {
  const before = createMissionSupervisionFixture('prepared');
  const suspended = dash(before, 'suspend').state;
  assert.equal(suspended.phase, 'suspended');
  assert.equal(suspended.gate.budget.reserved, 0);
  assert.equal(chat(suspended, 'read', reader).response.evidence, 'refused-before-departure');
  assert.equal(chat(suspended, 'resume').response.status, 'refused');
  const stopped = chat(suspended, 'stop').state;
  assert.equal(stopped.phase, 'stopped');
  assert.equal(stopped.gate.epoch, suspended.gate.epoch);
  const closure = fixtureRecordMissionEvidence(stopped).state;
  assert.equal(dash(closure, 'resume').response.phase, 'active');
});
