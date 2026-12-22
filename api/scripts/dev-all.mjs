import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const services = {
  api: 'src/server.ts',
  monitor: 'scripts/monitor.ts',
  notifications: 'scripts/notifications-queue-worker.ts',
  fees: 'scripts/fee-payments.ts'
};
const children = new Set();
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  console.log('[dev] Stopping services...');
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => {
    for (const child of children) child.kill('SIGKILL');
  }, 10000).unref();
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

for (const [name, file] of Object.entries(services)) {
  // Direct children avoid leaving npm or shell grandchildren behind on shutdown.
  const child = spawn(process.execPath, ['--import', 'tsx', file], {
    stdio: ['ignore', 'pipe', 'pipe']
  });
  children.add(child);
  console.log(`[${name}] Starting ${file}`);
  for (const stream of ['stdout', 'stderr']) {
    createInterface({ input: child[stream] }).on('line', line => {
      process[stream].write(`[${name}] ${line}\n`);
    });
  }
  child.on('error', error => {
    console.error(`[${name}] ${error.message}`);
    stop(1);
  });
  child.once('close', (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(`[${name}] Unexpected exit: ${signal ?? code}`);
      stop(code || 1);
    }
  });
}
