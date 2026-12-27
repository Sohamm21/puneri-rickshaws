// Runs the page and the room server together, and stops both when either ends.
// Used by `npm run dev`.
import { spawn } from 'node:child_process';

const programs = [
  ['node_modules/vite/bin/vite.js'],
  ['--watch', '--watch-preserve-output', 'server/index.js']
].map((args) => spawn(process.execPath, args, { stdio: 'inherit' }));

function stopAll() {
  for (const program of programs) program.kill();
}

for (const program of programs) program.on('exit', stopAll);
process.on('SIGINT', stopAll);
process.on('SIGTERM', stopAll);
