import { createHash } from 'node:crypto';

// Local simulation only: no I/O, clock, credentials, or operative grants.
const ACTION = 'simulate:plan';
const RECONCILE = 'simulate:reconcile';
const LAYERS = ['instance', 'project', 'mission'];

const PHASES = ['proposed', 'active', 'suspended', 'cancelled', 'completed'];
const positive = value => Number.isSafeInteger(value) && value > 0;
const validText = value => typeof value === 'string' && value.length > 0;
const exactKeys = (object, keys) => object && typeof object === 'object' &&
  !Array.isArray(object) && Object.keys(object).length === keys.length &&
  keys.every(key => Object.hasOwn(object, key));
const validVersions = versions => exactKeys(versions, LAYERS) && LAYERS.every(layer => positive(versions[layer]));
const sameVersions = (actual, expected) => validVersions(actual) && validVersions(expected) &&
  LAYERS.every(layer => actual[layer] === expected[layer]);
const sameScope = (actual, expected, keys = LAYERS) => exactKeys(actual, keys) &&
  keys.every(key => validText(expected[key]) && actual[key] === expected[key]);

/** Validate the trusted fixture contract, not a proof of genuine approval. */
function validContract(contract) {
  return exactKeys(contract, ['kind', 'version', 'policyVersions', 'scope', 'goal', 'criteria', 'deliverable',
    'authority', 'executor', 'observer', 'targetDigest', 'targetRevision', 'cap', 'deadline', 'permissions']) &&
    contract.kind === 'fixture:mission-contract' && positive(contract.version) &&
    validVersions(contract.policyVersions) && exactKeys(contract.scope, LAYERS) &&
    LAYERS.every(layer => validText(contract.scope[layer])) &&
    ['goal', 'criteria', 'deliverable', 'authority', 'executor', 'observer', 'targetDigest', 'targetRevision'].every(key => validText(contract[key])) &&
    new Set([contract.authority, contract.executor, contract.observer]).size === 3 &&
    positive(contract.cap) && positive(contract.deadline) &&
    exactKeys(contract.permissions, ['plan', 'reconcile', 'external']) &&
    contract.permissions.plan === ACTION && contract.permissions.reconcile === RECONCILE &&
    contract.permissions.external === false;
}

// Canonical field order, independent of object insertion order. Not an authenticated signature.
export function fixtureContractDigest(contract) {
  if (!validContract(contract)) return null;
  return createHash('sha256').update(JSON.stringify([
    contract.kind, contract.version, LAYERS.map(layer => contract.policyVersions[layer]),
    LAYERS.map(layer => contract.scope[layer]), contract.goal, contract.criteria, contract.deliverable,
    contract.authority, contract.executor, contract.observer, contract.targetDigest, contract.targetRevision,
    contract.cap, contract.deadline, contract.permissions.plan, contract.permissions.reconcile,
    contract.permissions.external,
  ])).digest('hex');
}

/** Construct a bounded trusted fixture snapshot. A phase is not an approval mechanism. */
export function createFixture(limit, contract, phase = 'proposed', stateVersion = 1) {
  if (!Number.isSafeInteger(limit) || limit < 0 || !validContract(contract) ||
      contract.cap > limit || !PHASES.includes(phase) || !positive(stateVersion)) throw new RangeError('invalid fixture contract or limit');
  const current = Object.freeze({ ...contract, scope: Object.freeze({ ...contract.scope }),
    policyVersions: Object.freeze({ ...contract.policyVersions }), permissions: Object.freeze({ ...contract.permissions }) });
  return { limit, contract: current, phase, stateVersion, reserved: 0, spent: 0,
    entries: new Map(), closedSenders: new Set() };
}

