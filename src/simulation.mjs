import { createFixture, reserve, markUnknown, reconcile } from './mission.mjs';
import { discoverFixture, prepareChange, verifyFixture, createPublicationFixture,
  fixturePublicationPermit, publishFixture, reconcilePublication } from './scenario.mjs';

// Fixed local fixture only. No injected provider, file, network, or command adapters.
const FIXTURE = 'softory-local-v1';

/**
 * @param {readonly string[]} args
 * @returns {{code: number, output: string}}
 */
export function runSimulation(args) {
  if (args.length === 2 && args[0] === '--scenario' &&
      ['nominal', 'revoked', 'ack-lost'].includes(args[1])) {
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
  const snapshot = discoverFixture();
  const candidate = prepareChange(snapshot);
  const verification = verifyFixture(candidate, {
    principal: 'fixture:independent-reviewer', role: 'fixture:verifier', criteria: 'fixture:status-ready/v1',
  });
  const principal = 'fixture:implementer';
  const layers = ['instance', 'project', 'mission'];
  const request = { principal, instance: 'demo-i', project: 'demo-p', mission: 'demo-m',
    key: 'one', digest: candidate.digest, action: 'simulate:plan', amount: 40 };
  const makeGrants = (actor, action) => layers.map((layer, index) => ({ layer, principal: actor, action,
    revoked: false, from: 0, until: 10,
    scope: Object.fromEntries(layers.slice(0, index + 1).map(key => [key, request[key]])) }));
  const grants = makeGrants(principal, request.action);
  const reserved = reserve(createFixture(100), request, grants, 1);
  if (reserved.outcome !== 'reserved' || !verification) throw new Error('inconsistent fixture baseline');
  const pending = markUnknown(reserved.state, request, grants, 2);
  if (pending.outcome !== 'unknown') throw new Error('inconsistent fixture accounting');
  const observer = { principal: 'fixture:accounting-reviewer' };
  const reconciled = reconcile(pending.state, request, observer,
    makeGrants(observer.principal, 'simulate:reconcile'), 3, {
      kind: 'fixture:observation', observer: observer.principal, digest: candidate.digest,
      correlation: JSON.stringify([principal, request.instance, request.project, request.mission, request.key]),
      result: 'applied', actual: 15,
    });
  if (reconciled.outcome !== 'reconciled') throw new Error('inconsistent fixture evidence');
  const permit = { ...fixturePublicationPermit(candidate), revoked: kind === 'revoked' };
  const recorded = publishFixture(createPublicationFixture(), candidate, verification, permit, {
    loseAcknowledgement: kind === 'ack-lost',
  });
  const observed = recorded.status === 'unknown'
    ? reconcilePublication(recorded.fixture, candidate, verification, permit) : recorded;
  return { mode: 'simulation', operational: false, externalEffects: 0, scenario: kind,
    discoveryRevision: snapshot.revision, planDigest: candidate.digest,
    budget: { limit: reconciled.state.limit, spent: reconciled.state.spent, reserved: reconciled.state.reserved },
    publication: { initial: recorded.status, observed: observed.status, receipt: observed.receipt,
      count: observed.fixture.receipts.size } };
}
