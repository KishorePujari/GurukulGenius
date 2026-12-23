import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import type {Group} from './parent-meetings.js';
import {env} from '../config.js';

export type Job=Group & {id:string;teacher:string;host:string;student:string;parent:string;plan:string|null;
  starts:Date;ends:Date;state:string;missed:boolean;milestones:string[];now:Date;
  summary:{goals:{due:string}[];history:{achieved:boolean}[][]}|null};
const args=(j:Job)=>[j.institutionId,j.campusId,j.yearId,j.id];

export async function claim(c:Client,s?:Scope){
  return (await c.query(`SELECT m.institution_id AS "institutionId",m.campus_id AS "campusId",m.year_id AS "yearId",
    m.section,m.subject,m.id,m.teacher,m.host,m.student,m.parent,m.plan,m.starts,m.ends,m.state,
    m.missed_at IS NOT NULL AS missed,m.milestones,clock_timestamp() AS now,
    NULL AS summary
    FROM lms_parent_meetings m JOIN institutions i ON i.id=m.institution_id AND i.is_active AND i.code<>$1
      AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED')
    JOIN campuses cp ON cp.institution_id=m.institution_id AND cp.id=m.campus_id AND cp.is_active
    JOIN institution_academic_years y ON y.institution_id=m.institution_id AND y.id=m.year_id AND y.is_active
    WHERE m.check_at<=clock_timestamp() AND ($2::uuid IS NULL OR
      (m.institution_id=$2 AND m.campus_id=$3 AND m.year_id=$4))
    ORDER BY m.check_at,m.id LIMIT 1 FOR UPDATE OF m SKIP LOCKED`,
    [env.DEMO_INSTITUTION_CODE,s?.institutionId,s?.campusId,s?.yearId])).rows[0] as Job|undefined;
}

// Decrypt inside the delivery savepoint so bad records can be deferred independently.
export async function commitments(c:Client,j:Job){
  if(env.STUDENT_PII_SECRET.trim().length<32)throw Error('Meeting protection unavailable');
  return (await c.query(`SELECT pgp_sym_decrypt(record,$5)::jsonb AS summary FROM lms_parent_meetings
    WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND id=$4`,
    [...args(j),env.STUDENT_PII_SECRET])).rows[0].summary;
}

export async function profiles(c:Client,j:Job,account:string){
  return (await c.query(`SELECT id FROM auth_profiles WHERE institution_id=$1 AND account_id=$2 AND is_active
    AND (campus_id=$3 OR campus_id IS NULL OR EXISTS(SELECT FROM auth_profile_campuses pc
    WHERE pc.profile_id=auth_profiles.id AND pc.campus_id=$3 AND pc.is_active))`,[j.institutionId,account,j.campusId])).rows as {id:string}[];
}

export async function replace(c:Client,j:Job){
  const params=args(j);
  await c.query(`UPDATE lms_parent_meetings SET state='Cancelled',revision=revision+1
    WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND replaces=$4 AND state='Open' AND starts<=now()`,params);
  const existing=(await c.query(`SELECT starts,state FROM lms_parent_meetings WHERE institution_id=$1 AND campus_id=$2
    AND year_id=$3 AND replaces=$4 AND state IN ('Open','Booked','Completed')`,params)).rows[0];
  if(existing)return {next:existing.state==='Open'?existing.starts:null,offered:false};
  if(j.plan){
    const plan=await c.query(`SELECT FROM planning_interventions WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3
      AND id=$4 AND closed_at IS NULL FOR UPDATE`,[...params.slice(0,3),j.plan]);
    if(!plan.rowCount)return {next:null,offered:false};
  }
  const slot=(await c.query(`WITH candidate AS (
    SELECT m.id FROM lms_parent_meetings m
    WHERE m.institution_id=$1 AND m.campus_id=$2 AND m.year_id=$3 AND m.section=$5 AND m.subject=$6
      AND m.teacher=$7 AND m.host=$8 AND m.state='Open' AND m.replaces IS NULL AND m.plan IS NULL
      AND m.starts>now()+interval '1 hour' AND m.ends-m.starts >= $12::interval
      AND NOT EXISTS(SELECT FROM lms_parent_meetings b WHERE b.institution_id=$1 AND b.state='Booked'
        AND (b.student=$9 OR b.parent=$10) AND b.starts<m.ends AND b.ends>m.starts)
    ORDER BY m.starts,m.id LIMIT 1 FOR UPDATE OF m SKIP LOCKED)
    UPDATE lms_parent_meetings SET replaces=$4,plan=$11,invited=CASE WHEN $11::uuid IS NOT NULL THEN $9::uuid END,
      revision=revision+1 WHERE institution_id=$1 AND id IN (SELECT id FROM candidate) RETURNING starts`,
    [...params,j.section,j.subject,j.teacher,j.host,j.student,j.parent,j.plan,(+j.ends-+j.starts)+' milliseconds'])).rows[0];
  return {next:slot?.starts??new Date(+j.now+3600000),offered:!!slot};
}

export async function advance(c:Client,j:Job,next:Date|null,events:string[]){
  await c.query(`UPDATE lms_parent_meetings SET check_at=$5,milestones=milestones||$6::text[]
    WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND id=$4`,[...args(j),next,events]);
  if(events.length)await c.query(`INSERT INTO audit_logs(tenant_institution_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,'PTM_AUTOMATION','SUCCESS','LMS',$2,now())`,[j.institutionId,{campus:j.campusId,id:j.id,events}]);
}
