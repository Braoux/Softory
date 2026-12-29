import assert from 'node:assert/strict';
import test from 'node:test';
import { projectRecord, projectBackupRecord, recordDigest } from '../src/memory-fixture.mjs';
import { recordExperience, projectExperience } from '../src/experience-fixture.mjs';

const a = { kind: 'mission', path: ['fixture-a', 'mission-a'] }, b = { kind: 'mission', path: ['fixture-b', 'mission-a'] };
const actorId = 'agent-a', readGrantId = 'read-a', contestGrantId = 'contest-a', feedbackGrantId = 'feedback-a';
const target = { id: 'memory-a', scope: a, revision: 3, status: 'verified',
  provenance: { source: 'fixture-notes', revision: 2 }, statement: 'A prior synthetic conclusion.',
  proof: { id: 'proof-a', revision: 4 } };
const head = record => ({ recordId: record.id, scope: record.scope, revision: record.revision, recordDigest: recordDigest(record) });
const ref = record => ({ id: record.id, revision: record.revision, digest: recordDigest(record) });
const proof = { id: 'proof-a', scope: a, recordId: target.id, recordRevision: target.revision,
  revision: target.proof.revision, valid: true, recordDigest: recordDigest(target) };
const commonObservation = { revision: 1, scope: a, target: ref(target), valid: true,
  source: 'fixture-independent-observer', sourceRevision: 7 };
const contradiction = { ...commonObservation, id: 'contradiction-a', kind: 'fixture:contradiction-observation',
  outcome: 'contradiction-observed' };
const failure = { ...commonObservation, id: 'failure-a', kind: 'fixture:significant-failure',
  outcome: 'failed', significant: true };
const grants = [[readGrantId, 'read'], [contestGrantId, 'contest'], [feedbackGrantId, 'record-feedback']]
  .map(([id, permission]) => ({ id, actorId, permission, scope: a, policyVersion: 5 }));
const current = { authoritative: true, policyVersion: 5, grants, revokedGrantIds: [], tombstones: [],
  recordHeads: [head(target)], evidence: [proof], experienceEvidence: [contradiction, failure], experienceEvents: [] };
const command = (kind = 'fixture:contest', overrides = {}) => ({ kind, key: 'one', policyVersion: 5,
  scope: a, target: ref(target), evidenceId: kind === 'fixture:contest' ? contradiction.id : failure.id,
  evidenceRevision: 1, note: kind === 'fixture:contest' ? 'Contradictory fixture observation.' :
    'Hypothesis: try a smaller change next time.', ...overrides });
const write = (kind = 'fixture:contest', overrides = {}) => {
  const request = { current, target, actorId, readGrantId, writeGrantId: kind === 'fixture:contest' ?
    contestGrantId : feedbackGrantId, command: command(kind), ...overrides };
  return recordExperience(request);
};
const read = (event, state, overrides = {}) =>
  projectExperience({ current: state, event, actorId, grantId: readGrantId, destination: a, ...overrides });
const denied = { disposition: 'denied' };
const readRecord = (record, state) =>
  projectRecord({ record, actorId, grantId: readGrantId, destination: a, current: state });

test('record explicit scoped contestation, retain original provenance, invalidate old head and do not self-promote', () => {
  const result = write();
  assert.equal(result.disposition, 'recorded');
  assert.equal(result.updatedTarget.status, 'contested');
  assert.equal(result.updatedTarget.revision, 4);
  assert.equal(result.updatedTarget.statement, target.statement);
  assert.deepEqual(result.updatedTarget.provenance, target.provenance);
  assert.equal(result.current.experienceEvents.length, 1);
  assert.equal(current.experienceEvents.length, 0);
  assert.equal(target.status, 'verified');
  assert.equal(readRecord(target, result.current).reason, 'record-stale');
  assert.equal(readRecord(result.updatedTarget, result.current).record.status, 'contested');
  const staleBackup = projectBackupRecord({ backup: { policyVersion: 4, record: target },
    actorId, grantId: readGrantId, destination: a, current: result.current });
  assert.equal(staleBackup.reason, 'backup-record-stale');
  const view = read(result.event, result.current);
  assert.equal(view.disposition, 'read');
  assert.equal(view.record.status, 'contested');
  assert.equal(view.qualifiedOutcome, 'contradiction-observed');
  assert.equal(view.actorId, actorId);
  assert.deepEqual(view.record.provenance, { source: contradiction.source, revision: contradiction.sourceRevision });
  assert.deepEqual(view.target, ref(result.updatedTarget));
  assert.equal(write('fixture:contest', { current: result.current }).disposition, 'denied');
});

