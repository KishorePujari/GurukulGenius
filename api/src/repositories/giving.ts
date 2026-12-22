import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
const scope='institution_id=$1 AND campus_id=$2';
const today="(now() AT TIME ZONE 'Asia/Kolkata')::date";
export async function campaigns(c:Client,s:Scope,id?:string,page=1){
  return (await c.query(`SELECT g.id,g.kind,g.title,g.goal,g.purpose,g.deadline::text,g.restriction,
    g.closed OR g.deadline<${today} AS closed,totals.reserved,totals.received,totals.pledged
    FROM giving_campaigns g CROSS JOIN LATERAL (
      SELECT coalesce(sum(amount) FILTER(WHERE state='Received' AND control_state IN ('Requested','Queued','Processing','Review')),0)::text AS reserved,
        coalesce(sum(amount) FILTER(WHERE display_state='Received'),0)::text AS received,
        coalesce(sum(amount) FILTER(WHERE state='Pledged'),0)::text AS pledged
      FROM giving_register WHERE ${scope} AND campaign=g.id
    ) totals WHERE g.institution_id=$1 AND g.campus_id=$2 AND ($3::uuid IS NULL OR g.id=$3)
    ORDER BY (g.closed OR g.deadline<${today}),g.created_at DESC,g.id LIMIT 21 OFFSET $4`,
    [...keys(s),id,(page-1)*20])).rows;
}
export async function create(c:Client,s:Scope,v:{kind:string;title:string;purpose:string;goal:number;deadline:string;restriction?:string}){
  return (await c.query(`INSERT INTO giving_campaigns(institution_id,campus_id,kind,title,purpose,goal,deadline,restriction)
    SELECT $1,$2,$3,$4,$5,$6,$7,$8 WHERE $7::date>=${today} RETURNING id`,
    [...keys(s),v.kind,v.title,v.purpose,v.goal,v.deadline,v.kind==='Scholarship'?'Scholarships':v.restriction||null])).rows[0]?.id;
}
export async function donors(c:Client,s:Scope,query:string,page:number){
  return (await c.query(`SELECT d.id,d.label,d.kind,
    coalesce(sum(p.amount) FILTER(WHERE p.display_state='Received'),0)::text AS received,
    coalesce(sum(p.amount) FILTER(WHERE p.state='Pledged'),0)::text AS pledged
    FROM giving_donors d LEFT JOIN giving_register p ON p.donor=d.id AND p.institution_id=$1 AND p.campus_id=$2
    WHERE d.institution_id=$1 AND d.campus_id=$2 AND strpos(lower(d.label),lower($3))>0
    GROUP BY d.id ORDER BY d.label,d.id LIMIT 21 OFFSET $4`,[...keys(s),query,(page-1)*20])).rows;
}
export async function donor(c:Client,s:Scope,label:string,kind:string,account?:string){
  return (await c.query(`INSERT INTO giving_donors(institution_id,campus_id,label,kind,account)
    VALUES($1,$2,$3,$4,$5) ON CONFLICT(institution_id,campus_id,account) DO UPDATE SET account=excluded.account RETURNING id`,
    [...keys(s),label,kind,account])).rows[0].id;
}
export async function contributions(c:Client,s:Scope,id:string,page:number){
  return (await c.query(`SELECT p.amount,p.display_state AS state,p.created_at,g.title,p.terms FROM giving_register p
    JOIN giving_campaigns g ON g.id=p.campaign AND g.institution_id=$1 AND g.campus_id=$2
    WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.donor=$3 ORDER BY p.created_at DESC,p.id LIMIT 21 OFFSET $4`,
    [...keys(s),id,(page-1)*20])).rows;
}
export async function pledge(c:Client,s:Scope,id:string,donor:string,amount:number,account:string|null,terms?:string){
  return (await c.query(`INSERT INTO giving_pledges(institution_id,campus_id,campaign,donor,amount,terms)
    SELECT $1,$2,$3,id,$5,$6 FROM giving_donors WHERE ${scope} AND id=$4
    AND account IS NOT DISTINCT FROM $7::uuid RETURNING id`,
    [...keys(s),id,donor,amount,terms,account])).rows[0]?.id;
}
export async function settle(c:Client,s:Scope,id:string,pledgeId:string,account:string|null,p?:{method:string;reference:string;amount:number}){
  return (await c.query(`UPDATE giving_pledges p SET state=$6,method=$7,reference=$8,
    received_at=CASE WHEN $6='Received' THEN now() END FROM giving_donors d
    WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.campaign=$3 AND p.id=$4 AND p.state='Pledged'
      AND d.id=p.donor AND d.institution_id=$1 AND d.campus_id=$2 AND ($5::uuid IS NULL OR d.account=$5)
      AND NOT EXISTS(SELECT FROM giving_payments WHERE institution_id=$1 AND campus_id=$2 AND pledge=p.id AND status IN ('Pending','Review'))
      AND ($9::bigint IS NULL OR p.amount=$9) RETURNING p.id`,
    [...keys(s),id,pledgeId,account,p?'Received':'Cancelled',p?.method,p?.reference,p?.amount])).rows[0]?.id;
}
export async function history(c:Client,s:Scope,id:string,account:string|null,finance:boolean){
  return (await c.query(`SELECT p.id,p.display_state AS state,p.amount,p.terms,p.created_at,p.received_at,
    CASE WHEN $5 THEN p.reference END AS reference,CASE WHEN $5 THEN p.method END AS method,d.label,
    (SELECT status FROM giving_payments WHERE institution_id=$1 AND campus_id=$2 AND pledge=p.id ORDER BY created_at DESC LIMIT 1) AS "paymentStatus"
    FROM giving_register p JOIN giving_donors d ON d.id=p.donor AND d.institution_id=$1 AND d.campus_id=$2
    WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.campaign=$3 AND ($4::uuid IS NULL OR d.account=$4)
    ORDER BY p.created_at DESC`,[...keys(s),id,account,finance])).rows;
}
export async function close(c:Client,s:Scope,id:string){
  return (await c.query(`UPDATE giving_campaigns SET closed=true WHERE ${scope} AND id=$3 AND NOT closed RETURNING id`,[...keys(s),id])).rows[0]?.id;
}
export async function impact(c:Client,s:Scope,id:string,v:{outcome:string;day:string;beneficiaries:number}){
  return (await c.query(`INSERT INTO giving_updates(institution_id,campus_id,campaign,outcome,day,beneficiaries)
    SELECT $1,$2,$3,$4,$5,$6 WHERE $5::date<=${today} RETURNING id`,
    [...keys(s),id,v.outcome,v.day,v.beneficiaries])).rows[0]?.id;
}
export async function updates(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT outcome,day::text,beneficiaries FROM giving_updates WHERE ${scope} AND campaign=$3
    ORDER BY day DESC,id`,[...keys(s),id])).rows;
}
export async function awards(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT d.amount,CASE WHEN b.cancelled THEN 'Cancelled' ELSE coalesce(d.decision,'Pending') END AS status,
    st.full_name AS student,p.name AS plan FROM giving_awards g
    JOIN fee_concessions d ON d.id=g.concession AND d.institution_id=$1 AND d.campus_id=$2
    JOIN fee_balances b ON b.invoice_id=d.invoice_id AND b.institution_id=$1 AND b.campus_id=$2
    JOIN fee_invoices i ON i.id=d.invoice_id AND i.institution_id=$1 AND i.campus_id=$2
    JOIN fee_plans p ON p.id=i.plan_id AND p.institution_id=$1 AND p.campus_id=$2
    JOIN students st ON st.id=i.student_id AND st.institution_id=$1
    WHERE g.institution_id=$1 AND g.campus_id=$2 AND g.campaign=$3 ORDER BY d.id`,[...keys(s),id])).rows as
    {amount:string;status:string;student:string;plan:string}[];
}
export async function award(c:Client,s:Scope,id:string,request:string){
  await c.query('INSERT INTO giving_awards(institution_id,campus_id,campaign,concession) VALUES($1,$2,$3,$4)',[...keys(s),id,request]);
}
export async function audit(c:Client,s:Scope,a:Pick<TenantAccessProfile,'profileId'|'accountId'>,id:string,action:string){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'GIVING_ACTIVITY','SUCCESS','GIVING',$4,now())`,[s.institutionId,a.accountId,a.profileId,JSON.stringify({id,action,campusId:s.campusId})]);
}
