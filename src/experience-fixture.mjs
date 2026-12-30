import { createHash } from 'node:crypto';
import { projectRecord, projectBackupRecord, recordDigest } from './memory-fixture.mjs';

// Synthetic experience records only. Current authority/evidence are trusted fixture inputs,
// not authenticated storage, and a proposed lesson or contestation never grants permissions.
const ID = /^[a-z][a-z0-9-]{0,62}$/u;
const DEPTH = { institution: 1, project: 1, agent: 2, mission: 2, work: 3 };
const id = value => typeof value === 'string' && ID.test(value);
const version = value => Number.isSafeInteger(value) && value > 0;
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const own = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const scope = value => own(value, ['kind', 'path']) && Object.hasOwn(DEPTH, value.kind) && Array.isArray(value.path) &&
  value.path.length === DEPTH[value.kind] && Array.from(value.path).every(id);
const sameScope = (left, right) => scope(left) && scope(right) && left.kind === right.kind &&
  left.path.every((part, index) => part === right.path[index]);
const scopeCopy = value => ({ kind: value.kind, path: [...value.path] });
const scopeTuple = value => [value.kind, value.path];
const ref = record => ({ id: record.id, revision: record.revision, digest: recordDigest(record) });
const validRef = value => own(value, ['id', 'revision', 'digest']) && id(value.id) &&
  version(value.revision) && hex(value.digest);
const sameRef = (left, right) => validRef(left) && validRef(right) &&
  left.id === right.id && left.revision === right.revision && left.digest === right.digest;
const referenceTuple = value => [value.id, value.revision, value.digest];
const headFor = record => ({ recordId: record.id, scope: scopeCopy(record.scope),
  revision: record.revision, recordDigest: recordDigest(record) });

const RULES = Object.freeze({
  'fixture:contest': { permission: 'contest', evidenceKind: 'fixture:contradiction-observation',
    outcome: 'contradiction-observed', status: 'contested' },
  'fixture:record-feedback': { permission: 'record-feedback', evidenceKind: 'fixture:significant-failure',
    outcome: 'failed', status: 'hypothesis' },
});
const ruleFor = kind => Object.hasOwn(RULES, kind) ? RULES[kind] : null;
const safeNote = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
const denyWrite = current => ({ current, disposition: 'denied' });
const denyRead = () => ({ disposition: 'denied' });

function available(current) {
  return current?.authoritative === true && version(current.policyVersion) &&
    ['grants', 'revokedGrantIds', 'tombstones', 'evidence', 'recordHeads',
      'experienceEvidence', 'experienceEvents'].every(key => Array.isArray(current[key]));
}

function allowed(current, actorId, grantId, destination, permission) {
  if (!id(actorId) || !id(grantId)) return false;
  const matches = current.grants.filter(grant => grant?.id === grantId);
  return matches.length === 1 && matches[0].actorId === actorId &&
    matches[0].permission === permission && matches[0].policyVersion === current.policyVersion &&
    sameScope(matches[0].scope, destination) && !current.revokedGrantIds.includes(grantId);
}

function currentHead(current, reference, destination) {
  if (!validRef(reference) || current.tombstones.some(entry =>
    entry?.recordId === reference.id && sameScope(entry.scope, destination))) return false;
  const matches = current.recordHeads.filter(head =>
    head?.recordId === reference.id && sameScope(head.scope, destination));
  return matches.length === 1 && matches[0].revision === reference.revision &&
    matches[0].recordDigest === reference.digest;
}

function evidenceFor(current, kind, evidenceId, evidenceRevision, before, destination) {
  if (!id(evidenceId) || !version(evidenceRevision) || !validRef(before)) return null;
  const matches = current.experienceEvidence.filter(item => item?.id === evidenceId);
  const rule = ruleFor(kind), item = matches[0];
  if (!rule || matches.length !== 1 || item.kind !== rule.evidenceKind || item.valid !== true ||
      item.revision !== evidenceRevision || !sameScope(item.scope, destination) ||
      !sameRef(item.target, before) || item.outcome !== rule.outcome ||
      !id(item.source) || !version(item.sourceRevision) ||
      (kind === 'fixture:record-feedback' && item.significant !== true)) return null;
  return { id: item.id, revision: item.revision, source: item.source, sourceRevision: item.sourceRevision,
    outcome: item.outcome, digest: digest([item.id, item.revision, item.kind, item.valid,
      scopeTuple(item.scope), referenceTuple(item.target), item.outcome, item.significant === true,
      item.source, item.sourceRevision]) };
}

