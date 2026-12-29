import assert from 'node:assert/strict';
import test from 'node:test';
import { exerciseRecoveryFixture, restoreRecoveryFixture, runRecoveryScenario } from '../src/recovery-fixture.mjs';
import { createFixture, fixtureContractDigest, stopMissionFixture, restoreMissionFixture } from '../src/mission.mjs';
import { fixtureMissionContract } from '../src/consent-fixture.mjs';
import { discoverFixture, prepareChange, verifyFixture, fixtureRestoreInspectionPermit, observeRestoredFixture } from '../src/scenario.mjs';
import { runSimulation } from '../src/simulation.mjs';

const budget = (spent, reserved) => ({ limit: 100, spent, reserved });
const checkJournal = report => {
  assert.deepEqual(report.journal.map(event => event.sequence), report.journal.map((_, index) => index + 1));
  assert.deepEqual(report.journal.at(-1).budget, report.budget);
  assert.equal(report.journal.at(-1).phase, report.phase);
  assert.equal(report.journal.at(-1).receipts, report.receipts);
  assert.ok(report.journal.every(event => event.repository === report.repository && event.revision === report.revision &&
    event.candidateDigest === report.candidateDigest && event.budget.spent + event.budget.reserved <= event.budget.limit));
};
const event = (report, kind) => report.journal.find(entry => entry.event === kind);

test('integrated nominal and refused paths retain scope, journal and accounted costs', () => {
  const nominal = runRecoveryScenario('nominal');
  assert.equal(nominal.consent, 'granted');
  assert.equal(nominal.checks.crossMission, 'refused');
  assert.equal(nominal.phase, 'active');
  assert.equal(nominal.receipts, 1);
  assert.deepEqual(nominal.budget, budget(15, 0));
  assert.equal(nominal.availableWithinMission, 25);
  assert.deepEqual(event(nominal, 'publication-receipt-recorded').budget, budget(0, 40));
  assert.deepEqual(event(nominal, 'terminal-cost-reconciled').budget, budget(15, 0));
  assert.equal(nominal.checks.repeatedSettlement, 'reconciled');
  checkJournal(nominal);
  const refused = runRecoveryScenario('refused');
  assert.equal(refused.consent, 'refused');
  assert.equal(refused.phase, 'proposed');
  assert.equal(refused.receipts, 0);
  assert.deepEqual(refused.budget, budget(0, 0));
  assert.equal(event(refused, 'cost-reserved'), undefined);
  checkJournal(refused);
});

test('same mission/publication scope stops before or after declared departure without unsafe release', () => {
  for (const [mode, reserved] of [['stop-before', 0], ['stop-after-unknown', 40]]) {
    const report = runRecoveryScenario(mode);
    assert.deepEqual(report.budget, budget(0, reserved));
    assert.deepEqual(event(report, 'cost-reserved').budget, budget(0, 40));
    assert.equal(report.phase, 'suspended');
    assert.equal(report.quarantined, true);
    assert.equal(report.receipts, 0);
    assert.deepEqual(report.checks, { crossMission: 'refused', oldPlan: 'refused', freshPlan: 'refused',
      freshDeparture: 'refused', oldPublication: 'refused', freshPublication: 'refused' });
    checkJournal(report);
  }
  assert.equal(event(runRecoveryScenario('stop-before'), 'departure-declared-uncertain'), undefined);
  assert.ok(event(runRecoveryScenario('stop-after-unknown'), 'departure-declared-uncertain'));
});

test('lost acknowledgement restores authoritative ledger and one receipt; terminal cost settles once without resume', () => {
  const report = runRecoveryScenario('restore-observed');
  assert.equal(report.phase, 'suspended');
  assert.equal(report.quarantined, true);
  assert.equal(report.missionVersion, 4);
  assert.equal(report.publicationEpoch, 3);
  assert.equal(report.receipts, 1);
  assert.deepEqual(report.checks, { crossMission: 'refused', oldPlan: 'refused', freshPlan: 'refused',
    freshDeparture: 'refused', oldPublication: 'refused',
    freshPublication: 'refused', crossScope: 'refused', crossScopeOwnPermit: 'refused', staleInspection: 'refused',
    receipt: 'recorded', staleAccounting: 'refused', preClosureSettlement: 'refused', settlement: 'reconciled', repeatedSettlement: 'reconciled' });
  assert.deepEqual(event(report, 'restored-current-source-quarantined').budget, budget(0, 40));
  assert.deepEqual(event(report, 'receipt-observed-without-accounting-settlement').budget, budget(0, 40));
  assert.deepEqual(event(report, 'former-sender-closed-reserve-retained').budget, budget(0, 40));
  assert.deepEqual(report.budget, budget(15, 0));
  assert.equal(report.availableWithinMission, 25);
  checkJournal(report);
  const pending = runRecoveryScenario('restore-unknown');
  assert.equal(pending.phase, 'suspended');
  assert.equal(pending.checks.receipt, 'recorded');
  assert.equal(pending.checks.settlement, 'refused');
  assert.equal(pending.receipts, 1);
  assert.deepEqual(pending.budget, budget(0, 40));
  assert.equal(pending.availableWithinMission, 0);
  checkJournal(pending);
});

