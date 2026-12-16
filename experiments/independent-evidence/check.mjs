import { verifyStdin } from './verify.mjs';

const error = process.argv.length === 2 ? await verifyStdin(process.stdin) : 'arguments';
if (error) {
  process.stderr.write('Synthetic evidence rejected: ' + error + '\n');
  process.exitCode = 2;
} else {
  process.stdout.write('Synthetic evidence checks passed; no authenticity claim.\n');
}
