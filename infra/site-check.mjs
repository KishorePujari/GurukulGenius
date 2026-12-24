import {readFile,access,constants,stat} from 'node:fs/promises';
import {join} from 'node:path';

function endpoint(value){
  if(!value || !URL.canParse(value))return false;
  const u=new URL(value);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&!placeholder(u.hostname);
}
const placeholder=host=>/(^|\.)(example|test|invalid|localhost|local)\.?$/i.test(host);

export function policyIssues(site,config){
  const problems=[];
  const get=k=>config.get(k)||'';
  if([site.host,site.publicHost].some(placeholder))problems.push('Replace example site domains');
  const targets=Object.entries(JSON.parse(get('ROUTING_TARGETS')||'{}'));
  if(targets.some(([code,url])=>code===site.region||!endpoint(url))||
    new Set(targets.map(([,url])=>url)).size!==targets.length)problems.push('Check regional target names and origins');
  const keys=['JWT_ACCESS_SECRET','JWT_REFRESH_SECRET','STUDENT_PII_SECRET',
    'HEALTH_RECORD_SECRET','GOVERNANCE_DOCUMENT_SECRET','ROUTING_SHARED_SECRET'].map(get);
  if(keys.some(s=>s.trim().length<32||s.trim()!==s)||new Set(keys).size!==keys.length)
    problems.push('Provide six distinct private secrets of at least 32 characters');
  const db=URL.canParse(get('DATABASE_URL'))?new URL(get('DATABASE_URL')):null;
  if(!get('GG_DATABASE_NAME') || db?.pathname!=='/'+get('GG_DATABASE_NAME') ||
    (site.environment==='staging')!==get('GG_DATABASE_NAME').endsWith('_staging') ||
    ['database','dbname'].some(k=>db.searchParams.has(k)))
    problems.push('Bind the correct database name; reserve _staging for staging');
  if(site.environment==='staging' && (get('NOTIF_PROVIDER_MODE')!=='mock' ||
    get('BILLING_ALLOW_LIVE')==='true'||['RAZORPAY_KEY_ID','FEE_RAZORPAY_SCHOOLS','FEE_RAZORPAY_ACCOUNTS']
      .some(key=>get(key).includes('rzp_live_'))))
    problems.push('Staging requires mock messaging and sandbox payment credentials');
  if(get('FIREBASE_PUSH')==='true'){
    const project=get('GOOGLE_CLOUD_PROJECT');
    if(!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) ||
      (site.environment==='staging')!==project.endsWith('-staging') ||
      ['GCLOUD_PROJECT','FIREBASE_CONFIG'].some(k=>get(k)))
      problems.push('Pin GOOGLE_CLOUD_PROJECT and reserve -staging for staging Firebase');
  }
  if(!db?.hostname||placeholder(db.hostname)||db.pathname.length<2||
    db.searchParams.getAll('sslmode').join(',')!=='verify-full'||
    ['ssl','host','connectionString'].some(k=>db.searchParams.has(k)))
    problems.push('Use a named PostgreSQL database with sslmode=verify-full');
  if(['AUTH_DEBUG_HINTS','DEMO_MODE_ENABLED'].some(k=>config.has(k)&&get(k)!=='false')||
    get('NODE_TLS_REJECT_UNAUTHORIZED')==='0'||get('PGSSLMODE')==='disable')
    problems.push('Disable debug/demo access and do not disable TLS verification');
  if(!endpoint(get('MONITOR_ALERT_URL')))problems.push('Set HTTPS incident receiver');
  if(site.mode==='gateway'){
    if(!site.jobs.includes('notifications'))problems.push('Enable the notifications worker');
    if(get('FIREBASE_PUSH')!=='true'&&!(get('NOTIF_PROVIDER_MODE')==='live'&&
      endpoint(get('PUSH_PROVIDER_URL'))&&get('PUSH_PROVIDER_API_KEY').trim()))
      problems.push('Configure Firebase or live HTTPS push');
  }
  return problems;
}

export function validBackup(proof,site,now=Date.now()){
  const recent=(date,hours)=>Number.isFinite(date)&&date<=now&&now-date<hours*3600000;
  return proof.event==='healthy'&&proof.region===site.region&&proof.environment===site.environment&&
    recent(Date.parse(proof.time),1)&&recent(proof.verified,15)&&recent(proof.drilled,171)&&
    (site.environment!=='production'||proof.replicated===true);
}

export async function hostIssues(root,site){
  const problems=[];
  const read=name=>readFile(join(root,name),'utf8');
  async function check(label,test){
    try{if(await test())return;}catch{/* Never echo host data or parser errors. */}
    problems.push(label);
  }
  await check('Check uploads storage environment marker',async()=>
    (await read('uploads/.gg-storage')).trim()===site.environment);
  await check('Refresh matching backup, replication and restore drill evidence',async()=>
    validBackup(JSON.parse(await read('backup-health.json')),site));
  for(const name of ['preflight','verify-jobs']){
    await check('Install current executable hook: '+name,async()=>{
      const file='hooks/'+name;
      await access(join(root,file),constants.X_OK);
      return (await read(file))===await readFile(new URL(file,import.meta.url),'utf8');
    });
  }
  if(site.mode==='worker')for(const file of ['tls/fullchain.pem','tls/key.pem']){
    await check('Check worker TLS file: '+file,async()=>{
      const info=await stat(join(root,file));
      return info.isFile()&&info.size>0&&(!file.endsWith('key.pem')||!(info.mode&0o077));
    });
  }
  return problems;
}

export async function liveIssues(site,build,request=fetch){
  const problems=[];
  for(const path of ['/v1/ready','/v1/monitoring']){
    try{
      const response=await request('https://'+site.host+path,{redirect:'error',signal:AbortSignal.timeout(6000)});
      const header=name=>response.headers.get(name)||'';
      if(!/\bno-store\b/i.test(header('cache-control'))||header('x-content-type-options')!=='nosniff'||
        !/^max-age=[1-9]\d*/i.test(header('strict-transport-security')))problems.push('Check HTTPS security headers on '+path);
      if(path==='/v1/ready'){
        const body=await response.json();
        if(!response.ok||body.ok!==true||body.db!=='up'||body.build!==build||body.release!==build.slice(0,40))
          problems.push('Check database readiness and expected immutable build');
      }else if(response.status!==(site.mode==='worker'?404:401))problems.push('Check anonymous monitoring access and routing mode');
    }catch{problems.push('HTTPS verification failed on '+path);}
  }
  return problems;
}
