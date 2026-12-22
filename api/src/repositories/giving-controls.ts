import {db} from '../db.js';
import {lock,type Scope} from './enrollment.js';
import type {Client} from './people-import.js';
import {SetupConflict} from './onboarding.js';
import {audit} from './giving.js';

const scope=(s:Scope)=>[s.institutionId,s.campusId];
export async function campaign(c:Client,s:Scope,pledge:string){
  return (await c.query('SELECT campaign FROM giving_pledges WHERE institution_id=$1 AND campus_id=$2 AND id=$3',
    [...scope(s),pledge])).rows[0]?.campaign;
}
export async function register(c:Client,s:Scope,id:string,account:string){
  return (await c.query(`SELECT x.id,x.kind,x.state,x.pledge,x.reason,x.reference,x.maker=$4 AS mine,
    x.created_at,p.amount,p.method,p.reference AS original,t.provider,t.merchant
    FROM giving_controls x JOIN giving_pledges p ON p.institution_id=$1 AND p.campus_id=$2 AND p.id=x.pledge
    LEFT JOIN giving_payments t ON t.institution_id=$1 AND t.campus_id=$2 AND t.pledge=x.pledge AND t.status IN ('Paid','Review')
    WHERE x.institution_id=$1 AND x.campus_id=$2 AND p.campaign=$3 ORDER BY x.created_at DESC`,
    [...scope(s),id,account])).rows;
}

export async function request(c:Client,s:Scope,id:string,pledge:string,account:string,reason:string,kind:string){
  return (await c.query(`INSERT INTO giving_controls(institution_id,campus_id,pledge,maker,reason,kind)
    SELECT $1,$2,p.id,$5,$6,$7 FROM giving_pledges p WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.campaign=$3 AND p.id=$4
    AND (($7='Refund' AND p.state='Received' AND EXISTS(SELECT FROM giving_receipts WHERE institution_id=$1 AND campus_id=$2 AND pledge=p.id AND posted))
      OR ($7='Recheck' AND p.state='Pledged' AND EXISTS(SELECT FROM giving_payments WHERE institution_id=$1 AND campus_id=$2 AND pledge=p.id AND status='Review')))
    ON CONFLICT DO NOTHING RETURNING id`,[...scope(s),id,pledge,account,reason,kind])).rows[0]?.id;
}

export async function change(c:Client,s:Scope,control:string,account:string,profile:string,state:string,reference?:string){
  const args=[...scope(s),control,account,state,reference,profile];
  const row=(await c.query(`UPDATE giving_controls SET state=$5,checker=coalesce(checker,$4),
      checker_profile=coalesce(checker_profile,$7),checked_at=coalesce(checked_at,now()),next_check=now(),attempts=0,
      reference=coalesce($6,reference),day=CASE WHEN $5='Processed' THEN (now() AT TIME ZONE 'Asia/Kolkata')::date END
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3
      AND ((state='Requested' AND maker<>$4 AND $5 IN ('Rejected','Queued','Rechecked'))
        OR (state='Queued' AND $5='Processed' AND kind='Refund' AND $6::text IS NOT NULL)
        OR (state='Review' AND maker<>$4 AND $5='Queued'))
    RETURNING pledge`,args)).rows[0];
  if(!row)throw new SetupConflict('Request unavailable or requires another approver.');
  if(state==='Rechecked'){
    const changed=await c.query(`UPDATE giving_payments SET status='Pending',next_check=now()
      WHERE institution_id=$1 AND campus_id=$2 AND pledge=$3 AND status='Review'`,[...scope(s),row.pledge]);
    if(!changed.rowCount)throw new SetupConflict('Payment already changed.');
  }
}

export type Refund=Scope & {id:string;amount:string;merchant:string;fingerprint:string;link:string;intent:string;
  total:string;payment:string;refund:string|null;attempts:number;checker:string;profileId:string};
export async function claim(c:Client=db,target?:string):Promise<Refund|undefined>{
  return (await c.query(`WITH picked AS (
    SELECT x.institution_id,x.campus_id,x.id,t.checkout,t.id AS intent,t.merchant,t.merchant_key,t.provider,t.gateway_payment,t.amount
    FROM giving_controls x JOIN giving_payments t USING(institution_id,campus_id,pledge)
    WHERE x.kind='Refund' AND x.state IN ('Queued','Processing') AND x.next_check<=now()
      AND t.status='Paid' AND t.mode='live' AND ($1::uuid IS NULL OR x.id=$1)
    ORDER BY x.next_check LIMIT 1 FOR UPDATE OF x SKIP LOCKED)
    UPDATE giving_controls x SET state='Processing',attempts=attempts+1,next_check=now()+interval '3 minutes'
    FROM picked t WHERE x.institution_id=t.institution_id AND x.campus_id=t.campus_id AND x.id=t.id
    RETURNING x.id,x.institution_id AS "institutionId",x.campus_id AS "campusId",x.attempts,x.checker,
    coalesce(t.checkout,t.intent) AS intent,t.merchant,t.merchant_key AS fingerprint,t.provider AS link,t.gateway_payment AS payment,
    t.amount,t.amount AS total,x.reference AS refund,x.checker_profile AS "profileId"`,[target])).rows[0];
}
export async function finish(c:Client,j:Refund,state:'Processed'|'Processing'|'Failed'|'Review',ref?:string){
  await lock(c,j);
  const changed=await c.query(`UPDATE giving_controls SET state=$4,reference=coalesce($5,reference),
    day=CASE WHEN $4='Processed' THEN (now() AT TIME ZONE 'Asia/Kolkata')::date END
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3 AND state='Processing' AND attempts=$6
    AND (reference IS NULL OR $5::text IS NULL OR reference=$5) AND ($4<>'Processed' OR $5::text IS NOT NULL)`,
    [...scope(j),j.id,state,ref,j.attempts]);
  if(changed.rowCount)await audit(c,j,{profileId:j.profileId,accountId:j.checker},j.id,'refund: '+state);
}
