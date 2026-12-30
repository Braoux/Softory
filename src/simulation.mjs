import { renderFixtureReport } from './fixture-report.mjs';
import { runSupervisionHostScenario } from './supervision-host-fixture.mjs';
import { runRecoveryScenario } from './recovery-fixture.mjs';
import { runGateScenario } from './gate-fixture.mjs';
import { checkFixtureConsent, fixtureConsentSubject, fixtureMandate, fixtureMissionContract } from './consent-fixture.mjs';
import { planFixtureTeam } from './team-fixture.mjs';
import { createFixture, fixtureContractDigest, reserve, markUnknown, recordClosure, reconcile } from './mission.mjs';
import { discoverFixture, prepareChange, verifyFixture, createPublicationFixture,
  fixturePublicationPermit, publishFixture, reconcilePublication } from './scenario.mjs';

// Fixed local fixture only. No injected provider, file, network, or command adapters.
const FIXTURE = 'softory-local-v1';

/**
 * @param {readonly string[]} args
 * @returns {{code: number, output: string}}
 */
export function runSimulation(args) {
  if (args.length === 1 && args[0] === '--rapport-fixture') {
    try {
      return { code: 0, output: renderFixtureReport([
        runScenario('nominal'), runScenario('refused'), runRecoveryScenario('stop-after-unknown'),
        runSupervisionHostScenario('lifecycle'),
      ]) };
    } catch {
      return { code: 2, output: 'Rapport de fixture refusé : données absentes ou incohérentes.' };
    }
  }
  if (args.length === 2 && args[0] === '--supervision-scenario' &&
      ['reconnect', 'revoked', 'lifecycle'].includes(args[1])) {
    return { code: 0, output: JSON.stringify(runSupervisionHostScenario(args[1])) };
  }
  if (args.length === 2 && args[0] === '--recovery-scenario' &&
      ['nominal', 'refused', 'stop-before', 'stop-after-unknown', 'restore-observed', 'restore-unknown'].includes(args[1])) {
    return { code: 0, output: JSON.stringify(runRecoveryScenario(args[1])) };
  }
  if (args.length === 2 && args[0] === '--gate-scenario' &&
      ['stop-before', 'stop-after-unknown', 'stop-after-observed'].includes(args[1])) {
    return { code: 0, output: JSON.stringify(runGateScenario(args[1])) };
  }
  if (args.length === 2 && args[0] === '--scenario' &&
      ['nominal', 'revoked', 'ack-lost', 'no-verifier', 'refused', 'no-consent', 'stale-consent', 'incomplete-discovery'].includes(args[1])) {
    return { code: 0, output: JSON.stringify(runScenario(args[1])) };
  }
  if (args.length !== 1 || args[0] !== '--fixture') {
    return { code: 2, output: 'Mode refusé. Seules les fixtures locales sont disponibles.' };
  }

  return {
    code: 0,
    output: JSON.stringify({
      fixture: FIXTURE,
      mode: 'simulation',
      disposition: 'fixture-only',
      operational: false,
      events: ['fixture-selected', 'synthetic-result-produced'],
      externalEffects: 0,
    }),
  };
}


