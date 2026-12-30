// Pure accounting fixture only. No authority, transport, clock or persistent storage.
// This module tests envelope conservation, not the authenticity of settlement evidence.
const CHILDREN = ['fixture:child-a', 'fixture:child-b'];
const units = n => Number.isSafeInteger(n) && n >= 0;
const text = value => typeof value === 'string' && value.length > 0;
const refuse = state => ({ state, outcome: 'refused' });
const updateChild = (state, id, child, outcome) => ({
  state: { ...state, children: new Map(state.children).set(id, child) }, outcome,
});

export function createAllocationFixture() {
  return { limit: 100, children: new Map() };
}

export function allocationView(state) {
  let committed = 0, spent = 0, reserved = 0;
  for (const child of state.children.values()) {
    committed += child.closed ? child.spent : child.cap;
    spent += child.spent;
    reserved += child.reserved;
  }
  return { limit: state.limit, committed, spent, reserved, available: state.limit - committed };
}

export function allocateChild(state, id, cap) {
  if (!CHILDREN.includes(id) || !units(cap) || cap === 0) return refuse(state);
  const former = state.children.get(id);
  if (former) return !former.closed && former.cap === cap
    ? { state, outcome: 'allocated' } : refuse(state);
  if (cap > allocationView(state).available) return refuse(state);
  return updateChild(state, id, { cap, spent: 0, reserved: 0, closed: false, intents: new Map() }, 'allocated');
}

function validIntent(request) {
  return request && text(request.key) && text(request.digest) && units(request.amount) && request.amount > 0;
}

export function reserveChild(state, id, request) {
  const child = state.children.get(id);
  if (!child || child.closed || !validIntent(request)) return refuse(state);
  const former = child.intents.get(request.key);
  if (former) return former.digest === request.digest && former.amount === request.amount
    ? { state, outcome: former.status } : refuse(state);
  if (request.amount > child.cap - child.spent - child.reserved) return refuse(state);
  const intents = new Map(child.intents).set(request.key, {
    digest: request.digest, amount: request.amount, status: 'reserved',
  });
  return updateChild(state, id, { ...child, intents, reserved: child.reserved + request.amount }, 'reserved');
}

export function markChildUnknown(state, id, key) {
  const child = state.children.get(id), intent = child?.intents.get(key);
  if (!child || child.closed || !intent) return refuse(state);
  if (intent.status === 'unknown') return { state, outcome: 'unknown' };
  if (intent.status !== 'reserved') return refuse(state);
  const intents = new Map(child.intents).set(key, { ...intent, status: 'unknown' });
  return updateChild(state, id, { ...child, intents }, 'unknown');
}

// The fixture supplies a synthetic terminal posting from a separate reconciliation layer.
// No caller-provided field is proof of real fencing or provider finality.
export function postChildSettlement(state, id, key, posting) {
  const child = state.children.get(id), intent = child?.intents.get(key);
  if (!intent || posting?.kind !== 'fixture:terminal-accounting-posting' ||
      posting.child !== id || posting.key !== key || posting.digest !== intent.digest ||
      !text(posting.proofId) || !units(posting.actual) || posting.actual > intent.amount ||
      !['applied', 'known-no-effect'].includes(posting.result) ||
      (posting.result === 'known-no-effect' && posting.actual !== 0)) return refuse(state);
  if (intent.status === 'reconciled') return intent.proofId === posting.proofId &&
    intent.actual === posting.actual && intent.result === posting.result
    ? { state, outcome: 'reconciled' } : refuse(state);
  if (child.closed || intent.status !== 'unknown') return refuse(state);
  // One posting identifier cannot settle two intents, even across siblings.
  for (const entry of state.children.values()) {
    if ([...entry.intents.values()].some(i => i.proofId === posting.proofId)) return refuse(state);
  }
  const intents = new Map(child.intents).set(key, {
    ...intent, status: 'reconciled', proofId: posting.proofId, actual: posting.actual, result: posting.result,
  });
  return updateChild(state, id, { ...child, intents,
    reserved: child.reserved - intent.amount, spent: child.spent + posting.actual }, 'reconciled');
}

export function closeChild(state, id) {
  const child = state.children.get(id);
  if (!child) return refuse(state);
  if (child.closed) return { state, outcome: 'closed' };
  if (child.reserved !== 0 || [...child.intents.values()].some(i => i.status !== 'reconciled')) return refuse(state);
  return updateChild(state, id, { ...child, closed: true }, 'closed');
}
