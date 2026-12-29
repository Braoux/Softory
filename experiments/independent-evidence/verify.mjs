import { createHash } from 'node:crypto';
import { executionContext, sameExecutionContext } from './context.mjs';

const MAX_BYTES = 4096;
const keysAre = (value, wanted) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).sort().join(',') === wanted;

export function verifyEvidence(evidence, expectedContext) {
  if (!keysAre(evidence, 'change,checks,context,criteria,digest,producer,revision,schema')) return 'schema';
  if (evidence.schema !== 'softory.fixture.evidence/v2' || evidence.producer !== 'fixture:producer') return 'schema';
  if (!sameExecutionContext(expectedContext, executionContext(expectedContext?.checkoutSha)) ||
      !sameExecutionContext(evidence.context, expectedContext)) return 'execution-context';
  if (evidence.revision !== 'fixture:r1' || evidence.criteria !== 'fixture:delivery/v1') return 'baseline';
  if (typeof evidence.change !== 'string' || typeof evidence.digest !== 'string' ||
      evidence.digest !== createHash('sha256').update(evidence.change).digest('hex')) return 'digest';

  const expected = new Map([
    ['check:status-ready', /^status=ready$/m.test(evidence.change)],
    ['check:exact-content', evidence.change === 'status=ready\n'],
  ]);
  if (!Array.isArray(evidence.checks) || evidence.checks.length !== expected.size) return 'checks';
  for (const check of evidence.checks) {
    if (!keysAre(check, 'id,outcome') || expected.get(check.id) !== true || check.outcome !== 'passed') return 'checks';
    expected.delete(check.id);
  }
  return null;
}

export async function verifyStdin(stdin, expectedContext) {
  let total = 0;
  const chunks = [];
  for await (const chunk of stdin) {
    total += chunk.byteLength;
    if (total > MAX_BYTES) return 'size';
    chunks.push(chunk);
  }
  let evidence;
  try {
    evidence = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    return 'json';
  }
  return verifyEvidence(evidence, expectedContext);
}
