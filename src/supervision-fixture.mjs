// Fixture-only identity and local state. No authentication, durability or external effects.
const PROJECT = 'fixture:project';
const PROPOSAL = 'fixture:proposal';
const describeProposal = () => ({
  objective: 'Vérifier une livraison sur données fictives',
  estimatedUnits: 40,
  permissions: ['fixture:simulate-only'],
  risks: ['Le résultat synthétique ne constitue pas une preuve opérationnelle'],
});
const actors = Object.freeze({
  'fixture:owner': { mayDecide: true },
  'fixture:reader': { mayDecide: false },
});
const refused = state => ({ state, response: { status: 'refused' } });

export function createSupervisionState() {
  return Object.freeze({ decision: 'pending', version: 0 });
}

// Internal pure service shared by both adapters. Callers must project response only.
function dispatch(state, context, command) {
  const identity = context?.principal;
  const actor = typeof identity === 'string' && Object.hasOwn(actors, identity) ? actors[identity] : null;
  if (!actor || context.project !== PROJECT || command?.proposal !== PROPOSAL) return refused(state);

  switch (command.type) {
    case 'read':
      return { state, response: { status: 'read', proposal: PROPOSAL, details: describeProposal(), ...state } };
    case 'interpret-text':
      // Free text is never converted to an approval, refusal or operational command.
      return typeof command.text === 'string'
        ? { state, response: { status: 'clarification-required' } } : refused(state);
    case 'decide':
      if (!actor.mayDecide || !['approved', 'refused'].includes(command.decision) ||
          command.version !== state.version || state.decision !== 'pending') return refused(state);
      const next = Object.freeze({ decision: command.decision, version: state.version + 1 });
      return { state: next, response: { status: 'decision-recorded', proposal: PROPOSAL, ...next } };
    default:
      return refused(state);
  }
}

// These adapters translate shapes, not authority. Share the returned state explicitly.
export function conversationFixture(state, context, input) {
  if (typeof input === 'string') {
    return dispatch(state, context, { type: 'interpret-text', proposal: PROPOSAL, text: input });
  }
  return dispatch(state, context, input);
}

export function dashboardFixture(state, context, input) {
  if (input?.view === 'proposal') return dispatch(state, context, { type: 'read', proposal: input.id });
  if (input?.control === 'decision') {
    return dispatch(state, context, { type: 'decide', proposal: input.id,
      decision: input.value, version: input.version });
  }
  return refused(state);
}
