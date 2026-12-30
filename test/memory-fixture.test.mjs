import assert from 'node:assert/strict';
import test from 'node:test';
import { projectBackupRecord, projectRecord, recordDigest } from '../src/memory-fixture.mjs';

const projectA = { kind: 'project', path: ['fixture-a'] };
const projectB = { kind: 'project', path: ['fixture-b'] };
const record = {
  id: 'memory-a', scope: projectA, revision: 3, status: 'verified',
  provenance: { source: 'fixture-notes', revision: 2 },
  statement: 'A synthetic proposition.',
  proof: { id: 'proof-a', revision: 4 },
};
const grant = { id: 'grant-a', actorId: 'reader-a', scope: projectA, policyVersion: 5, permission: 'read' };
const proof = { id: 'proof-a', scope: projectA, recordId: record.id, recordRevision: 3, revision: 4, valid: true, recordDigest: recordDigest(record) };
const current = { authoritative: true, policyVersion: 5, grants: [grant],
  revokedGrantIds: [], tombstones: [], evidence: [proof],
  recordHeads: [{ recordId: record.id, scope: projectA, revision: record.revision, recordDigest: recordDigest(record) }] };
const input = { actorId: 'reader-a', grantId: 'grant-a', destination: projectA, current };

test('only an explicit current grant to the exact record scope permits reading', () => {
  const result = projectRecord({ ...input, record });
  assert.equal(result.disposition, 'read');
  assert.equal(result.record.status, 'verified');
  assert.deepEqual(result.record.provenance, record.provenance);
  assert.deepEqual(projectRecord({ ...input, record, actorId: 'reader-b' }),
    { disposition: 'denied', reason: 'scope-not-authorized' });
  assert.deepEqual(projectRecord({ ...input, record, destination: projectB }),
    { disposition: 'denied', reason: 'scope-not-authorized' });
  const grantedToB = { ...grant, scope: projectB };
  assert.deepEqual(projectRecord({ ...input, record, destination: projectB, current: { ...current, grants: [grantedToB] } }),
    { disposition: 'denied', reason: 'scope-not-authorized' });
});

test('each of the five scope types requires the exact path and kind', () => {
  for (const [kind, path] of [
    ['institution', ['fixture-i']], ['project', ['fixture-a']], ['agent', ['fixture-a', 'agent-a']],
    ['mission', ['fixture-a', 'mission-a']], ['work', ['fixture-a', 'mission-a', 'work-a']],
  ]) {
    const scope = { kind, path };
    const candidate = { ...record, scope, status: 'hypothesis' };
    const exact = { ...input, destination: scope,
      record: candidate,
      current: { ...current, grants: [{ ...grant, scope }],
        recordHeads: [{ recordId: candidate.id, scope, revision: candidate.revision, recordDigest: recordDigest(candidate) }] } };
    assert.equal(projectRecord(exact).disposition, 'read');
    assert.equal(projectRecord({ ...exact, destination: { kind, path: [...path, 'extra'] } }).disposition, 'denied');
  }
  const sparse = { kind: 'project', path: Array(1) };
  assert.deepEqual(projectRecord({ ...input, record: { ...record, scope: sparse } }),
    { disposition: 'denied', reason: 'scope-not-authorized' });
  const scope = { kind: 'mission', path: ['fixture-a', 'same-name'] };
  const siblingKind = { kind: 'agent', path: scope.path };
  assert.equal(projectRecord({ ...input, record: { ...record, scope }, destination: siblingKind }).disposition, 'denied');
});

test('an invalidated, substituted or superseded proof cannot expose a verified record', () => {
  for (const evidence of [[], [{ ...proof, valid: false }], [{ ...proof, revision: 5 }],
    [{ ...proof, scope: projectB }], [{ ...proof, recordRevision: 2 }], [proof, proof]]) {
    assert.deepEqual(projectRecord({ ...input, record, current: { ...current, evidence } }),
      { disposition: 'denied', reason: 'evidence-stale', status: 'stale' });
  }
});

