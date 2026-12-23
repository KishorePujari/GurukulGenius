import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';
const keys=(s:Scope)=>[s.institutionId,s.campusId,s.yearId];
export async function auditBoard(c:Client,s:Scope,a:Actor){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'SUPPORT_BOARD_READ','SUCCESS','ACADEMICS',$4,now())`,
    [s.institutionId,a.accountId,a.profileId,{campusId:s.campusId,yearId:s.yearId}]);
}

export async function counsellors(c:Client,s:Scope,profile?:string){
  return (await c.query(`SELECT DISTINCT st.id,st.full_name AS name FROM staff st
    JOIN staff_employment e ON e.staff_id=st.id AND e.employment_status='ACTIVE'
    JOIN product_designations d ON d.id=e.designation_id AND d.designation_code='COUNSELOR' AND d.is_active
    JOIN staff_contacts sc ON sc.staff_id=st.id
    JOIN auth_accounts a ON (sc.mobile_primary=a.mobile OR sc.mobile_lookup=contact_index(a.mobile))
      AND a.is_active AND NOT a.is_locked
    JOIN auth_profiles p ON p.account_id=a.id AND p.institution_id=$1 AND p.is_active AND p.profile_type='STAFF'
    JOIN rbac_permissions perm ON perm.permission_code='planning.view' AND perm.is_active
    WHERE st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted AND ($3::uuid IS NULL OR p.id=$3)
      AND NOT EXISTS(SELECT FROM auth_account_permission_overrides o WHERE o.account_id=a.id
        AND o.permission_id=perm.id AND upper(o.effect)='REVOKE' AND (o.institution_id IS NULL OR o.institution_id=$1)
        AND (o.valid_from IS NULL OR o.valid_from<=now()) AND (o.valid_until IS NULL OR o.valid_until>=now()))
      AND (EXISTS(SELECT FROM auth_profile_roles pr JOIN roles r ON r.id=pr.role_id AND r.is_active
        LEFT JOIN rbac_role_permissions rp ON rp.role_id=r.id AND rp.permission_id=perm.id AND rp.is_active
        LEFT JOIN rbac_institution_role_permissions ip ON ip.institution_id=$1 AND ip.role_id=r.id
          AND ip.permission_id=perm.id AND ip.is_active
        WHERE pr.profile_id=p.id AND pr.is_active AND coalesce(ip.is_allowed,rp.is_active,false))
        OR EXISTS(SELECT FROM auth_account_permission_overrides o WHERE o.account_id=a.id
          AND o.permission_id=perm.id AND upper(o.effect)='GRANT' AND (o.institution_id IS NULL OR o.institution_id=$1)
          AND (o.valid_from IS NULL OR o.valid_from<=now()) AND (o.valid_until IS NULL OR o.valid_until>=now())))
      AND (st.primary_campus_id=$2 OR EXISTS(SELECT FROM staff_campus_assignments m
        WHERE m.staff_id=st.id AND m.campus_id=$2 AND m.is_active))
      AND (p.campus_id=$2 OR p.campus_id IS NULL OR EXISTS(SELECT FROM auth_profile_campuses pc
        WHERE pc.profile_id=p.id AND pc.campus_id=$2 AND pc.is_active))
    ORDER BY name,st.id`,[s.institutionId,s.campusId,profile])).rows as {id:string;name:string}[];
}

const cases=`FROM planning_interventions p
  JOIN students st ON st.id=p.student AND st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
  WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.year_id=$3
    AND ($4::uuid[] IS NULL OR p.counsellor=ANY($4))
    AND EXISTS(SELECT FROM student_academic_details d WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.academic_year_id=$3
      AND d.student_id=p.student AND d.campus_course_section_id=p.section AND d.is_active AND d.is_current)`;

export async function board(c:Client,s:Scope,owners:string[]|null,today:string,filter:string,page:number,key:string){
  const result=await c.query(`WITH scoped AS (
    SELECT p.id,p.student,st.full_name AS name,p.section,p.subject,p.due,p.closed_at IS NOT NULL AS achieved,
      p.counsellor,p.next_followup,p.escalated_at IS NOT NULL AS escalated,
      (p.due<$5 OR coalesce(p.next_followup<$5,false)) AS overdue,
      EXISTS(SELECT FROM intervention_reviews r WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.plan=p.id) AS reviewed
    ${cases}
  ), outcomes AS (
    SELECT (pgp_sym_decrypt(i.details,$8)::jsonb->>'baseline')::int AS baseline,
      (pgp_sym_decrypt(i.details,$8)::jsonb->>'target')::int AS target,
      (pgp_sym_decrypt(last_check.details,$8)::jsonb->>'score')::int AS score
    FROM scoped b JOIN planning_interventions i ON i.institution_id=$1 AND i.campus_id=$2 AND i.id=b.id
    CROSS JOIN LATERAL (SELECT r.details FROM intervention_reviews r WHERE r.institution_id=$1
      AND r.campus_id=$2 AND r.plan=b.id ORDER BY revision DESC LIMIT 1) last_check
    WHERE b.reviewed
  ), filtered AS (
    SELECT * FROM scoped WHERE CASE $6 WHEN 'Achieved' THEN achieved WHEN 'Open' THEN NOT achieved
      WHEN 'Unassigned' THEN NOT achieved AND counsellor IS NULL WHEN 'Overdue' THEN NOT achieved AND overdue
      WHEN 'Escalated' THEN NOT achieved AND escalated WHEN 'Reviewed' THEN reviewed ELSE true END
  ), batch AS (
    SELECT * FROM filtered ORDER BY achieved,escalated DESC,overdue DESC,coalesce(next_followup,due),id LIMIT 18 OFFSET $7
  )
  SELECT count(*)::int AS total,count(*) FILTER(WHERE NOT achieved)::int AS open,
    count(*) FILTER(WHERE NOT achieved AND counsellor IS NULL)::int AS unassigned,
    count(*) FILTER(WHERE NOT achieved AND overdue)::int AS overdue,
    count(*) FILTER(WHERE NOT achieved AND escalated)::int AS escalated,
    count(*) FILTER(WHERE reviewed)::int AS reviewed,count(*) FILTER(WHERE achieved)::int AS achieved,
    (SELECT count(*)::int FROM outcomes WHERE score>baseline) AS improved,
    (SELECT count(*)::int FROM outcomes WHERE score>=target) AS reached,
    (SELECT count(*)::int FROM filtered) AS matches,
    coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'owner',owner.full_name,
      'due',b.due,'next',b.next_followup,'escalated',b.escalated,'overdue',b.overdue,'achieved',b.achieved,
      'section',k.course_name||' / '||cs.section_name,'subject',sub.subject_name,
      'details',pgp_sym_decrypt(i.details,$8)::jsonb,
      'latest',(SELECT (pgp_sym_decrypt(r.details,$8)::jsonb->>'score')::int FROM intervention_reviews r
        WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.plan=b.id ORDER BY revision DESC LIMIT 1))
      ORDER BY b.achieved,b.escalated DESC,b.overdue DESC,coalesce(b.next_followup,b.due),b.id)
      FROM batch b JOIN planning_interventions i ON i.institution_id=$1 AND i.id=b.id
      JOIN campus_course_sections cs ON cs.id=b.section AND cs.campus_id=$2
      JOIN institution_courses k ON k.institution_id=$1 AND k.id=cs.course_id
      JOIN institution_subjects sub ON sub.institution_id=$1 AND sub.id=b.subject
      LEFT JOIN staff owner ON owner.institution_id=$1 AND owner.id=b.counsellor),'[]') AS items
    FROM scoped`,[...keys(s),owners,today,filter,(page-1)*18,key]);
  return result.rows[0];
}

export async function find(c:Client,s:Scope,owners:string[]|null,id:string){
  return (await c.query(`SELECT p.id,p.section,p.subject,p.student,p.version,p.closed_at,p.counsellor,
    p.next_followup::text,p.escalated_at,st.full_name AS name ${cases} AND p.id=$5`,[...keys(s),owners,id])).rows[0];
}

export async function history(c:Client,s:Scope,id:string,key:string){
  return (await c.query(`SELECT e.operation,e.recorded_at AS at,e.due::text,owner.full_name AS owner,
    CASE WHEN e.actor IS NULL THEN 'Automatic escalation' ELSE a.display_name END AS actor,pgp_sym_decrypt(e.note,$5) AS note
    FROM planning_support_events e LEFT JOIN staff owner ON owner.institution_id=$1 AND owner.id=e.owner
    LEFT JOIN auth_profiles a ON a.id=e.actor AND a.institution_id=$1
    WHERE e.institution_id=$1 AND e.campus_id=$2 AND e.year_id=$3 AND e.plan=$4 ORDER BY e.revision DESC`,
    [...keys(s),id,key])).rows;
}

export async function update(c:Client,s:Scope,a:Actor,key:string,p:{id:string;version:number;operation:string;note:string;owner?:string;due?:string}){
  return (await c.query(`WITH changed AS (
    UPDATE planning_interventions SET version=version+1,
      counsellor=CASE WHEN $6='assign' THEN $7::uuid ELSE counsellor END,
      next_followup=CASE WHEN $6 IN ('assign','schedule','followup') THEN $8::date ELSE next_followup END,
      escalated_at=CASE WHEN $6='escalate' THEN now() WHEN $6='clear' THEN NULL ELSE escalated_at END
    WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND id=$4 AND version=$5 AND closed_at IS NULL RETURNING *
  ) INSERT INTO planning_support_events(institution_id,campus_id,year_id,section,subject,student,plan,revision,actor,operation,owner,due,note)
    SELECT $1,$2,$3,section,subject,student,id,version,$9,$6,counsellor,next_followup,pgp_sym_encrypt($10,$11) FROM changed`,
    [...keys(s),p.id,p.version,p.operation,p.owner,p.due,a.profileId,p.note,key])).rowCount;
}

export async function workload(c:Client,s:Scope,today:string){
  const staff=await counsellors(c,s);
  const counts=(await c.query(`SELECT p.counsellor,count(*)::int AS total,
    count(*) FILTER(WHERE p.next_followup<$5 OR p.due<$5)::int AS overdue
    ${cases} AND p.closed_at IS NULL GROUP BY p.counsellor`,[...keys(s),null,today])).rows;
  return staff.map(person=>{
    const load=counts.find((r:{counsellor:string})=>r.counsellor===person.id);
    return {...person,total:Number(load?.total??0),overdue:Number(load?.overdue??0)};
  });
}
export async function unassigned(c:Client,s:Scope){
  return (await c.query(`SELECT p.id,p.version,st.full_name AS name,p.section,p.subject
    ${cases} AND p.closed_at IS NULL AND p.counsellor IS NULL
    ORDER BY p.escalated_at NULLS LAST,p.due,p.id LIMIT 50`,[...keys(s),null])).rows as
    {id:string;version:number;name:string;section:string;subject:string}[];
}
