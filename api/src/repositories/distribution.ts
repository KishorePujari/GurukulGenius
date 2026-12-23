import type {Scope} from './timetable.js';
import type {Client} from './people-import.js';
import {SetupConflict} from './onboarding.js';
import type {Kit} from '../services/distribution.js';
const keys=(s:Scope)=>[s.institutionId,s.campusId,s.yearId];
const where='institution_id=$1 AND campus_id=$2 AND year_id=$3';
export async function create(c:Client,s:Scope,profile:string,k:Kit,plan:string|null){
  const codes=k.items.flatMap(x=>x.skus);
  const found=await c.query('SELECT sku FROM store_products WHERE institution_id=$1 AND campus_id=$2 AND sku=ANY($3::text[])',
    [s.institutionId,s.campusId,codes]);
  if(found.rowCount!==codes.length)throw new SetupConflict('Use existing campus SKUs once each.');
  return (await c.query(`INSERT INTO store_kits(institution_id,campus_id,year_id,section_id,name,items,created_by,plan_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,[...keys(s),k.section,k.name,JSON.stringify(k.items),profile,plan])).rows[0].id;
}
export async function kits(c:Client,s:Scope,id?:string){
  return (await c.query(`SELECT k.id,k.name,k.items,k.section_id AS section,k.plan_id AS plan,p.total,p.due::text,
    (SELECT vendor_id FROM store_vendor_grants WHERE `+where+` AND kit_id=k.id) AS vendor,
    (SELECT count(*) FROM store_allocations WHERE `+where+` AND kit_id=k.id) AS assigned
    FROM store_kits k LEFT JOIN fee_plans p ON p.institution_id=$1 AND p.campus_id=$2 AND p.year_id=$3 AND p.id=k.plan_id
    WHERE k.institution_id=$1 AND k.campus_id=$2 AND k.year_id=$3 AND ($4::uuid IS NULL OR k.id=$4)
    ORDER BY k.created_at DESC`,[...keys(s),id])).rows;
}
export async function roster(c:Client,s:Scope,section:string,kit:string,student?:string,q=''){
  return (await c.query(`SELECT DISTINCT st.id,st.full_name AS name,st.admission_number AS admission
    FROM student_academic_details d JOIN students st ON st.id=d.student_id AND st.institution_id=$1
    AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
    WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.academic_year_id=$3 AND d.is_current AND d.is_active
    AND d.campus_course_section_id=$4 AND ($6::uuid IS NULL OR st.id=$6)
    AND strpos(lower(st.full_name||' '||coalesce(st.admission_number,'')),lower($7))>0
    AND NOT EXISTS(SELECT FROM store_allocations WHERE `+where+` AND kit_id=$5 AND student_id=st.id)
    ORDER BY st.full_name,st.id`,[...keys(s),section,kit,student,q])).rows as {id:string;name:string;admission:string}[];
}
export async function allocate(c:Client,s:Scope,profile:string,kit:string,students:string[],plan:string|null){
  const args=[...keys(s),kit,students,profile,plan];
  const r=await c.query(`WITH invoices AS (
    INSERT INTO fee_invoices(institution_id,campus_id,year_id,plan_id,student_id,created_by)
    SELECT $1,$2,$3,$7,x,$6 FROM unnest($5::uuid[]) x WHERE $7::uuid IS NOT NULL RETURNING id,student_id
  ) INSERT INTO store_allocations(institution_id,campus_id,year_id,kit_id,student_id,created_by,invoice_id)
    SELECT $1,$2,$3,$4,x,$6,i.id FROM unnest($5::uuid[]) x LEFT JOIN invoices i ON i.student_id=x`,args);
  if(r.rowCount!==students.length)throw new SetupConflict('Roster changed. Preview again.');
}
export async function allocations(c:Client,s:Scope,p:{student?:string;id?:string;kit?:string;q?:string;page?:number;allowed?:string[]}){
  return (await c.query(`SELECT a.id,a.student_id AS student,st.full_name AS name,st.admission_number AS admission,
    k.name AS kit,k.items,k.section_id AS section,a.invoice_id IS NOT NULL AS charged,
    coalesce((SELECT jsonb_agg(jsonb_build_object('sku',t.sku,'quantity',-t.delta-t.quarantine_delta,'date',h.created_at,
      'operation',m.operation) ORDER BY h.created_at,h.ref,t.sku)
      FROM store_handovers h JOIN store_inventory_transactions t ON t.institution_id=$1 AND t.campus_id=$2 AND t.ref=h.ref
      JOIN store_movements m ON m.institution_id=$1 AND m.campus_id=$2 AND m.ref=h.ref
      WHERE h.institution_id=$1 AND h.campus_id=$2 AND h.year_id=$3 AND h.allocation_id=a.id),'[]') AS history
    FROM store_allocations a JOIN store_kits k ON k.institution_id=$1 AND k.campus_id=$2 AND k.year_id=$3 AND k.id=a.kit_id
    JOIN students st ON st.institution_id=$1 AND st.campus_id=$2 AND st.id=a.student_id AND st.is_active AND NOT st.soft_deleted
    WHERE a.institution_id=$1 AND a.campus_id=$2 AND a.year_id=$3 AND ($4::uuid IS NULL OR a.student_id=$4)
    AND ($5::uuid IS NULL OR a.id=$5) AND ($6::uuid IS NULL OR k.id=$6)
    AND (strpos(lower(st.full_name),lower($7))>0 OR lower(st.admission_number)=lower($7)
      OR ($9::uuid[] IS NULL AND strpos(lower(st.admission_number),lower($7))>0))
    AND ($9::uuid[] IS NULL OR k.id=ANY($9))
    ORDER BY st.full_name,a.id LIMIT 26 OFFSET $8`,[...keys(s),p.student,p.id,p.kit,p.q||'',(p.page||0)*25,p.allowed])).rows;
}
export async function log(c:Client,s:Scope,profile:string,id:string,ref:string){
  await c.query(`INSERT INTO store_handovers(institution_id,campus_id,year_id,allocation_id,ref,created_by)
    VALUES($1,$2,$3,$4,$5,$6)`,[...keys(s),id,ref,profile]);
}
export async function available(c:Client,s:Scope,skus:string[]){
  return (await c.query(`SELECT sku,name,unit,stock FROM store_products WHERE institution_id=$1 AND campus_id=$2
    AND sku=ANY($3::text[])`,[s.institutionId,s.campusId,skus])).rows;
}
export async function notify(c:Client,s:Scope,ids:string[],message:string){
  await c.query(`INSERT INTO notifications(institution_id,campus_id,profile_id,account_id,notification_code,title,
    message_body,deep_link,payload_json,channels_json,status,priority)
    SELECT DISTINCT $1::uuid,$2::uuid,p.id,a.id,'STORE_UPDATE','School Store',$4::text,'school_store.html',
      '{"notificationCode":"STORE_UPDATE","deep_link":"school_store.html"}'::jsonb,'["PUSH","IN_APP"]'::jsonb,'PENDING','NORMAL'
    FROM students st JOIN student_parents sp ON sp.student_id=st.id
    JOIN auth_accounts a ON (a.mobile=sp.mobile_number OR sp.mobile_lookup=contact_index(a.mobile)) AND a.is_active AND NOT a.is_locked
    JOIN auth_profiles p ON p.account_id=a.id AND p.institution_id=$1 AND p.profile_type='PARENT' AND p.is_active
      AND (p.campus_id=$2 OR p.campus_id IS NULL)
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.id=ANY($3::uuid[])
    AND EXISTS(SELECT FROM notification_catalog WHERE notification_code='STORE_UPDATE' AND is_active AND default_enabled)
    AND NOT EXISTS(SELECT FROM institution_notification_policies WHERE institution_id=$1 AND notification_code='STORE_UPDATE'
      AND role_code IN ('*','PARENT') AND is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM notification_role_policy_defaults WHERE notification_code='STORE_UPDATE'
      AND role_code IN ('*','PARENT') AND is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM user_notification_preferences WHERE account_id=a.id AND profile_id=p.id
      AND notification_code='STORE_UPDATE' AND NOT is_enabled AND NOT notification_required('STORE_UPDATE','PARENT',$1))`,[s.institutionId,s.campusId,ids,message]);
}
