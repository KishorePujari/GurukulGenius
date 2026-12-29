// Loopback-only receipt simulator. No upstream, database connection or session.
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const runs=new Map();
const server=createServer(async(req,res)=>{
  try{
    assert.equal(req.method,'POST');
    assert.equal(req.url,'/v1/sync-telemetry/workflows');
    let data='';
    for await(const chunk of req){
      data+=chunk;
      assert(data.length<4096);
    }
    const b=JSON.parse(data);
    assert.equal(b.token,'synthetic-only');
    const w=b.workspace, i=b.items[0];
    assert.equal(b.items.length,1);
    assert.equal(i.op,'ticket');
    assert.equal(i.message,'Synthetic only');
    assert.equal(i.requestId,b.requestId);
    assert.equal(i.campusId,w.campusId);
    assert.equal(w.institutionId,b.institutionId);
    assert(['TEACHER','PARENT'].includes(w.role));
    assert.equal(w.role==='PARENT',!!i.studentId);
    assert.equal(i.studentId,w.studentId);
    assert.equal(w.role==='PARENT',w.profileId===b.profileId);
    if(!runs.has(b.profileId))runs.set(b.profileId,new Map());
    const jobs=runs.get(b.profileId);
    for(const job of jobs.values())assert.equal(job.institutionId,b.institutionId);
    const prior=jobs.get(w.role);
    if(prior)assert.deepEqual(b,prior);
    else {
      for(const job of jobs.values())assert.notEqual(job.requestId,b.requestId);
      jobs.set(w.role,b);
    }
    // Force a retry for one role while the other receives a receipt.
    const retry=w.role==='TEACHER'&&!prior&&Date.now()-i.recorded<180000;
    console.log(new Date().toISOString(),w.role,Date.now()-i.recorded,'ms',retry?'retry':prior?'confirmed retry':'confirmed');
    res.writeHead(retry?503:200,{'Content-Type':'application/json'});
    res.end(JSON.stringify({ok:!retry}));
  }catch{res.writeHead(400);res.end('{"ok":false}');}
});
server.listen(39172,'127.0.0.1',()=>console.log('Synthetic receiver ready'));
setTimeout(()=>server.close(),300000).unref();
