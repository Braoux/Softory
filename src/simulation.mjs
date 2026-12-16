// Fixed local fixture only. No injected provider, file, network, or command adapters.
const FIXTURE = 'softory-local-v1';

/**
 * @param {readonly string[]} args
 * @returns {{code: number, output: string}}
 */
export function runSimulation(args) {
  if (args.length !== 1 || args[0] !== '--fixture') {
    return { code: 2, output: 'Mode refusé. Seul --fixture est disponible.' };
  }

  return {
    code: 0,
    output: JSON.stringify({
      fixture: FIXTURE,
      mode: 'simulation',
      disposition: 'fixture-only',
      operational: false,
      events: ['fixture-selected', 'synthetic-result-produced'],
      externalEffects: 0,
    }),
  };
}
