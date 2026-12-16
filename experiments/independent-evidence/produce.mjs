import { createHash } from 'node:crypto';

if (process.argv.length !== 2) {
  process.stderr.write('Fixture only; no arguments accepted.\n');
  process.exitCode = 2;
} else {
  const change = 'status=ready\n';
  const evidence = {
    schema: 'softory.fixture.evidence/v1',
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