function admitted(state, request, grants, now, action = ACTION) {
  const contract = state?.contract;
  if (!validContract(contract) || !PHASES.includes(state.phase) || !positive(state.stateVersion) ||
      !request || !Number.isSafeInteger(now) || now < 0 ||
      !['principal', 'instance', 'project', 'mission', 'key', 'digest', 'sender', 'revision'].every(k => validText(request[k])) ||
      !positive(request.epoch) || request.action !== action ||
      !positive(request.amount) ||
      request.contractDigest !== fixtureContractDigest(contract) ||
      request.contractVersion !== contract.version || request.stateVersion !== state.stateVersion ||
      !sameVersions(request.policyVersions, contract.policyVersions) ||
      !LAYERS.every(layer => request[layer] === contract.scope[layer]) ||
      !Array.isArray(grants) || grants.length !== LAYERS.length) return false;

  if (action === ACTION) {
    if (state.phase !== 'active' || now >= contract.deadline ||
        request.principal !== contract.executor || request.digest !== contract.targetDigest ||
        request.revision !== contract.targetRevision || request.amount > contract.cap) return false;
  } else if (action === RECONCILE) {
    // No new engagement: the current independent observer may account for an existing intention.
    // The historical digest and versions are checked against the entry, not inferred from current policy.
    if (!['active', 'suspended', 'cancelled', 'completed'].includes(state.phase) ||
        request.principal !== contract.observer) return false;
  } else return false;

  return LAYERS.every((layer, index) => {
    const matches = grants.filter(grant => grant?.layer === layer);
    if (matches.length !== 1) return false;
    const grant = matches[0];
    const keys = LAYERS.slice(0, index + 1);
    return grant.principal === request.principal && grant.action === action &&
      grant.sender === request.sender && grant.epoch === request.epoch &&
      grant.contractVersion === contract.version && grant.contractDigest === request.contractDigest &&
      grant.stateVersion === state.stateVersion &&
      sameVersions(grant.policyVersions, contract.policyVersions) &&
      grant.revoked === false && Number.isSafeInteger(grant.from) &&
      Number.isSafeInteger(grant.until) && grant.from <= now && now < grant.until &&
      sameScope(grant.scope, request, keys);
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
    entry.sender === request.sender && entry.epoch === request.epoch &&
    entry.contractVersion === request.contractVersion && entry.contractDigest === request.contractDigest &&
    entry.revision === request.revision && entry.stateVersion === request.stateVersion &&
    sameVersions(entry.policyVersions, request.policyVersions);
}

function admittedObserver(state, request, observer, grants, now, evidence) {
  return request?.action === ACTION && observer && observer.principal !== request.principal &&
    observer.principal !== request.sender &&
    admitted(state, { ...request, principal: observer.principal, action: RECONCILE,
      contractVersion: observer.contractVersion, contractDigest: observer.contractDigest, stateVersion: observer.stateVersion,
      policyVersions: observer.policyVersions }, grants, now, RECONCILE) &&
    evidence?.observer === observer.principal;
}

function boundEvidence(evidence, key, entry) {
  return evidence.correlation === key && evidence.digest === entry.digest &&
    evidence.sender === entry.sender && evidence.epoch === entry.epoch &&
    evidence.contractVersion === entry.contractVersion && evidence.contractDigest === entry.contractDigest &&
    evidence.revision === entry.revision && evidence.stateVersion === entry.stateVersion &&
    sameVersions(evidence.policyVersions, entry.policyVersions);
}

// Transition result for trusted fixture code only: state and its maps must never be serialized to a caller.
const refusal = state => ({ state, outcome: 'refused' });

/** Reserve at most the fixture budget; do not mutate the supplied state. */
export function reserve(state, request, grants, now) {
  // Always recheck authority before consulting the prior-result map.
  if (!admitted(state, request, grants, now) || state.closedSenders.has(senderKey(request))) return refusal(state);
  const key = keyOf(request);
  const previous = state.entries.get(key);
  if (previous) {
    if (!matches(previous, request)) return refusal(state);
    return { state, outcome: previous.status };
  }
  if (request.amount > Math.min(state.limit, state.contract.cap) - state.spent - state.reserved) return refusal(state);
  const entries = new Map(state.entries);
  entries.set(key, { digest: request.digest, amount: request.amount, sender: request.sender,
    epoch: request.epoch, contractVersion: request.contractVersion, contractDigest: request.contractDigest,
    stateVersion: request.stateVersion,
    revision: request.revision,
    policyVersions: Object.freeze({ ...request.policyVersions }), status: 'reserved', reservedAt: now });
  return { state: { ...state, entries, reserved: state.reserved + request.amount }, outcome: 'reserved' };
}

/** Model an uncertain result retaining the full reservation, without transmitting anything. */
export function markUnknown(state, request, grants, now) {
  if (!admitted(state, request, grants, now) || state.closedSenders.has(senderKey(request))) return refusal(state);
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
  if (!admittedObserver(state, request, observer, grants, now, proof)) return refusal(state);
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
  if (!admittedObserver(state, request, observer, grants, now, evidence)) return refusal(state);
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
