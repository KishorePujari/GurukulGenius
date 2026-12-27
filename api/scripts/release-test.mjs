import {execFileSync,spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {Client} from 'pg';

process.umask(0o077);
const base=await mkdtemp('/tmp/gg-ci-');
const data=join(base,'data');
const bin=process.env.PG_BIN || (process.platform==='darwin'?'/Library/PostgreSQL/16/bin':'');
const env={PATH:process.env.PATH,LANG:'C',NODE_ENV:'test',ROUTING_MODE:'gateway',
  DATABASE_URL:'postgresql://fixture@localhost/postgres?host='+encodeURIComponent(base),
  DOTENV_CONFIG_PATH:'/dev/null',STUDENT_PII_SECRET:randomUUID(),HEALTH_RECORD_SECRET:randomUUID(),
  GOVERNANCE_DOCUMENT_SECRET:randomUUID(),BOOK_DOCUMENT_SECRET:randomUUID(),PAYROLL_SECRET:randomUUID(),
  FEE_CREDENTIAL_KEY:(randomUUID()+randomUUID()).replaceAll('-',''),
  ROUTING_TARGETS:JSON.stringify({MATRIX:'https://matrix.invalid'}),ROUTING_SHARED_SECRET:randomUUID(),
  RAZORPAY_KEY_ID:'rzp_test_matrix',RAZORPAY_KEY_SECRET:randomUUID(),
  WEBHOOK_SIGNATURE_SECRET:randomUUID(),
  JWT_ACCESS_SECRET:randomUUID(),JWT_REFRESH_SECRET:randomUUID(),DEMO_MODE_ENABLED:'false',
  FILE_STORAGE_BASE_PATH:join(base,'private'),FILE_SCANNER:join(process.cwd(),'scripts/fixture-scan.sh'),
  ENDPOINT_REPORT:process.env.ENDPOINT_REPORT==='1'?'1':'0',
  REQUIRE_HANDLER_MATRIX:process.env.REQUIRE_HANDLER_MATRIX==='1'?'1':'0',RELEASE_FIXTURE:base};
function run(tool,...args){
  execFileSync(tool,args,{env,stdio:'inherit'});
}
function script(name){
  console.log('Checking',name);
  run(process.execPath,'--import','tsx','scripts/'+name);
}
let started=false;
try{
  run(join(bin,'initdb'),'-D',data,'-U','fixture','--auth-local=trust','--auth-host=reject','--encoding=UTF8','--locale=C');
  run(join(bin,'pg_ctl'),'-D',data,'-l',join(base,'db.log'),'-o',"-c listen_addresses='' -k "+base,'-w','start');
  started=true;
  const client=new Client({connectionString:env.DATABASE_URL});
  await client.connect();
  try {await client.query('CREATE DATABASE gg_staging');} finally {await client.end();}
  env.DATABASE_URL=env.DATABASE_URL.replace('/postgres?','/gg_staging?');
  env.DEPLOY_ENV='staging';
  env.GG_DATABASE_NAME='gg_staging';
  script('staging-init.mjs');
  script('staging-init.mjs');
  const mismatch=spawnSync(process.execPath,['--import','tsx','scripts/migrate.ts'],
    {env:{...env,DEPLOY_ENV:'production'},encoding:'utf8'});
  assert.match(mismatch.stderr,/Database environment mismatch/);
  script('check-storage.ts');
  if(process.argv.includes('--storage'))process.exitCode=0;
  else if(process.argv.includes('--calendar')){
    env.NOTICE_FIXTURE='1';
    script('check-tenants.ts');
    delete env.DEPLOY_ENV;
    script('check-people-import.ts');
  }else if(process.argv.includes('--notices')){
    env.NOTICE_FIXTURE='1';
    script('check-tenants.ts');
  }else if(process.argv.includes('--intake')){
    delete env.DEPLOY_ENV;
    env.GG_EDGE='true';
    env.HOME=process.env.HOME;
    script('check-intake-acceptance.ts');
  }else{
    script('check-capability-onboarding.mjs');
    script('check-tenants.ts');
    delete env.DEPLOY_ENV;
    script('check-edge.mjs');
    script('check-people-import.ts');
    script('check-monitoring.ts');
  }
}finally{
  if(started)run(join(bin,'pg_ctl'),'-D',data,'-m','fast','-w','stop');
  await rm(base,{recursive:true,force:true});
}
