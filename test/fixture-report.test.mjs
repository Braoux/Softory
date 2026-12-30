import assert from 'node:assert/strict';
import test from 'node:test';
import { runSimulation } from '../src/simulation.mjs';
import { renderFixtureReport } from '../src/fixture-report.mjs';

const inputs = () => [
  ['--scenario', 'nominal'], ['--scenario', 'refused'],
  ['--recovery-scenario', 'stop-after-unknown'], ['--supervision-scenario', 'lifecycle'],
].map(args => JSON.parse(runSimulation(args).output));

test('report is a deterministic projection of the four existing fixture routes', () => {
  const values = inputs(), result = runSimulation(['--rapport-fixture']);
  assert.equal(result.code, 0);
  assert.deepEqual(result, runSimulation(['--rapport-fixture']));
  assert.equal(result.output, renderFixtureReport(values));
  const [nom, refused, stop, life] = result.output.split(/## [1-4]\. /u).slice(1);
  const triplet = b => [b.limit, b.spent, b.reserved].join(' / ');
  assert.ok(nom.includes(triplet(values[0].budget)));
  assert.ok(nom.includes(values[0].planDigest));
  assert.ok(nom.includes('Reçu synthétique observé : 1'));
  assert.ok(refused.includes(triplet(values[1].budget)));
  assert.ok(refused.includes('Publication non tentée'));
  assert.ok(stop.includes(triplet(values[2].budget)));
  assert.ok(stop.includes('incertaine'));
  assert.ok(stop.includes('Aucune reprise montrée ici'));
  assert.ok(life.includes(triplet(values[3].after.budget)));
  assert.ok(life.includes(triplet(values[3].final.budget)));
  assert.ok(life.includes('fixture séparée'));
  assert.ok(result.output.includes('NON OPÉRATIONNELLE'));
  assert.ok(result.output.includes('50 états opérationnels'));
});
test('report refuses missing and contradictory projections instead of inventing facts', () => {
  for (const corrupt of [
    x => x.pop(),
    x => { x[0].operational = true; },
    x => { x[0].publication.receipt.githubCreated = true; },
    x => { delete x[0].publication.receipt; },
    x => { x[0].publication.receipt.verifiedDigest = 'a'.repeat(64); },
    x => { x[0].budget.spent = x[0].plan.cap + 1; },
    x => { x[1].budget.spent = 1; },
    x => { x[1].publication.count = 1; },
    x => { x[2].budget.reserved = 0; },
    x => { x[2].journal = []; },
    x => { x[2].checks.freshDeparture = 'allowed'; },
    x => { x[3].after.evidence = 'reconciled'; },
    x => { x[3].final.budget.spent = x[3].after.budget.spent + x[3].after.budget.reserved + 1; },
    x => { x[3].initial.budget.spent = 5; x[3].after.budget.spent = 5; x[3].final.budget.spent = 4; },
    x => { delete x[3].final; },
    x => { x[3].unresolvedResume = 'control-recorded'; },
  ]) {
    const values = inputs();
    corrupt(values);
    assert.throws(() => renderFixtureReport(values), /inconsistent fixture report/u);
  }
});
test('display does not copy arbitrary data or expose command inputs', () => {
  const values = inputs();
  values[0].plan.rationale = 'SECRET-DO-NOT-PRINT';
  values[0].publication.receipt.id = 'SECRET-DO-NOT-PRINT';
  values[2].journal[0].repository = 'SECRET-DO-NOT-PRINT';
  assert.ok(!renderFixtureReport(values).includes('SECRET-DO-NOT-PRINT'));
  for (const args of [['--rapport-fixture', 'SECRET-DO-NOT-PRINT'], ['--rapport-fixture=live'],
    ['--rapport-fixture', '--fixture']]) {
    const r = runSimulation(args);
    assert.equal(r.code, 2);
    assert.ok(!r.output.includes('SECRET-DO-NOT-PRINT'));
  }
});