const EVIDENCE_KEYS = ['id', 'revision', 'source', 'sourceRevision', 'outcome', 'digest'];
const sameEvidence = (a, b) => own(a, EVIDENCE_KEYS) && own(b, EVIDENCE_KEYS) &&
  EVIDENCE_KEYS.every(key => a[key] === b[key]);
const eventId = (kind, actorId, destination, key) =>
  'exp-' + digest([kind, actorId, scopeTuple(destination), key]).slice(0, 56);
const COMMAND_KEYS = ['kind', 'key', 'policyVersion', 'scope', 'target', 'evidenceId', 'evidenceRevision', 'note'];

function validEvent(event) {
  const rule = ruleFor(event?.kind);
  return rule && own(event, ['kind', 'actorId', 'key', 'policyVersion', 'scope',
    'targetBefore', 'targetAfter', 'evidence', 'record']) && id(event.actorId) && id(event.key) && version(event.policyVersion) &&
    scope(event.scope) && validRef(event.targetBefore) && validRef(event.targetAfter) &&
    own(event.evidence, EVIDENCE_KEYS) && id(event.evidence.id) && version(event.evidence.revision) &&
    id(event.evidence.source) && version(event.evidence.sourceRevision) &&
    hex(event.evidence.digest) && event.evidence.outcome === rule.outcome &&
    own(event.record, ['id', 'scope', 'revision', 'status', 'provenance', 'statement']) &&
    own(event.record.provenance, ['source', 'revision']) &&
    event.record.id === eventId(event.kind, event.actorId, event.scope, event.key) &&
    event.record.revision === 1 && sameScope(event.record.scope, event.scope) &&
    event.record.status === rule.status && event.record.provenance?.source === event.evidence.source &&
    event.record.provenance.revision === event.evidence.sourceRevision && safeNote(event.record.statement) &&
    event.record.proof === undefined &&
    (event.kind === 'fixture:contest'
      ? event.targetBefore.id === event.targetAfter.id && event.targetAfter.revision === event.targetBefore.revision + 1
      : sameRef(event.targetBefore, event.targetAfter));
}

function eventDigest(event) {
  if (!validEvent(event)) return null;
  return digest([event.kind, event.actorId, event.key, event.policyVersion, scopeTuple(event.scope),
    referenceTuple(event.targetBefore), referenceTuple(event.targetAfter),
    EVIDENCE_KEYS.map(key => event.evidence[key]), recordDigest(event.record)]);
}

