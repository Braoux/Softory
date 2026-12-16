// Local simulation only: no I/O, clock, credentials, or operative grants.
const ACTION = 'simulate:plan';
const RECONCILE = 'simulate:reconcile';
const LAYERS = ['instance', 'project', 'mission'];

/** Create fresh state for a bounded, single-process fixture. */
export function createFixture(limit) {
  if (!Number.isSafeInteger(limit) || limit < 0) throw new RangeError('invalid fixture limit');
  return { limit, reserved: 0, spent: 0, entries: new Map() };
}

function validText(value) {
  return typeof value === 'string' && value.length > 0;
}

function admitted(request, grants, now, action = ACTION) {
  if (!request || !Number.isSafeInteger(now) || now < 0 ||
      !['principal', 'instance', 'project', 'mission', 'key', 'digest'].every(k => validText(request[k])) ||
      request.action !== action || !Number.isSafeInteger(request.amount) || request.amount <= 0 ||
      !Array.isArray(grants) || grants.length !== LAYERS.length) return false;

  return LAYERS.every((layer, index) => {
    const matches = grants.filter(grant => grant?.layer === layer);
    if (matches.length !== 1) return false;
    const grant = matches[0];
    return grant.principal === request.principal && grant.action === action &&
      grant.revoked === false && Number.isSafeInteger(grant.from) &&
      Number.isSafeInteger(grant.until) && grant.from <= now && now < grant.until &&
      grant.scope && LAYERS.slice(0, index + 1).every(key => grant.scope[key] === request[key]);
  });
}

function keyOf(request) {
  return JSON.stringify([request.principal, ...LAYERS.map(layer => request[layer]), request.key]);
}

// Transition result for trusted fixture code only: state and its maps must never be serialized to a caller.
const refusal = state => ({ state, outcome: 'refused' });

/** Reserve at most the fixture budget; do not mutate the supplied state. */
export function reserve(state, request, grants, now) {
  // Always recheck authority before consulting the prior-result map.
  if (!admitted(request, grants, now)) return refusal(state);
  const key = keyOf(request);
  const previous = state.entries.get(key);
  if (previous) {
    if (previous.digest !== request.digest || previous.amount !== request.amount) return refusal(state);
    return { state, outcome: previous.status };
  }
  if (request.amount > state.limit - state.spent - state.reserved) return refusal(state);
  const entries = new Map(state.entries);
  entries.set(key, { digest: request.digest, amount: request.amount, status: 'reserved' });
  return { state: { ...state, entries, reserved: state.reserved + request.amount }, outcome: 'reserved' };
}

/** Model an uncertain result retaining the full reservation, without transmitting anything. */
export function markUnknown(state, request, grants, now) {
  if (!admitted(request, grants, now)) return refusal(state);
  const key = keyOf(request);
  const entry = state.entries.get(key);
  if (!entry || entry.digest !== request.digest || entry.amount !== request.amount) return refusal(state);
  if (entry.status === 'unknown') return { state, outcome: 'unknown' };
  if (entry.status !== 'reserved') return refusal(state);
  const entries = new Map(state.entries);
  entries.set(key, { ...entry, status: 'unknown' });
  return { state: { ...state, entries }, outcome: 'unknown' };
}

/** Model typed, correlated synthetic evidence; this is not a trusted attestation. */
export function reconcile(state, request, observer, grants, now, evidence) {
  if (!request || !observer || observer.principal === request.principal ||
      !admitted({ ...request, principal: observer.principal, action: RECONCILE }, grants, now, RECONCILE) ||
      evidence?.observer !== observer.principal) return refusal(state);
  const key = keyOf(request);
  const entry = state.entries.get(key);
  if (!entry || entry.digest !== request.digest || entry.amount !== request.amount ||
      evidence?.kind !== 'fixture:observation' || evidence.correlation !== key ||
      evidence.digest !== entry.digest ||
      !Number.isSafeInteger(evidence.actual) || evidence.actual < 0 || evidence.actual > entry.amount ||
      !['known-no-effect', 'applied', 'residual'].includes(evidence.result) ||
      (evidence.result === 'known-no-effect' && evidence.actual !== 0)) return refusal(state);
  if (entry.status === 'reconciled') {
    return entry.actual === evidence.actual && entry.result === evidence.result
      ? { state, outcome: 'reconciled' } : refusal(state);
  }
  if (entry.status !== 'unknown') return refusal(state);
  const entries = new Map(state.entries);
  entries.set(key, { ...entry, status: 'reconciled', actual: evidence.actual, result: evidence.result });
  return {
    state: { ...state, entries, reserved: state.reserved - entry.amount, spent: state.spent + evidence.actual },
    outcome: 'reconciled',
  };
}
