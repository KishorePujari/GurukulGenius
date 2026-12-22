import type {Client} from './people-import.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

export type Period={id:string;start:string;end:string;name:string};
export type Target={campusId:string;metric:'admissions'|'passRate'|'overdue'|'net';goal:number|null};

export async function targets(c:Client,s:Slice,ids:string[]){
  return (await c.query(`SELECT campus_id AS "campusId",metric,goal::float8 AS goal
    FROM executive_targets WHERE institution_id=$1 AND year_id=$2 AND campus_id=ANY($3::uuid[])`,
    [s.institution,s.year.id,ids])).rows as Target[];
}
export async function changeTarget(c:Client,a:TenantAccessProfile,s:Slice,t:Target){
  const keys=[s.institution,s.year.id,t.campusId,t.metric];
  if(t.goal===null){
    await c.query('DELETE FROM executive_targets WHERE institution_id=$1 AND year_id=$2 AND campus_id=$3 AND metric=$4',keys);
  }else{
    await c.query(`INSERT INTO executive_targets(institution_id,year_id,campus_id,metric,goal)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT(institution_id,year_id,campus_id,metric)
      DO UPDATE SET goal=excluded.goal,updated_at=now()`,[...keys,t.goal]);
  }
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'EXECUTIVE_TARGET','SUCCESS','DASHBOARD',$4,now())`,
    [s.institution,a.accountId,a.profileId,JSON.stringify({...t,year:s.year.id})]);
}
export type Slice={institution:string;year:Period;students:string[];exams:string[];fees:string[];books:string[];shared:boolean};

export async function flags(c:Client,institution:string,campuses:string[]){
  return (await c.query(`SELECT cp.id,cap.feature_code AS code,cap.allow_institution_override AS overrides,
    p.is_enabled AS product,i.is_enabled AS school,f.is_enabled AS campus,
    (SELECT count(*)::int FROM campuses WHERE institution_id=$1 AND is_active) AS active
    FROM campuses cp CROSS JOIN product_capabilities cap
    LEFT JOIN feature_flags p ON p.feature_code=cap.feature_code AND p.scope_type='PRODUCT' AND p.scope_ref_id IS NULL
    LEFT JOIN feature_flags i ON i.feature_code=cap.feature_code AND i.scope_type='INSTITUTION' AND i.scope_ref_id=$1
    LEFT JOIN feature_flags f ON f.feature_code=cap.feature_code AND f.scope_type='CAMPUS' AND f.scope_ref_id=cp.id
    WHERE cp.institution_id=$1 AND cp.is_active AND cp.id=ANY($2::uuid[]) AND cap.is_active
      AND cap.feature_code IN ('EXECUTIVE_DASHBOARD','EXECUTIVE_INTELLIGENCE','STRATEGIC_PLANNING','STUDENT_MANAGEMENT','EXAMS_MANAGEMENT','FEES_MANAGEMENT')`,
    [institution,campuses])).rows as {id:string;code:string;overrides:boolean;product:boolean|null;school:boolean|null;campus:boolean|null;active:number}[];
}
export async function enrollmentHistory(c:Client,institution:string,ids:string[],years:string[]){
  return (await c.query(`SELECT d.campus_id AS id,d.academic_year_id AS year,count(DISTINCT d.student_id)::int AS students
    FROM student_academic_details d JOIN students st ON st.id=d.student_id AND st.institution_id=$1 AND NOT st.soft_deleted
    WHERE d.institution_id=$1 AND d.campus_id=ANY($2::uuid[]) AND d.academic_year_id=ANY($3::uuid[]) AND d.is_active
    GROUP BY d.campus_id,d.academic_year_id`,[institution,ids,years])).rows as {id:string;year:string;students:number}[];
}
export async function auditPlan(c:Client,a:TenantAccessProfile,institution:string,yearId:string,campusId:string,horizon:number){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'EXECUTIVE_SIMULATION','SUCCESS','DASHBOARD',$4,now())`,
    [institution,a.accountId,a.profileId,JSON.stringify({yearId,campusId,horizon})]);
}
export async function metrics(c:Client,s:Slice){
  const {institution,year}=s;
  const students=s.students.length?(await c.query(`WITH cohort AS (
      SELECT d.campus_id,d.student_id,min(d.admission_date) AS admitted
      FROM student_academic_details d JOIN students st ON st.institution_id=$1 AND st.id=d.student_id AND NOT st.soft_deleted
      WHERE d.institution_id=$1 AND d.academic_year_id=$2 AND d.campus_id=ANY($3::uuid[]) AND d.is_active
      GROUP BY d.campus_id,d.student_id)
    SELECT campus_id AS id,CASE WHEN admitted BETWEEN $4 AND $5 THEN to_char(admitted,'YYYY-MM') END AS month,
      count(*)::int AS count FROM cohort GROUP BY 1,2 ORDER BY 2`,
    [institution,year.id,s.students,year.start,year.end])).rows as {id:string;month:string|null;count:number}[]:[];
  const exams=s.exams.length?(await c.query(`SELECT e.campus_id AS id,count(*)::int AS assessed,
    count(*) FILTER(WHERE result->>'status'='Pass')::int AS passed,
    sum((result->>'percentage')::numeric)::float8 AS marks
    FROM exam_cycles e CROSS JOIN LATERAL jsonb_each(e.data->'results') r(student,result)
    WHERE e.institution_id=$1 AND e.academic_year_id=$2 AND e.campus_id=ANY($3::uuid[]) AND e.state='Published'
      AND result->>'status' IN ('Pass','Fail') AND result->>'percentage' IS NOT NULL GROUP BY 1`,
    [institution,year.id,s.exams])).rows as {id:string;assessed:number;passed:number;marks:number}[]:[];
  const fees=s.fees.length?(await c.query(`SELECT i.campus_id AS id,count(*)::int AS invoices,
    sum(b.paid)::text AS paid,sum(b.balance)::text AS balance,
    coalesce(sum(b.balance) FILTER(WHERE p.due<timezone('Asia/Kolkata',now())::date AND b.balance>0),0)::text AS overdue
    FROM fee_invoices i JOIN fee_plans p ON p.id=i.plan_id AND p.institution_id=$1 AND p.campus_id=i.campus_id AND p.year_id=$2
    JOIN fee_balances b ON b.institution_id=$1 AND b.campus_id=i.campus_id AND b.invoice_id=i.id
    WHERE i.institution_id=$1 AND i.year_id=$2 AND i.campus_id=ANY($3::uuid[]) AND NOT b.cancelled GROUP BY 1`,
    [institution,year.id,s.fees])).rows as {id:string;invoices:number;paid:string;balance:string;overdue:string}[]:[];
  const books=s.books.length?(await c.query(`SELECT campus_id AS id,to_char(day,'YYYY-MM') AS month,
    sum(income)::text AS income,sum(expense)::text AS expense FROM operating_journal
    WHERE institution_id=$1 AND day BETWEEN $2 AND $3 AND (campus_id=ANY($4::uuid[]) OR ($5 AND campus_id IS NULL))
    GROUP BY 1,2 ORDER BY 2`,[institution,year.start,year.end,s.books,s.shared])).rows as
    {id:string|null;month:string;income:string;expense:string}[]:[];
  return {students,exams,fees,books};
}
export async function audit(c:Client,a:TenantAccessProfile,s:Slice){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'EXECUTIVE_SUMMARY','SUCCESS','DASHBOARD',$4,now())`,
    [s.institution,a.accountId,a.profileId,JSON.stringify({...s,year:s.year.id})]);
}
