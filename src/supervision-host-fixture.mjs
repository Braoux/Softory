// Single-process synthetic service fixture. No authentication, network, cookies,
// user accounts, persistent sessions or durability. Synthetic identities are
// selected by trusted fixture setup, never a production authentication method.
import { createSupervisionState, conversationFixture, dashboardFixture } from './supervision-fixture.mjs';

const PROJECT = 'fixture:project';
const PROPOSAL = 'fixture:proposal';
const OWNER = 'fixture:owner';
const READER = 'fixture:reader';
const MAX_SESSIONS = 16;
const refusal = () => ({ status: 'refused' });

// Reject extra fields and non-data properties in fixed fixture commands.
// This is not a deserializer or a boundary against executing hostile JS.
function exactData(command, keys) {
  if (!command || typeof command !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(command))) return null;
  const names = Reflect.ownKeys(command);
  if (names.length !== keys.length || !keys.every(key => names.includes(key))) return null;
  const descriptors = Object.getOwnPropertyDescriptors(command);
  if (!keys.every(key => Object.hasOwn(descriptors[key], 'value') && descriptors[key].enumerable)) return null;
  return Object.fromEntries(keys.map(key => [key, descriptors[key].value]));
}

function translate(channel, input) {
  if (channel === 'conversation' && typeof input === 'string') return { input, decide: false };
  if (channel === 'conversation') {
    const read = exactData(input, ['type', 'proposal']);
    if (read?.type === 'read') return { input: read, decide: false };
    const decide = exactData(input, ['type', 'proposal', 'decision', 'version']);
    if (decide?.type === 'decide') return { input: decide, decide: true };
  } else if (channel === 'dashboard') {
    const read = exactData(input, ['view', 'id']);
    if (read?.view === 'proposal') return { input: read, decide: false };
    const decide = exactData(input, ['control', 'id', 'value', 'version']);
    if (decide?.control === 'decision') return { input: decide, decide: true };
  }
  return null;
}

/**
 * The clients share one authoritative state in this host closure. Only public
 * response projections leave the host; no caller supplies a state or grant.
 * The restriction control is separate trusted fixture setup, never an adapter
 * input or a way to increase rights.
 */
export function createSupervisionHostFixture() {
  let state = createSupervisionState();
  const access = new Map([
    [OWNER, { project: PROJECT, mayRead: true, mayDecide: true, generation: 1 }],
    [READER, { project: PROJECT, mayRead: true, mayDecide: false, generation: 1 }],
  ]);
  const sessions = new Map();

  function connect(principal, project) {
    const grant = access.get(principal);
    if (!grant?.mayRead || grant.project !== project || sessions.size >= MAX_SESSIONS) return refusal();
    // Object identity, not a string or a claimed identity, is the fixture handle.
    const session = Object.freeze({ kind: 'fixture:session' });
    sessions.set(session, { principal, project, generation: grant.generation, active: true, replaced: false });
    return { status: 'connected', session };
  }

  function disconnect(session) {
    const entry = sessions.get(session);
    if (!entry?.active) return refusal();
    entry.active = false;
    return { status: 'disconnected' };
  }

  function reconnect(previous, principal, project) {
    // Explicit synthetic identity selection is required again. The old handle
    // alone grants no reconnect or dispatch and never becomes active again.
    const entry = sessions.get(previous);
    if (!entry || entry.active || entry.replaced ||
        entry.principal !== principal || entry.project !== project) return refusal();
    const connected = connect(principal, project);
    if (connected.status === 'connected') entry.replaced = true;
    return connected;
  }

  function invoke(channel, session, input) {
    const entry = sessions.get(session);
    if (!entry?.active) return refusal();
    const grant = access.get(entry.principal);
    if (!grant?.mayRead || grant.project !== entry.project || grant.generation !== entry.generation) return refusal();
    const translated = translate(channel, input);
    if (!translated || (translated.decide && !grant.mayDecide)) return refusal();
    const context = { principal: entry.principal, project: entry.project };
    const transition = channel === 'conversation'
      ? conversationFixture(state, context, translated.input)
      : dashboardFixture(state, context, translated.input);
    state = transition.state;
    return transition.response; // never return a grant, internal state or session table
  }

  function restrict(principal, requested) {
    const grant = access.get(principal);
    const next = exactData(requested, ['mayRead', 'mayDecide']);
    if (!grant || !next || typeof next.mayRead !== 'boolean' || typeof next.mayDecide !== 'boolean' ||
        (next.mayRead && !grant.mayRead) || (next.mayDecide && (!grant.mayDecide || !next.mayRead))) return refusal();
    if (next.mayRead === grant.mayRead && next.mayDecide === grant.mayDecide) return { status: 'unchanged' };
    access.set(principal, { ...grant, ...next, generation: grant.generation + 1 });
    return { status: 'restricted' };
  }

  return Object.freeze({
    client: Object.freeze({ connect, disconnect, reconnect,
      conversation: (session, input) => invoke('conversation', session, input),
      dashboard: (session, input) => invoke('dashboard', session, input) }),
    fixtureControl: Object.freeze({ restrict }),
  });
}

export function runSupervisionHostScenario(kind) {
  if (!['reconnect', 'revoked'].includes(kind)) throw new RangeError('unknown supervision fixture');
  const { client, fixtureControl } = createSupervisionHostFixture();
  const owner = client.connect(OWNER, PROJECT).session;
  const reader = client.connect(READER, PROJECT).session;
  const clarify = client.conversation(owner, 'Je valide.');
  if (kind === 'revoked') fixtureControl.restrict(OWNER, { mayRead: false, mayDecide: false });
  const decision = client.conversation(owner, { type: 'decide', proposal: PROPOSAL, decision: 'approved', version: 0 });
  const before = client.dashboard(reader, { view: 'proposal', id: PROPOSAL });
  client.disconnect(owner);
  client.disconnect(reader);
  const old = client.conversation(owner, { type: 'read', proposal: PROPOSAL });
  const reconnected = client.reconnect(owner, OWNER, PROJECT);
  const readerAgain = client.reconnect(reader, READER, PROJECT);
  const after = client.conversation(readerAgain.session, { type: 'read', proposal: PROPOSAL });
  return { mode: 'simulation', operational: false, externalEffects: 0, scenario: kind,
    clarification: clarify.status, decision: decision.status, oldSession: old.status,
    ownerReconnect: reconnected.status, readerReconnect: readerAgain.status,
    before: { status: before.status, decision: before.decision, version: before.version },
    after: { status: after.status, decision: after.decision, version: after.version } };
}
