import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
const keys=(s:Scope)=>[s.institutionId,s.campusId,s.yearId];

export async function bulk(c:Client,s:Scope,plan:string,sections:string[],profile?:string){
  const candidates=`WITH enrolled AS (
    SELECT DISTINCT d.student_id FROM student_academic_details d JOIN students st
      ON st.id=d.student_id AND st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
    WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.academic_year_id=$3 AND d.is_active AND d.is_current
      AND (cardinality($5::uuid[])=0 OR d.campus_course_section_id=ANY($5))
  ), candidates AS (
    SELECT e.student_id,p.id AS plan_id,p.total,i.id AS existing,
      CASE WHEN p.remind_days IS NOT NULL OR p.late_rule IS NOT NULL THEN p.due-coalesce(p.remind_days,0) END AS next_check
    FROM enrolled e JOIN fee_plans p ON true
    LEFT JOIN fee_invoices i ON i.institution_id=$1 AND i.campus_id=$2 AND i.year_id=$3
      AND i.plan_id=p.id AND i.student_id=e.student_id
    WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.year_id=$3 AND NOT p.special AND p.transfer_id IS NULL
      AND NOT EXISTS(SELECT FROM store_kits WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND plan_id=p.id)
      AND (p.parent_id=$4 OR (p.id=$4 AND p.parent_id IS NULL AND p.schedule='Once'))
  )`;
  const args=[...keys(s),plan,sections];
  if(profile) return (await c.query(candidates+`
    INSERT INTO fee_invoices(institution_id,campus_id,year_id,created_by,plan_id,student_id,next_fee_check)
    SELECT $1,$2,$3,$6,plan_id,student_id,next_check FROM candidates WHERE existing IS NULL
    ON CONFLICT(institution_id,campus_id,year_id,student_id,plan_id) DO NOTHING`,[...args,profile])).rowCount;
  return (await c.query(candidates+`
    SELECT count(DISTINCT student_id)::int AS students,count(existing)::int AS skipped,
      count(*) FILTER(WHERE existing IS NULL)::int AS invoices,
      coalesce(sum(total) FILTER(WHERE existing IS NULL),0)::text AS total,
      encode(digest(string_agg(student_id::text||plan_id::text||total::text,',' ORDER BY student_id,plan_id)
        FILTER(WHERE existing IS NULL),'sha256'),'hex') AS version FROM candidates`,args)).rows[0];
}

export type FamilyRow={id:string;student:string;name:string;plan:string;due:string;balance:string;
  components:{name:string}[];checkout:string|null;groupId:string|null;owner:string|null;amount:string|null;mode:string|null};
export async function family(c:Client,s:Scope,wards:string[],ids?:string[]):Promise<FamilyRow[]>{
  return (await c.query(`SELECT i.id,i.student_id AS student,st.full_name AS name,p.name AS plan,p.due::text,b.balance,p.components,
    t.status AS checkout,coalesce(t.family_id,CASE WHEN t.checkout_total IS NOT NULL THEN t.id END) AS "groupId",
    t.created_by AS owner,t.amount,t.mode
    FROM fee_invoices i JOIN fee_plans p ON p.id=i.plan_id AND p.institution_id=$1 AND p.campus_id=$2 AND NOT p.special
    JOIN students st ON st.id=i.student_id AND st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
    JOIN fee_balances b ON b.invoice_id=i.id AND b.institution_id=$1 AND b.campus_id=$2
    LEFT JOIN fee_payment_intents t ON t.institution_id=$1 AND t.campus_id=$2 AND t.invoice_id=i.id AND t.status IN ('Pending','Review')
    WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.year_id=$3 AND i.student_id=ANY($4::uuid[])
      AND b.balance>=100 AND NOT b.refunding AND ($5::uuid[] IS NULL OR i.id=ANY($5))
    ORDER BY p.due,st.full_name,i.id`,[...keys(s),wards,ids])).rows;
}