test('record qualified significant failures only; lessons remain hypotheses and cannot change grants or policy', () => {
  const result = write('fixture:record-feedback', { command: command('fixture:record-feedback',
    { note: 'Hypothesis: request more permissions. This text is not an authorization.' }) });
  assert.equal(result.disposition, 'recorded');
  assert.deepEqual(ref(result.updatedTarget), ref(target));
  const view = read(result.event, result.current);
  assert.equal(view.disposition, 'read');
  assert.equal(view.qualifiedOutcome, 'failed');
  assert.equal(view.record.status, 'hypothesis');
  assert.deepEqual(view.record.provenance, { source: failure.source, revision: failure.sourceRevision });
  assert.equal(view.record.statement.includes('permissions'), true);
  assert.equal(result.current.grants, current.grants);
  assert.equal(result.current.evidence, current.evidence);
  assert.equal(result.current.experienceEvidence, current.experienceEvidence);
  assert.equal(result.current.revokedGrantIds, current.revokedGrantIds);
  assert.equal(result.current.tombstones, current.tombstones);
  assert.equal(result.current.policyVersion, current.policyVersion);
  assert.equal(readRecord(target, result.current).record.status, 'verified');
  assert.deepEqual(read(result.event, result.current, { actorId: 'other-agent' }), denied);
  assert.deepEqual(read(result.event, result.current, { destination: b }), denied);
  assert.deepEqual(read(result.event, { ...result.current, grants: grants.map(grant => ({...grant, scope: b})) },
    { destination: b }), denied);
  const replay = write('fixture:record-feedback', { current: result.current });
  assert.equal(replay.disposition, 'denied');
  assert.equal(replay.current.experienceEvents.length, 1);
  assert.equal(write('fixture:record-feedback', { command: { ...command('fixture:record-feedback'), status: 'verified' } }).disposition, 'denied');
});

test('withdrawn or ambiguous grants, stale target, wrong evidence and scope cannot record', () => {
  for (const overrides of [
    { actorId: 'other-agent' }, { writeGrantId: readGrantId }, { readGrantId: feedbackGrantId },
    { command: command('fixture:contest', { policyVersion: 4 }) },
    { command: command('fixture:contest', { scope: b }) },
    { command: command('fixture:contest', { target: { ...ref(target), revision: 2 } }) },
    { command: command('fixture:contest', { target: { ...ref(target), digest: '0'.repeat(64) } }) },
    { command: command('fixture:contest', { evidenceRevision: 2 }) },
    { command: command('fixture:contest', { evidenceId: failure.id }) },
    { current: { ...current, authoritative: false } },
    { current: { ...current, grants: [...grants, grants[1]] } },
    { current: { ...current, revokedGrantIds: [contestGrantId] } },
    { current: { ...current, revokedGrantIds: [readGrantId] } },
    { current: { ...current, evidence: [] } },
    { current: { ...current, recordHeads: [] } },
    { current: { ...current, tombstones: [{ recordId: target.id, scope: a }] } },
    { current: { ...current, experienceEvidence: [{ ...contradiction, valid: false }] } },
    { current: { ...current, experienceEvidence: [{ ...contradiction, scope: b }] } },
    { current: { ...current, experienceEvidence: [{ ...contradiction, target: { ...ref(target), digest: '0'.repeat(64) } }] } },
    { current: { ...current, experienceEvidence: [contradiction, contradiction] } },
  ]) assert.equal(write('fixture:contest', overrides).disposition, 'denied');
  for (const bad of [{ ...failure, significant: false }, { ...failure, outcome: 'passed' },
    { ...failure, sourceRevision: 0 }, { ...failure, scope: b }]) {
    assert.equal(write('fixture:record-feedback', { current: { ...current, experienceEvidence: [bad] } }).disposition, 'denied');
  }
  const bGrants = grants.map(grant => ({ ...grant, scope: b }));
  assert.equal(write('fixture:contest', { current: { ...current, grants: bGrants },
    command: command('fixture:contest', { scope: b }) }).disposition, 'denied');
});

