import { verifyStdin } from './verify.mjs';
import { checkedInvocation } from './context.mjs';

const expected = checkedInvocation('verifier');
const error = expected ? await verifyStdin(process.stdin, expected) : 'arguments';
if (error) {
  process.stderr.write('Synthetic evidence rejected: ' + error + '\n');
  process.exitCode = 2;
} else {
  process.stdout.write(JSON.stringify({ status: 'fixture-checks-passed', operational: false,
    checkoutSha: expected.checkoutSha, node: expected.node, platform: expected.platform, arch: expected.arch }) + '\n');
}
