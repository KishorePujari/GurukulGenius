import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync,symlinkSync} from 'node:fs';
import {productionAsset} from '../../shared/release-web.mjs';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

const ios = fileURLToPath(new URL('../../ios/', import.meta.url));
const gateway = 'https://gateway.example.org';
function scripts(dir:string){
  for(const name of ['config','session-sync','offline-work','offline-register','offline-workflows','offline-data','offline-reader'])
    writeFileSync(join(dir,name+'.js'),productionAsset(name+'.js'));
}

test('iOS rejects development resources, credentials and non-production origins', t => {
  const app = mkdtempSync(join(tmpdir(), 'gg-release-'));
  t.after(() => rmSync(app, {recursive:true, force:true}));
  const check = (origin = gateway) => spawnSync('/bin/sh',
    [join(ios, 'check-release.sh'), app, origin, '--resources-only'], {encoding:'utf8'});
  mkdirSync(join(app, 'Firebase_FirebaseCore.bundle'));
  writeFileSync(join(app, 'Firebase_FirebaseCore.bundle/PrivacyInfo.xcprivacy'), 'privacy');
  writeFileSync(join(app, 'GurukulGenius'), 'native executable');
  assert.notEqual(check().status,0);
  scripts(app);
  writeFileSync(join(app,'offline-workflows.js'),'unexpected code');
  assert.notEqual(check().status,0);
  scripts(app);
  assert.equal(check().status, 0);
  for (const origin of ['http://localhost:8080','https://127.0.0.1','https://school.local','https://gateway.example.org/dev'])
    assert.notEqual(check(origin).status, 0);
  for (const name of ['dev_test_users.js','dev-server.cjs','demo_login.html','.env','map.js.map','__preview.dylib','GurukulGenius.debug.dylib']) {
    writeFileSync(join(app,name), 'fixture');
    assert.notEqual(check().status, 0, name);
    rmSync(join(app,name));
  }
  writeFileSync(join(app, 'GurukulGenius'), 'binary\0GG_DEV_TEST_USERS\0secret');
  const result = check();
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(result.stderr, /secret/);
});

test('iOS distribution configuration rejects development APNs and debug flags', t => {
  const root = mkdtempSync(join(tmpdir(), 'gg-config-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  const dir=join(root,'ios');
  mkdirSync(dir);
  symlinkSync(join(ios,'../shared'),join(root,'shared'),'dir');
  mkdirSync(join(root,'web'));
  scripts(join(root,'web'));
  // Never consume the developer's Firebase configuration in a test.
  copyFileSync(join(ios,'check-release.sh'), join(dir,'check-release.sh'));
  mkdirSync(join(dir,'GurukulGenius.app'));
  const configure = (configuration:string, aps:string, flags:string) => spawnSync('/bin/sh',
    [join(ios, 'configure.sh')], {env:{PATH:process.env.PATH, SRCROOT:dir, TARGET_BUILD_DIR:dir,
      UNLOCALIZED_RESOURCES_FOLDER_PATH:'GurukulGenius.app', PRODUCT_BUNDLE_IDENTIFIER:'com.evervictus.gurukulgenius',
      CONFIGURATION:configuration, APS_ENVIRONMENT:aps, GG_WEB_ORIGIN:gateway,
      SWIFT_ACTIVE_COMPILATION_CONDITIONS:flags}}).status;
  assert.equal(configure('Debug','development','DEBUG'), 0);
  assert.notEqual(configure('Release','development',''), 0);
  assert.notEqual(configure('Release','production','DEBUG'), 0);
  assert.equal(configure('Release','production',''), 0);
});
