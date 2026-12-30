import assert from 'node:assert/strict';
import test from 'node:test';
import { runSimulation } from '../src/simulation.mjs';

import { checkFixtureConsent, fixtureConsentSubject, fixtureMandate } from '../src/consent-fixture.mjs';

test('consent binds exact typed decision and current mandate fields', () => {
  const current = fixtureMandate({ base: 'fixture:r1', digest: 'c'.repeat(64) });
  const submitted = { binding: current, context: { project: current.project, principal: current.principal },
    command: { type: 'decide', proposal: 'fixture:proposal', version: 0, decision: 'approved', consentFor: fixtureConsentSubject(current) } };
  const check = changes => checkFixtureConsent({ current, submitted: { ...submitted, ...changes } }).status;
  assert.equal(check({}), 'granted');
  const next = fixtureMandate({ base: 'fixture:r1', digest: 'd'.repeat(64) });
  assert.equal(checkFixtureConsent({ current: next, submitted: { ...submitted, binding: next } }).status,
    'no-consent');
  for (const command of ['oui', { type: 'fixture:team-proposal' }, { type: 'fixture:publication-permit' },
    { ...submitted.command, version: 1 }]) assert.equal(check({ command }), 'no-consent');
  assert.equal(check({ context: { ...submitted.context, principal: 'fixture:reader' } }), 'no-consent');
  assert.equal(check({ context: { ...submitted.context, project: 'fixture:other' } }), 'no-consent');
  for (const change of [{ cap: 41 }, { goal: 'fixture:other' }, { digest: 'a'.repeat(64) },
    { revision: 'fixture:r2' }, { mission: 'other' }, { mandate: 'fixture:mandate/v2' },
    { contractDigest: 'f'.repeat(64) }, { stateVersion: 2 }]) {
    assert.equal(check({ binding: { ...current, ...change } }), 'stale-consent');
  }
});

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
    assert.equal(result.plan.type, 'fixture:team-proposal');
    assert.equal(result.plan.executed, false);
    assert.equal(result.plan.cap, 40);
    assert.ok(result.plan.proposedUnits <= result.plan.cap && result.plan.cap <= result.budget.limit);
    assert.notEqual(result.plan.team.find(member => member.role === 'implementer').agentId,
      result.plan.team.find(member => member.role === 'verifier').agentId);
    assert.equal(result.publication.initial, initial);
    assert.equal(result.publication.observed, observed);
    assert.equal(result.publication.count, count);
    assert.equal(result.publication.receipt?.githubCreated ?? false, false);
    if (!count) assert.equal(result.publication.receipt, null);
  }
  assert.equal(runSimulation(['--scenario', 'live']).code, 2);
});

test('no verifier means no discovery, reservation or synthetic publication', () => {
  const response = runSimulation(['--scenario', 'no-verifier']);
  assert.equal(response.code, 0);
  assert.deepEqual(JSON.parse(response.output), {
    mode: 'simulation', operational: false, externalEffects: 0, scenario: 'no-verifier',
    plan: { type: 'fixture:proposal-refused', reason: 'distinct-verifier-unavailable', executed: false },
    budget: { limit: 100, spent: 0, reserved: 0 },
    publication: { initial: 'not-attempted', observed: 'not-attempted', receipt: null, count: 0 },
  });
});

test('fixed consent refusal, absence and staleness block before any accounting or receipt', () => {
  for (const [mode, status] of [['refused', 'refused'], ['no-consent', 'no-consent'], ['stale-consent', 'stale-consent']]) {
    const reply = runSimulation(['--scenario', mode]);
    assert.equal(reply.code, 0);
    const result = JSON.parse(reply.output);
    assert.deepEqual(result.consent, { status });
    assert.deepEqual(result.budget, { limit: 100, spent: 0, reserved: 0 });
    assert.deepEqual(result.publication, { initial: 'not-attempted', observed: 'not-attempted', receipt: null, count: 0 });
    assert.equal(result.operational, false);
  }
});

test('fixed incomplete discovery exposes only the fixture gap and cannot reserve or publish', () => {
  const response = runSimulation(['--scenario', 'incomplete-discovery']);
  assert.equal(response.code, 0);
  const result = JSON.parse(response.output);
  assert.equal(result.operational, false);
  assert.equal(result.externalEffects, 0);
  assert.equal(result.disposition, 'blocked-discovery');
  assert.equal(result.discoveryRevision, 'fixture:r1');
  assert.match(result.discoveryDigest, /^[a-f0-9]{64}$/);
  assert.equal(result.discovery.status, 'incomplete');
  assert.deepEqual(result.discovery.gaps, [{ path: 'status.txt', status: 'not-observed', reason: 'fixture:read-unavailable' }]);
  assert.equal(result.consent, undefined);
  assert.deepEqual(result.budget, { limit: 100, spent: 0, reserved: 0 });
  assert.deepEqual(result.publication, { initial: 'not-attempted', observed: 'not-attempted', receipt: null, count: 0 });
  const nominal = JSON.parse(runSimulation(['--scenario', 'nominal']).output);
  assert.equal(nominal.publication.count, 1);
});
