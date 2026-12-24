import test from 'node:test';
import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import {readFileSync} from 'node:fs';
import {files, productionAsset, validateAsset} from '../../shared/release-web.mjs';

test('production web contains the login and dashboard but no demo or developer routes', () => {
  assert.equal(new Set(files).size, files.length);
  for (const name of ['index.html','app.js','shell.js','dashboard.html','config.js','styles.css'])
    assert.ok(files.includes(name), name);
  for (const name of files) {
    const data = productionAsset(name);
    if (name.endsWith('.js')) {
      new Script(data.toString(), {filename:name});
      assert.doesNotMatch(data.toString(),/sourceMappingURL=|unpkg\.com\/leaflet/);
    }
    if(name.endsWith('.html'))assert.doesNotMatch(data.toString(),/<script\b(?![^>]*\bsrc=)|\son\w+=/i);
    if (name === 'index.html') assert.match(data.toString(), /id="loginForm"/);
    if (name === 'shell.js') assert.match(data.toString(), /dash-topbar/);
  }
});

test('release transforms shrink code and preserve the native bridge contract',()=>{
  for(const name of ['shell.js','styles.css','config.js']){
    const data=productionAsset(name);
    assert(data.length<readFileSync(new URL('../../web/'+name,import.meta.url)).length);
    assert(data.equals(productionAsset(name)));
  }
  assert.match(productionAsset('config.js').toString(),/sessionGateway/);
});

test('development assets and renamed fixture credentials fail closed', () => {
  for (const name of ['dev_login.js','demo_login.html','access_debug.js','.env','app.js.map','../config.js'])
    assert.throws(() => validateAsset(name, Buffer.alloc(0)));
  for (const marker of ['GG_DEV_TEST_USERS','Admin@123','dev_test_users.js','/auth/demo/roles'])
    assert.throws(() => validateAsset('app.js', Buffer.from(marker)));
});
