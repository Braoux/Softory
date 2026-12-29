// Synthetic, single-process ordering model only. No transport, I/O, clock, grants,
// durable lock, worker or effect. A caller must not mistake this for an enforcement gate.
const CAP = 40;
const OBSERVER = 'fixture:independent-observer';
const REQUEST = Object.freeze({ key: 'fixture:one', digest: 'fixture:digest', amount: CAP });
const SENDER = 'fixture:sender-a';
const NEXT_SENDER = 'fixture:sender-b';
const result = (state, outcome) => ({ state, outcome });
const denied = state => result(state, 'refused');
const current = (state, command) => !state.stopped && command?.epoch === state.epoch &&
  command.sender === state.sender;
const bound = (command, intent) => command?.key === intent.key && command.digest === intent.digest;

export function createGateFixture() {
  return { epoch: 1, sender: SENDER, stopped: false, intent: null, budget: { limit: 100, reserved: 0, spent: 0 } };
}

export function reserveGate(state, command) {
  if (!current(state, command) || !bound(command, REQUEST) || command.amount !== CAP) return denied(state);
  if (state.intent) return denied(state);
  return result({ ...state, intent: { ...REQUEST, status: 'reserved', epoch: state.epoch },
    budget: { ...state.budget, reserved: CAP } }, 'reserved');
}

export function departGate(state, command) {
  if (!current(state, command) || state.intent?.status !== 'reserved' || !bound(command, state.intent) ||
      state.intent.epoch !== state.epoch) return denied(state);
  // Model the durable declaration before any possible handoff: a crash here is uncertain.
  // Never infer that the external effect actually happened.
  return result({ ...state, intent: { ...state.intent, status: 'unknown' } }, 'unknown');
}

export function stopGate(state) {
  if (state.stopped) return result(state, 'stopped');
  const before = state.intent?.status === 'reserved';
  return result({ ...state, stopped: true, epoch: state.epoch + 1,
    intent: before ? { ...state.intent, status: 'refused-before-departure' } : state.intent,
    budget: before ? { ...state.budget, reserved: 0 } : state.budget }, 'stopped');
}

// Model a separately authorized observation, which is not the former sender's authority.
export function observeGate(state, evidence) {
  if (state.intent?.status !== 'unknown' || evidence?.observer !== OBSERVER ||
      !bound(evidence, state.intent) || evidence.epoch !== state.intent.epoch ||
      !['applied', 'known-no-effect'].includes(evidence.disposition) ||
      !Number.isSafeInteger(evidence.actual) || evidence.actual < 0 || evidence.actual > CAP ||
      (evidence.disposition === 'known-no-effect' && evidence.actual !== 0)) return denied(state);
  return result({ ...state, intent: { ...state.intent, status: 'reconciled',
    disposition: evidence.disposition, actual: evidence.actual },
    budget: { ...state.budget, reserved: 0, spent: evidence.actual } }, 'reconciled');
}

// The evidence is explicitly fabricated for a fixture, not a fencing proof in production.
export function resumeGate(state, proof, authorization) {
  if (!state.stopped || state.intent?.status === 'unknown' || proof?.observer !== OBSERVER ||
      proof.kind !== 'fixture:old-sender-closed' || proof.epoch !== state.epoch ||
      proof.oldSender !== state.sender || proof.newSender !== NEXT_SENDER ||
      proof.oldSender === proof.newSender || authorization?.kind !== 'fixture:resume-authorization' ||
      authorization.principal !== 'fixture:owner' || authorization.epoch !== state.epoch ||
      authorization.sender !== proof.newSender) return denied(state);
  return result({ ...state, stopped: false, sender: NEXT_SENDER }, 'resumed');
}

export function runGateScenario(kind) {
  const request = { ...REQUEST, epoch: 1, sender: SENDER };
  const initially = reserveGate(createGateFixture(), request);
  const proof = { observer: OBSERVER, kind: 'fixture:old-sender-closed', epoch: 2,
    oldSender: SENDER, newSender: NEXT_SENDER };
  const authorization = { kind: 'fixture:resume-authorization', principal: 'fixture:owner', epoch: 2, sender: NEXT_SENDER };
  const before = kind === 'stop-before';
  const stopped = stopGate(before ? initially.state : departGate(initially.state, request).state).state;
  const old = departGate(stopped, request);
  const prematureResume = resumeGate(stopped, proof, authorization);
  const noProof = resumeGate(stopped, undefined, authorization);
  const noAuthorization = resumeGate(stopped, proof, undefined);
  const observed = kind === 'stop-after-observed' ? observeGate(stopped, {
    ...REQUEST, epoch: 1, observer: OBSERVER, disposition: 'applied', actual: 15,
  }) : { state: stopped, outcome: 'not-attempted' };
  const resumed = resumeGate(observed.state, proof, authorization);
  return { mode: 'simulation', operational: false, externalEffects: 0, scenario: kind,
    oldSender: old.outcome, resumeWithoutProof: noProof.outcome, resumeWithoutAuthorization: noAuthorization.outcome,
    resumeBeforeObservation: prematureResume.outcome, observation: observed.outcome,
    resume: resumed.outcome, status: resumed.state.intent.status, budget: resumed.state.budget,
    epoch: resumed.state.epoch, stopped: resumed.state.stopped };
}