test('uncertainty and contestation do not get promoted by evidence or by restore', () => {
  for (const status of ['hypothesis', 'contested']) {
    const candidate = { ...record, status };
    const restored = projectBackupRecord({ ...input, backup: { policyVersion: 4, record: candidate },
      current: { ...current, recordHeads: [{ ...current.recordHeads[0], recordDigest: recordDigest(candidate) }] } });
    assert.equal(restored.disposition, 'read');
    assert.equal(restored.record.status, status);
    assert.deepEqual(restored.record.provenance, record.provenance);
  }
});

test('projection of an old backup consults current revocations, tombstones and evidence', () => {
  const backup = { policyVersion: 4, record, grants: [grant], evidence: [proof] };
  assert.equal(projectBackupRecord({ ...input, backup }).disposition, 'read');
  assert.deepEqual(projectBackupRecord({ ...input, backup, current: { ...current, revokedGrantIds: [grant.id] } }),
    { disposition: 'denied', reason: 'scope-not-authorized' });
  assert.deepEqual(projectBackupRecord({ ...input, backup, current: { ...current,
    tombstones: [{ recordId: record.id, scope: projectA }] } }),
  { disposition: 'denied', reason: 'record-deleted' });
  assert.deepEqual(projectBackupRecord({ ...input, backup, current: { ...current,
    recordHeads: [{ recordId: record.id, scope: projectA, revision: 4 }] } }),
  { disposition: 'denied', reason: 'backup-record-stale' });
  assert.deepEqual(projectBackupRecord({ ...input, backup, current: { ...current, evidence: [] } }),
    { disposition: 'denied', reason: 'evidence-stale', status: 'stale' });
  assert.deepEqual(projectBackupRecord({ ...input, backup, current: { ...current, tombstones: undefined } }),
    { disposition: 'denied', reason: 'current-state-unavailable' });
  assert.deepEqual(projectBackupRecord({ ...input, backup: { ...backup, policyVersion: 6 } }),
    { disposition: 'denied', reason: 'backup-version-unusable' });
});


test('same id and revision cannot substitute the stored statement or provenance', () => {
  for (const altered of [
    { ...record, statement: 'Replaced content at the same revision.' },
    { ...record, provenance: { ...record.provenance, source: 'other-notes' } },
  ]) {
    assert.equal(projectRecord({ ...input, record: altered }).reason, 'record-stale');
    assert.equal(projectBackupRecord({ ...input, backup: { policyVersion: 4, record: altered } }).reason,
      'backup-record-stale');
  }
});


test('active hypotheses and contestations need a unique current head with exact payload', () => {
  for (const status of ['hypothesis', 'contested']) {
    const candidate = { ...record, status };
    const exactHead = { recordId: candidate.id, scope: candidate.scope, revision: candidate.revision,
      recordDigest: recordDigest(candidate) };
    const exact = { ...current, recordHeads: [exactHead] };
    assert.equal(projectRecord({ ...input, record: candidate, current: exact }).record.status, status);
    assert.deepEqual(projectRecord({ ...input, record: candidate, current: { ...exact, recordHeads: undefined } }),
      { disposition: 'denied', reason: 'current-state-unavailable' });
    for (const heads of [[], [exactHead, exactHead], [{ ...exactHead, revision: 4 }],
      [{ ...exactHead, scope: projectB }], [{ ...exactHead, recordDigest: 'a'.repeat(64) }]]) {
      assert.deepEqual(projectRecord({ ...input, record: candidate, current: { ...exact, recordHeads: heads } }),
        { disposition: 'denied', reason: 'record-stale' });
    }
    for (const altered of [{ ...candidate, revision: 2 }, { ...candidate, statement: 'Changed hypothesis' },
      { ...candidate, provenance: { ...candidate.provenance, source: 'other-notes' } }]) {
      assert.deepEqual(projectRecord({ ...input, record: altered, current: exact }),
        { disposition: 'denied', reason: 'record-stale' });
    }
  }
});
