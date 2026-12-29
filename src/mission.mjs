// Local simulation only: no I/O, clock, credentials, or operative grants.
const ACTION = 'simulate:plan';
const RECONCILE = 'simulate:reconcile';
const LAYERS = ['instance', 'project', 'mission'];

/** Create fresh state for a bounded, single-process fixture. */
export function createFixture(limit) {
  if (!Number.isSafeInteger(limit) || limit < 0) throw new RangeError('invalid fixture limit');
  return { limit, reserved: 0, spent: 0, entries: new Map(), closedSenders: new Set() };
}

function validText(value) {
  return typeof value === 'string' && value.length > 0;
}

function admitted(request, grants, now, action = ACTION) {
  if (!request || !Number.isSafeInteger(now) || now < 0 ||
      !['principal', 'instance', 'project', 'mission', 'key', 'digest', 'sender'].every(k => validText(request[k])) ||
      !Number.isSafeInteger(request.epoch) || request.epoch < 1 ||
      request.action !== action || !Number.isSafeInteger(request.amount) || request.amount <= 0 ||
      !Array.isArray(grants) || grants.length !== LAYERS.length) return false;

  return LAYERS.every((layer, index) => {
    const matches = grants.filter(grant => grant?.layer === layer);
    if (matches.length !== 1) return false;
    const grant = matches[0];
    return grant.principal === request.principal && grant.action === action &&
      grant.sender === request.sender && grant.epoch === request.epoch &&
      grant.revoked === false && Number.isSafeInteger(grant.from) &&
      Number.isSafeInteger(grant.until) && grant.from <= now && now < grant.until &&
      grant.scope && LAYERS.slice(0, index + 1).every(key => grant.scope[key] === request[key]);
  });
}

function keyOf(request) {
  return JSON.stringify([request.principal, ...LAYERS.map(layer => request[layer]), request.key]);
}

// The declared fixture sender and epoch are pinned to this intention; not a real fence.
function senderKey(request) {
  return JSON.stringify([request.sender, request.epoch]);
}

function matches(entry, request) {
  return entry && entry.digest === request.digest && entry.amount === request.amount &&
    entry.sender === request.sender && entry.epoch === request.epoch;
}

function admittedObserver(request, observer, grants, now, evidence) {
  return request?.action === ACTION && observer && observer.principal !== request.principal &&
    observer.principal !== request.sender &&
    admitted({ ...request, principal: observer.principal, action: RECONCILE }, grants, now, RECONCILE) &&
    evidence?.observer === observer.principal;
}

function boundEvidence(evidence, key, entry) {
  return evidence.correlation === key && evidence.digest === entry.digest &&
    evidence.sender === entry.sender && evidence.epoch === entry.epoch;
}

// Transition result for trusted fixture code only: state and its maps must never be serialized to a caller.
const refusal = state => ({ state, outcome: 'refused' });

/** Reserve at most the fixture budget; do not mutate the supplied state. */
export function reserve(state, request, grants, now) {
  // Always recheck authority before consulting the prior-result map.
  if (!admitted(request, grants, now) || state.closedSenders.has(senderKey(request))) return refusal(state);
  const key = keyOf(request);
  const previous = state.entries.get(key);
  if (previous) {
    if (!matches(previous, request)) return refusal(state);
    return { state, outcome: previous.status };
  }
  if (request.amount > state.limit - state.spent - state.reserved) return refusal(state);
  const entries = new Map(state.entries);
  entries.set(key, { digest: request.digest, amount: request.amount, sender: request.sender,
    epoch: request.epoch, status: 'reserved', reservedAt: now });
  return { state: { ...state, entries, reserved: state.reserved + request.amount }, outcome: 'reserved' };
}

/** Model an uncertain result retaining the full reservation, without transmitting anything. */
export function markUnknown(state, request, grants, now) {
  if (!admitted(request, grants, now) || state.closedSenders.has(senderKey(request))) return refusal(state);
  const key = keyOf(request);
  const entry = state.entries.get(key);
  if (!matches(entry, request)) return refusal(state);
  if (entry.status === 'unknown') return { state, outcome: 'unknown' };
  if (entry.status !== 'reserved' || now < entry.reservedAt) return refusal(state);
  const entries = new Map(state.entries);
  entries.set(key, { ...entry, status: 'unknown', departedAt: now });
  return { state: { ...state, entries }, outcome: 'unknown' };
}

/** Record an ordered closure event. All values are fabricated by the local fixture. */
export function recordClosure(state, request, observer, grants, now, proof) {
  if (!admittedObserver(request, observer, grants, now, proof)) return refusal(state);
  const key = keyOf(request);
  const entry = state.entries.get(key);
  if (!matches(entry, request) || !['unknown', 'reconciled'].includes(entry.status) ||
      proof.kind !== 'fixture:sender-closed' || !boundEvidence(proof, key, entry) ||
      !validText(proof.closureId) || !Number.isSafeInteger(proof.closedAt) ||
      proof.closedAt <= entry.departedAt || proof.closedAt > now) return refusal(state);
  if (entry.closure) {
    return entry.closure.id === proof.closureId && entry.closure.at === proof.closedAt &&
      entry.closure.observer === observer.principal ? { state, outcome: 'closed' } : refusal(state);
  }
  // Recording a stale, retrospectively dated closure is not allowed in this ordered fixture.
  if (entry.status !== 'unknown' || proof.closedAt !== now) return refusal(state);
  const entries = new Map(state.entries);
  entries.set(key, { ...entry, closure: { id: proof.closureId, at: proof.closedAt, observer: observer.principal } });
  const closedSenders = new Set(state.closedSenders);
  closedSenders.add(senderKey(request));
  return { state: { ...state, entries, closedSenders }, outcome: 'closed' };
}

/** A terminal observation after recorded closure; no external attestation is implied. */
export function reconcile(state, request, observer, grants, now, evidence) {
  if (!admittedObserver(request, observer, grants, now, evidence)) return refusal(state);
  const key = keyOf(request);
  const entry = state.entries.get(key);
  if (!matches(entry, request) || !entry.closure ||
      evidence.kind !== 'fixture:terminal-observation' || !boundEvidence(evidence, key, entry) ||
      evidence.closureId !== entry.closure.id || observer.principal !== entry.closure.observer ||
      !Number.isSafeInteger(evidence.observedAt) || evidence.observedAt <= entry.closure.at ||
      evidence.observedAt > now || !Number.isSafeInteger(evidence.actual) ||
      evidence.actual < 0 || evidence.actual > entry.amount ||
      !['known-no-effect', 'applied'].includes(evidence.result) ||
      (evidence.result === 'known-no-effect' && evidence.actual !== 0)) return refusal(state);
  if (entry.status === 'reconciled') {
    return entry.actual === evidence.actual && entry.result === evidence.result &&
      entry.observedAt === evidence.observedAt
      ? { state, outcome: 'reconciled' } : refusal(state);
  }
  // A residual or missing/ambiguous observation is refused with its entire bound retained.
  if (entry.status !== 'unknown' || evidence.observedAt !== now) return refusal(state);
  const entries = new Map(state.entries);
  entries.set(key, { ...entry, status: 'reconciled', actual: evidence.actual,
    result: evidence.result, observedAt: evidence.observedAt });
  return {
    state: { ...state, entries, reserved: state.reserved - entry.amount, spent: state.spent + evidence.actual },
    outcome: 'reconciled',
  };
}
