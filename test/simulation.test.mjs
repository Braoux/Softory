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
    assert.deepEqual(result, { code: 2, output: 'Mode refusé. Seules les fixtures locales sont disponibles.' });
  }
});


test('CLI simulation exercises permission, accounted planning and synthetic delivery', () => {
  for (const [mode, initial, observed, count] of [
    ['nominal', 'recorded', 'recorded', 1], ['revoked', 'refused', 'refused', 0],
    ['ack-lost', 'unknown', 'recorded', 1],
  ]) {
    const response = runSimulation(['--scenario', mode]);
    assert.equal(response.code, 0);
    const result = JSON.parse(response.output);
    assert.equal(result.operational, false);
    assert.equal(result.externalEffects, 0);
    assert.deepEqual(result.budget, { limit: 100, spent: 15, reserved: 0 });
    assert.equal(result.publication.initial, initial);
    assert.equal(result.publication.observed, observed);
    assert.equal(result.publication.count, count);
    assert.equal(result.publication.receipt?.githubCreated ?? false, false);
    if (!count) assert.equal(result.publication.receipt, null);
  }
  assert.equal(runSimulation(['--scenario', 'live']).code, 2);
});
