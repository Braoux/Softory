// Fixed in-memory planning fixture. Model labels are metadata, not invocations.
const PROFILES = new Map([
  ['fixture:doc-change', ['editor', 'verifier']],
  ['fixture:logic-change', ['implementer', 'tester', 'verifier']],
]);
const CATALOG = Object.freeze([
  Object.freeze({ id: 'fixture:editor', role: 'editor', units: 2 }),
  Object.freeze({ id: 'fixture:implementer', role: 'implementer', units: 5 }),
  Object.freeze({ id: 'fixture:tester', role: 'tester', units: 3 }),
  Object.freeze({ id: 'fixture:reviewer', role: 'verifier', units: 2 }),
]);
const MODEL_LABELS = new Set(['fixture:model-a', 'fixture:model-b']);
const refuse = reason => ({ type: 'fixture:proposal-refused', reason, executed: false });

/** Propose exactly one synthetic assignment per required role, never an action. */
export function planFixtureTeam(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return refuse('invalid-fixture-input');
  const { profile, cap, modelLabel = 'fixture:model-a', verifierAvailable = true } = input;
  const roles = PROFILES.get(profile);
  if (!roles || !Number.isSafeInteger(cap) || cap < 0 ||
      !MODEL_LABELS.has(modelLabel) || typeof verifierAvailable !== 'boolean') return refuse('invalid-fixture-input');

  const team = [];
  const used = new Set();
  for (const role of roles) {
    const actor = CATALOG.find(entry => entry.role === role && !used.has(entry.id) &&
      (role !== 'verifier' || verifierAvailable));
    if (!actor) return refuse('distinct-verifier-unavailable');
    used.add(actor.id);
    team.push({ agentId: actor.id, role, units: actor.units, modelLabel });
  }

  const units = team.reduce((sum, assignment) => sum + assignment.units, 0);
  if (units > cap) return refuse('budget-insufficient');
  return {
    type: 'fixture:team-proposal', profile, cap, proposedUnits: units, team,
    rationale: 'One distinct synthetic actor per required fixture role; no unused roles.',
    executed: false, operational: false,
  };
}
