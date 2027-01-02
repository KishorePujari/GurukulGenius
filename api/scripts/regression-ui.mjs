import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
assert.equal(execFileSync(process.execPath,['scripts/audit-offline-routes.mjs'],{encoding:'utf8'}).trim(),
  readFileSync('../MVP_OFFLINE_ROUTES.md','utf8').trim(),'Review changes to the mobile route inventory');
execFileSync(process.execPath,['scripts/check-chats.mjs'],{stdio:'inherit',timeout:90000});
execFileSync(process.execPath,['scripts/check-guided-onboarding.cjs'],{stdio:'inherit',timeout:90000});
execFileSync(process.execPath,['scripts/check-navigation.cjs'],{stdio:'inherit',timeout:90000});
execFileSync(process.execPath,['--import','tsx','scripts/check-bundled-navigation.mjs'],{stdio:'inherit',timeout:90000});
execFileSync(process.execPath,['scripts/check-offline-media.mjs'],{stdio:'inherit',timeout:90000});
execFileSync(process.execPath,['scripts/check-school-workspaces.mjs'],{stdio:'inherit',timeout:90000});
execFileSync(process.execPath,['scripts/check-offline-screens.mjs'],{stdio:'inherit',timeout:120000});
for(const suite of ['dashboard-tabs','offline-register','offline-data','offline-workflows','web-recovery','monitoring-ui','fees-ui','exams-ui','health-ui','donate-ui','sync-center','pilot-ui','mobile-security']){
  console.log('Browser regression:',suite);
  execFileSync(process.execPath,['scripts/check-'+suite+'.cjs'],{stdio:'inherit',timeout:90000});
}
