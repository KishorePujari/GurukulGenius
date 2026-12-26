import {randomUUID} from 'node:crypto';
import type {Client} from './people-import.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';

export type Selection={institutionId:string;campusId:string;source:string;target:string;teachers:boolean;fees:boolean};
const keys=(s:Selection)=>[s.institutionId,s.campusId,s.source,s.target];

export async function snapshot(c:Client,s:Selection){
  const args=keys(s);
  const years:Array<{id:string;display_name:string;start:string;finish:string}>=(await c.query(`SELECT id,display_name,start_date::text AS start,end_date::text AS finish,is_current
    FROM institution_academic_years WHERE institution_id=$1 AND id IN ($2,$3) AND is_active ORDER BY start_date FOR SHARE`,
    [s.institutionId,s.source,s.target])).rows;
  const classes:Array<{id:string;course_id:string;course_name:string;existing:string|null;conflict:boolean}>=(await c.query(`SELECT o.id,o.course_id,k.course_name,o.seats_planned,t.id AS existing,
    t.id IS NOT NULL AND (NOT t.is_active OR NOT t.is_enabled OR t.seats_filled>0 OR
    t.seats_planned IS DISTINCT FROM o.seats_planned OR EXISTS(SELECT FROM campus_course_sections x
      WHERE x.campus_id=$2 AND x.campus_course_offering_id=t.id)) AS conflict
    FROM campus_course_offerings o JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=$1 AND k.is_active
    LEFT JOIN campus_course_offerings t ON t.institution_id=$1 AND t.campus_id=$2 AND t.course_id=k.id AND t.academic_year_id=$4
    WHERE o.institution_id=$1 AND o.campus_id=$2 AND o.academic_year_id=$3 AND o.is_active AND o.is_enabled
    ORDER BY k.course_name,o.id FOR SHARE OF o,k`,args)).rows;
  const sections:Array<{id:string;offering:string;section_name:string}>=(await c.query(`SELECT x.id,x.campus_course_offering_id AS offering,x.section_name,x.section_code,x.section_title,x.sort_order,l.seats
    FROM campus_course_sections x JOIN campus_course_offerings o ON o.id=x.campus_course_offering_id
      AND o.institution_id=$1 AND o.campus_id=$2 AND o.course_id=x.course_id
    LEFT JOIN admission_limits l ON l.institution_id=$1 AND l.campus_id=$2 AND l.section_id=x.id
    WHERE x.campus_id=$2 AND x.is_active AND o.id=ANY($3::uuid[]) ORDER BY x.id FOR SHARE OF x`,
    [s.institutionId,s.campusId,classes.map(x=>x.id)])).rows;
  const subjects:Array<{id:string;course_id:string;subject_name:string}>=(await c.query(`SELECT m.course_id,b.id,b.subject_name FROM institution_course_subject_map m
    JOIN institution_subjects b ON b.institution_id=$1 AND b.id=m.institution_subject_id AND b.is_active
    WHERE m.institution_id=$1 AND m.is_active AND m.course_id=ANY($2::uuid[]) ORDER BY m.course_id,b.id`,
    [s.institutionId,classes.map(x=>x.course_id)])).rows;
  const assignments:Array<{id:string;section:string;subject:string|null;staff_id:string;eligible:boolean}>=s.teachers?(await c.query(`WITH both_sources AS (
    SELECT a.id,a.campus_course_section_id AS section,a.staff_id,a.institution_subject_id AS subject,
      a.software_role_id AS role,false AS teacher,false AS coordinator
    FROM class_section_staff_assignments a WHERE a.institution_id=$1 AND a.is_active AND a.staff_id IS NOT NULL
      AND a.campus_course_section_id=ANY($3::uuid[])
    UNION ALL
    SELECT id,campus_course_section_id,staff_id,institution_subject_id,NULL,is_class_teacher,is_coordinator
    FROM staff_teaching_assignments WHERE is_active AND campus_course_section_id=ANY($3::uuid[]))
    SELECT a.*, EXISTS(SELECT FROM staff st JOIN staff_employment e ON e.staff_id=st.id AND e.staff_category='TEACHING'
      WHERE st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted AND st.id=a.staff_id
      AND e.employment_status IN ('ACTIVE','ON_LEAVE') AND
      (st.primary_campus_id=$2 OR EXISTS(SELECT FROM staff_campus_assignments ca WHERE ca.staff_id=st.id
      AND ca.campus_id=$2 AND ca.is_active))) AND (a.role IS NULL OR EXISTS(
      SELECT FROM software_class_assignment_roles r LEFT JOIN institution_class_assignment_roles i
      ON i.software_role_id=r.id AND i.institution_id=$1 WHERE r.id=a.role AND r.is_active
      AND coalesce(i.is_enabled,true) AND coalesce(i.is_active,true))) AS eligible
    FROM both_sources a ORDER BY a.id`,[s.institutionId,s.campusId,sections.map(x=>x.id)])).rows:[];
  const plans:Array<{id:string;name:string;parent_id:string|null;due:string;remind_days:number|null;conflict:boolean}>=s.fees?(await c.query(`SELECT p.id,p.parent_id,p.name,p.schedule,p.components,p.total,p.remind_days,p.late_rule,
    (p.due+make_interval(years=>extract(year from t.start_date)::int-extract(year from y.start_date)::int))::date::text AS due,
    EXISTS(SELECT FROM fee_plans f WHERE f.institution_id=$1 AND f.campus_id=$2 AND f.year_id=$4 AND lower(f.name)=lower(p.name)) AS conflict
    FROM fee_plans p JOIN institution_academic_years y ON y.id=p.year_id AND y.institution_id=$1 AND p.transfer_id IS NULL
    JOIN institution_academic_years t ON t.id=$4 AND t.institution_id=$1
    WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.year_id=$3 AND NOT p.special
    AND NOT EXISTS(SELECT FROM store_kits k WHERE k.institution_id=$1 AND k.campus_id=$2 AND k.year_id=$3
      AND k.plan_id=coalesce(p.parent_id,p.id)) ORDER BY p.parent_id NULLS FIRST,p.due,p.id FOR SHARE OF p`,args)).rows:[];
  return {years,classes,sections,subjects,assignments,plans};
}

