import {SetupConflict} from './onboarding.js';
import {workflowTransaction,type Receipt} from './offline-workflows.js';
import {lock} from './enrollment.js';
import {locked,audit} from './payroll.js';
import {campuses} from './people-import.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

type Request={staffId?:string;leaveType:string;fromDate:string;toDate:string;reason?:string}|
  {requestId:string;decision:'APPROVE'|'REJECT'|'CANCEL';note?:string};
function fail(message:string):never {throw new SetupConflict(message);}
export async function changeLeave(a:TenantAccessProfile,institution:string,input:Request,manager:boolean,receipt?:Receipt){
  try {
    await workflowTransaction(receipt,a,async c=>{
      const review='decision' in input;
      const self=(await c.query(`SELECT st.id FROM staff st JOIN staff_contacts sc ON sc.staff_id=st.id
        JOIN auth_accounts aa ON aa.id=$2 AND (aa.mobile=sc.mobile_primary OR sc.mobile_lookup=contact_index(aa.mobile))
        WHERE st.institution_id=$1 AND st.is_active AND NOT st.soft_deleted`,[institution,a.accountId])).rows;
      const own=self.length===1?self[0].id:null;
      const target=review?(await c.query('SELECT staff_id FROM staff_leave_requests WHERE institution_id=$1 AND id=$2',
        [institution,input.requestId])).rows[0]?.staff_id:input.staffId||own;
      const personal=review?input.decision==='CANCEL':target===own;
      if(!target||(personal?target!==own||!a.permissions.includes('staff.leave.self'):!manager)||
        ['PARENT','STUDENT','VENDOR','ALUMNI_USER'].includes(a.roleCode)||a.disabledFeatures.has('LEAVE_POLICY_MANAGEMENT')) fail('Not authorized for staff leave.');
      const campusId=(await c.query(`SELECT primary_campus_id FROM staff WHERE institution_id=$1 AND id=$2
        AND primary_campus_id=ANY($3::uuid[]) AND is_active AND NOT soft_deleted`,[institution,target,a.allowedCampusIds])).rows[0]?.primary_campus_id;
      const allowed=await campuses(institution,a.allowedCampusIds,a.roleCode==='CAMPUS_ADMIN'?a.profileId:undefined,c);
      if(!campusId||!allowed.some((x:{id:string})=>x.id===campusId)) fail('Not authorized for staff leave.');
      const scope={institutionId:institution,campusId};
      if(receipt&&(review||!personal||receipt.campusId!==campusId))fail('Employee or campus changed.');
      await lock(c,scope);
      const row=review?(await c.query(`SELECT leave_type,from_date::text,to_date::text,created_by FROM staff_leave_requests
        WHERE institution_id=$1 AND staff_id=$2 AND id=$3 AND status='PENDING' FOR UPDATE`,[institution,target,input.requestId])).rows[0]:null;
      if(review&&(!row||(!personal&&(row.created_by===a.accountId||self.some((x:{id:string})=>x.id===target)))))
        fail('Only another reviewer can decide a pending request.');
      const date=review?row.from_date:input.fromDate;
      const end=review?row.to_date:input.toDate;
      const type=review?row.leave_type:input.leaveType.trim().toUpperCase();
      const days=1+(Date.parse(end)-Date.parse(date))/86400000;
      if(!Number.isInteger(days)||days<1||days>366) fail('Select a valid leave period of up to 366 days.');
      const s={...scope,date};
      if(await locked(c,s,end)) fail('Payroll locked for this period.');
      const policy=(await c.query(`SELECT p.requires_manager_approval,coalesce(b.balance_days,p.annual_quota_days) AS balance
        FROM institution_leave_policies p LEFT JOIN LATERAL (SELECT balance_days FROM staff_leave_balance
          WHERE staff_id=$2 AND leave_type=p.leave_type ORDER BY as_of_date DESC,updated_at DESC LIMIT 1) b ON true
        WHERE p.institution_id=$1 AND p.leave_type=$3 AND p.is_active`,[institution,target,type])).rows[0];
      const status=review?({APPROVE:'APPROVED',REJECT:'REJECTED',CANCEL:'CANCELLED'} as const)[input.decision]:
        policy?.requires_manager_approval?'PENDING':'APPROVED';
      if(status==='APPROVED'||status==='PENDING'){
        if(!policy||Number(policy.balance)<days) fail('Check the leave policy and available balance.');
        if((await c.query(`SELECT FROM staff_leave_requests WHERE institution_id=$1 AND staff_id=$2
          AND status IN ('PENDING','APPROVED') AND from_date<=$4 AND to_date>=$3 AND id IS DISTINCT FROM $5::uuid`,
          [institution,target,date,end,review?input.requestId:null])).rowCount) fail('Dates overlap an existing leave request.');
      }
      if(status==='APPROVED') await c.query(`INSERT INTO staff_leave_balance
        (staff_id,leave_type,balance_days,carry_forward_days,as_of_date,created_by,updated_by)
        VALUES($1,$2,$3,0,CURRENT_DATE,$4,$4) ON CONFLICT(staff_id,leave_type,as_of_date)
        DO UPDATE SET balance_days=excluded.balance_days,updated_by=$4,updated_at=now()`,[target,type,Number(policy.balance)-days,a.accountId]);
      if(review) await c.query(`UPDATE staff_leave_requests SET status=$3,approved_by=$4,approved_at=now(),updated_by=$4,
        updated_at=now(),rejection_reason=$5,total_days=$6 WHERE institution_id=$1 AND id=$2`,
        [institution,input.requestId,status,a.accountId,input.note||null,days]);
      else await c.query(`INSERT INTO staff_leave_requests(institution_id,staff_id,leave_type,from_date,to_date,total_days,
        reason,status,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,
        [institution,target,type,date,end,days,input.reason||null,status,a.accountId]);
      await audit(c,s,a,'leave_'+status,{staffId:target});
    });
    return {ok:true as const};
  } catch(e) {
    if(receipt)throw e;
    if(!(e instanceof SetupConflict)) console.error('staff_leave_failed',{code:(e as {code?:string}).code});
    return {ok:false as const,error:e instanceof SetupConflict?e.message:'Leave could not be saved.'};
  }
}
