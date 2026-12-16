import { createHash } from 'node:crypto';
import { conversationFixture, createSupervisionState } from './supervision-fixture.mjs';

const OWNER = 'fixture:owner';
const PROJECT = 'fixture:project';
const PROPOSAL = 'fixture:proposal';
const GOAL = 'fixture:logic-change';
const MANDATE = 'fixture:mandate/v1';

export function fixtureMandate(candidate) {
  return Object.freeze({ mandate: MANDATE, goal: GOAL, instance: 'demo-i', project: PROJECT,
    mission: 'demo-m', principal: OWNER, revision: candidate.base,
    digest: candidate.digest, cap: 40 });
}

const keys = ['mandate', 'goal', 'instance', 'project', 'mission', 'principal', 'revision', 'digest', 'cap'];
// Correlates the typed decision and proposed subject, not a signature.
export const fixtureConsentSubject = binding =>
  createHash('sha256').update(JSON.stringify(keys.map(key => binding[key]))).digest('hex');
const valid = value => value?.mandate === MANDATE && value.goal === GOAL && value.instance === 'demo-i' &&
  value.project === PROJECT && value.mission === 'demo-m' && value.principal === OWNER &&
  typeof value.revision === 'string' && /^fixture:r[1-9][0-9]*$/u.test(value.revision) &&
  typeof value.digest === 'string' && /^[a-f0-9]{64}$/u.test(value.digest) && value.cap === 40;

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
