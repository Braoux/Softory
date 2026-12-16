import { runSimulation } from './simulation.mjs';

const result = runSimulation(process.argv.slice(2));
const stream = result.code === 0 ? process.stdout : process.stderr;
stream.write(result.output + '\n');
process.exitCode = result.code;
