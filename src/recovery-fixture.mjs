import { fixtureMandate, fixtureConsentSubject, checkFixtureConsent, fixtureMissionContract } from './consent-fixture.mjs';
import { createFixture, fixtureContractDigest, reserve, markUnknown, recordClosure, reconcile,
  stopMissionFixture, restoreMissionFixture } from './mission.mjs';
import { discoverFixture, prepareChange, verifyFixture, createPublicationFixture, fixturePublicationPermit,
  publishFixture, restorePublicationFixture, fixtureRestoreInspectionPermit, observeRestoredFixture } from './scenario.mjs';

// Fixed in-memory exercise; all snapshots, event sequences, grants and observations are fabricated.
const MODES = ['nominal', 'refused', 'stop-before', 'stop-after-unknown', 'restore-observed', 'restore-unknown'];
const LAYERS = ['instance', 'project', 'mission'];
const budgetOf = mission => ({ limit: mission.limit, spent: mission.spent, reserved: mission.reserved });
const sameBudget = (a, b) => a && b && ['limit', 'spent', 'reserved'].every(key => a[key] === b[key]);
const currentContext = mission => ({ contractVersion: mission.contract.version,
  contractDigest: fixtureContractDigest(mission.contract), policyVersions: mission.contract.policyVersions,
  stateVersion: mission.stateVersion });
const snapshot = state => ({ budget: budgetOf(state.mission), phase: state.mission.phase,
  missionVersion: state.mission.stateVersion, publicationEpoch: state.publication.epoch,
  quarantined: state.publication.quarantined, receipts: state.publication.receipts.size,
  repository: state.publication.repository, revision: state.publication.revision,
  candidateDigest: state.mission.contract.targetDigest });

function recorded(state, event) {
  return { ...state, journal: [...state.journal, { sequence: state.journal.length + 1, event, ...snapshot(state) }] };
}

const SNAPSHOT_KEYS = ['phase', 'missionVersion', 'publicationEpoch', 'quarantined', 'receipts',
  'repository', 'revision', 'candidateDigest'];
const units = value => Number.isSafeInteger(value) && value >= 0;

function validJournal(state) {
  if (!state?.mission?.contract || !(state.publication?.receipts instanceof Map) || !Array.isArray(state.journal) ||
      !state.journal.length || !state.journal.every((entry, index) => entry?.sequence === index + 1 &&
        typeof entry.event === 'string' && entry.budget && ['limit', 'spent', 'reserved'].every(key => units(entry.budget[key])) &&
        entry.budget.spent + entry.budget.reserved <= entry.budget.limit && units(entry.receipts) &&
        units(entry.missionVersion) && units(entry.publicationEpoch) &&
        ['repository', 'revision', 'candidateDigest'].every(key => entry[key] === state.journal.at(-1)?.[key]) &&
        entry.budget.limit === state.mission.limit &&
        (index === 0 || (['missionVersion', 'publicationEpoch', 'receipts'].every(key => entry[key] >= state.journal[index - 1][key]) &&
          entry.budget.spent >= state.journal[index - 1].budget.spent)))) return false;
  const last = state.journal.at(-1), now = snapshot(state);
  return sameBudget(last.budget, now.budget) && SNAPSHOT_KEYS.every(key => last[key] === now[key]);
}

function sameEvent(a, b) {
  return a?.sequence === b?.sequence && a.event === b.event && sameBudget(a.budget, b.budget) &&
    SNAPSHOT_KEYS.every(key => a[key] === b[key]);
}

