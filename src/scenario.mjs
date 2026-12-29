import { createHash } from 'node:crypto';

// All identities, files and receipts below belong exclusively to an in-memory fixture.
const REPOSITORY = Object.freeze({
  id: 'fixture:repository', revision: 'fixture:r1',
  files: Object.freeze({ 'README.md': '# Synthetic repository\n', 'status.txt': 'pending\n' }),
});
const REPOSITORIES = Object.freeze({
  primary: REPOSITORY,
  secondary: Object.freeze({ id: 'fixture:other-repository', revision: 'fixture:r1',
    files: Object.freeze({ 'README.md': '# Second synthetic repository\n', 'status.txt': 'pending\n' }) }),
});
const scopeFor = id => Object.keys(REPOSITORIES).find(key => REPOSITORIES[key].id === id);
const repositoryFor = scope => Object.hasOwn(REPOSITORIES, scope) ? REPOSITORIES[scope] : null;
const CHANGE = Object.freeze({ path: 'status.txt', content: 'ready\n' });
const CRITERIA = 'fixture:status-ready/v1';
const EXECUTOR = 'fixture:implementer';
const VERIFY_ROLE = 'fixture:verifier';
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Fixed profiles only; lack of an observation is not evidence that a file is absent.
export function discoverFixture(profile = 'complete', scope = 'primary') {
  const repository = repositoryFor(scope);
  if (!repository || !['complete', 'unobserved-status'].includes(profile)) throw new Error('unknown fixture discovery profile');
  const gaps = profile === 'unobserved-status'
    ? [{ path: CHANGE.path, status: 'not-observed', reason: 'fixture:read-unavailable' }] : [];
  const files = Object.entries(repository.files)
    .filter(([path]) => !gaps.some(gap => gap.path === path))
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const snapshot = { id: repository.id, revision: repository.revision, files,
    diagnostic: { status: gaps.length ? 'incomplete' : 'complete', gaps } };
  return { ...snapshot, digest: digest(snapshot) };
}

export function prepareChange(snapshot) {
  if (!snapshot || snapshot.diagnostic?.status !== 'complete' || snapshot.diagnostic.gaps?.length !== 0) return null;
  const { digest: observedDigest, ...observedPayload } = snapshot;
  // Independently pin every observed input, including completeness and revision.
  const scope = scopeFor(snapshot.id);
  if (!scope || observedDigest !== discoverFixture('complete', scope).digest ||
      digest(observedPayload) !== observedDigest) return null;
  const candidate = { repository: snapshot.id, base: snapshot.revision,
    snapshot: snapshot.digest, change: CHANGE, executor: EXECUTOR };
  return { ...candidate, digest: digest(candidate) };
}

export function verifyFixture(candidate, { principal, role, criteria }) {
  // The verifier owns the baseline and recomputes the expected fixture result.
  const scope = scopeFor(candidate?.repository);
  if (!scope) return null;
  const reference = prepareChange(discoverFixture('complete', scope));
  if (!candidate || role !== VERIFY_ROLE || principal !== 'fixture:independent-reviewer' ||
      principal === candidate.executor || criteria !== CRITERIA ||
      candidate.repository !== reference.repository || candidate.base !== reference.base ||
      candidate.snapshot !== reference.snapshot || candidate.executor !== reference.executor ||
      candidate.change?.path !== CHANGE.path || candidate.change?.content !== CHANGE.content ||
      candidate.digest !== reference.digest) return null;
  return { principal, role, criteria, verifiedDigest: candidate.digest };
}

export function createPublicationFixture(scope = 'primary') {
  const repository = repositoryFor(scope);
  if (!repository) throw new Error('unknown fixture scope');
  return { repository: repository.id, revision: repository.revision, epoch: 1,
    quarantined: false, receipts: new Map() };
}

export function fixturePublicationPermit(candidate, epoch = 1) {
  return { principal: 'fixture:publication-authority', action: 'fixture:publish-only',
    repository: candidate.repository, base: candidate.base, digest: candidate.digest, epoch, revoked: false };
}

function identified(candidate, verification, fixture, permit) {
  if (!candidate || fixture?.quarantined !== false || permit?.epoch !== fixture.epoch ||
      permit?.revoked !== false || permit.principal !== 'fixture:publication-authority' ||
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
  if (!fixture.receipts.has(candidate.digest)) return { fixture, status: 'not-observed', receipt: null };
  const receipt = fixture.receipts.get(candidate.digest);
  // A malformed/inconsistent internal receipt must not authorize delivery or a new publication.
  return validReceipt(receipt, candidate) ? { fixture, status: 'recorded', receipt }
    : { fixture, status: 'unknown', receipt: null };
}

function validReceipt(receipt, candidate) {
  return receipt?.kind === 'fixture:synthetic-pr' && receipt.fixtureOnly === true &&
    receipt.githubCreated === false && receipt.id === 'fixture:pr:' + candidate.digest &&
    receipt.repository === candidate.repository && receipt.base === candidate.base &&
    receipt.verifiedDigest === candidate.digest;
}

// A synthetic backup must never act as a second sender. The trusted fixture
// provides its current authoritative state separately; this is not remote proof.
export function restorePublicationFixture(saved, current) {
  const scope = scopeFor(saved?.repository);
  if (!scope || saved.repository !== current?.repository || saved.revision !== current.revision ||
      saved.revision !== repositoryFor(scope).revision ||
      !Number.isSafeInteger(saved.epoch) || saved.epoch < 1 ||
      !Number.isSafeInteger(current.epoch) || current.epoch < saved.epoch ||
      current.epoch >= Number.MAX_SAFE_INTEGER || !(saved.receipts instanceof Map) ||
      !(current.receipts instanceof Map)) return null;
  // Never union or trust receipts from the old copy; there is no reopening command.
  return { repository: current.repository, revision: current.revision,
    epoch: current.epoch + 1, quarantined: true, receipts: new Map(current.receipts) };
}

export function fixtureRestoreInspectionPermit(candidate, epoch) {
  return { principal: 'fixture:recovery-observer', action: 'fixture:inspect-restored',
    repository: candidate.repository, base: candidate.base, digest: candidate.digest, epoch, revoked: false };
}

export function observeRestoredFixture(fixture, candidate, verification, permit) {
  const deny = { fixture, status: 'refused', receipt: null };
  if (!candidate || fixture?.quarantined !== true || permit?.revoked !== false ||
      permit.principal !== 'fixture:recovery-observer' || permit.action !== 'fixture:inspect-restored' ||
      permit.repository !== candidate.repository || permit.base !== candidate.base ||
      permit.digest !== candidate.digest || permit.epoch !== fixture.epoch ||
      fixture.repository !== candidate.repository || fixture.revision !== candidate.base ||
      permit.principal === verification?.principal || permit.principal === candidate.executor) return deny;
  const expected = verification && verifyFixture(candidate, verification);
  if (!expected || expected.verifiedDigest !== verification.verifiedDigest) return deny;
  const receipt = fixture.receipts.get(candidate.digest);
  if (!validReceipt(receipt, candidate)) return { fixture, status: 'unknown', receipt: null };
  return { fixture, status: 'recorded', receipt };
}
