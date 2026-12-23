import {ops,region} from './monitoring.js';
import {db} from '../db.js';
import {env} from '../config.js';
import type {DeviceReport} from '../services/device-intelligence.js';

export async function eligible(institution:string){
  return (await db.query(`SELECT 1 FROM institutions WHERE id=$1 AND is_active
    AND NOT fixture_data AND upper(trim(code)) NOT IN ($2,'GURU','DEMO_SCHOOL')
    AND lower(trim(name))<>'gurukul genius demo school'`,
    [institution,env.DEMO_INSTITUTION_CODE])).rowCount===1;
}

export async function record(report:DeviceReport, campus:string|null, reporter:string,exposed=false,success?:boolean,recoveryId?:string){
  await ops.query(`INSERT INTO ops_devices AS d(institution_id,campus_id,reporter,region,platform,maker,os,build,issues,revision,exposed,succeeded,outcome_seen,recovery_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CASE WHEN $12::boolean IS NOT NULL THEN now() END,$13)
    ON CONFLICT(institution_id,reporter) DO UPDATE SET
    recovery_id=excluded.recovery_id,
    succeeded=CASE WHEN d.revision=excluded.revision AND d.recovery_id IS NOT DISTINCT FROM excluded.recovery_id THEN least(d.succeeded,excluded.succeeded) ELSE excluded.succeeded END,
    outcome_seen=CASE WHEN d.revision=excluded.revision AND d.recovery_id IS NOT DISTINCT FROM excluded.recovery_id AND d.succeeded IS NOT NULL THEN d.outcome_seen ELSE excluded.outcome_seen END,
    (baseline,baseline_seen)=(SELECT
      CASE WHEN d.revision=excluded.revision THEN d.baseline ELSE d.issues END,
      CASE WHEN d.revision=excluded.revision THEN d.baseline_seen ELSE d.seen END
      WHERE excluded.exposed AND d.revision IN (excluded.revision,excluded.revision-1)
        AND (d.platform,d.maker,d.os,d.build)=(excluded.platform,excluded.maker,excluded.os,excluded.build)),
    revision=excluded.revision,exposed=excluded.exposed,
    (campus_id,region,platform,maker,os,build,issues,seen)=
    (excluded.campus_id,excluded.region,excluded.platform,excluded.maker,excluded.os,excluded.build,excluded.issues,now())`,
    [report.institutionId,campus,reporter,region,report.platform,report.maker,report.os,report.build,report.issues,
      report.revision??null,exposed,exposed?success??null:null,recoveryId??null]);
}

export async function recoverySamples(version:number,school:string|null,signals:readonly string[],ids:string[]){
  if(!ids.length)return [];
  const {rows}=await ops.query(`SELECT recovery_id id,count(*)::int reports,
    count(*) FILTER(WHERE succeeded AND outcome_seen BETWEEN now()-interval '1 hour' AND now())::int successes,
    count(DISTINCT institution_id)::int schools,
    count(DISTINCT institution_id) FILTER(WHERE succeeded AND outcome_seen BETWEEN now()-interval '1 hour' AND now())::int "successfulSchools",
    bool_or(succeeded IS FALSE OR issues && $3::text[]) failed,
    bool_or(seen>=now()-interval '10 minutes') fresh,
    bool_or(succeeded AND outcome_seen BETWEEN now()-interval '10 minutes' AND now()) "freshSuccess"
    FROM ops_devices WHERE revision=$1 AND exposed AND ($2::uuid IS NULL OR institution_id=$2)
      AND recovery_id=ANY($4::uuid[]) AND seen BETWEEN now()-interval '1 hour' AND now()
      AND baseline IS NOT NULL GROUP BY recovery_id`,[version,school,signals,ids]);
  return rows;
}

export async function evidence(version:number,published:string,school:string|null,signals:readonly string[]){
  const {rows}=await ops.query(`WITH reports AS (
    SELECT institution_id,platform,maker,os,build,
      CASE WHEN outcome_seen BETWEEN greatest($2::timestamptz,now()-interval '1 hour') AND now() THEN succeeded END succeeded,
      outcome_seen,issues && $4::text[] unhealthy,EXISTS(SELECT 1 FROM unnest(issues) issue
      WHERE issue=ANY($4::text[]) AND NOT issue=ANY(baseline)) failed
    FROM ops_devices WHERE revision=$1 AND exposed AND ($3::uuid IS NULL OR institution_id=$3)
      AND seen BETWEEN greatest($2::timestamptz,now()-interval '1 hour') AND now()
      AND baseline_seen BETWEEN $2::timestamptz-interval '24 hours' AND $2::timestamptz
  ), groups AS (
    SELECT platform,maker,os,build,count(succeeded)::int attempts,
      count(*) FILTER(WHERE NOT succeeded)::int errors,
      count(DISTINCT institution_id) FILTER(WHERE NOT succeeded)::int schools
    FROM reports GROUP BY platform,maker,os,build
    HAVING count(succeeded)>=10 AND count(*) FILTER(WHERE NOT succeeded)>=2
    ORDER BY (count(*) FILTER(WHERE NOT succeeded))::float/count(succeeded) DESC,
      errors DESC,platform,maker,os,build LIMIT 32
  ) SELECT coalesce((SELECT json_agg(groups) FROM groups),'[]') cohorts,
    count(*)::int samples,count(*) FILTER(WHERE failed)::int failures,
    count(DISTINCT institution_id) FILTER(WHERE failed)::int schools,
    count(*) FILTER(WHERE unhealthy)::int unhealthy,
    count(succeeded)::int attempts,count(*) FILTER(WHERE succeeded)::int successes,
    count(DISTINCT institution_id) FILTER(WHERE succeeded)::int successful_schools,
    coalesce(bool_or(succeeded AND outcome_seen>=now()-interval '10 minutes'),false) fresh FROM reports`,
    [version,published,school,signals]);
  return rows[0] as {cohorts:Cohort[];samples:number;failures:number;schools:number;unhealthy:number;
    attempts:number;successes:number;successful_schools:number;fresh:boolean};
}

export type Cohort={platform:string;maker:string;os:number;build:number;attempts:number;errors:number;schools:number};

// Company operations only. Never return reporter keys or individual records.
export async function cohorts(){
  const {rows}=await ops.query(`WITH recent AS (
      SELECT institution_id,region,platform,maker,os,build,issues FROM ops_devices
      WHERE seen>now()-interval '24 hours'
    ), grouped AS (
      SELECT region,platform,maker,os,build,issue,count(*)::int affected,
        count(DISTINCT institution_id)::int schools
      FROM recent CROSS JOIN LATERAL unnest(issues) issue
      GROUP BY region,platform,maker,os,build,issue ORDER BY affected DESC,issue LIMIT 100
    ) SELECT count(*)::int reporting,count(*) FILTER(WHERE cardinality(issues)>0)::int affected,
      coalesce((SELECT json_agg(grouped) FROM grouped),'[]') groups FROM recent`);
  return rows[0];
}

export async function clusters(serious:string[]):Promise<string[]>{
  const {rows}=await ops.query(`SELECT DISTINCT issue FROM (
    SELECT issue FROM ops_devices CROSS JOIN LATERAL unnest(issues) issue
    WHERE region=$1 AND seen>now()-interval '24 hours' AND issues && $2::text[] AND issue=ANY($2)
    GROUP BY issue,platform,maker,os,build HAVING count(*)>=3
  ) AS alerts`,[region,serious]);
  return rows.map((row:{issue:string})=>row.issue);
}
