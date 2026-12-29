import { createHash } from 'node:crypto';
import { conversationFixture, createSupervisionState } from './supervision-fixture.mjs';
import { fixtureContractDigest } from './mission.mjs';

const OWNER = 'fixture:owner';
const PROJECT = 'fixture:project';
const PROPOSAL = 'fixture:proposal';
const GOAL = 'fixture:logic-change';
const MANDATE = 'fixture:mandate/v1';

// The complete accounting contract is a fixed fixture profile, never inferred from free text.
export function fixtureMissionContract(candidate) {
  return { kind: 'fixture:mission-contract', version: 1,
    policyVersions: { instance: 1, project: 1, mission: 1 },
    scope: { instance: 'demo-i', project: PROJECT, mission: 'demo-m' },
    goal: GOAL, criteria: 'fixture:status-ready/v1', deliverable: 'fixture:synthetic-pr',
    authority: OWNER, executor: 'fixture:implementer', observer: 'fixture:accounting-reviewer',
    targetRevision: candidate.base, targetDigest: candidate.digest, cap: 40,
    deadline: 10, permissions: { plan: 'simulate:plan', reconcile: 'simulate:reconcile', external: false } };
}

export function fixtureMandate(candidate) {
  return Object.freeze({ mandate: MANDATE, goal: GOAL, instance: 'demo-i', project: PROJECT,
    mission: 'demo-m', principal: OWNER, revision: candidate.base,
    digest: candidate.digest, cap: 40, stateVersion: 1,
    contractDigest: fixtureContractDigest(fixtureMissionContract(candidate)) });
}

const keys = ['mandate', 'goal', 'instance', 'project', 'mission', 'principal', 'revision', 'digest', 'cap', 'stateVersion', 'contractDigest'];
// Correlates the typed decision and proposed subject, not a signature.
export const fixtureConsentSubject = binding =>
  createHash('sha256').update(JSON.stringify(keys.map(key => binding[key]))).digest('hex');
const valid = value => value && typeof value === 'object' && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key)) && value.mandate === MANDATE && value.goal === GOAL && value.instance === 'demo-i' &&
  value.project === PROJECT && value.mission === 'demo-m' && value.principal === OWNER &&
  typeof value.revision === 'string' && /^fixture:r[1-9][0-9]*$/u.test(value.revision) &&
  typeof value.digest === 'string' && /^[a-f0-9]{64}$/u.test(value.digest) && value.cap === 40 &&
  value.stateVersion === 1 && value.contractDigest === fixtureContractDigest(fixtureMissionContract({
    base: value.revision, digest: value.digest }));

// Re-evaluate the exact typed command through fixture supervision. A claimed decision,
// team proposal, publication permit or raw text is not consent.
export function checkFixtureConsent({ current, submitted }) {
  if (!submitted) return { status: 'no-consent' };
  const { binding, context, command } = submitted;
  if (!valid(current) || !valid(binding) || !keys.every(key => binding[key] === current[key])) {
    return { status: 'stale-consent' };
  }
  if (context?.principal !== binding.principal || context?.project !== binding.project ||
    command?.type !== 'decide' || command.proposal !== PROPOSAL ||
    command.consentFor !== fixtureConsentSubject(binding)) return { status: 'no-consent' };
  const result = conversationFixture(createSupervisionState(), context, command);
  if (result.response.status !== 'decision-recorded') return { status: 'no-consent' };
  return { status: result.state.decision === 'approved' ? 'granted' : 'refused' };
}
