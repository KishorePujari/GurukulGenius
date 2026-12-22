import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import type {Report} from '../services/fee-reports.js';

export async function summary(c:Client,s:Scope,student:string) {
  return (await c.query(`SELECT coalesce(sum(p.total+b.late-b.discount),0) AS total,
    coalesce(sum(b.paid),0) AS paid,coalesce(sum(b.balance),0) AS outstanding,
    coalesce(sum(b.balance) FILTER(WHERE p.due<(now() AT TIME ZONE 'Asia/Kolkata')::date),0) AS overdue,
    min(p.due) FILTER(WHERE b.balance>0 AND p.due>=(now() AT TIME ZONE 'Asia/Kolkata')::date)::text AS upcoming,
    (array_agg(b.balance ORDER BY p.due,i.id) FILTER(WHERE b.balance>0 AND p.due>=(now() AT TIME ZONE 'Asia/Kolkata')::date))[1] AS upcoming_amount
    FROM fee_invoices i JOIN fee_plans p ON p.id=i.plan_id AND p.institution_id=$1 AND p.campus_id=$2
    JOIN fee_balances b ON b.invoice_id=i.id AND b.institution_id=$1 AND b.campus_id=$2
    WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.year_id=$3 AND i.student_id=$4 AND NOT b.cancelled AND (NOT p.special OR b.paid>0)`,
    [s.institutionId,s.campusId,s.yearId,student])).rows[0];
}

export async function rows(c:Client,s:Scope,f:Report,limit:number) {
  const reports={
    Outstanding:`SELECT base.*,due AS day,late AS "Late fee",balance AS "Outstanding",
      CASE WHEN due<(now() AT TIME ZONE 'Asia/Kolkata')::date THEN 'Overdue' ELSE 'Due' END AS "Status"
      FROM base JOIN fee_balances b ON b.invoice_id=base.id AND b.institution_id=$1 AND b.campus_id=$2 WHERE balance>0`,
    Concessions:`SELECT base.*, (d.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day,d.amount AS "Amount",
      coalesce(d.decision,'Pending') AS "Decision" FROM base JOIN fee_concessions d
      ON d.invoice_id=base.id AND d.institution_id=$1 AND d.campus_id=$2`,
    Reconciliation:`SELECT base.*,(r.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day,r.method AS "Method",
      r.reference AS "Reference",r.amount AS "Amount",coalesce((SELECT kind FROM fee_receipt_events
      WHERE institution_id=$1 AND campus_id=$2 AND receipt_id=r.id AND kind<>'Refund'
      ORDER BY created_at DESC LIMIT 1),'Unchecked') AS "Status"
      FROM base JOIN fee_receipt_allocations r ON r.invoice_id=base.id AND r.institution_id=$1 AND r.campus_id=$2 AND r.method<>'Credit'`,
    Collections:`SELECT base.*,(r.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day,
      r.method AS "Method",r.reference AS "Reference",r.amount AS "Net" FROM base JOIN fee_receipt_allocations r
      ON r.invoice_id=base.id AND r.institution_id=$1 AND r.campus_id=$2 AND r.method<>'Credit'
      UNION ALL SELECT a.id,NULL::date,''::text,st.full_name,st.admission_number,'Advance',
        (a.created_at AT TIME ZONE 'Asia/Kolkata')::date,a.method,a.reference,a.amount
      FROM fee_credits a JOIN students st ON st.institution_id=$1 AND st.id=a.student_id
      WHERE a.institution_id=$1 AND a.campus_id=$2 AND a.year_id=$3 AND a.kind='Advance'
        AND strpos(lower(st.full_name||' '||coalesce(st.admission_number,'')),lower($4))>0 AND $5=''
      UNION ALL SELECT base.*,(e.created_at AT TIME ZONE 'Asia/Kolkata')::date,'Refund',e.reference,-e.amount
      FROM base JOIN fee_receipt_events e ON e.invoice_id=base.id AND e.institution_id=$1 AND e.campus_id=$2 AND e.kind='Refund'`
  };
  return (await c.query(`WITH base AS (
    SELECT i.id,p.due,k.name AS "Class",st.full_name AS "Student",st.admission_number AS "Admission",p.name AS "Plan"
    FROM fee_invoices i JOIN fee_plans p ON p.id=i.plan_id AND p.institution_id=$1 AND p.campus_id=$2
    JOIN students st ON st.id=i.student_id AND st.institution_id=$1
    LEFT JOIN LATERAL (SELECT co.course_name||' / '||cs.section_name AS name
      FROM student_academic_details d JOIN institution_courses co ON co.id=d.course_id AND co.institution_id=$1
      JOIN campus_course_sections cs ON cs.id=d.campus_course_section_id AND cs.campus_id=$2
      WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.academic_year_id=$3 AND d.student_id=i.student_id
      ORDER BY d.is_current DESC,d.id LIMIT 1) k ON true
    WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.year_id=$3
      AND (NOT p.special OR $9::boolean)
      AND strpos(lower(st.full_name||' '||coalesce(st.admission_number,'')),lower($4))>0
      AND strpos(lower(coalesce(k.name,'')),lower($5))>0
  ), report AS (${reports[f.kind]})
  SELECT day::text AS "Date",report.* FROM report WHERE ($6::date IS NULL OR day>=$6)
    AND ($7::date IS NULL OR day<=$7) ORDER BY day DESC,id LIMIT $8`,
    [s.institutionId,s.campusId,s.yearId,f.student,f.className,f.from,f.to,limit,f.kind!=='Outstanding'])).rows;
}