// Fixed test data only. Callers cannot supply a repository, cost, authority, or action.
function runScenario(kind) {
  const budgetLimit = 100;
  const authorizedCap = 40;
  const plan = planFixtureTeam({ profile: 'fixture:logic-change', cap: authorizedCap,
    verifierAvailable: kind !== 'no-verifier' });
  const halted = (extra = {}) => ({ mode: 'simulation', operational: false, externalEffects: 0,
    scenario: kind, plan, ...extra, budget: { limit: budgetLimit, spent: 0, reserved: 0 },
    publication: { initial: 'not-attempted', observed: 'not-attempted', receipt: null, count: 0 } });
  if (plan.type === 'fixture:proposal-refused') return halted();
  const implementer = plan.team.find(member => member.role === 'implementer');
  const verifier = plan.team.find(member => member.role === 'verifier');
  // Explicit fixture mapping; a proposed role does not grant authorization.
  const verifierPrincipals = new Map([['fixture:reviewer', 'fixture:independent-reviewer']]);
  const reviewer = verifierPrincipals.get(verifier?.agentId);
  const authorizedImplementer = 'fixture:implementer';
  if (implementer?.agentId !== authorizedImplementer || !reviewer || reviewer === implementer.agentId || plan.proposedUnits > authorizedCap ||
      plan.cap !== authorizedCap || authorizedCap > budgetLimit) throw new Error('inconsistent fixture team');
  const snapshot = discoverFixture(kind === 'incomplete-discovery' ? 'unobserved-status' : 'complete');
  const candidate = prepareChange(snapshot);
  if (!candidate) return halted({ discoveryRevision: snapshot.revision,
    discoveryDigest: snapshot.digest, discovery: snapshot.diagnostic, disposition: 'blocked-discovery' });
  const mandate = fixtureMandate(candidate);
  const submitted = kind === 'no-consent' ? undefined : {
    binding: kind === 'stale-consent' ? { ...mandate, revision: 'fixture:r9' } : mandate,
    context: { project: mandate.project, principal: mandate.principal },
    command: { type: 'decide', proposal: 'fixture:proposal', version: 0, consentFor: fixtureConsentSubject(mandate),
      decision: kind === 'refused' ? 'refused' : 'approved' },
  };
  const consent = checkFixtureConsent({ current: mandate, submitted });
  if (consent.status !== 'granted') return halted({ consent });
  const verification = verifyFixture(candidate, {
    principal: reviewer, role: 'fixture:verifier', criteria: 'fixture:status-ready/v1',
  });
  const principal = authorizedImplementer;
  const layers = ['instance', 'project', 'mission'];
  // The trusted fixture snapshot is initialized only after the prior typed consent.
  const contract = fixtureMissionContract(candidate);
  const authorizationVersion = { contractVersion: contract.version, contractDigest: fixtureContractDigest(contract),
    stateVersion: mandate.stateVersion, policyVersions: contract.policyVersions };
  if (authorizationVersion.contractDigest !== mandate.contractDigest) throw new Error('inconsistent fixture contract');
  const budget = createFixture(budgetLimit, contract, 'active', mandate.stateVersion);
  const request = { principal, instance: mandate.instance, project: mandate.project, mission: mandate.mission,
    key: 'one', digest: candidate.digest, action: 'simulate:plan', amount: authorizedCap,
    sender: 'fixture:accounting-sender', epoch: 1, revision: mandate.revision, ...authorizationVersion };
  // Fixture mandate is fixed independently of the team chosen above.
  const allowed = new Map([
    [authorizedImplementer, 'simulate:plan'], ['fixture:accounting-reviewer', 'simulate:reconcile'],
  ]);
  const makeGrants = (actor, action) => allowed.get(actor) !== action ? [] :
    layers.map((layer, index) => ({ layer, principal: actor, action,
      revoked: false, from: 0, until: 10, sender: request.sender, epoch: request.epoch, ...authorizationVersion,
      scope: Object.fromEntries(layers.slice(0, index + 1).map(key => [key, request[key]])) }));
  const grants = makeGrants(principal, request.action);
  const reserved = reserve(budget, request, grants, 1);
  if (reserved.outcome !== 'reserved' || !verification) throw new Error('inconsistent fixture baseline');
  const pending = markUnknown(reserved.state, request, grants, 2);
  if (pending.outcome !== 'unknown') throw new Error('inconsistent fixture accounting');
  const observer = { principal: 'fixture:accounting-reviewer', ...authorizationVersion };
  const bound = { observer: observer.principal, digest: candidate.digest,
    correlation: JSON.stringify([principal, request.instance, request.project, request.mission, request.key]),
    sender: request.sender, epoch: request.epoch, closureId: 'fixture:accounting-closure',
    revision: request.revision, ...authorizationVersion };
  const observerGrants = makeGrants(observer.principal, 'simulate:reconcile');
  const closed = recordClosure(pending.state, request, observer, observerGrants, 3,
    { ...bound, kind: 'fixture:sender-closed', closedAt: 3 });
  if (closed.outcome !== 'closed') throw new Error('inconsistent fixture closure');
  const reconciled = reconcile(closed.state, request, observer, observerGrants, 4,
    { ...bound, kind: 'fixture:terminal-observation', observedAt: 4, result: 'applied', actual: 15 });
  if (reconciled.outcome !== 'reconciled') throw new Error('inconsistent fixture evidence');
  const permit = { ...fixturePublicationPermit(candidate), revoked: kind === 'revoked' };
  const recorded = publishFixture(createPublicationFixture(), candidate, verification, permit, {
    loseAcknowledgement: kind === 'ack-lost',
  });
  const observed = recorded.status === 'unknown'
    ? reconcilePublication(recorded.fixture, candidate, verification, permit) : recorded;
  return { mode: 'simulation', operational: false, externalEffects: 0, scenario: kind,
    discoveryRevision: snapshot.revision, planDigest: candidate.digest, plan, consent,
    budget: { limit: reconciled.state.limit, spent: reconciled.state.spent, reserved: reconciled.state.reserved },
    publication: { initial: recorded.status, observed: observed.status, receipt: observed.receipt,
      count: observed.fixture.receipts.size } };
}