test('restored experience obeys current grants, target/event heads, tombstones and evidence', () => {
  const result = write('fixture:record-feedback'), event = result.event, state = result.current;
  assert.equal(read(event, state, { backupPolicyVersion: 5 }).record.status, 'hypothesis');
  for (const altered of [
    { ...event, actorId: 'other-agent' }, { ...event, evidence: { ...event.evidence, source: 'other-source' } },
    { ...event, record: { ...event.record, statement: 'Replaced note at same revision' } },
    { ...event, record: { ...event.record, status: 'verified' } },
    { ...event, record: { ...event.record, provenance: { source: 'other-source', revision: 7 } } },
  ]) assert.deepEqual(read(altered, state, { backupPolicyVersion: 5 }), denied);
  for (const invalid of [
    { ...state, revokedGrantIds: [readGrantId] },
    { ...state, tombstones: [{ recordId: event.record.id, scope: a }] },
    { ...state, tombstones: [{ recordId: target.id, scope: a }] },
    { ...state, recordHeads: state.recordHeads.filter(item => item.recordId !== event.record.id) },
    { ...state, recordHeads: state.recordHeads.map(item => item.recordId === target.id ? { ...item, revision: 4 } : item) },
    { ...state, experienceEvents: [] },
    { ...state, experienceEvents: state.experienceEvents.map(entry => ({...entry, targetRecord: undefined})) },
    { ...state, evidence: [] },
    { ...state, experienceEvents: [...state.experienceEvents, ...state.experienceEvents] },
    { ...state, experienceEvidence: [{ ...failure, valid: false }] },
    { ...state, experienceEvidence: [{ ...failure, revision: 2 }] },
    { ...state, experienceEvidence: [{ ...failure, sourceRevision: 8 }] },
  ]) {
    assert.deepEqual(read(event, invalid), denied);
    assert.deepEqual(read(event, invalid, { backupPolicyVersion: 5 }), denied);
  }
  assert.deepEqual(read(event, state, { backupPolicyVersion: 6 }), denied);
  assert.deepEqual(read(event, state, { backupPolicyVersion: 4 }), denied);
  assert.deepEqual(read(event, state, { backupPolicyVersion: 0 }), denied);
  // Current policy still decides visibility of a historical record, not its stored policy/grants.
  const newer = { ...state, policyVersion: 6, grants };
  assert.deepEqual(read(event, newer, { backupPolicyVersion: 5 }), denied);
  assert.equal(read(event, { ...newer, grants: grants.map(grant => ({ ...grant, policyVersion: 6 })) },
    { backupPolicyVersion: 5 }).record.status, 'hypothesis');
  const older = { ...state, policyVersion: 4, grants: grants.map(grant => ({...grant, policyVersion: 4})) };
  assert.deepEqual(read(event, older), denied);
});

test('a tombstoned or previously recorded event cannot be recreated with the same key', () => {
  const result = write('fixture:record-feedback');
  const event = result.event;
  assert.equal(write('fixture:record-feedback', { current: { ...current,
    tombstones: [{ recordId: event.record.id, scope: a }] } }).disposition, 'denied');
  assert.equal(write('fixture:record-feedback', { current: { ...current,
    experienceEvents: result.current.experienceEvents } }).disposition, 'denied');
});