/** Trusted fixture transition: returned state is internal, not an untrusted caller's view. */
export function recordExperience({ current, target, actorId, readGrantId, writeGrantId, command }) {
  const denied = denyWrite(current);
  const rule = ruleFor(command?.kind);
  if (!available(current) || !rule || !own(command, COMMAND_KEYS) || !id(command.key) ||
      command.policyVersion !== current.policyVersion || !scope(command.scope) || !safeNote(command.note) ||
      !validRef(command.target) || !allowed(current, actorId, writeGrantId, command.scope, rule.permission)) return denied;
  // Check read grant, scope, current head, tombstone, and underlying record evidence before writing.
  const projected = projectRecord({ record: target, actorId, grantId: readGrantId, destination: command.scope, current });
  if (projected.disposition !== 'read' || !sameRef(ref(target), command.target)) return denied;
  if (command.kind === 'fixture:contest' && target.revision >= Number.MAX_SAFE_INTEGER) return denied;
  const evidence = evidenceFor(current, command.kind, command.evidenceId, command.evidenceRevision, command.target, command.scope);
  if (!evidence) return denied;
  const newId = eventId(command.kind, actorId, command.scope, command.key);
  if (current.experienceEvents.some(entry => entry?.recordId === newId && sameScope(entry.scope, command.scope)) ||
      current.recordHeads.some(head => head?.recordId === newId && sameScope(head.scope, command.scope)) ||
      current.tombstones.some(entry => entry?.recordId === newId && sameScope(entry.scope, command.scope))) return denied;
  // Preserving the original statement/provenance is intentional; a contestation is not a new fact.
  const original = { id: target.id, scope: scopeCopy(target.scope), revision: target.revision, status: target.status,
    provenance: { source: target.provenance.source, revision: target.provenance.revision }, statement: target.statement,
    ...(target.proof ? { proof: { id: target.proof.id, revision: target.proof.revision } } : {}) };
  const updatedTarget = command.kind === 'fixture:contest'
    ? { ...original, revision: target.revision + 1, status: 'contested' } : original;
  const record = { id: newId, scope: scopeCopy(command.scope), revision: 1, status: rule.status,
    provenance: { source: evidence.source, revision: evidence.sourceRevision }, statement: command.note };
  const event = { kind: command.kind, actorId, key: command.key, policyVersion: current.policyVersion,
    scope: scopeCopy(command.scope), targetBefore: ref(target), targetAfter: ref(updatedTarget), evidence, record };
  const binding = eventDigest(event);
  if (!binding) return denied;
  const heads = current.recordHeads.map(head => command.kind === 'fixture:contest' &&
      head?.recordId === target.id && sameScope(head.scope, target.scope) ? headFor(updatedTarget) : head);
  const next = { ...current, recordHeads: [...heads, headFor(record)],
    experienceEvents: [...current.experienceEvents, { event, targetRecord: updatedTarget,
      recordId: record.id, scope: scopeCopy(command.scope), digest: binding }] };
  // No change to grants, policy versions, evidence, tombstones, budgets, or action authority.
  return { current: next, disposition: 'recorded', event, updatedTarget };
}

/** Current and backup views both re-evaluate the exact record/event head and evidence. */
export function projectExperience({ current, event, actorId, grantId, destination, backupPolicyVersion }) {
  const denied = denyRead();
  if (!available(current) || !allowed(current, actorId, grantId, destination, 'read') ||
      !validEvent(event) || !sameScope(event.scope, destination) || event.policyVersion > current.policyVersion ||
      (backupPolicyVersion !== undefined && (!version(backupPolicyVersion) || backupPolicyVersion < event.policyVersion))) return denied;
  const binding = eventDigest(event);
  const matches = current.experienceEvents.filter(entry =>
    entry?.recordId === event.record.id && sameScope(entry.scope, destination));
  if (matches.length !== 1 || matches[0].digest !== binding || eventDigest(matches[0].event) !== binding ||
      !currentHead(current, event.targetAfter, destination)) return denied;
  // A feedback record depending on a now-invalid verified target must not survive merely
  // because its head did not move. Use the authoritative target snapshot, never the backup.
  const targetRecord = matches[0].targetRecord;
  const targetView = projectRecord({ record: targetRecord, actorId, grantId, destination, current });
  if (targetView.disposition !== 'read' || !sameRef(ref(targetRecord), event.targetAfter)) return denied;
  const record = backupPolicyVersion === undefined
    ? projectRecord({ record: event.record, actorId, grantId, destination, current })
    : projectBackupRecord({ backup: { policyVersion: backupPolicyVersion, record: event.record },
      actorId, grantId, destination, current });
  const evidence = evidenceFor(current, event.kind, event.evidence.id, event.evidence.revision, event.targetBefore, destination);
  if (record.disposition !== 'read' || !sameEvidence(evidence, event.evidence)) return denied;
  return { disposition: 'read', record: record.record, kind: event.kind, actorId: event.actorId,
    target: { ...event.targetAfter }, qualifiedOutcome: evidence.outcome,
    evidence: { id: evidence.id, revision: evidence.revision, source: evidence.source, sourceRevision: evidence.sourceRevision } };
}
