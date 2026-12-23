import {db} from '../db.js';
import {transaction} from './onboarding.js';
import type {Revision} from './compatibility.js';
import {mergeExclusions,type assess} from '../services/rollout-risk.js';
import {evaluate,type Group,type Sample} from '../services/rollout-recovery.js';

export async function observe(version:number,feature:string,school:string|null,
  counts:{samples:number;failures:number;schools:number},breach:boolean,rollback:Revision,
  risk:ReturnType<typeof assess>,samples:Sample[],plan?:{percent:number;next?:number;hold:string|null;advance:Revision}){
  return transaction(async c=>{
    await c.query('LOCK TABLE compatibility_revisions IN SHARE ROW EXCLUSIVE MODE');
    const latest=(await c.query(`SELECT version,published_at<now()-interval '24 hours' expired
      FROM compatibility_revisions ORDER BY version DESC LIMIT 1`)).rows[0];
    if(latest?.version!==version)return;
    const prior=(await c.query(`SELECT exclusions,breached_at,stable_since,stable_since<=now()-interval '30 minutes' ready,
      checked_at BETWEEN now()-interval '90 seconds' AND now() continuous,
      breached_at<=now()-interval '120 seconds' sustained,state FROM compatibility_checks WHERE version=$1`,[version])).rows[0];
    if(prior?.state==='expired')return;
    const since=breach&&prior?.continuous?prior.breached_at:null;
    const state=latest.expired?'expired':breach?(since&&prior.sustained?'rolled_back':'warning'):
      counts.samples<20?'collecting':'healthy';
    const stopped=plan && (await c.query('SELECT 1 FROM compatibility_stops WHERE version=$1',[version])).rowCount;
    const existing=prior?.exclusions??[];
    const groups:Group[]=mergeExclusions(existing,plan&&!latest.expired&&state!=='rolled_back'?risk.incompatible:[]);
    if(groups.length>existing.length){
      await c.query(`INSERT INTO audit_logs(tenant_institution_id,event_code,module_code,payload_json)
        VALUES($1,'COMPATIBILITY_COHORT_EXCLUDED','PLATFORM_SETTINGS',$2)`,
        [school,JSON.stringify({version,feature,added:groups.slice(existing.length)})]);
    }
    const exclusions:Group[]=[];
    const now=Date.now();
    for(const group of groups){
      const next=evaluate(group,samples,now,!!prior?.continuous,!school,
        !!stopped||!plan||breach||latest.expired||state==='rolled_back');
      if(next)exclusions.push(next);
      if(group.recovery&&group.recovery.id!==next?.recovery?.id){
        await c.query(`INSERT INTO audit_logs(tenant_institution_id,event_code,module_code,payload_json)
          VALUES($1,'COMPATIBILITY_RECOVERY','PLATFORM_SETTINGS',$2)`,
          [school,JSON.stringify({version,feature,group,after:next?.recovery??'restored'})]);
      }
    }
    const hold=exclusions.length?'Re-evaluating excluded devices':plan?.hold||
      (risk.level==='Low'?null:risk.advice);
    const eligible=!!plan?.next&&!stopped&&!hold&&state==='healthy';
    const stable=eligible&&prior?.continuous?prior.stable_since:null;
    const progression=plan?{...counts,percent:plan.percent,next:plan.next,hold}:null;
    await c.query(`INSERT INTO compatibility_checks(version,feature,samples,failures,state,breached_at,stable_since,progression,risk,exclusions)
      VALUES($1,$2,$3,$4,$5,CASE WHEN $6 THEN coalesce($7::timestamptz,now()) END,
        CASE WHEN $8 THEN coalesce($9::timestamptz,now()) END,$10,$11,$12)
      ON CONFLICT(version) DO UPDATE SET samples=excluded.samples,failures=excluded.failures,
      state=excluded.state,breached_at=excluded.breached_at,checked_at=now(),
      stable_since=excluded.stable_since,progression=excluded.progression,risk=excluded.risk,exclusions=excluded.exclusions`,
      [version,feature,counts.samples,counts.failures,state,breach,since,eligible,stable,progression,
        risk,JSON.stringify(exclusions)]);
    if(plan&&stable&&prior.ready){
      if(school&&!(await c.query('SELECT 1 FROM institutions WHERE id=$1 AND is_active',[school])).rowCount)return;
      const row=plan.advance;
      await c.query('INSERT INTO compatibility_revisions(version,policy,signature,reason) VALUES($1,$2,$3,$4)',
        [row.version,row.policy,row.signature,row.reason]);
      await c.query(`INSERT INTO audit_logs(tenant_institution_id,event_code,module_code,payload_json)
        VALUES($1,'COMPATIBILITY_ADVANCED','PLATFORM_SETTINGS',$2)`,
        [school,JSON.stringify({version,feature,published:row.version,...progression})]);
    }
    if(state==='rolled_back'){
      await c.query('INSERT INTO compatibility_revisions(version,policy,signature,reason) VALUES($1,$2,$3,$4)',
        [rollback.version,rollback.policy,rollback.signature,rollback.reason]);
      await c.query(`INSERT INTO audit_logs(tenant_institution_id,event_code,module_code,payload_json)
        VALUES($1,'COMPATIBILITY_AUTO_ROLLBACK','PLATFORM_SETTINGS',$2)`,
        [school,JSON.stringify({version,feature,restored:version-1,published:rollback.version,...counts})]);
    }
    return exclusions.length&&state!=='warning'&&state!=='rolled_back'?'excluded':state;
  });
}

export async function rolloutStatus(){
  const {rows}=await db.query(`SELECT r.version AS current,c.version,c.feature,c.state,c.samples,
    c.failures,c.checked_at,c.progression,c.stable_since,c.risk,c.exclusions,s.version IS NOT NULL stopped,
    now()-c.checked_at>interval '90 seconds' stale
    FROM (SELECT version FROM compatibility_revisions ORDER BY version DESC LIMIT 1) r
    LEFT JOIN compatibility_stops s ON s.version=r.version
    LEFT JOIN compatibility_checks c ON c.version=r.version OR
      (c.version=r.version-1 AND c.state='rolled_back')`);
  return rows[0]??null;
}
