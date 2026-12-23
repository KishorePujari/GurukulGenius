import {execFileSync} from 'node:child_process';
import {readFile,writeFile,rename,mkdir,rm,stat,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {isIPv4} from 'node:net';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {policyIssues,hostIssues,liveIssues} from './site-check.mjs';

const infra=dirname(fileURLToPath(import.meta.url));
const buildId=/^[a-f0-9]{40}-[0-9]{1,20}-[0-9]{1,10}$/;
const domain=/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const privateIp=/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/;
export function validate(site,environment,settings){
  assert.ok(['production','staging'].includes(environment) && site.environment===environment,'Environment mismatch');
  assert.ok(['worker','gateway'].includes(site.mode));
  assert.match(site.region,/^[A-Z][A-Z0-9_-]{0,47}$/);
  assert.match(site.host,domain);
  assert.match(site.publicHost,domain);
  assert.ok(isIPv4(site.bind));
  assert.ok(Array.isArray(site.jobs) && new Set(site.jobs).size===site.jobs.length &&
    site.jobs.every(job=>['notifications','fees','billing'].includes(job)));
  const worker=site.mode==='worker';
  if(worker){
    assert.ok(site.host!==site.publicHost && site.region!=='LOCAL' && privateIp.test(site.bind),'Use private worker ingress');
    assert.equal(site.jobs.length,0,'Workers must not duplicate central queues');
  }else assert.equal(site.publicHost,site.host);
  const config=new Map();
  for(const line of settings.split(/\r?\n/)){
    if(!line.trim() || line.startsWith('#'))continue;
    const pair=/^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line);
    assert.ok(pair&&!config.has(pair[1]),'Invalid or duplicate runtime setting');
    config.set(pair[1],pair[2]);
  }
  assert.equal(config.get('DEPLOY_ENV'),environment,'Wrong runtime secret set');
  const secrets=['JWT_ACCESS_SECRET','JWT_REFRESH_SECRET','STUDENT_PII_SECRET','ROUTING_SHARED_SECRET'].map(key=>config.get(key));
  assert.ok(secrets.every(value=>value?.trim().length>=32) && new Set(secrets).size===secrets.length,'Missing or reused secrets');
  assert.ok(/^postgres(ql)?:\/\//.test(config.get('DATABASE_URL')||''),'Expected PostgreSQL URL');
  const targets=JSON.parse(config.get('ROUTING_TARGETS')||'{}');
  assert.ok(targets && typeof targets==='object' && !Array.isArray(targets));
  if(worker)assert.equal(Object.keys(targets).length,0);
  for(const [code,origin] of Object.entries(targets)){
    assert.match(code,/^[A-Z][A-Z0-9_-]{0,47}$/);
    assert.ok(code!=='LOCAL' && typeof origin==='string' && origin.startsWith('https://') &&
      domain.test(origin.slice(8)) && origin!=='https://'+site.publicHost);
  }
  assert.ok(config.has('MONITOR_WORKERS'),'Specify MONITOR_WORKERS explicitly');
  assert.deepEqual(config.get('MONITOR_WORKERS').split(',').filter(Boolean).sort(),[...site.jobs].sort(),
    'MONITOR_WORKERS must match this site');
  return config;
}
export function proxy(site,slot){
  assert.ok(['blue','green'].includes(slot));
  assert.match(site.host,domain);
  const worker=site.mode==='worker';
  return `${site.host} {
  ${worker?'tls /tls/fullchain.pem /tls/key.pem':'encode zstd gzip'}
  header {
    Strict-Transport-Security "max-age=31536000"
    X-Content-Type-Options nosniff
    Referrer-Policy no-referrer
    -Server
  }
  request_body {
    max_size 13MB
  }
  reverse_proxy ${slot}:3000 {
    header_up X-Forwarded-For {remote_host}
    ${worker?'':'header_up -X-GG-Gateway\n    header_up -X-GG-Profile\n    header_up -X-GG-School'}
    flush_interval -1
  }
}
`;
}
export async function roll(current,next,hooks){
  const slot=current?.slot==='blue'?'green':'blue';
  const candidate={slot,id:next};
  if(current){
    await hooks.check(current);
    if(current.id===next){
      await hooks.verifyCurrent(current);
      return;
    }
  }
  await hooks.preflight(candidate,current);
  let switched=false;
  try{
    await hooks.start(candidate);
    await hooks.ready(candidate);
    switched=true;
    await hooks.route(candidate);
    await hooks.check(candidate);
    await hooks.jobs(candidate);
    await hooks.check(candidate);
    await hooks.verifySecurity(candidate);
    await hooks.commit({active:candidate,previous:current||null});
  }catch(error){
    if(switched && current){
      try{
        await hooks.route(current);
        await hooks.jobs(current);
        await hooks.check(current);
      }catch{
        throw Error('CRITICAL: recovery verification failed; fence ingress, retain both slots and inspect services',{cause:error});
      }
    }
    if(switched && !current)await hooks.close();
    await hooks.stop(candidate);
    throw error;
  }
  if(current)await hooks.stop(current);
}

async function atomic(path,value){
  await writeFile(path+'.new',value);
  await rename(path+'.new',path);
}
function command(program,args,options={}){
  return execFileSync(program,args,{stdio:'inherit',timeout:180000,...options});
}
async function main(){
  const [action,environment,artifact,revision]=process.argv.slice(2);
  assert.ok(['deploy','rollback','validate','review'].includes(action));
  assert.ok(process.env.GG_ROOT,'Set GG_ROOT to a dedicated site directory');
  const root=await realpath(process.env.GG_ROOT);
  assert.match(root,/^\/[a-zA-Z0-9_./-]+$/);
  let site;
  try{site=JSON.parse(await readFile(join(root,'site.json'),'utf8'));}
  catch{throw Error('Check site.json format and permissions');}
  const secrets=join(root,'runtime.env');
  assert.ok(!((await stat(secrets)).mode&0o077),'runtime.env must be private');
  const settings=await readFile(secrets,'utf8');
  let config;
  try{config=validate(site,environment,settings);}
  catch{throw Error('Invalid site, environment, database, secrets, regional routing or monitored job configuration');}
  if(process.env.GG_PLACEMENT)assert.equal(site.region,process.env.GG_PLACEMENT);
  if(action==='review'||action==='deploy'){
    const issues=[...policyIssues(site,config),...await hostIssues(root,site)];
    if(action==='review'&&artifact){
      if(!buildId.test(artifact)||revision||process.env.NODE_TLS_REJECT_UNAUTHORIZED==='0')
        issues.push('Supply one immutable build ID and enable TLS verification');
      else if(!issues.length)issues.push(...await liveIssues(site,artifact));
    }
    if(issues.length){
      for(const issue of issues)console.error('BLOCKED:',issue);
      process.exitCode=1;
      return;
    }
  }
  const project='gg-'+environment+'-'+site.region.toLowerCase();
  const image=id=>'gg-runtime:'+id;
  function compose(id,...args){
    assert.match(id,buildId);
    return command('docker',['compose','--project-name',project,'-f',join(infra,'compose.yaml'),'--profile','*',...args],
      {...(args[0]==='exec' && args[2]!=='edge'?{stdio:'pipe',timeout:8000}:{}),
        env:{...process.env,COMPOSE_DISABLE_ENV_FILE:'1',GG_ROOT:root,GG_MODE:site.mode,GG_CODE:site.mode==='worker'?site.region:'',
        GG_PUBLIC:site.publicHost,GG_REGION:site.region,GG_BIND:site.bind,GG_IMAGE:image(id)}});
  }
  compose('0'.repeat(40)+'-0-0','config','--quiet');
  if(action==='validate'||action==='review'){
    if(action==='review')console.log('Host and Compose checks passed.',artifact?'HTTPS build and access checks passed.':'Live checks not requested.',
      'Mobile checks and school approval still required.');
    return;
  }
  const lock=join(root,'.rolling');
  await mkdir(lock);
  try{
    const stateFile=join(root,'state.json');
    const state=await readFile(stateFile,'utf8').then(JSON.parse).catch(e=>{if(e.code!=='ENOENT')throw e;return {};});
    const current=state.active;
    const next=action==='rollback'?state.previous?.id:revision;
    assert.match(next,buildId);
    if(current){
      assert.match(current.id,buildId);
      assert.ok(['blue','green'].includes(current.slot));
      assert.deepEqual(state.site,site,'Site settings changed; reconcile proxy and jobs before rollout');
    }
    assert.ok(current || action==='deploy','No previous release');
    const edgePath=join(root,'proxy','Caddyfile');
    const address=site.bind==='0.0.0.0'?'127.0.0.1':site.bind;
    const pending=join(root,'pending.json');
    await stat(pending).then(()=>{throw Error('Unfinished rollout: reconcile pending.json first');},e=>{if(e.code!=='ENOENT')throw e;});
    const opts={encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:8000};
    async function check({id}){
      for(let n=0;n<15;n++){
        try{
          const ready=JSON.parse(command('curl',['--silent','--fail','--max-time','4','--noproxy','*',
            '--resolve',site.host+':443:'+address,'https://'+site.host+'/v1/ready'],opts));
          if(ready.ok && ready.db==='up' && ready.release===id.slice(0,40) && ready.build===id)return;
        }catch{/* TLS issuance and reload can take time. */}
        await sleep(2000);
      }
      throw Error('HTTPS readiness failed for '+id);
    }
    async function verifySecurity({id}){
      if(action!=='deploy')return;
      const issues=await liveIssues(site,id);
      if(issues.length)throw Error(issues.join('; '));
    }
    await roll(current,next,{
      check,
      verifySecurity,
      async verifyCurrent({id}){
        assert.ok(action==='deploy' && state.digest && state.digest===process.env.GG_DIGEST,
          'Same SHA but different artifact. Use a new release commit.');
        await verifySecurity({id});
        command(join(root,'hooks','verify-jobs'),[environment,id,site.region],{cwd:root});
      },
      async preflight(candidate){
        if(action==='deploy'){
          const file=resolve(artifact,'runtime.tar');
          const hash=createHash('sha256');
          for await(const chunk of createReadStream(file))hash.update(chunk);
          assert.equal(hash.digest('hex'),process.env.GG_DIGEST,'Image digest mismatch');
          command('docker',['load','-i',file]);
        }
        const label=command('docker',['image','inspect','--format','{{index .Config.Labels "org.opencontainers.image.revision"}}',image(next)],opts).trim();
        assert.equal(label,next.slice(0,40));
        command(join(root,'hooks','preflight'),[environment,next,current?.id||'initial',site.region,site.publicHost,site.mode],{cwd:root});
        await mkdir(join(root,'proxy'),{recursive:true});
        await writeFile(pending,JSON.stringify({current,candidate}),{flag:'wx'});
      },
      start({slot,id}){
        compose(id,'up','-d','--no-deps','--force-recreate',slot);
      },
      async ready({slot,id}){
        for(let n=0;n<20;n++){
          try{
            compose(id,'exec','-T',slot,'node','-e',
              `fetch('http://127.0.0.1:3000/v1/ready').then(r=>r.json()).then(v=>process.exit(v.ok&&v.db==='up'&&v.build==='${id}'?0:1))`);
            return;
          }catch{await sleep(1500);}
        }
        throw Error('Candidate failed readiness');
      },
      async route({slot,id}){
        await atomic(edgePath,proxy(site,slot));
        if(!current)compose(id,'up','-d','--no-deps','edge');
        else compose(id,'exec','-T','edge','caddy','reload','--config','/etc/caddy/Caddyfile','--adapter','caddyfile');
      },
      jobs({id}){
        compose(id,'up','-d','--no-deps','monitor',...site.jobs);
        command(join(root,'hooks','verify-jobs'),[environment,id,site.region],{cwd:root});
      },
      close(){compose(next,'stop','edge','monitor',...site.jobs);},
      async commit(updated){
        const digest=action==='rollback'?state.previousDigest:process.env.GG_DIGEST;
        await atomic(stateFile,JSON.stringify({...updated,site,digest,previousDigest:state.digest}));
      },
      async stop({slot,id}){
        compose(id,'stop',slot);
        await rm(pending);
      }
    });
    if(!current)await rm(pending);
    console.log('Active release',environment,site.region,next);
  }finally{await rm(lock,{recursive:true});}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{await main();}
  catch(error){
    if(process.argv[2]!=='review')throw error;
    const message=error.code==='ENOENT'?'Missing site directory, host files or Docker':
      error.code==='ERR_ASSERTION'||error.message.startsWith('Invalid site')||error.message.startsWith('Check site')?
        error.message.split('\n')[0]:'Check GG_ROOT, site permissions, placement and Docker Compose';
    console.error('BLOCKED:',message);
    process.exitCode=1;
  }
}
