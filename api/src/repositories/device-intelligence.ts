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

export async function record(report:DeviceReport, campus:string|null, reporter:string){
  await ops.query(`INSERT INTO ops_devices(institution_id,campus_id,reporter,region,platform,maker,os,build,issues)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT(institution_id,reporter) DO UPDATE SET
    (campus_id,region,platform,maker,os,build,issues,seen)=
    (excluded.campus_id,excluded.region,excluded.platform,excluded.maker,excluded.os,excluded.build,excluded.issues,now())`,
    [report.institutionId,campus,reporter,region,report.platform,report.maker,report.os,report.build,report.issues]);
}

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
