import { createHash } from 'node:crypto';
import { checkedInvocation } from './context.mjs';

const context = checkedInvocation('producer');
if (!context) {
  process.stderr.write('Fixture only; exact checkout context and command required.\n');
  process.exitCode = 2;
} else {
  const change = 'status=ready\n';
  const evidence = {
    schema: 'softory.fixture.evidence/v2', context,
    revision: 'fixture:r1',
    criteria: 'fixture:delivery/v1',
    producer: 'fixture:producer',
    change,
    digest: createHash('sha256').update(change).digest('hex'),
    checks: [
      { id: 'check:status-ready', outcome: 'passed' },
      { id: 'check:exact-content', outcome: 'passed' },
    ],
  };
  process.stdout.write(JSON.stringify(evidence) + '\n');
}
