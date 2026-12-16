import assert from 'node:assert/strict';
import test from 'node:test';
import { runSimulation } from '../src/simulation.mjs';

test('explicit fixture is deterministic and never reports operational verification', () => {
  const first = runSimulation(['--fixture']);
  assert.deepEqual(runSimulation(['--fixture']), first);
  assert.equal(first.code, 0);
  assert.deepEqual(JSON.parse(first.output), {
    fixture: 'softory-local-v1',
    mode: 'simulation',
    disposition: 'fixture-only',
    operational: false,
    events: ['fixture-selected', 'synthetic-result-produced'],
    externalEffects: 0,
  });
});

test('refuses missing, unknown, and extra options without reflecting arguments', () => {
  for (const args of [[], ['--live'], ['--fixture', '--repo=private'], ['--fixture', '--fixture']]) {
    const result = runSimulation(args);
    assert.deepEqual(result, { code: 2, output: 'Mode refusé. Seul --fixture est disponible.' });
  }
});