/** Restore from the supplied trusted current fixture source only, not from externally supplied evidence. */
export function restoreRecoveryFixture(saved, current) {
  if (!validJournal(saved) || !validJournal(current) || current.mission.phase !== 'suspended' ||
      current.publication.quarantined !== true || saved.journal.length > current.journal.length ||
      !saved.journal.every((entry, index) => sameEvent(entry, current.journal[index]))) return null;
  // The fixed integrated profile binds the publication and mission scopes, including the candidate digest.
  const primary = prepareChange(discoverFixture());
  const contract = fixtureMissionContract(primary);
  if ([saved, current].some(state => state.publication.repository !== primary.repository ||
      state.publication.revision !== primary.base ||
      fixtureContractDigest(state.mission.contract) !== fixtureContractDigest(contract))) return null;
  // No disappearance or rewriting of a receipt is part of this fixture's current-source model.
  const receiptFields = ['kind', 'fixtureOnly', 'githubCreated', 'id', 'repository', 'base', 'verifiedDigest'];
  if ([...saved.publication.receipts].some(([key, receipt]) => {
    const latest = current.publication.receipts.get(key);
    return !receipt || !latest || receiptFields.some(field => receipt[field] !== latest[field]);
  })) return null;
  const mission = restoreMissionFixture(saved.mission, current.mission);
  const publication = restorePublicationFixture(saved.publication, current.publication);
  if (!mission || !publication) return null;
  return recorded({ mission, publication, journal: current.journal.map(entry => ({ ...entry, budget: { ...entry.budget } })) },
    'restored-current-source-quarantined');
}

const makeGrants = (mission, request, principal, action) => LAYERS.map((layer, index) => ({
  layer, principal, action, scope: Object.fromEntries(LAYERS.slice(0, index + 1).map(key => [key, request[key]])),
  sender: request.sender, epoch: request.epoch, from: 0, until: 10, revoked: false, ...currentContext(mission),
}));

function stopBoth(state, now) {
  const mission = state.mission;
  const command = { kind: 'fixture:stop-mission', principal: mission.contract.authority,
    scope: mission.contract.scope, ...currentContext(mission) };
  const stopped = stopMissionFixture(mission, command,
    { ...command, action: command.kind, from: 0, until: 10, revoked: false }, now);
  const publication = restorePublicationFixture(state.publication, state.publication);
  if (stopped.outcome !== 'stopped' || !publication) throw new Error('inconsistent fixture stop');
  return recorded({ ...state, mission: stopped.state, publication }, 'mission-stopped-publication-quarantined');
}

