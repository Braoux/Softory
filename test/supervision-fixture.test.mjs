import assert from 'node:assert/strict';
import test from 'node:test';
import { createSupervisionState, conversationFixture, dashboardFixture } from '../src/supervision-fixture.mjs';

const proposal = 'fixture:proposal';
const owner = { principal: 'fixture:owner', project: 'fixture:project' };
const reader = { ...owner, principal: 'fixture:reader' };
const read = { view: 'proposal', id: proposal };
const approve = { type: 'decide', proposal, decision: 'approved', version: 0 };

test('authorized conversation decision is visible on the dashboard with no original mutation', () => {
  const before = createSupervisionState();
  const result = conversationFixture(before, owner, approve);
  assert.deepEqual(result.response, { status: 'decision-recorded', proposal, decision: 'approved', version: 1 });
  assert.equal(dashboardFixture(result.state, reader, read).response.decision, 'approved');
  assert.equal(dashboardFixture(before, reader, read).response.decision, 'pending');
});

test('wrong project, unknown or read-only identity cannot recover or change unauthorized data', () => {
  const state = conversationFixture(createSupervisionState(), owner, approve).state;
  for (const context of [{ ...owner, project: 'fixture:other' }, { ...owner, principal: 'fixture:other' }]) {
    assert.deepEqual(conversationFixture(state, context, approve).response, { status: 'refused' });
    assert.deepEqual(dashboardFixture(state, context, read).response, { status: 'refused' });
  }
  assert.deepEqual(conversationFixture(state, owner, { type: 'read', proposal: 'other' }).response, { status: 'refused' });
  const result = conversationFixture(createSupervisionState(), reader, approve);
  assert.deepEqual(result.response, { status: 'refused' });
  assert.equal(result.state.decision, 'pending');
});

test('raw approval, ambiguous text and objective requests do not create an action', () => {
  const state = createSupervisionState();
  for (const text of ['Je valide.', 'OK peut-être ?', 'Déploie le projet']) {
    const result = conversationFixture(state, owner, text);
    assert.deepEqual(result.response, { status: 'clarification-required' });
    assert.equal(result.state, state);
  }
  assert.deepEqual(dashboardFixture(state, owner, 'Je valide.').response, { status: 'refused' });
});

test('typed refusal is visible in conversation; stale or terminal writes do not change it', () => {
  const state = createSupervisionState();
  const denied = dashboardFixture(state, owner, { control: 'decision', id: proposal, value: 'refused', version: 0 });
  assert.equal(conversationFixture(denied.state, owner, { type: 'read', proposal }).response.decision, 'refused');
  for (const version of [0, 1]) {
    const again = conversationFixture(denied.state, owner, { ...approve, version });
    assert.deepEqual(again.response, { status: 'refused' });
    assert.equal(again.state, denied.state);
  }
});

test('the two adapters expose the same informed, nonoperational proposal before decision', () => {
  const state = createSupervisionState();
  const chat = conversationFixture(state, reader, { type: 'read', proposal }).response;
  const dash = dashboardFixture(state, reader, read).response;
  assert.deepEqual(chat, dash);
  assert.equal(chat.decision, 'pending');
  assert.equal(chat.details.estimatedUnits, 40);
  assert.deepEqual(chat.details.permissions, ['fixture:simulate-only']);
  assert.ok(chat.details.risks.length);
  assert.ok(chat.details.objective.length);
});
