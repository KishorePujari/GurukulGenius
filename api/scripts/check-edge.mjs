import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';

assert.ok(process.env.RELEASE_FIXTURE && process.env.NODE_ENV==='test');
for(const mode of ['gateway','worker']){
  const portPicker=createServer().listen(0,'127.0.0.1');
  await once(portPicker,'listening');
  const port=portPicker.address().port;
  await new Promise(resolve=>portPicker.close(resolve));
  const child=fork('src/server.ts',[],{execArgv:['--import','tsx'],env:{
    ...process.env,PORT:String(port),GG_EDGE:'true',ROUTING_MODE:mode,ROUTING_WORKER_CODE:mode==='worker'?'SOUTH':'',
    NODE_ENV:'production',CORS_ORIGIN:'https://stage.example',ROUTING_SHARED_SECRET:randomUUID(),
    GG_TEST_BIND:'127.0.0.1'
  }});
  const exit=once(child,'exit');
  const get=path=>fetch('http://127.0.0.1:'+port+path,{redirect:'manual',signal:AbortSignal.timeout(3000)});
  try{
    for(let i=0;i<60;i++){
      if(child.exitCode!==null)throw Error('Edge process exited');
      if(await get('/v1/ready').then(r=>r.ok).catch(()=>false))break;
      await delay(150);
    }
    assert.equal((await get('/v1/ready')).status,200);
    const page=await get('/index.html');
    if(mode==='gateway'){
      assert.match(await page.text(),/login-page/);
      assert.equal((await get('/')).status,200);
      assert.equal((await get('/v1/auth/me/bootstrap')).status,401);
      assert.equal((await get('/uploads/staff-documents/example.pdf')).status,401);
    }else{
      assert.equal(page.status,403);
      assert.equal((await get('/v1/auth/me/bootstrap')).status,404);
      assert.equal((await get('/v1/notices')).status,403);
    }
  }finally{
    child.kill('SIGTERM');
    const timer=setTimeout(()=>child.kill('SIGKILL'),10000);
    const [code]=await exit;
    clearTimeout(timer);
    assert.equal(code,0);
  }
  console.log(mode,'production-mode edge and drain passed');
}
