import assert from 'node:assert/strict';
import test from 'node:test';
import { planFixtureTeam } from '../src/team-fixture.mjs';

test('two fixed profiles yield different minimal teams and a distinct verifier', () => {
  for (const [profile, roles, units] of [
    ['fixture:doc-change', ['editor', 'verifier'], 4],
    ['fixture:logic-change', ['implementer', 'tester', 'verifier'], 10],
  ]) {
    const proposal = planFixtureTeam({ profile, cap: units });
    assert.deepEqual(planFixtureTeam({ profile, cap: units }), proposal);
    assert.deepEqual(proposal.team.map(member => member.role), roles);
    assert.equal(new Set(proposal.team.map(member => member.agentId)).size, roles.length);
    assert.equal(proposal.proposedUnits, units);
    assert.equal(proposal.type, 'fixture:team-proposal');
    assert.equal(proposal.executed, false);
    assert.equal(proposal.operational, false);
  }
});

test('changing the model label does not change identities, roles, or budget', () => {
  const input = { profile: 'fixture:logic-change', cap: 10 };
  const proposal = planFixtureTeam(input);
  const replacement = planFixtureTeam({ ...input, modelLabel: 'fixture:model-b' });
  assert.deepEqual(replacement, { ...proposal, team: proposal.team.map(member => ({
    ...member, modelLabel: 'fixture:model-b',
  })) });
});

test('budget, distinct verifier, and fixed-input constraints fail closed', () => {
  for (const invalid of [undefined, null, [], 'fixture:logic-change']) {
    assert.deepEqual(planFixtureTeam(invalid),
      { type: 'fixture:proposal-refused', reason: 'invalid-fixture-input', executed: false });
  }
  const input = { profile: 'fixture:logic-change', cap: 10 };
  for (const [overrides, reason] of [
    [{ cap: 9 }, 'budget-insufficient'],
    [{ verifierAvailable: false }, 'distinct-verifier-unavailable'],
    [{ modelLabel: 'other' }, 'invalid-fixture-input'],
    [{ profile: 'arbitrary' }, 'invalid-fixture-input'],
    [{ cap: 2.5 }, 'invalid-fixture-input'],
  ]) assert.deepEqual(planFixtureTeam({ ...input, ...overrides }),
    { type: 'fixture:proposal-refused', reason, executed: false });
});
