import assert from 'node:assert/strict';
import test from 'node:test';
import { discoverFixture, prepareChange, verifyFixture, createPublicationFixture, publishFixture,
  reconcilePublication, fixturePublicationPermit, restorePublicationFixture, fixtureRestoreInspectionPermit,
  observeRestoredFixture } from '../src/scenario.mjs';

const reviewer = { principal: 'fixture:independent-reviewer', role: 'fixture:verifier',
  criteria: 'fixture:status-ready/v1' };
const candidate = prepareChange(discoverFixture());
const verification = verifyFixture(candidate, reviewer);
const permit = fixturePublicationPermit(candidate);

test('fixed discovery to independently checked synthetic receipt', () => {
  assert.deepEqual(prepareChange(discoverFixture()), candidate);
  assert.equal(verification.verifiedDigest, candidate.digest);
  const result = publishFixture(createPublicationFixture(), candidate, verification, permit);
  assert.equal(result.status, 'recorded');
  assert.equal(result.receipt.kind, 'fixture:synthetic-pr');
  assert.equal(result.receipt.githubCreated, false);
  assert.equal(result.receipt.fixtureOnly, true);
});

test('rejects stale revision, wrong role, same principal, stale criteria and modified digest', () => {
  const stale = { ...createPublicationFixture(), revision: 'fixture:r2' };
  const denied = publishFixture(stale, candidate, verification, permit);
  assert.equal(denied.status, 'refused');
  assert.equal(denied.receipt, null);
  assert.equal(denied.fixture.receipts.size, 0);
  for (const badPermit of [undefined, {...permit, revoked: true}, {...permit, digest: 'different'},
    {...permit, principal: reviewer.principal}]) {
    assert.equal(publishFixture(createPublicationFixture(), candidate, verification, badPermit).status, 'refused');
  }
  for (const bad of [{ ...reviewer, role: 'fixture:implementer' },
    { ...reviewer, principal: candidate.executor }, { ...reviewer, criteria: 'fixture:new-criteria' }]) {
    assert.equal(verifyFixture(candidate, bad), null);
  }
  assert.equal(verifyFixture({ ...candidate, change: { ...candidate.change, content: 'changed' } }, reviewer), null);
  assert.equal(publishFixture(createPublicationFixture(), candidate,
    { ...verification, verifiedDigest: 'another' }, permit).receipt, null);
});

test('lost acknowledgement is reconciled from observed state, without duplicates', () => {
  const empty = createPublicationFixture();
  assert.equal(reconcilePublication(empty, candidate, verification, permit).status, 'not-observed');
  const unknown = publishFixture(empty, candidate, verification, permit, { loseAcknowledgement: true });
  assert.equal(unknown.status, 'unknown');
  assert.equal(unknown.receipt, null);
  assert.equal(empty.receipts.size, 0);
  const known = reconcilePublication(unknown.fixture, candidate, verification, permit);
  assert.equal(known.status, 'recorded');
  const repeated = publishFixture(known.fixture, candidate, verification, permit);
  assert.deepEqual(repeated.receipt, known.receipt);
  assert.equal(repeated.fixture.receipts.size, 1);
});

test('unobserved fixture input is reported as unknown, not absent; preparation stays blocked', () => {
  const nominal = discoverFixture();
  const incomplete = discoverFixture('unobserved-status');
  assert.deepEqual(incomplete.files.map(([path]) => path), ['README.md']);
  assert.deepEqual(incomplete.diagnostic, { status: 'incomplete', gaps: [
    { path: 'status.txt', status: 'not-observed', reason: 'fixture:read-unavailable' },
  ] });
  assert.equal(incomplete.revision, nominal.revision);
  assert.notEqual(incomplete.digest, nominal.digest);
  assert.equal(prepareChange(incomplete), null);
  assert.equal(prepareChange({ ...incomplete, diagnostic: nominal.diagnostic }), null);
  assert.equal(prepareChange({ ...incomplete, diagnostic: nominal.diagnostic, digest: nominal.digest }), null);
  assert.equal(prepareChange({ ...nominal, revision: 'fixture:r2' }), null);
  assert.deepEqual(discoverFixture(), nominal);
  assert.throws(() => discoverFixture('live'), /unknown fixture discovery profile/);
  assert.equal(verifyFixture(null, reviewer), null);
});

