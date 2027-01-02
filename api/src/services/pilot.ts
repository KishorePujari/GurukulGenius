import { existsSync,readFileSync } from 'node:fs';
import { assertProductionConfig,env } from '../config.js';
import { region,snapshot } from '../repositories/monitoring.js';
import { expected,issues,summary } from './monitoring.js';
import { mode } from './routing.js';

const file=new URL('../../../BUILD',import.meta.url);
const build=existsSync(file)?readFileSync(file,'utf8').trim():'unverified';
export const stage=process.env.DEPLOY_ENV;
export const enforced=env.NODE_ENV==='production' || stage==='production' || stage==='staging';
export const releaseKey=(server:string)=>[stage||'unknown',build,server].join(':');

export const acceptance={
  isolation:'Verify school switching, campus boundaries and denied access with two staging tenants',
  classroom:'Teacher marks attendance and posts homework; linked parent sees only their child',
  android:'Signed Android build: gateway login, background push, offline sync and logout',
  ios:'Signed iOS build: gateway login, background push, offline sync and logout',
  offlineRecovery:'Locked, minimized and restarted: recover after extended server and network outages',
  offlineRoles:'Parent and teacher work saved together: correct destination, one receipt each',
  offlineQueue:'More than six pending changes: recover after interruption and resolve conflicting edits',
  offlineDelta:'Add, edit and remove records: only changes transfer and all open screens update',
  offlineScreens:'Exercise every supported screen and action with provisioned staging records',
  offlineAccess:'Deny expired, revoked and wrong-school, campus, role or child access',
  offlineDevices:'Verify the same release on Xiaomi, another Android manufacturer and physical iOS',
  offlineRegression:'Passing CI for this release: mobile, browser, migration and isolation tests',
  finance:'Reconcile sandbox payment and receipt, or verify payments disabled',
  recovery:'Verify offsite restore, rollback rehearsal and incident alert delivery',
  school:'School owner approves roster, feature scope, support contacts and launch window'
};

export function configuration(config=env,vars=process.env,marker=build) {
  let safe=config.NODE_ENV==='production';
  try { assertProductionConfig(config); } catch { safe=false; }
  const secrets=[config.JWT_ACCESS_SECRET,config.JWT_REFRESH_SECRET,config.STUDENT_PII_SECRET,
    vars.HEALTH_RECORD_SECRET,vars.GOVERNANCE_DOCUMENT_SECRET,vars.ROUTING_SHARED_SECRET];
  const https=(url='')=>URL.canParse(url) && new URL(url).protocol==='https:';
  return [
    [safe && ['production','staging'].includes(vars.DEPLOY_ENV||'') && vars.GG_EDGE==='true' &&
      vars.ROUTING_MODE==='gateway' && /^[a-f0-9]{40}-\d{1,20}-\d{1,10}$/.test(marker),
      'Verified deployment environment, gateway, HTTPS origin and build marker'],
    [secrets.every(s=>s && s.trim().length>=32) && new Set(secrets).size===secrets.length,
      'Distinct application, routing and document secrets configured'],
    [https(vars.MONITOR_ALERT_URL),'HTTPS incident receiver configured'],
    [config.FIREBASE_PUSH || (config.NOTIF_PROVIDER_MODE==='live' && https(config.PUSH_PROVIDER_URL) &&
      Boolean(config.PUSH_PROVIDER_API_KEY)),'Firebase or live push delivery configured']
  ] as const;
}

export async function watch(server:string) {
  const scopes=[...new Set([region,server==='LOCAL'?region:server])];
  return Promise.all(scopes.map(async scope=>{
    try {
      const {checks,samples,jobs,incidents}=await snapshot(scope);
      const check=checks[0], metrics=summary(samples);
      const problems=issues(metrics,jobs,expected(scope===region?process.env.MONITOR_WORKERS||'':''),
        check?.db_ms??null,check?.backlog??null);
      if(!check || check.age>90) problems.push('Monitor stale');
      if(incidents.some((i:{resolved:unknown})=>!i.resolved)) problems.push('Open incident');
      return {scope,healthy:!problems.length,detail:[...problems,
        '5 min: '+metrics.failed+' errors / '+metrics.count+' requests',
        'p95: '+(metrics.p95===null?'n/a':metrics.p95+' ms'),'Backlog: '+(check?.backlog??'unknown')].join(' | ')};
    } catch {
      return {scope,healthy:false,detail:'Monitoring unavailable'};
    }
  }));
}

export function pilotReview(row:Record<string,any>,data:Record<string,any>,manage:boolean,
  health:Awaited<ReturnType<typeof watch>>) {
  const release=row.pilot_release || releaseKey(row.server);
  const editable=manage && !row.corporate && row.state==='ONBOARDING' && mode==='gateway';
  const items=Object.entries(acceptance).map(([key,label])=>({key,label,reference:data.approvals?.[key]||null}));
  const checks=[
    ...configuration(),
    [data.isolated,'No known demo school or pilot sample records'],
    [data.dated,'Current academic year dates include today'],
    [data.linked,'Active parent login linked to a currently enrolled student in scope'],
    [row.teacher,'Teacher login available'],
    [health.length && health.every(h=>h.healthy),'Gateway and assigned region healthy'],
    [items.every(i=>i.reference),'All acceptance tests signed off']
  ].map(([done,label],i)=>({key:'pilot_'+i,label:String(label),done:Boolean(done),required:true}));
  return {release,editable,items,checks,health,launched:row.pilot_launched_at};
}
