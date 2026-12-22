import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';

const keys=(s:Scope,id:string)=>[s.institutionId,s.campusId,id];
export async function link(c:Client,s:Scope,id:string,bill:string,student?:string){
  await c.query(`INSERT INTO giving_spending(institution_id,campus_id,campaign,bill_id,student)
    VALUES($1,$2,$3,$4,$5)`,[...keys(s,id),bill,student]);
}
export async function students(c:Client,s:Scope,q:string,page:number,id?:string){
  return (await c.query(`SELECT id,full_name AS name,admission_number AS admission FROM students
    WHERE institution_id=$1 AND campus_id=$2 AND is_active AND NOT soft_deleted AND ($5::uuid IS NULL OR id=$5)
    AND strpos(lower(full_name||' '||coalesce(admission_number,'')),lower($3))>0
    ORDER BY full_name,id LIMIT 21 OFFSET $4`,[s.institutionId,s.campusId,q,(page-1)*20,id])).rows;
}
const bills=` FROM giving_spending x JOIN expense_bills b ON b.institution_id=$1 AND b.campus_id=$2 AND b.id=x.bill_id
 LEFT JOIN LATERAL (SELECT sum(t.amount) AS paid FROM expense_transfers t
   WHERE t.institution_id=$1 AND t.campus_id=$2 AND t.bill_id=b.id) t ON true `;
const where=' WHERE x.institution_id=$1 AND x.campus_id=$2 AND x.campaign=$3';
export async function register(c:Client,s:Scope,id:string,account:string){
  return (await c.query(`SELECT b.id,b.day::text,b.category,b.vendor,b.purpose,b.bill,b.amount,b.state,b.reason,
    b.maker=$4 AS mine,coalesce(t.paid,0) AS paid,st.full_name AS student `+bills+
    ' LEFT JOIN students st ON st.id=x.student AND st.institution_id=$1 AND st.campus_id=$2 '+where+
    ' ORDER BY b.created_at DESC,b.id',[...keys(s,id),account])).rows;
}
export async function linked(c:Client,s:Scope,id:string,bill:string){
  return (await c.query(`SELECT student FROM giving_spending WHERE institution_id=$1 AND campus_id=$2
    AND campaign=$3 AND bill_id=$4`,[...keys(s,id),bill])).rows[0];
}
export async function totals(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT CASE WHEN x.student IS NULL THEN b.category ELSE 'Scholarships' END AS category,
    sum(b.amount)::text AS committed,coalesce(sum(t.paid),0)::text AS paid`+bills+
    where+` AND b.state<>'Rejected' GROUP BY 1 ORDER BY 1`,keys(s,id))).rows as
    {category:string;committed:string;paid:string}[];
}
export async function feeAwards(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT coalesce(d.decision,'Pending') AS status,sum(d.amount)::text AS amount
    FROM giving_awards g JOIN fee_concessions d ON d.id=g.concession AND d.institution_id=$1 AND d.campus_id=$2
    JOIN fee_balances b ON b.invoice_id=d.invoice_id AND b.institution_id=$1 AND b.campus_id=$2
    WHERE g.institution_id=$1 AND g.campus_id=$2 AND g.campaign=$3 AND NOT b.cancelled GROUP BY 1`,keys(s,id))).rows;
}
export async function issue(c:Client,s:Scope,id:string,profile:string,report:object){
  return (await c.query(`INSERT INTO giving_certificates(institution_id,campus_id,campaign,issued_by,snapshot)
    SELECT $1,$2,$3,$4,$5::jsonb||jsonb_build_object('school',i.name,'campus',cp.name)
    FROM institutions i JOIN campuses cp ON cp.institution_id=i.id AND cp.id=$2 WHERE i.id=$1 RETURNING id`,
    [...keys(s,id),profile,report])).rows[0].id;
}
export async function certificates(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT id,'UC-'||number AS number,issued_at AS issued FROM giving_certificates
    WHERE institution_id=$1 AND campus_id=$2 AND campaign=$3 ORDER BY number DESC`,keys(s,id))).rows;
}
export async function certificate(c:Client,s:Scope,id:string,cert:string){
  return (await c.query(`SELECT snapshot,'UC-'||number AS number,issued_at AS issued FROM giving_certificates
    WHERE institution_id=$1 AND campus_id=$2 AND campaign=$3 AND id=$4`,[...keys(s,id),cert])).rows[0];
}
