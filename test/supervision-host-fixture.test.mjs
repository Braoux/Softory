import assert from 'node:assert/strict';
import test from 'node:test';
import { createSupervisionHostFixture } from '../src/supervision-host-fixture.mjs';
import { runSimulation } from '../src/simulation.mjs';

const project = 'fixture:project';
const proposal = 'fixture:proposal';
const owner = 'fixture:owner';
const reader = 'fixture:reader';
const readChat = { type: 'read', proposal };
const readDash = { view: 'proposal', id: proposal };
const approve = { type: 'decide', proposal, decision: 'approved', version: 0 };
const refuseDash = { control: 'decision', id: proposal, value: 'refused', version: 0 };
const refused = { status: 'refused' };

test('one host owns state across both interfaces and explicit reconnects', () => {
  const { client } = createSupervisionHostFixture();
  const a = client.connect(owner, project).session;
  const b = client.connect(reader, project).session;
  const before = client.dashboard(b, readDash);
  assert.deepEqual(client.conversation(a, readChat), before);
  assert.equal(before.decision, 'pending');
  assert.equal(before.details.estimatedUnits, 40);
  assert.deepEqual(client.conversation(a, approve), {
    status: 'decision-recorded', proposal, decision: 'approved', version: 1,
  });
  assert.equal(client.dashboard(b, readDash).decision, 'approved');
  assert.deepEqual(client.disconnect(a), { status: 'disconnected' });
  assert.deepEqual(client.disconnect(b), { status: 'disconnected' });
  assert.deepEqual(client.conversation(a, readChat), refused);
  assert.deepEqual(client.dashboard(b, readDash), refused);
  const a2 = client.reconnect(a, owner, project);
  const b2 = client.reconnect(b, reader, project);
  assert.equal(a2.status, 'connected');
  assert.equal(b2.status, 'connected');
  assert.notEqual(a2.session, a);
  assert.notEqual(b2.session, b);
  assert.deepEqual(client.conversation(a2.session, readChat), client.dashboard(b2.session, readDash));
  assert.equal(client.conversation(a2.session, readChat).decision, 'approved');
  assert.deepEqual(client.conversation(a2.session, approve), refused);
  assert.deepEqual(client.conversation(a, approve), refused);
  assert.deepEqual(client.reconnect(a, owner, project), refused);
});

test('fresh host and forged handles cannot recover another host state', () => {
  const { client } = createSupervisionHostFixture();
  const { client: other } = createSupervisionHostFixture();
  const a = client.connect(owner, project).session;
  const b = other.connect(owner, project).session;
  assert.equal(client.conversation(a, approve).status, 'decision-recorded');
  assert.deepEqual(other.conversation(a, readChat), refused);
  assert.deepEqual(client.dashboard(b, readDash), refused);
  assert.deepEqual(client.conversation({ ...a }, readChat), refused);
  assert.deepEqual(client.dashboard(undefined, readDash), refused);
  assert.equal(other.conversation(b, readChat).decision, 'pending');
  assert.deepEqual(client.connect(owner, 'fixture:foreign'), refused);
  assert.deepEqual(client.connect('fixture:other', project), refused);
  assert.deepEqual(client.reconnect(a, owner, project), refused);
  client.disconnect(a);
  assert.deepEqual(client.reconnect(a, reader, project), refused);
  assert.deepEqual(client.reconnect(a, owner, 'fixture:foreign'), refused);
  assert.deepEqual(client.reconnect(a), refused);
});

test('typed decision and clarification, no caller-supplied state or context', () => {
  const { client } = createSupervisionHostFixture();
  const a = client.connect(owner, project).session;
  const b = client.connect(reader, project).session;
  for (const text of ['Je valide.', 'OK peut-être ?', 'Déploie le projet']) {
    assert.deepEqual(client.conversation(a, text), { status: 'clarification-required' });
  }
  assert.deepEqual(client.dashboard(a, 'Je valide.'), refused);
  assert.deepEqual(client.conversation(b, approve), refused);
  assert.deepEqual(client.dashboard(b, refuseDash), refused);
  for (const input of [
    { ...approve, state: { decision: 'pending', version: 0 } },
    { ...approve, principal: owner }, { ...approve, context: { principal: owner, project } },
    { ...approve, proposal: 'other' }, { ...approve, version: 1 },
  ]) assert.deepEqual(client.conversation(a, input), refused);
  assert.equal(client.conversation(a, readChat).decision, 'pending');
  assert.deepEqual(client.dashboard(a, refuseDash), { status: 'decision-recorded', proposal, decision: 'refused', version: 1 });
  assert.equal(client.conversation(b, readChat).decision, 'refused');
  assert.deepEqual(client.conversation(a, { ...approve, version: 1 }), refused);
});

test('current rights and generation are rechecked on both channels and reconnect', () => {
  const { client, fixtureControl } = createSupervisionHostFixture();
  const a = client.connect(owner, project).session;
  const b = client.connect(reader, project).session;
  assert.deepEqual(fixtureControl.restrict(owner, { mayRead: true, mayDecide: false }), { status: 'restricted' });
  assert.deepEqual(client.conversation(a, readChat), refused);
  assert.deepEqual(client.dashboard(a, readDash), refused);
  assert.deepEqual(client.conversation(a, approve), refused);
  assert.deepEqual(fixtureControl.restrict(owner, { mayRead: true, mayDecide: true }), refused);
  assert.deepEqual(client.disconnect(a), { status: 'disconnected' });
  const a2 = client.reconnect(a, owner, project).session;
  assert.equal(client.dashboard(a2, readDash).decision, 'pending');
  assert.deepEqual(client.conversation(a2, approve), refused);
  assert.deepEqual(client.dashboard(a2, refuseDash), refused);
  assert.deepEqual(fixtureControl.restrict(owner, { mayRead: false, mayDecide: false }), { status: 'restricted' });
  assert.deepEqual(client.dashboard(a2, readDash), refused);
  assert.deepEqual(client.conversation(a2, readChat), refused);
  assert.deepEqual(client.disconnect(a2), { status: 'disconnected' });
  assert.deepEqual(client.reconnect(a2, owner, project), refused);
  assert.deepEqual(client.connect(owner, project), refused);
  assert.equal(client.dashboard(b, readDash).decision, 'pending');
});

test('bounded synthetic session table does not restore stale sessions', () => {
  const { client } = createSupervisionHostFixture();
  for (let i = 0; i < 16; i++) {
    const { session } = client.connect(owner, project);
    assert.ok(session);
    assert.equal(client.disconnect(session).status, 'disconnected');
  }
  assert.deepEqual(client.connect(owner, project), refused);
});

test('CLI exposes reconnect and revoked fixtures without session handles or external effects', () => {
  const expected = [
    ['reconnect', 'decision-recorded', 'connected', 'approved', 1],
    ['revoked', 'refused', 'refused', 'pending', 0],
  ];
  for (const [mode, decision, ownerReconnect, value, version] of expected) {
    const output = runSimulation(['--supervision-scenario', mode]);
    assert.equal(output.code, 0);
    assert.deepEqual(JSON.parse(output.output), { mode: 'simulation', operational: false, externalEffects: 0,
      scenario: mode, clarification: 'clarification-required', decision, oldSession: 'refused',
      ownerReconnect, readerReconnect: 'connected', before: { status: 'read', decision: value, version },
      after: { status: 'read', decision: value, version } });
  }
  assert.equal(runSimulation(['--supervision-scenario', 'live']).code, 2);
  assert.equal(runSimulation(['--supervision-scenario', 'reconnect', '--repo=real']).code, 2);
});
