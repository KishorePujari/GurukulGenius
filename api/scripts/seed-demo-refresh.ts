import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const seedScript = path.resolve(__dirname, 'seed-dev-reset.ts');
const tsxBin = path.resolve(projectRoot, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');

function run(): Promise<void> {
  if (!existsSync(tsxBin)) {
    throw new Error(`tsx binary not found at ${tsxBin}. Run npm install in api first.`);
  }

  const demoInstitutionCode = String(process.env.DEMO_INSTITUTION_CODE || 'GURU').trim().toUpperCase();
  const demoInstitutionName = String(process.env.DEMO_INSTITUTION_NAME || 'Gurukul Genius Demo School').trim();

  const child = spawn(tsxBin, [seedScript], {
    cwd: projectRoot,
    env: {
      ...process.env,
      ALLOW_DEV_SEED: 'true',
      DEV_TEST_INSTITUTION_CODE: demoInstitutionCode,
      DEV_TEST_INSTITUTION_NAME: demoInstitutionName
    },
    stdio: 'inherit'
  });

  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`seed-demo-refresh failed with ${signal ? `signal ${signal}` : `exit code ${String(code)}`}`));
    });
  });
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
