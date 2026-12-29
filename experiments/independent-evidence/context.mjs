import { resolve } from 'node:path';

const DIR = 'experiments/independent-evidence';
const SHA = /^[a-f0-9]{40}$/u;
const EXEC = ['--permission', '--allow-fs-read=' + DIR];
const scripts = { producer: 'produce.mjs', verifier: 'check.mjs' };

export function executionContext(checkoutSha) {
  if (typeof checkoutSha !== 'string' || !SHA.test(checkoutSha)) return null;
  const args = role => ['node', ...EXEC, DIR + '/' + scripts[role], '--checkout', checkoutSha];
  return { checkoutSha, node: process.version, platform: process.platform, arch: process.arch,
    producerCommand: args('producer'), verifierCommand: args('verifier') };
}

export function checkedInvocation(role) {
  if (!Object.hasOwn(scripts, role) || process.argv.length !== 4 || process.argv[2] !== '--checkout' ||
      process.argv[1] !== resolve(DIR, scripts[role]) ||
      process.execArgv.length !== EXEC.length || !EXEC.every((value, i) => value === process.execArgv[i])) return null;
  return executionContext(process.argv[3]);
}

export function sameExecutionContext(actual, expected) {
  if (!actual || !expected || Object.keys(actual).sort().join(',') !== Object.keys(expected).sort().join(',')) return false;
  return ['checkoutSha', 'node', 'platform', 'arch'].every(k => actual[k] === expected[k]) &&
    ['producerCommand', 'verifierCommand'].every(k => Array.isArray(actual[k]) &&
      actual[k].length === expected[k].length && actual[k].every((arg, i) => arg === expected[k][i]));
}
