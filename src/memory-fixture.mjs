import { createHash } from 'node:crypto';

// Synthetic policy projection only. No storage, transport or real backup access.
// The caller supplies authoritative current state; a fixture does not establish
// how production proves freshness, authenticates grants or stores tombstones.

const DEPTH = new Map([
  ['institution', 1], ['project', 1], ['agent', 2], ['mission', 2], ['work', 3],
]);
const STATUSES = new Set(['hypothesis', 'verified', 'contested', 'stale']);
const ID = /^[a-z][a-z0-9-]{0,62}$/u;
const isId = (value) => typeof value === 'string' && ID.test(value);
const isVersion = (value) => Number.isSafeInteger(value) && value > 0;
const validScope = (scope) => scope && Array.isArray(scope.path)
  && DEPTH.get(scope.kind) === scope.path.length && Array.from(scope.path).every(isId);
const sameScope = (a, b) => validScope(a) && validScope(b) && a.kind === b.kind
  && a.path.every((part, index) => part === b.path[index]);
const matchesRecord = (entry, record) => entry?.recordId === record.id
  && sameScope(entry.scope, record.scope);
const deny = (reason) => ({ disposition: 'denied', reason });

/**
 * @typedef {{kind: 'institution'|'project'|'agent'|'mission'|'work', path: string[]}} Scope
 * @typedef {{id: string, scope: Scope, revision: number, status: 'hypothesis'|'verified'|'contested'|'stale',
 *   provenance: {source: string, revision: number}, statement: string,
 *   proof?: {id: string, revision: number}}} Record
 */

/** Canonical fixture payload digest; never a signature or source of authority. */
export function recordDigest(record) {
  return createHash('sha256').update(JSON.stringify([
    record.id, record.scope.kind, record.scope.path, record.revision, record.status,
    record.provenance.source, record.provenance.revision, record.statement,
    record.proof?.id ?? null, record.proof?.revision ?? null,
  ])).digest('hex');
}

/** Derive a status from a record and authoritative evidence, never from certainty inferred by restoration. */
function qualify(record, evidence) {
  if (record.status !== 'verified') return record.status;
  const proof = record.proof;
  if (!isId(proof?.id) || !isVersion(proof.revision)) return 'stale';
  const matches = evidence.filter((entry) => entry?.id === proof.id);
  if (matches.length !== 1) return 'stale';
  const entry = matches[0];
  return entry.valid === true && entry.revision === proof.revision
    && entry.recordRevision === record.revision && matchesRecord(entry, record)
    && entry.recordDigest === recordDigest(record) ? 'verified' : 'stale';
}

/**
 * Read a synthetic record (from active data or backup) into the same scope only.
 * A stored grant, stored proof, or a request for a different destination has no authority.
 * @param {{record: Record, actorId: string, grantId: string, destination: Scope,
 *   current: object, backupPolicyVersion?: number}} input
 */
export function projectRecord({ record, actorId, grantId, destination, current, backupPolicyVersion }) {
  if (current?.authoritative !== true || !isVersion(current.policyVersion)
    || !Array.isArray(current.grants) || !Array.isArray(current.revokedGrantIds)
    || !Array.isArray(current.tombstones) || !Array.isArray(current.evidence)) return deny('current-state-unavailable');
  if (backupPolicyVersion !== undefined
    && (!isVersion(backupPolicyVersion) || backupPolicyVersion > current.policyVersion)) return deny('backup-version-unusable');
  if (!validScope(record?.scope) || !sameScope(record.scope, destination)) return deny('scope-not-authorized');
  const grants = current.grants.filter((grant) => grant?.id === grantId);
  const grant = grants[0];
  if (!isId(actorId) || !isId(grantId) || grants.length !== 1 || grant.actorId !== actorId
    || grant.permission !== 'read' || grant.policyVersion !== current.policyVersion
    || !sameScope(grant.scope, destination) || current.revokedGrantIds.includes(grantId)) {
    return deny('scope-not-authorized');
  }
  if (!isId(record.id) || !isVersion(record.revision) || !STATUSES.has(record.status)
    || !isId(record.provenance?.source) || !isVersion(record.provenance.revision)
    || typeof record.statement !== 'string') return deny('record-unusable');
  if (current.tombstones.some((entry) => matchesRecord(entry, record))) return deny('record-deleted');
  // Active data and a restored record both need the same current exact head.
  // Without this check, a stale hypothesis could bypass evidence validation.
  if (!Array.isArray(current.recordHeads)) return deny('current-state-unavailable');
  const heads = current.recordHeads.filter((entry) => matchesRecord(entry, record));
  if (heads.length !== 1 || heads[0].revision !== record.revision
    || heads[0].recordDigest !== recordDigest(record)) {
    return deny(backupPolicyVersion === undefined ? 'record-stale' : 'backup-record-stale');
  }
  const status = qualify(record, current.evidence);
  if (status === 'stale') return { disposition: 'denied', reason: 'evidence-stale', status };
  return {
    disposition: 'read',
    record: { id: record.id, revision: record.revision, status,
      scope: { kind: destination.kind, path: [...destination.path] },
      provenance: { source: record.provenance.source, revision: record.provenance.revision },
      statement: record.statement },
  };
}

/**
 * Build a restored projection, not a restored store. Backup grants and evidence
 * are not consulted; status, allowed fields and denial are recomputed by policy.
 */
export function projectBackupRecord({ backup, actorId, grantId, destination, current }) {
  if (!isVersion(backup?.policyVersion)) return deny('backup-version-unusable');
  return projectRecord({ record: backup.record, backupPolicyVersion: backup.policyVersion,
    actorId, grantId, destination, current });
}
