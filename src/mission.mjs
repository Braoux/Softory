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

/** A synthetic owner stop must match the current administrative snapshot; no resume operation exists. */
export function stopMissionFixture(state, command, permit, now) {
  const contract = state?.contract;
  if (!validContract(contract) || state.phase !== 'active' || !positive(state.stateVersion) ||
      state.stateVersion >= Number.MAX_SAFE_INTEGER || !Number.isSafeInteger(now) || now < 0 ||
      !command || !permit || command.kind !== 'fixture:stop-mission' || permit.action !== command.kind ||
      command.principal !== contract.authority || permit.principal !== command.principal ||
      permit.revoked !== false || !Number.isSafeInteger(permit.from) || !Number.isSafeInteger(permit.until) ||
      permit.from > now || now >= permit.until ||
      ![command, permit].every(value => sameScope(value.scope, contract.scope) &&
        value.contractVersion === contract.version && value.contractDigest === fixtureContractDigest(contract) &&
        value.stateVersion === state.stateVersion && sameVersions(value.policyVersions, contract.policyVersions))) return refusal(state);
  if (!validMissionSnapshot(state)) return refusal(state);
  const entries = new Map(state.entries);
  let released = 0;
  for (const [key, entry] of entries) {
    if (now < Math.max(entry.reservedAt, entry.departedAt ?? 0, entry.closure?.at ?? 0,
      entry.observedAt ?? 0, entry.cancelledAt ?? 0)) return refusal(state);
    // Sender declaration is ordered before any possible handoff in this local model.
    if (entry.status !== 'reserved') continue;
    if (now < entry.reservedAt) return refusal(state);
    released += entry.amount;
    entries.set(key, { ...entry, status: 'cancelled-before-departure', cancelledAt: now });
  }
  return { state: { ...state, entries, phase: 'suspended', stateVersion: state.stateVersion + 1,
    reserved: state.reserved - released }, outcome: 'stopped' };
}

const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
const noLaterVersions = (older, newer) => validVersions(older) && validVersions(newer) &&
  LAYERS.every(layer => older[layer] <= newer[layer]);

function validMissionSnapshot(state) {
  if (!state || !validContract(state.contract) || !PHASES.includes(state.phase) || !positive(state.stateVersion) ||
      !nonnegative(state.limit) || state.contract.cap > state.limit || !nonnegative(state.reserved) ||
      !nonnegative(state.spent) || !(state.entries instanceof Map) || !(state.closedSenders instanceof Set) ||
      (state.phase === 'proposed' && state.entries.size !== 0)) return false;
  let reserved = 0, spent = 0;
  for (const [key, entry] of state.entries) {
    let identity;
    try { identity = JSON.parse(key); } catch { return false; }
    if (!Array.isArray(identity) || identity.length !== 5 || !identity.every(validText) || key !== JSON.stringify(identity) ||
        !LAYERS.every((layer, index) => identity[index + 1] === state.contract.scope[layer]) ||
        !entry || !positive(entry.amount) || !validText(entry.digest) || !validText(entry.revision) ||
        !validText(entry.sender) || !positive(entry.epoch) || !positive(entry.contractVersion) ||
        entry.contractVersion > state.contract.version || !positive(entry.stateVersion) ||
        entry.stateVersion > state.stateVersion || !validText(entry.contractDigest) ||
        !noLaterVersions(entry.policyVersions, state.contract.policyVersions) || !nonnegative(entry.reservedAt)) return false;
    const departed = ['unknown', 'reconciled'].includes(entry.status);
    if (departed ? !nonnegative(entry.departedAt) || entry.departedAt < entry.reservedAt : entry.departedAt !== undefined) return false;
    if (entry.closure && (!departed || !validText(entry.closure.id) || !validText(entry.closure.observer) ||
        entry.closure.observer === identity[0] || entry.closure.observer === entry.sender ||
        !nonnegative(entry.closure.at) || entry.closure.at <= entry.departedAt ||
        !state.closedSenders.has(senderKey(entry)))) return false;
    if (entry.status !== 'reconciled' && ['actual', 'result', 'observedAt'].some(field => entry[field] !== undefined)) return false;
    if (entry.status !== 'cancelled-before-departure' && entry.cancelledAt !== undefined) return false;
    if (entry.status === 'reserved' || entry.status === 'unknown') reserved += entry.amount;
    else if (entry.status === 'cancelled-before-departure') {
      if (!nonnegative(entry.cancelledAt) || entry.cancelledAt < entry.reservedAt) return false;
    } else if (entry.status === 'reconciled') {
      if (!entry.closure || !nonnegative(entry.observedAt) || entry.observedAt <= entry.closure.at ||
          !nonnegative(entry.actual) || entry.actual > entry.amount ||
          !['applied', 'known-no-effect'].includes(entry.result) || (entry.result === 'known-no-effect' && entry.actual !== 0)) return false;
      spent += entry.actual;
    } else return false;
    if (!nonnegative(reserved) || !nonnegative(spent) || reserved + spent > state.limit) return false;
  }
  return reserved === state.reserved && spent === state.spent;
}

function sameOrigin(older, newer) {
  return ['amount', 'digest', 'revision', 'sender', 'epoch', 'contractVersion', 'contractDigest', 'stateVersion', 'reservedAt']
    .every(key => older[key] === newer[key]) && sameVersions(older.policyVersions, newer.policyVersions);
}

function preservedIntent(older, newer) {
  if (!newer || !sameOrigin(older, newer)) return false;
  if (older.status === 'reserved') return ['reserved', 'unknown', 'reconciled', 'cancelled-before-departure'].includes(newer.status);
  if (older.status === 'cancelled-before-departure') return newer.status === older.status && newer.cancelledAt === older.cancelledAt;
  if (older.departedAt !== newer.departedAt ||
      (older.closure && (!newer.closure || ['id', 'at', 'observer'].some(key => newer.closure[key] !== older.closure[key])))) return false;
  if (older.status === 'unknown') return ['unknown', 'reconciled'].includes(newer.status);
  return older.status === 'reconciled' && newer.status === older.status &&
    ['actual', 'result', 'observedAt'].every(key => older[key] === newer[key]);
}

/** Recover a synthetic ledger from the trusted current source, not a proof of durable freshness. */
export function restoreMissionFixture(saved, current) {
  if (!validMissionSnapshot(saved) || !validMissionSnapshot(current) ||
      saved.limit !== current.limit || !sameScope(saved.contract.scope, current.contract.scope) ||
      current.stateVersion < saved.stateVersion || current.stateVersion >= Number.MAX_SAFE_INTEGER ||
      current.contract.version < saved.contract.version ||
      !noLaterVersions(saved.contract.policyVersions, current.contract.policyVersions) ||
      (saved.contract.version === current.contract.version &&
        fixtureContractDigest(saved.contract) !== fixtureContractDigest(current.contract)) ||
      [...saved.entries].some(([key, entry]) => !preservedIntent(entry, current.entries.get(key))) ||
      [...saved.closedSenders].some(key => !current.closedSenders.has(key))) return null;
  const entries = new Map([...current.entries].map(([key, entry]) => [key, {
    ...entry, policyVersions: Object.freeze({ ...entry.policyVersions }),
    ...(entry.closure ? { closure: { ...entry.closure } } : {}),
  }]));
  const contract = createFixture(current.limit, current.contract, 'suspended', current.stateVersion + 1).contract;
  // Retain every cost/reservation/closure of the current source; do not resurrect old grants or replay actions.
  return { ...current, contract, phase: 'suspended', stateVersion: current.stateVersion + 1,
    entries, closedSenders: new Set(current.closedSenders) };
}
