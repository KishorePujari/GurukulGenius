import {execFileSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {Client} from 'pg';
import {readFile} from 'node:fs/promises';

process.umask(0o077);
const base=await mkdtemp('/tmp/gg-ci-');
const data=join(base,'data');
const bin=process.env.PG_BIN || (process.platform==='darwin'?'/Library/PostgreSQL/16/bin':'');
const env={PATH:process.env.PATH,LANG:'C',NODE_ENV:'test',ROUTING_MODE:'gateway',
  DATABASE_URL:'postgresql://fixture@localhost/postgres?host='+encodeURIComponent(base),
  DOTENV_CONFIG_PATH:'/dev/null',STUDENT_PII_SECRET:randomUUID(),HEALTH_RECORD_SECRET:randomUUID(),
  JWT_ACCESS_SECRET:randomUUID(),JWT_REFRESH_SECRET:randomUUID(),DEMO_MODE_ENABLED:'false',
  RELEASE_FIXTURE:base};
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
  run(process.execPath,'--import','tsx','scripts/migrate.ts','010_campus_profile_fields.sql');
  const client=new Client({connectionString:env.DATABASE_URL});
  await client.connect();
  try {
    for(const name of ['001_default_roles','002_default_permissions','003_feature_catalog','004_access_control_expansion'])
      await client.query(await readFile('sql/seeds/'+name+'.sql','utf8'));
  } finally {await client.end();}
  script('migrate.ts');
  script('migrate.ts');
  script('check-capability-onboarding.mjs');
  env.DEPLOY_ENV='staging';
  script('check-tenants.ts');
  delete env.DEPLOY_ENV;
  script('check-edge.mjs');
  script('check-people-import.ts');
  script('check-monitoring.ts');
}finally{
  if(started)run(join(bin,'pg_ctl'),'-D',data,'-m','fast','-w','stop');
  await rm(base,{recursive:true,force:true});
}