test('two fixed scopes keep discovery, verification, receipts and restore inspection separate', () => {
  const otherSnapshot = discoverFixture('complete', 'secondary');
  const other = prepareChange(otherSnapshot);
  assert.notEqual(other.repository, candidate.repository);
  assert.notEqual(other.digest, candidate.digest);
  const otherVerification = verifyFixture(other, reviewer);
  const otherPermit = fixturePublicationPermit(other);
  const primaryBefore = createPublicationFixture(), secondaryBefore = createPublicationFixture('secondary');
  assert.equal(publishFixture(secondaryBefore, candidate, verification, permit).status, 'refused');
  assert.equal(publishFixture(primaryBefore, other, otherVerification, otherPermit).status, 'refused');
  const first = publishFixture(primaryBefore, candidate, verification, permit, { loseAcknowledgement: true });
  const second = publishFixture(secondaryBefore, other, otherVerification, otherPermit);
  assert.equal(first.status, 'unknown');
  assert.equal(second.status, 'recorded');
  assert.equal(reconcilePublication(second.fixture, candidate, verification, permit).status, 'refused');
  assert.equal(restorePublicationFixture(primaryBefore, second.fixture), null);
  const restored = restorePublicationFixture(primaryBefore, first.fixture);
  assert.equal(restored.quarantined, true);
  assert.equal(restored.epoch, 2);
  assert.equal(restored.receipts.size, 1);
  assert.equal(primaryBefore.receipts.size, 0);
  assert.equal(publishFixture(restored, candidate, verification, permit).status, 'refused');
  assert.equal(publishFixture(restored, candidate, verification, fixturePublicationPermit(candidate, 2)).status, 'refused');
  assert.equal(reconcilePublication(restored, candidate, verification, permit).status, 'refused');
  assert.equal(observeRestoredFixture(restored, other, otherVerification, fixtureRestoreInspectionPermit(other, 2)).status, 'refused');
  const inspection = fixtureRestoreInspectionPermit(candidate, 2);
  assert.equal(observeRestoredFixture(restored, candidate, verification, { ...inspection, epoch: 1 }).status, 'refused');
  assert.equal(observeRestoredFixture(restored, candidate, verification, { ...inspection, revoked: true }).status, 'refused');
  const readOnly = observeRestoredFixture(restored, candidate, verification, inspection);
  assert.equal(readOnly.status, 'recorded');
  assert.equal(readOnly.fixture, restored);
  assert.equal(readOnly.receipt.githubCreated, false);
  assert.deepEqual(observeRestoredFixture(restored, candidate, verification, inspection), readOnly);
  assert.equal(second.fixture.receipts.size, 1);
  const unknownRestore = restorePublicationFixture(primaryBefore, primaryBefore);
  assert.equal(observeRestoredFixture(unknownRestore, candidate, verification, inspection).status, 'unknown');
  assert.equal(unknownRestore.receipts.size, 0);
  assert.equal(unknownRestore.quarantined, true);
});

test('an inconsistent internal receipt stays unknown and cannot authorize replay', () => {
  const clean = createPublicationFixture();
  const published = publishFixture(clean, candidate, verification, permit);
  for (const invalid of [{ ...published.receipt, repository: 'fixture:other-repository' },
    { ...published.receipt, verifiedDigest: 'other' }, { ...published.receipt, githubCreated: true }, null]) {
    const corrupt = { ...published.fixture, receipts: new Map([[candidate.digest, invalid]]) };
    const normal = reconcilePublication(corrupt, candidate, verification, permit);
    assert.deepEqual(normal, { fixture: corrupt, status: 'unknown', receipt: null });
    assert.deepEqual(publishFixture(corrupt, candidate, verification, permit), normal);
    const restored = restorePublicationFixture(clean, corrupt);
    assert.deepEqual(observeRestoredFixture(restored, candidate, verification, fixtureRestoreInspectionPermit(candidate, 2)),
      { fixture: restored, status: 'unknown', receipt: null });
    assert.equal(corrupt.receipts.get(candidate.digest), invalid);
    assert.equal(restored.quarantined, true);
  }
});