type Data=Awaited<ReturnType<typeof snapshot>>;
export async function copy(c:Client,a:Actor,s:Selection,d:Data){
  const [institution,campus,,target]=keys(s);
  const offerings=new Map(d.classes.map(o=>[o.id,o.existing||randomUUID()]));
  const sections=new Map(d.sections.map(x=>[x.id,randomUUID()]));
  const plans=new Map(d.plans.map(p=>[p.id,randomUUID()]));
  const rows=d.classes.map(o=>({...o,id:offerings.get(o.id)}));
  await c.query(`INSERT INTO campus_course_offerings(id,institution_id,campus_id,academic_year_id,course_id,seats_planned,seats_filled,is_active,is_enabled,created_by,updated_by)
    SELECT id,$1,$2,$3,course_id,seats_planned,0,true,true,$4,$4 FROM jsonb_to_recordset($5) AS r(id uuid,course_id uuid,seats_planned int)`,
    [institution,campus,target,a.accountId,JSON.stringify(rows.filter(x=>!x.existing))]);
  const mapped=d.sections.map(x=>({...x,id:sections.get(x.id),offering:offerings.get(x.offering)}));
  await c.query(`INSERT INTO campus_course_sections(id,campus_id,course_id,campus_course_offering_id,section_name,section_code,section_title,sort_order,is_active,created_by,updated_by)
    SELECT r.id,$2,o.course_id,o.id,r.section_name,r.section_code,r.section_title,r.sort_order,true,$4,$4
    FROM jsonb_to_recordset($5) AS r(id uuid,offering uuid,section_name text,section_code text,section_title text,sort_order int)
    JOIN campus_course_offerings o ON o.institution_id=$1 AND o.campus_id=$2 AND o.academic_year_id=$3 AND o.id=r.offering`,
    [institution,campus,target,a.accountId,JSON.stringify(mapped)]);
  await c.query(`INSERT INTO admission_limits(institution_id,campus_id,section_id,seats)
    SELECT $1,$2,id,seats FROM jsonb_to_recordset($3) AS r(id uuid,seats int) WHERE seats IS NOT NULL`,
    [institution,campus,JSON.stringify(mapped)]);
  if(d.assignments.length){
    const staff=JSON.stringify(d.assignments.map(x=>({...x,section:sections.get(x.section)})));
    const {start,finish}=d.years[1];
    await c.query(`INSERT INTO class_section_staff_assignments(institution_id,campus_course_section_id,software_role_id,
      institution_subject_id,staff_id,valid_from,valid_to,is_active,created_by,updated_by)
      SELECT $1,section,role,subject,staff_id,$2,$3,true,$4,$4 FROM jsonb_to_recordset($5)
      AS r(section uuid,role uuid,subject uuid,staff_id uuid) WHERE role IS NOT NULL`,[institution,start,finish,a.accountId,staff]);
    await c.query(`INSERT INTO staff_teaching_assignments(campus_course_section_id,staff_id,institution_subject_id,
      is_class_teacher,is_coordinator,valid_from,valid_to,is_active,created_by,updated_by)
      SELECT section,staff_id,subject,teacher,coordinator,$1,$2,true,$3,$3 FROM jsonb_to_recordset($4)
      AS r(section uuid,role uuid,subject uuid,staff_id uuid,teacher boolean,coordinator boolean) WHERE role IS NULL`,
      [start,finish,a.accountId,staff]);
  }
  if(d.plans.length)await c.query(`INSERT INTO fee_plans(id,institution_id,campus_id,year_id,name,components,total,due,
    schedule,late_rule,remind_days,parent_id,created_by)
    SELECT id,$1,$2,$3,name,components,total,due,schedule,late_rule,remind_days,parent_id,$4 FROM jsonb_to_recordset($5)
    AS r(id uuid,name text,components jsonb,total bigint,due date,schedule text,late_rule jsonb,remind_days int,parent_id uuid)`,
    [institution,campus,target,a.profileId,JSON.stringify(d.plans.map(p=>({...p,id:plans.get(p.id),parent_id:p.parent_id?plans.get(p.parent_id):null})))]);
}

