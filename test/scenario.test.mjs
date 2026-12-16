import assert from 'node:assert/strict';
import test from 'node:test';
import { discoverFixture, prepareChange, verifyFixture, createPublicationFixture, publishFixture,
  reconcilePublication, fixturePublicationPermit } from '../src/scenario.mjs';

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