// Private fixture test harness, no callable external repository/provider/command input.
export function exerciseRecoveryFixture(mode) {
  if (!MODES.includes(mode)) throw new Error('unknown recovery fixture mode');
  const candidate = prepareChange(discoverFixture());
  const other = prepareChange(discoverFixture('complete', 'secondary'));
  const verifier = { principal: 'fixture:independent-reviewer', role: 'fixture:verifier', criteria: 'fixture:status-ready/v1' };
  const verification = verifyFixture(candidate, verifier), otherVerification = verifyFixture(other, verifier);
  if (!verification || !otherVerification) throw new Error('inconsistent fixture evidence');
  const contract = fixtureMissionContract(candidate), mandate = fixtureMandate(candidate);
  const initialMission = createFixture(100, contract, 'proposed', mandate.stateVersion);
  let state = recorded({ mission: initialMission, publication: createPublicationFixture(), journal: [] }, 'proposal-created');
  const decision = mode === 'refused' ? 'refused' : 'approved';
  const consent = checkFixtureConsent({ current: mandate, submitted: {
    binding: mandate, context: { project: mandate.project, principal: mandate.principal },
    command: { type: 'decide', proposal: 'fixture:proposal', version: 0,
      consentFor: fixtureConsentSubject(mandate), decision },
  }});
  const checks = {};
  if (mode === 'refused') {
    state = recorded(state, 'consent-refused');
    return { state, checks, consent: consent.status };
  }
  if (consent.status !== 'granted' || fixtureContractDigest(contract) !== mandate.contractDigest) throw new Error('inconsistent fixture consent');
  state = recorded({ ...state, mission: createFixture(100, contract, 'active', mandate.stateVersion + 1) }, 'consent-granted-mission-active');
  const request = { ...contract.scope, principal: contract.executor, key: 'recovery-intent-one',
    digest: candidate.digest, revision: candidate.base, action: 'simulate:plan', amount: contract.cap,
    sender: 'fixture:recovery-accounting-sender', epoch: 1, ...currentContext(state.mission) };
  const grants = makeGrants(state.mission, request, request.principal, request.action);
  const diagonal = { ...request, project: 'fixture:other-project', digest: other.digest };
  checks.crossMission = reserve(state.mission, diagonal,
    makeGrants(state.mission, diagonal, request.principal, request.action), 1).outcome;
  if (checks.crossMission !== 'refused' || candidate.base !== other.base || candidate.repository === other.repository) {
    throw new Error('inconsistent fixture cross-scope refusal');
  }
  state = recorded(state, 'cross-scope-mission-refused');
  const publicationPermit = fixturePublicationPermit(candidate, state.publication.epoch);
  const held = reserve(state.mission, request, grants, 1);
  if (held.outcome !== 'reserved') throw new Error('inconsistent fixture reservation');
  state = recorded({ ...state, mission: held.state }, 'cost-reserved');
  const backup = state;

  function checkStopped(stopped) {
    // Even fresh versioned grants cannot start or disclose a plan in the suspended mission.
    const freshRequest = { ...request, ...currentContext(stopped.mission), key: 'new-after-stop' };
    checks.oldPlan = markUnknown(stopped.mission, request, grants, 5).outcome;
    checks.freshPlan = reserve(stopped.mission, freshRequest,
      makeGrants(stopped.mission, freshRequest, request.principal, request.action), 5).outcome;
    const freshDeparture = { ...request, ...currentContext(stopped.mission) };
    checks.freshDeparture = markUnknown(stopped.mission, freshDeparture,
      makeGrants(stopped.mission, freshDeparture, request.principal, request.action), 5).outcome;
    checks.oldPublication = publishFixture(stopped.publication, candidate, verification, publicationPermit).status;
    checks.freshPublication = publishFixture(stopped.publication, candidate, verification,
      fixturePublicationPermit(candidate, stopped.publication.epoch)).status;
    if (Object.values(checks).some(outcome => outcome !== 'refused')) throw new Error('fixture stop bypass');
  }
  if (mode === 'stop-before') {
    state = stopBoth(state, 2);
    checkStopped(state);
    state = recorded(state, 'stale-and-fresh-actions-refused');
    return { state, backup, checks, consent: consent.status };
  }

  const pending = markUnknown(state.mission, request, grants, 2);
  if (pending.outcome !== 'unknown') throw new Error('inconsistent fixture departure');
  state = recorded({ ...state, mission: pending.state }, 'departure-declared-uncertain');
  if (mode === 'stop-after-unknown') {
    state = stopBoth(state, 3);
    checkStopped(state);
    state = recorded(state, 'stale-and-fresh-actions-refused');
    return { state, backup, checks, consent: consent.status };
  }

  const lost = mode.startsWith('restore-');
  const publication = publishFixture(state.publication, candidate, verification, publicationPermit, { loseAcknowledgement: lost });
  if (publication.status !== (lost ? 'unknown' : 'recorded')) throw new Error('inconsistent fixture publication');
  state = recorded({ ...state, publication: publication.fixture }, lost ? 'publication-acknowledgement-lost' : 'publication-receipt-recorded');
  let current;
  if (lost) {
    current = stopBoth(state, 3);
    state = restoreRecoveryFixture(backup, current);
    if (!state) throw new Error('inconsistent fixture restoration');
    checkStopped(state);
    state = recorded(state, 'stale-and-fresh-actions-refused');
    const permit = fixtureRestoreInspectionPermit(candidate, state.publication.epoch);
    checks.crossScope = observeRestoredFixture(state.publication, other, otherVerification, permit).status;
    checks.crossScopeOwnPermit = observeRestoredFixture(state.publication, other, otherVerification,
      fixtureRestoreInspectionPermit(other, state.publication.epoch)).status;
    checks.staleInspection = observeRestoredFixture(state.publication, candidate, verification,
      fixtureRestoreInspectionPermit(candidate, state.publication.epoch - 1)).status;
    const observed = observeRestoredFixture(state.publication, candidate, verification, permit);
    checks.receipt = observed.status;
    if (checks.crossScope !== 'refused' || checks.crossScopeOwnPermit !== 'refused' || checks.staleInspection !== 'refused' || observed.status !== 'recorded') {
      throw new Error('inconsistent fixture receipt observation');
    }
    // A receipt alone is not final accounting evidence.
    state = recorded(state, 'receipt-observed-without-accounting-settlement');
  }

  const observer = { principal: contract.observer, ...currentContext(state.mission) };
  const observerGrants = makeGrants(state.mission, request, observer.principal, 'simulate:reconcile');
  const bound = { observer: observer.principal, correlation: JSON.stringify([request.principal,
    request.instance, request.project, request.mission, request.key]), digest: request.digest,
    revision: request.revision, sender: request.sender, epoch: request.epoch,
    closureId: 'fixture:recovery-closure', contractVersion: request.contractVersion,
    contractDigest: request.contractDigest, stateVersion: request.stateVersion, policyVersions: request.policyVersions };
  if (lost) {
    const oldObserver = { principal: contract.observer, ...currentContext(backup.mission) };
    const oldObserverGrants = makeGrants(backup.mission, request, oldObserver.principal, 'simulate:reconcile');
    checks.staleAccounting = recordClosure(state.mission, request, oldObserver, oldObserverGrants, 4,
      { ...bound, kind: 'fixture:sender-closed', closedAt: 4 }).outcome;
    if (checks.staleAccounting !== 'refused') throw new Error('fixture stale accounting authority');
  }
  const terminal = { ...bound, kind: 'fixture:terminal-observation', observedAt: 6, result: 'applied', actual: 15 };
  checks.preClosureSettlement = reconcile(state.mission, request, observer, observerGrants, 4,
    { ...terminal, observedAt: 4 }).outcome;
  if (checks.preClosureSettlement !== 'refused') throw new Error('fixture premature settlement');
  const closed = recordClosure(state.mission, request, observer, observerGrants, 5,
    { ...bound, kind: 'fixture:sender-closed', closedAt: 5 });
  if (closed.outcome !== 'closed') throw new Error('inconsistent fixture closure');
  state = recorded({ ...state, mission: closed.state }, 'former-sender-closed-reserve-retained');
  const unsettled = mode === 'restore-unknown';
  const settled = reconcile(state.mission, request, observer, observerGrants, 6,
    unsettled ? { ...terminal, result: 'residual' } : terminal);
  checks.settlement = settled.outcome;
  if (settled.outcome !== (unsettled ? 'refused' : 'reconciled')) throw new Error('inconsistent fixture settlement');
  state = recorded({ ...state, mission: settled.state }, unsettled ? 'nonterminal-cost-retained' : 'terminal-cost-reconciled');
  if (!unsettled) {
    const replay = reconcile(state.mission, request, observer, observerGrants, 7, terminal);
    if (replay.outcome !== 'reconciled' || replay.state !== state.mission) throw new Error('fixture double settlement');
    checks.repeatedSettlement = replay.outcome;
    state = recorded(state, 'duplicate-settlement-no-change');
  }
  return { state, backup, current, checks, consent: consent.status };
}

export function runRecoveryScenario(mode) {
  const run = exerciseRecoveryFixture(mode);
  return { mode: 'simulation', scenario: mode, operational: false, externalEffects: 0,
    consent: run.consent, checks: run.checks, ...snapshot(run.state),
    availableWithinMission: run.state.mission.contract.cap - run.state.mission.reserved - run.state.mission.spent,
    journal: run.state.journal };
}
