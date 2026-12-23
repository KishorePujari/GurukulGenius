import {once} from 'node:events';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {access} from 'node:fs/promises';
import assert from 'node:assert/strict';

const root=resolve(process.argv[2]);
assert.equal(process.env.NODE_ENV,'test');
for(const path of ['web/dashboard.html','api/scripts/monitor.ts','SCHEMA','RELEASE'])
  await access(join(root,path));
for(const path of ['api/.env','api/uploads','api/.env.students','api/.env.health',
  'web/dev_test_users.js','web/dev_login.html','web/dev_login.js','web/demo_login.html',
  'web/demo_login.js','web/access_debug.html','web/access_debug.js'])
  await assert.rejects(access(join(root,path)),{code:'ENOENT'});
process.chdir(join(root,'api'));
const {app}=await import(pathToFileURL(join(root,'api/dist/server.js')).href);
const server=app.listen(0,'127.0.0.1');
await once(server,'listening');
try{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/v1/health',{signal:AbortSignal.timeout(5000)});
  assert.equal(response.status,200);
  assert.equal((await response.json()).ok,true);
  console.log('Packaged API health passed');
}finally{server.close();}
