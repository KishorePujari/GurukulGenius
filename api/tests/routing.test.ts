import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { createGateway } from '../src/routes/gateway.js';
import {rowSync} from '../src/middleware/row-sync.js';
import { parseTargets, profileScope, schoolFor } from '../src/services/routing.js';

test('destinations are deployment origins only', () => {
  for (const url of ['http://school.test','https://user@school.test','https://school.test/path','http://localhost:3001']) {
    assert.throws(() => parseTargets(JSON.stringify({A:url}),true));
  }
  assert.equal(parseTargets('{"A":"https://school.test"}',true).get('A'),'https://school.test');
  for (const roleCode of ['COMPANY_CEO','COMPANY_ASSOCIATE']) {
    assert.equal(schoolFor({tenantId:'a',roleCode,roleCodes:[roleCode]},'b'),'b');
    assert.equal(schoolFor({tenantId:'a',roleCode:'SUPER_ADMIN',roleCodes:['SUPER_ADMIN',roleCode]},'b'),null);
  }
});

test('central entry follows the session and reassignment without replaying writes', async t => {
  const schools = [randomUUID(),randomUUID()];
  const routes = new Map([[schools[0],'A'],[schools[1],'B']]);
  let active = 0, writes = 0;
  const targets = new Map<string,string>();
  async function start(mode:'gateway'|'worker', workerCode:string) {
    const app = express();
    app.use(express.json());
    app.use(createGateway({
      mode, workerCode, targets, secret:'test-only',
      getAuthContext: async ({token}) => token !== 'session' ? {ok:false,error:'expired'} : {
        ok:true,accountId:'user',profiles:[],requiresPasswordChange:false,
        activeProfile:{profileId:String(active),tenantId:schools[active],roleCode:'PARENT',name:'Test'}
      },
      placement: async id => ({code:routes.get(id)!,enabled:true})
    }));
    app.use('/v1',rowSync);
    app.post('/v1/timetable/read',(_req,res)=>res.json({ok:true,days:[{date:'2026-12-22',slots:[]}]}));
    app.get('/v1/notices',(_req,res)=>res.json({ok:true,rows:[{text:'x'.repeat(1200)}]}));
    app.post('/v1/auth/profile/select',(_req,res) => {active=1; res.json({ok:true});});
    app.get('/v1/notifications/inbox/events',(_req,res)=>{
      res.type('text/event-stream').write('data: '+workerCode+'\n\n');
    });
    app.post('/v1/public-giving/campaign',(_req,res)=>res.json({workerCode}));
    app.all('/v1/homework',(req,res) => {
      if (req.method === 'POST') writes++;
      res.json({workerCode,profile:profileScope.getStore(),value:req.body?.value});
    });
    const server = app.listen(0,'127.0.0.1');
    t.after(() => {server.closeAllConnections(); server.close();});
    await once(server,'listening');
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    return 'http://127.0.0.1:' + addr.port;
  }
  for (const code of ['A','B']) targets.set(code,await start('worker',code));
  const base = await start('gateway','LOCAL');
  const week=(baseline:string)=>fetch(base+'/v1/timetable/read',{method:'POST',
    headers:{Authorization:'Bearer session','X-GG-Rows':baseline,'Content-Type':'application/json'},
    body:JSON.stringify({institutionId:schools[0],manage:false})});
  const schedule=await (await week('v2')).json();
  assert.deepEqual(await (await week('v2,'+schedule.ggParts[0][0])).json(),{ok:true,ggParts:[0]});
  const notices=(baseline:string)=>fetch(base+'/v1/notices',{headers:{Authorization:'Bearer session','X-GG-Rows':baseline}});
  const first=await (await notices('v1')).json();
  assert.equal(first.ggVersions.length,1);
  assert.deepEqual(await (await notices('v1,'+first.ggVersions[0])).json(),{ok:true,ggDelta:[0]});
  const guest={method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({institutionId:schools[1]})};
  assert.deepEqual(await (await fetch(base+'/v1/public-giving/campaign',guest)).json(),{workerCode:'B'});
  assert.equal((await fetch(base+'/v1/giving/publish',guest)).status,401);
  assert.equal((await fetch(targets.get('B')+'/v1/public-giving/campaign',guest)).status,403);
  const url = base + '/v1/homework?token=session';
  const stream=await fetch(base+'/v1/notifications/inbox/events',{
    headers:{Authorization:'Bearer session'},signal:AbortSignal.timeout(3000)
  });
  assert.match(stream.headers.get('content-type')||'',/text\/event-stream/);
  const reader=stream.body!.getReader();
  assert.equal(new TextDecoder().decode((await reader.read()).value),'data: A\n\n');
  await reader.cancel();
  assert.equal((await fetch(targets.get('A') + '/v1/homework?token=session')).status,403);
  assert.equal((await fetch(url + '&institutionId=' + schools[1])).status,403);
  assert.equal((await fetch(url + '&token=other')).status,401);
  assert.deepEqual(await (await fetch(url)).json(),{workerCode:'A',profile:'0'});
  await fetch(base + '/v1/auth/profile/select',{method:'POST'});
  const post = () => fetch(base + '/v1/homework',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({token:'session',value:42})});
  assert.deepEqual(await (await post()).json(),{workerCode:'B',profile:'1',value:42});
  routes.set(schools[1],'A');
  assert.equal((await (await fetch(url)).json()).workerCode,'A');
  routes.set(schools[1],'MISSING');
  assert.equal((await post()).status,503);
  assert.equal(writes,1);
  routes.set(schools[1],'LOCAL');
  assert.equal((await (await fetch(url)).json()).workerCode,'LOCAL');
});