export async function prior(c:Client,a:Actor,s:Selection,id?:string){
  return (await c.query(`SELECT id,actor_id,fingerprint,summary,committed_at,created_at<now()-interval '30 minutes' AS expired
    FROM academic_year_setups WHERE institution_id=$1 AND campus_id=$2 AND target_id=$4 AND
    (committed_at IS NOT NULL OR (source_id=$3 AND actor_id=$5 AND id=$6))
    ORDER BY committed_at NULLS LAST LIMIT 1 FOR UPDATE`,[...keys(s),a.profileId,id])).rows[0];
}

export async function record(c:Client,a:Actor,s:Selection,fingerprint:string,summary:object,id?:string){
  const params=keys(s),confirm=!!id;
  if(!id){
    await c.query(`DELETE FROM academic_year_setups WHERE institution_id=$1 AND campus_id=$2 AND committed_at IS NULL
      AND created_at<now()-interval '30 minutes'`,params.slice(0,2));
    id=(await c.query(`INSERT INTO academic_year_setups(institution_id,campus_id,source_id,target_id,actor_id,fingerprint,summary)
      VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[...params,a.profileId,fingerprint,summary])).rows[0].id;
  }else{
    await c.query(`UPDATE academic_year_setups SET committed_at=now() WHERE institution_id=$1 AND campus_id=$2
      AND source_id=$3 AND target_id=$4 AND actor_id=$5 AND id=$6`,[...params,a.profileId,id]);
  }
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','ACADEMICS',$5,now())`,[s.institutionId,a.accountId,a.profileId,
    confirm?'year_setup.confirm':'year_setup.preview',{...s,id}]);
  return id;
}