test('restore rejects stale, diagonal or corrupt current snapshots and does not mutate prior sources', () => {
  const { backup, current } = exerciseRecoveryFixture('restore-observed');
  assert.deepEqual(backup.mission.reserved, 40);
  assert.equal(backup.publication.receipts.size, 0);
  assert.equal(current.publication.receipts.size, 1);
  const restored = restoreRecoveryFixture(backup, current);
  assert.equal(restored.mission.reserved, 40);
  assert.equal(restored.publication.receipts.size, 1);
  assert.ok(restored.mission.entries !== current.mission.entries);
  assert.ok(restored.publication.receipts !== current.publication.receipts);
  assert.equal(restoreRecoveryFixture(current, backup), null);
  assert.equal(restoreRecoveryFixture(backup, backup), null);
  assert.equal(restoreRecoveryFixture(backup, { ...current, mission: { ...current.mission, phase: 'active' } }), null);
  assert.equal(restoreRecoveryFixture(backup, { ...current, mission: { ...current.mission, reserved: 0 } }), null);
  assert.equal(restoreRecoveryFixture(backup, { ...current, publication: { ...current.publication, repository: 'fixture:other-repository' } }), null);
  assert.equal(restoreRecoveryFixture(backup, { ...current, journal: current.journal.slice(1) }), null);
  assert.equal(restoreRecoveryFixture(backup, { ...current, journal: current.journal.map((entry, i) => i === 1 ?
    { ...entry, event: 'other' } : entry) }), null);
  assert.equal(restoreRecoveryFixture(backup, { ...current, publication: { ...current.publication, receipts: new Map() } }), null);
  // A malformed receipt in current remains unknown even though its count still matches the journal.
  const [key, good] = [...current.publication.receipts][0];
  const badCurrent = { ...current, publication: { ...current.publication,
    receipts: new Map([[key, { ...good, githubCreated: true }]]) } };
  const badRestored = restoreRecoveryFixture(backup, badCurrent);
  const candidate = prepareChange(discoverFixture());
  const verification = verifyFixture(candidate, { principal: 'fixture:independent-reviewer',
    role: 'fixture:verifier', criteria: 'fixture:status-ready/v1' });
  const result = observeRestoredFixture(badRestored.publication, candidate, verification,
    fixtureRestoreInspectionPermit(candidate, badRestored.publication.epoch));
  assert.equal(result.status, 'unknown');
  assert.equal(result.receipt, null);
  assert.equal(badRestored.mission.reserved, 40);
  assert.equal(current.mission.reserved, 40);
});

test('mission stop requires current exact owner authorization; restore validates retained ledger not just totals', () => {
  const { backup, current } = exerciseRecoveryFixture('restore-observed');
  const held = backup.mission, contract = held.contract;
  const command = { kind: 'fixture:stop-mission', principal: contract.authority, scope: contract.scope,
    contractVersion: contract.version, contractDigest: fixtureContractDigest(contract),
    policyVersions: contract.policyVersions, stateVersion: held.stateVersion };
  const permit = { ...command, action: command.kind, from: 0, until: 10, revoked: false };
  for (const invalid of [undefined, {...permit, revoked: true}, {...permit, principal: 'other'},
    {...permit, stateVersion: permit.stateVersion + 1}, {...permit, contractDigest: 'other'},
    {...permit, scope: {...contract.scope, mission: 'other'}}, {...permit, until: 2}]) {
    assert.deepEqual(stopMissionFixture(held, command, invalid, 2), { state: held, outcome: 'refused' });
  }
  const stopped = stopMissionFixture(held, command, permit, 2);
  assert.equal(stopped.state.reserved, 0);
  assert.equal(stopped.state.phase, 'suspended');
  assert.deepEqual(stopMissionFixture(stopped.state, command, permit, 3), { state: stopped.state, outcome: 'refused' });
  const [key, entry] = [...current.mission.entries][0];
  assert.equal(restoreMissionFixture(held, {...current.mission, entries: new Map([[key, {...entry, digest: 'other'}]])}), null);
  assert.equal(restoreMissionFixture(held, {...current.mission, entries: new Map(), reserved: 0}), null);
  assert.equal(restoreMissionFixture(held, {...current.mission, entries: new Map([[key + ' ', entry]])}), null);
  assert.equal(restoreMissionFixture(held, {...current.mission, entries: new Map([[key, {...entry, actual: 0}]])}), null);
  const other = fixtureMissionContract(prepareChange(discoverFixture('complete', 'secondary')));
  assert.equal(restoreMissionFixture(held, createFixture(100, other, 'suspended', 3)), null);
});

test('CLI exposes only fixed recovery modes and deterministic non-operational reports', () => {
  for (const mode of ['nominal', 'refused', 'stop-before', 'stop-after-unknown', 'restore-observed', 'restore-unknown']) {
    const first = runSimulation(['--recovery-scenario', mode]);
    assert.deepEqual(runSimulation(['--recovery-scenario', mode]), first);
    assert.equal(first.code, 0);
    const report = JSON.parse(first.output);
    assert.equal(report.operational, false);
    assert.equal(report.externalEffects, 0);
    checkJournal(report);
  }
  assert.equal(runSimulation(['--recovery-scenario', 'live']).code, 2);
  assert.equal(runSimulation(['--recovery-scenario', 'nominal', '--repo=real']).code, 2);
});
