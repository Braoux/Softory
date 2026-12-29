import { createGateFixture, reserveGate, departGate, stopGate, recordClosureGate,
  observeGate, resumeGate } from './gate-fixture.mjs';

// Internal supervision fixture, not a network API or an operational permission.
const PROJECT = 'fixture:project';
const MISSION = 'fixture:lifecycle-mission';
const OWNER = 'fixture:owner';
const READER = 'fixture:reader';
const REQUEST = Object.freeze({ key: 'fixture:one', digest: 'fixture:digest', amount: 40 });
const ROUTES = ['read', 'suspend', 'stop', 'resume'];
const deny = state => ({ state, response: { status: 'refused' } });

export function createMissionSupervisionFixture(profile = 'unknown') {
  if (!['prepared', 'unknown'].includes(profile)) throw new Error('unknown supervision fixture profile');
  const initial = createGateFixture();
  const reserved = reserveGate(initial, { ...REQUEST, epoch: initial.epoch, sender: initial.sender });
  const gate = profile === 'unknown'
    ? departGate(reserved.state, { ...REQUEST, epoch: initial.epoch, sender: initial.sender }).state
    : reserved.state;
  return { phase: 'active', version: 0, project: PROJECT, mission: MISSION, gate, closure: null };
}

// Fabricated policy fixture, used only by the harness. A UI message cannot mint a grant.
export function fixtureLifecycleGrant(state, principal, action) {
  if (!ROUTES.includes(action) || ![OWNER, READER].includes(principal) ||
      (principal === READER && action !== 'read')) return null;
  return { kind: 'fixture:lifecycle-grant', principal, project: state.project,
    mission: state.mission, action, version: state.version, epoch: state.gate.epoch, revoked: false };
}

function allowed(state, context, action, command) {
  const grant = context?.grant;
  return [OWNER, READER].includes(context?.principal) && (action === 'read' || context.principal === OWNER) &&
    context.project === PROJECT && state.project === PROJECT && state.mission === MISSION &&
    command?.mission === MISSION && command.version === state.version &&
    grant?.kind === 'fixture:lifecycle-grant' && grant.principal === context.principal &&
    grant.project === state.project && grant.mission === state.mission && grant.action === action &&
    grant.version === state.version && grant.epoch === state.gate.epoch && grant.revoked === false;
}

function projection(state) {
  return { mission: state.mission, phase: state.phase, version: state.version,
    budget: { ...state.gate.budget },
    evidence: state.gate.intent?.status ?? 'not-attempted',
    closure: state.gate.oldSenderClosed ? 'fixture-closed' : 'not-proven',
    operational: false, externalEffects: 0 };
}

// Internal pure dispatcher shared by the two adapter shapes below.
function dispatch(state, context, command) {
  const action = command?.type === 'mission-read' ? 'read'
    : command?.type === 'mission-control' ? command.action : null;
  if (!ROUTES.includes(action) || !allowed(state, context, action, command)) return deny(state);
  if (action === 'read') return { state, response: { status: 'read', ...projection(state) } };
  if (action === 'suspend' || action === 'stop') {
    if (state.phase !== 'active' && !(action === 'stop' && state.phase === 'suspended')) return deny(state);
    const gate = stopGate(state.gate).state;
    const next = { ...state, version: state.version + 1,
      phase: action === 'suspend' ? 'suspended' : 'stopped', gate,
      closure: state.gate.stopped ? state.closure : null };
    return { state: next, response: { status: 'control-recorded', ...projection(next) } };
  }
  if (action === 'resume') {
    if (!['suspended', 'stopped'].includes(state.phase) || !state.closure) return deny(state);
    const resumed = resumeGate(state.gate, state.closure, {
      kind: 'fixture:resume-authorization', principal: context.principal,
      epoch: state.gate.epoch, sender: state.closure.newSender,
    });
    if (resumed.outcome !== 'resumed') return deny(state);
    const next = { ...state, version: state.version + 1, phase: 'active', gate: resumed.state, closure: null };
    return { state: next, response: { status: 'control-recorded', ...projection(next) } };
  }
  return deny(state);
}

export function conversationMissionFixture(state, context, input) {
  if (typeof input === 'string') return { state, response: { status: 'clarification-required' } };
  return dispatch(state, context, input);
}

export function dashboardMissionFixture(state, context, input) {
  if (input?.view === 'mission') return dispatch(state, context,
    { type: 'mission-read', mission: input.id, version: input.version });
  if (input?.control === 'mission') return dispatch(state, context,
    { type: 'mission-control', mission: input.id, version: input.version, action: input.value });
  return deny(state);
}

// Separate trusted evidence harness, not a route on either UI. It fabricates
// closure and terminal observations solely for the fixed local fixture.
export function fixtureRecordMissionEvidence(state, disposition = 'unknown') {
  if (!['suspended', 'stopped'].includes(state.phase) || !state.gate.stopped ||
      !['unknown', 'applied', 'known-no-effect'].includes(disposition)) return deny(state);
  const proof = state.closure ?? { observer: 'fixture:independent-observer', kind: 'fixture:old-sender-closed',
    epoch: state.gate.epoch, oldSender: state.gate.sender, newSender: 'fixture:sender-b' };
  if (state.gate.oldSenderClosed && (!state.closure || disposition === 'unknown' ||
      state.gate.intent?.status !== 'unknown')) return deny(state);
  const closed = state.gate.oldSenderClosed ? { state: state.gate, outcome: 'closed' }
    : recordClosureGate(state.gate, proof);
  if (closed.outcome !== 'closed') return deny(state);
  const observation = closed.state.intent?.status === 'unknown' && disposition !== 'unknown'
    ? observeGate(closed.state, { ...REQUEST, kind: 'fixture:terminal-observation',
      observer: proof.observer, epoch: closed.state.intent.epoch, disposition,
      actual: disposition === 'applied' ? 15 : 0 }) : closed;
  if (!['closed', 'reconciled'].includes(observation.outcome)) return deny(state);
  const next = { ...state, version: state.version + 1, gate: observation.state, closure: proof };
  return { state: next, response: { status: 'fixture-evidence-recorded', ...projection(next) } };
}
