import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';
import type {Policy,Member} from '../services/library.js';
import {SetupConflict} from './onboarding.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
const where='institution_id=$1 AND campus_id=$2';
const today="(now() AT TIME ZONE 'Asia/Kolkata')::date";
export async function policy(c:Client,s:Scope):Promise<Policy> {
  return (await c.query('SELECT rules FROM library_policy WHERE '+where,keys(s))).rows[0]?.rules??
    {days:14,limit:3,renewals:1,grace:0,rate:0};
}
export async function setPolicy(c:Client,s:Scope,p:Policy) {
  await c.query(`INSERT INTO library_policy(institution_id,campus_id,rules) VALUES($1,$2,$3)
    ON CONFLICT(institution_id,campus_id) DO UPDATE SET rules=excluded.rules`,[...keys(s),p]);
}
export async function members(c:Client,s:Scope,q:string,member?:Member,ownAccount?:string,studentsOnly=false) {
  return (await c.query(`SELECT * FROM (
    SELECT st.id,st.full_name AS name,st.admission_number AS code,'Student' AS kind
    FROM students st WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
      AND $6::uuid IS NULL
    UNION ALL
    SELECT st.id,st.full_name,st.employee_code,'Staff' FROM staff st
    WHERE st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted AND NOT $7::boolean
      AND (st.primary_campus_id=$2 OR EXISTS(SELECT FROM staff_campus_assignments m WHERE m.staff_id=st.id AND m.campus_id=$2 AND m.is_active))
      AND ($6::uuid IS NULL OR EXISTS(SELECT FROM staff_contacts sc JOIN auth_accounts a ON a.id=$6
        AND (a.mobile=sc.mobile_primary OR sc.mobile_lookup=contact_index(a.mobile)) WHERE sc.staff_id=st.id))
    ) people WHERE ($4::uuid IS NULL OR (id=$4 AND kind=$5))
      AND strpos(lower(name||' '||coalesce(code,'')),lower($3))>0 ORDER BY name,id LIMIT 25`,
    [...keys(s),q,member?.borrower,member?.kind,ownAccount,studentsOnly])).rows;
}
export async function inventory(c:Client,s:Scope,copies:boolean,q:string,page:number) {
  const args=[...keys(s),q,(page-1)*25];
  if (copies) return (await c.query(`SELECT b.id,b.barcode,b.shelf,t.title,t.id AS book,
    CASE WHEN l.id IS NOT NULL THEN 'Issued' ELSE b.status END AS status
    FROM library_copies b JOIN library_titles t ON t.id=b.title_id AND t.institution_id=$1 AND t.campus_id=$2
    LEFT JOIN library_loans l ON l.copy_id=b.id AND l.institution_id=$1 AND l.campus_id=$2 AND l.state='Issued'
    WHERE b.institution_id=$1 AND b.campus_id=$2 AND strpos(lower(t.title||' '||b.barcode),lower($3))>0
    ORDER BY b.barcode LIMIT 26 OFFSET $4`,args)).rows;
  return (await c.query(`SELECT t.id,t.title,t.author,t.isbn,b.total,b.available,h.waiting
    FROM library_titles t CROSS JOIN LATERAL (
      SELECT count(*)::int AS total,count(*) FILTER(WHERE x.status='Active' AND l.id IS NULL)::int AS available
      FROM library_copies x LEFT JOIN library_loans l ON l.copy_id=x.id AND l.institution_id=$1 AND l.campus_id=$2 AND l.state='Issued'
      WHERE x.institution_id=$1 AND x.campus_id=$2 AND x.title_id=t.id) b
    CROSS JOIN LATERAL (SELECT count(*)::int AS waiting FROM library_loans
      WHERE ${where} AND title_id=t.id AND state='Waiting') h
    WHERE t.institution_id=$1 AND t.campus_id=$2 AND strpos(lower(t.title||' '||t.author||' '||coalesce(t.isbn,'')),lower($3))>0
    ORDER BY lower(t.title),t.id LIMIT 26 OFFSET $4`,args)).rows;
}
export async function loans(c:Client,s:Scope,tab:string,q:string,page:number,member?:Member) {
  return (await c.query(`SELECT l.id,l.state,l.borrower,l.kind,l.title_id AS book,t.title,b.barcode,
    coalesce(st.full_name,f.full_name) AS name,coalesce(st.admission_number,f.employee_code) AS code,
    l.due::text,l.issued::text,l.returned::text,l.fine,l.settlement,l.renewals,l.due<${today} AND l.state='Issued' AS overdue,
    CASE WHEN l.state='Waiting' THEN (SELECT count(*) FROM library_loans w WHERE w.institution_id=$1 AND w.campus_id=$2
      AND w.title_id=l.title_id AND w.state='Waiting' AND (w.created_at,w.id)<=(l.created_at,l.id)) END AS position,
    CASE WHEN l.state='Issued' THEN greatest(0,${today}-l.due-(l.rules->>'grace')::int)::bigint*(l.rules->>'rate')::int END AS estimate,
    l.state='Issued' AND l.due>=${today} AND l.renewals<(l.rules->>'renewals')::int
      AND NOT EXISTS(SELECT FROM library_loans w WHERE w.institution_id=$1 AND w.campus_id=$2
        AND w.title_id=l.title_id AND w.state='Waiting') AS "canRenew"
    FROM library_loans l JOIN library_titles t ON t.id=l.title_id AND t.institution_id=$1 AND t.campus_id=$2
    LEFT JOIN library_copies b ON b.id=l.copy_id AND b.institution_id=$1 AND b.campus_id=$2
    LEFT JOIN students st ON st.id=l.borrower AND st.institution_id=$1 AND st.campus_id=$2 AND l.kind='Student'
    LEFT JOIN staff f ON f.id=l.borrower AND f.institution_id=$1 AND l.kind='Staff'
    WHERE l.institution_id=$1 AND l.campus_id=$2 AND ($3::uuid IS NULL OR (l.borrower=$3 AND l.kind=$4))
    AND CASE $5 WHEN 'Overdue' THEN l.state='Issued' AND l.due<${today}
      WHEN 'Fines' THEN l.fine>0 ELSE l.state=$5 END
    AND strpos(lower(concat_ws(' ',t.title,b.barcode,st.full_name,st.admission_number,f.full_name,f.employee_code)),lower($6))>0
    ORDER BY CASE WHEN l.state='Waiting' THEN l.created_at END,l.due,l.id LIMIT 26 OFFSET $7`,
    [...keys(s),member?.borrower,member?.kind,tab,q,(page-1)*25])).rows;
}
export async function title(c:Client,s:Scope,p:{id?:string;title:string;author:string;isbn:string}) {
  const args=[...keys(s),p.title,p.author,p.isbn||null];
  const result=p.id?await c.query(`UPDATE library_titles SET title=$3,author=$4,isbn=$5 WHERE ${where} AND id=$6 RETURNING id`,[...args,p.id]):
    await c.query('INSERT INTO library_titles(institution_id,campus_id,title,author,isbn) VALUES($1,$2,$3,$4,$5) RETURNING id',args);
  return result.rows[0]?.id;
}
export async function copy(c:Client,s:Scope,book:string,barcode:string,shelf:string) {
  return (await c.query(`INSERT INTO library_copies(institution_id,campus_id,title_id,barcode,shelf)
    SELECT $1,$2,id,$4,$5 FROM library_titles WHERE ${where} AND id=$3 RETURNING id`,[...keys(s),book,barcode,shelf])).rows[0]?.id;
}
export async function status(c:Client,s:Scope,id:string,status:string) {
  return (await c.query(`UPDATE library_copies SET status=$4 WHERE ${where} AND id=$3
    AND NOT EXISTS(SELECT FROM library_loans WHERE ${where} AND copy_id=$3 AND state='Issued') RETURNING id,title_id AS book`,
    [...keys(s),id,status])).rows[0];
}
export async function queue(c:Client,s:Scope,book:string) {
  return (await c.query(`SELECT id,kind,borrower FROM library_loans WHERE ${where} AND title_id=$3 AND state='Waiting'
    ORDER BY created_at,id LIMIT 1`,[...keys(s),book])).rows[0];
}
export async function reserve(c:Client,s:Scope,book:string,m:Member) {
  return (await c.query(`INSERT INTO library_loans(institution_id,campus_id,title_id,borrower,kind,state)
    SELECT $1,$2,id,$4,$5,'Waiting' FROM library_titles WHERE ${where} AND id=$3 RETURNING id`,
    [...keys(s),book,m.borrower,m.kind])).rows[0]?.id;
}
export async function issue(c:Client,s:Scope,book:string,barcode:string,m:Member,p:Policy,hold?:string) {
  const copy=(await c.query(`SELECT id FROM library_copies WHERE ${where} AND title_id=$3 AND barcode=$4 AND status='Active'`,
    [...keys(s),book,barcode])).rows[0];
  if (!copy) throw new SetupConflict('Choose an active copy of this title.');
  const count=(await c.query(`SELECT count(*)::int AS n FROM library_loans WHERE ${where} AND borrower=$3 AND kind=$4 AND state='Issued'`,
    [...keys(s),m.borrower,m.kind])).rows[0].n;
  if (count>=p.limit) throw new SetupConflict('Borrowing limit reached.');
  const id=hold??await reserve(c,s,book,m);
  return (await c.query(`UPDATE library_loans SET state='Issued',issued=${today},due=${today}+$4::int,rules=$5,copy_id=$6
    WHERE ${where} AND id=$3 AND state='Waiting' RETURNING id`,[...keys(s),id,p.days,p,copy.id])).rows[0]?.id;
}
export async function loan(c:Client,s:Scope,id:string) {
  return (await c.query(`SELECT id,state,borrower,kind,title_id AS book,due::text,rules,renewals,
    ${today}-due AS late,fine,settlement FROM library_loans WHERE ${where} AND id=$3 FOR UPDATE`,[...keys(s),id])).rows[0];
}
export async function change(c:Client,s:Scope,id:string,action:string,fine:number,settlement?:string,note?:string) {
  const args=[...keys(s),id];
  if (action==='cancel') await c.query(`UPDATE library_loans SET state='Cancelled' WHERE ${where} AND id=$3`,args);
  if (action==='renew') await c.query(`UPDATE library_loans SET renewals=renewals+1,due=due+(rules->>'days')::int WHERE ${where} AND id=$3`,args);
  if (action==='return') await c.query(`UPDATE library_loans SET state='Returned',returned=${today},fine=$4 WHERE ${where} AND id=$3`,[...args,fine]);
  if (action==='settle') await c.query(`UPDATE library_loans SET settlement=$4,note=$5 WHERE ${where} AND id=$3`,[...args,settlement,note]);
}
export async function audit(c:Client,s:Scope,a:TenantAccessProfile,action:string,id:string,details:object) {
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','LIBRARY',$5,now())`,[s.institutionId,a.accountId,a.profileId,
    'LIBRARY_'+action.toUpperCase(),JSON.stringify({campusId:s.campusId,id,...details})]);
}
