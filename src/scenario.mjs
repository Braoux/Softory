import { createHash } from 'node:crypto';

// All identities, files and receipts below belong exclusively to an in-memory fixture.
const REPOSITORY = Object.freeze({
  id: 'fixture:repository', revision: 'fixture:r1',
  files: Object.freeze({ 'README.md': '# Synthetic repository\n', 'status.txt': 'pending\n' }),
});
const CHANGE = Object.freeze({ path: 'status.txt', content: 'ready\n' });
const CRITERIA = 'fixture:status-ready/v1';
const EXECUTOR = 'fixture:implementer';
const VERIFY_ROLE = 'fixture:verifier';
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Fixed profiles only; lack of an observation is not evidence that a file is absent.
export function discoverFixture(profile = 'complete') {
  if (!['complete', 'unobserved-status'].includes(profile)) throw new Error('unknown fixture discovery profile');
  const gaps = profile === 'unobserved-status'
    ? [{ path: CHANGE.path, status: 'not-observed', reason: 'fixture:read-unavailable' }] : [];
  const files = Object.entries(REPOSITORY.files)
    .filter(([path]) => !gaps.some(gap => gap.path === path))
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const snapshot = { id: REPOSITORY.id, revision: REPOSITORY.revision, files,
    diagnostic: { status: gaps.length ? 'incomplete' : 'complete', gaps } };
  return { ...snapshot, digest: digest(snapshot) };
}

export function prepareChange(snapshot) {
  if (!snapshot || snapshot.diagnostic?.status !== 'complete' || snapshot.diagnostic.gaps?.length !== 0) return null;
  const { digest: observedDigest, ...observedPayload } = snapshot;
  // Independently pin every observed input, including completeness and revision.
  if (observedDigest !== discoverFixture().digest || digest(observedPayload) !== observedDigest) return null;
  const candidate = { repository: snapshot.id, base: snapshot.revision,
    snapshot: snapshot.digest, change: CHANGE, executor: EXECUTOR };
  return { ...candidate, digest: digest(candidate) };
}

export function verifyFixture(candidate, { principal, role, criteria }) {
  // The verifier owns the baseline and recomputes the expected fixture result.
  const reference = prepareChange(discoverFixture());
  if (!candidate || role !== VERIFY_ROLE || principal !== 'fixture:independent-reviewer' ||
      principal === candidate.executor || criteria !== CRITERIA ||
      candidate.repository !== reference.repository || candidate.base !== reference.base ||
      candidate.snapshot !== reference.snapshot || candidate.executor !== reference.executor ||
      candidate.change?.path !== CHANGE.path || candidate.change?.content !== CHANGE.content ||
      candidate.digest !== reference.digest) return null;
  return { principal, role, criteria, verifiedDigest: candidate.digest };
}

export function createPublicationFixture() {
  return { repository: REPOSITORY.id, revision: REPOSITORY.revision, receipts: new Map() };
}

export function fixturePublicationPermit(candidate) {
  return { principal: 'fixture:publication-authority', action: 'fixture:publish-only',
    repository: candidate.repository, base: candidate.base, digest: candidate.digest, revoked: false };
}

function identified(candidate, verification, fixture, permit) {
  if (permit?.revoked !== false || permit.principal !== 'fixture:publication-authority' ||
      permit.action !== 'fixture:publish-only' || permit.digest !== candidate.digest ||
      permit.repository !== candidate.repository || permit.base !== candidate.base ||
      permit.principal === verification?.principal || permit.principal === candidate.executor) return false;
  const expected = verification && verifyFixture(candidate, verification);
  return expected && expected.verifiedDigest === verification.verifiedDigest &&
    candidate.repository === fixture.repository && candidate.base === fixture.revision;
}

export function publishFixture(fixture, candidate, verification, permit, { loseAcknowledgement = false } = {}) {
  if (!identified(candidate, verification, fixture, permit)) {
    return { fixture, status: 'refused', receipt: null };
  }
  if (fixture.receipts.has(candidate.digest)) return reconcilePublication(fixture, candidate, verification, permit);

  const receipt = Object.freeze({
    kind: 'fixture:synthetic-pr', fixtureOnly: true, githubCreated: false,
    id: 'fixture:pr:' + candidate.digest, repository: fixture.repository,
    base: candidate.base, verifiedDigest: candidate.digest,
  });
  const receipts = new Map(fixture.receipts);
  receipts.set(candidate.digest, receipt);
  return { fixture: { ...fixture, receipts },
    status: loseAcknowledgement ? 'unknown' : 'recorded',
    receipt: loseAcknowledgement ? null : receipt };
}

export function reconcilePublication(fixture, candidate, verification, permit) {
  if (!identified(candidate, verification, fixture, permit)) {
    return { fixture, status: 'refused', receipt: null };
  }
  const receipt = fixture.receipts.get(candidate.digest) ?? null;
  return { fixture, status: receipt ? 'recorded' : 'not-observed', receipt };
}
