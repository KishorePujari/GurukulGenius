import type {Client} from './people-import.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';
import type {MonthRow,Terms,calculate} from '../services/payroll-rules.js';
import {SetupConflict} from './onboarding.js';

export type Scope={institutionId:string;campusId:string;date:string};
const keys=(s:Scope)=>[s.institutionId,s.campusId,s.date];
export async function audit(c:Client,s:Scope,a:Actor,event:string,details:object={}) {
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','STAFF_HR',$5,now())`,[s.institutionId,a.accountId,a.profileId,'STAFF_'+event.toUpperCase(),
    JSON.stringify({campusId:s.campusId,date:s.date,...details})]);
}
export async function defaults(c:Client,id:string){
  return (await c.query(`SELECT pay_calc_mode AS mode,da_percent AS da,ta_percent AS ta,hra_percent AS hra,
      pf_deduction_percent AS pf,updated_at::text AS version FROM staff_validation_rules
      WHERE institution_id=$1`,[id])).rows[0]??{mode:'MANUAL_COMPONENTS',da:0,ta:0,hra:0,pf:0,version:null};
}
export async function saveDefaults(c:Client,id:string,actor:string,d:{mode:string;da:number;ta:number;hra:number;pf:number;version:string|null}){
  const saved=await c.query(`INSERT INTO staff_validation_rules(institution_id,pay_calc_mode,da_percent,ta_percent,
    hra_percent,pf_deduction_percent,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT (institution_id) DO UPDATE SET pay_calc_mode=$2,da_percent=$3,ta_percent=$4,hra_percent=$5,
      pf_deduction_percent=$6,updated_by=$7,updated_at=now(),is_active=true
    WHERE staff_validation_rules.updated_at::text=$8 RETURNING institution_id`,[id,d.mode,d.da,d.ta,d.hra,d.pf,actor,d.version]);
  if(!saved.rowCount)throw new SetupConflict('Salary defaults changed. Reload before saving.');
}

export async function locked(c:Client,s:Scope,end=s.date) {
  const result=await c.query(`SELECT id FROM payroll_runs WHERE institution_id=$1 AND campus_id=$2
    AND run_month BETWEEN date_trunc('month',$3::date)::date AND $4::date AND status<>'CANCELLED' LIMIT 1`,[...keys(s),end]);
  return !!result.rowCount;
}

export async function register(c:Client,s:Scope) {
  return (await c.query(`SELECT st.id,st.full_name AS name,st.staff_unique_id AS code,coalesce(r.version,0) AS version,
    CASE WHEN EXISTS(SELECT FROM staff_leave_requests l WHERE l.staff_id=st.id AND l.institution_id=$1
      AND l.status='APPROVED' AND $3::date BETWEEN l.from_date AND l.to_date) THEN 'Leave' ELSE r.status END AS status
    FROM staff st JOIN staff_employment e ON e.staff_id=st.id
    LEFT JOIN employee_register r ON r.institution_id=$1 AND r.campus_id=$2 AND r.staff_id=st.id AND r.work_date=$3
    WHERE st.institution_id=$1 AND st.primary_campus_id=$2 AND NOT st.soft_deleted AND st.is_active
      AND (e.joining_date IS NULL OR e.joining_date<=$3) AND (e.exit_date IS NULL OR e.exit_date>=$3)
    ORDER BY st.full_name,st.id`,keys(s))).rows as {id:string;name:string;code:string;version:number;status:string|null}[];
}
export async function saveMarks(c:Client,s:Scope,a:Actor,rows:{id:string;status:string}[]) {
  const out=await c.query(`INSERT INTO employee_register(institution_id,campus_id,work_date,staff_id,status,marked_by)
    SELECT $1,$2,$3,x.id,x.status,$4 FROM jsonb_to_recordset($5::jsonb) x(id uuid,status text)
    ON CONFLICT(institution_id,staff_id,work_date) DO UPDATE SET status=excluded.status,marked_by=$4,
      updated_at=now(),version=employee_register.version+1 WHERE employee_register.campus_id=$2`,
    [...keys(s),a.profileId,JSON.stringify(rows)]);
  if(out.rowCount!==rows.length) throw new SetupConflict('Conflicting campus register.');
}

export async function salaries(c:Client,s:Scope,key:string) {
  return (await c.query(`SELECT st.id,st.full_name AS name,st.staff_unique_id AS code,
    t.id AS revision,t.effective::text,pgp_sym_decrypt(t.terms,$4)::jsonb AS terms
    FROM staff st JOIN staff_employment e ON e.staff_id=st.id LEFT JOIN LATERAL (
      SELECT * FROM employee_pay_terms WHERE institution_id=$1 AND campus_id=$2 AND staff_id=st.id
      AND effective<=$3 ORDER BY effective DESC,created_at DESC LIMIT 1) t ON true
    WHERE st.institution_id=$1 AND st.primary_campus_id=$2 AND st.is_active AND NOT st.soft_deleted
      AND (e.joining_date IS NULL OR e.joining_date<$3::date+interval '1 month')
      AND (e.exit_date IS NULL OR e.exit_date>=$3)
    ORDER BY st.full_name,st.id`,[...keys(s),key])).rows as Pick<MonthRow,'id'|'name'|'code'|'terms'|'revision'>[];
}
export async function salary(c:Client,s:Scope,a:Actor,id:string,t:Terms,key:string) {
  await c.query(`INSERT INTO employee_pay_terms(institution_id,campus_id,effective,staff_id,terms,created_by)
    VALUES($1,$2,$3,$4,pgp_sym_encrypt($5,$6),$7)`,[...keys(s),id,JSON.stringify(t),key,a.profileId]);
}

export async function month(c:Client,s:Scope,key:string) {
  const staff=await salaries(c,s,key);
  const rows=await c.query(`WITH work AS (
    SELECT st.id,d.day::date,extract(day FROM ($3::date+interval '1 month - 1 day'))::int AS denominator,
      r.status, EXISTS(SELECT FROM staff_leave_requests l WHERE l.institution_id=$1 AND l.staff_id=st.id
        AND l.status='APPROVED' AND d.day::date BETWEEN l.from_date AND l.to_date) AS leave,
      EXISTS(SELECT FROM staff_leave_requests l WHERE l.institution_id=$1 AND l.staff_id=st.id
        AND l.status='PENDING' AND d.day::date BETWEEN l.from_date AND l.to_date) AS pending
    FROM staff st JOIN staff_employment e ON e.staff_id=st.id
    CROSS JOIN LATERAL generate_series(greatest(e.joining_date,$3::date)::timestamp,
      least(e.exit_date,$3::date+interval '1 month - 1 day'),interval '1 day') d(day)
    LEFT JOIN employee_register r ON r.institution_id=$1 AND r.campus_id=$2 AND r.staff_id=st.id AND r.work_date=d.day::date
    WHERE st.institution_id=$1 AND st.primary_campus_id=$2 AND st.id=ANY($4::uuid[])
  ) SELECT id,denominator,count(*)::int AS days,count(*) FILTER(WHERE leave)::int AS leave,
    count(*) FILTER(WHERE pending)::int AS pending,count(*) FILTER(WHERE NOT leave AND status IS NULL)::int AS missing,
    count(*) FILTER(WHERE NOT leave AND status='Absent')::int AS absent,
    count(*) FILTER(WHERE NOT leave AND status='Half day')::int AS half FROM work GROUP BY id,denominator`,
    [...keys(s),staff.map(x=>x.id)]);
  const summary=new Map<string,MonthRow>(rows.rows.map((r:MonthRow)=>[r.id,r] as const));
  return staff.map(x=>{
    const record=summary.get(x.id);
    if(!record) throw new SetupConflict('Check employee joining and exit dates.');
    return {...record,...x};
  });
}
export async function run(c:Client,s:Scope,key:string) {
  const run=(await c.query(`SELECT id,status,processed_by AS processor FROM payroll_runs
    WHERE institution_id=$1 AND campus_id=$2 AND run_month=$3 AND status<>'CANCELLED' AND run_code LIKE 'GG_MONTH_%'`,keys(s))).rows[0];
  if (!run) return;
  const rows=(await c.query(`SELECT pgp_sym_decrypt(i.encrypted_statement,$4)::jsonb AS item
    FROM payroll_run_items i JOIN payroll_runs r ON r.id=i.payroll_run_id
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.id=$3 ORDER BY i.staff_id`,
    [s.institutionId,s.campusId,run.id,key])).rows.map((v:{item:unknown})=>v.item);
  return {...run,rows};
}
export async function processRun(c:Client,s:Scope,a:Actor,rows:ReturnType<typeof calculate>[],key:string) {
  const id=(await c.query(`INSERT INTO payroll_runs(institution_id,campus_id,run_month,run_code,status,processed_by,processed_at,created_by)
    VALUES($1,$2,$3,'GG_MONTH_'||gen_random_uuid()::text,'REVIEW',$4,now(),$4) RETURNING id`,[...keys(s),a.accountId])).rows[0].id;
  await c.query(`INSERT INTO payroll_run_items(payroll_run_id,staff_id,encrypted_statement)
    SELECT $1,(item->>'id')::uuid,pgp_sym_encrypt(item::text,$2) FROM jsonb_array_elements($3::jsonb) AS item`,
    [id,key,JSON.stringify(rows)]);
  return id;
}

export async function decide(c:Client,s:Scope,a:Actor,id:string,publish:boolean) {
  const updated=await c.query(`UPDATE payroll_runs SET status=$5,updated_by=$6,updated_at=now(),
    published_at=CASE WHEN $5='APPROVED' THEN now() END,published_by=CASE WHEN $5='APPROVED' THEN $6::uuid END
    WHERE institution_id=$1 AND campus_id=$2 AND run_month=$3 AND id=$4 AND status='REVIEW'`,
    [...keys(s),id,publish?'APPROVED':'CANCELLED',a.accountId]);
  if (!updated.rowCount) throw new SetupConflict('Run changed. Reload payroll.');
  if (publish) await c.query(`INSERT INTO payslips(payroll_run_item_id,staff_id,institution_id,run_month,generated_at,recipient_id)
    SELECT i.id,i.staff_id,$1,$3,now(),(
      SELECT a.id FROM auth_accounts a JOIN staff_contacts sc ON sc.staff_id=i.staff_id
      AND (sc.mobile_primary=a.mobile OR sc.mobile_lookup=contact_index(a.mobile))
      JOIN staff st ON st.id=sc.staff_id AND st.institution_id=$1 AND st.primary_campus_id=$2
      WHERE a.is_active AND EXISTS(SELECT FROM auth_profiles p WHERE p.account_id=a.id AND p.institution_id=$1
        AND p.profile_type='STAFF' AND p.is_active)
      AND NOT EXISTS(SELECT FROM staff_contacts other JOIN staff os ON os.id=other.staff_id
        WHERE os.institution_id=$1 AND os.id<>st.id AND NOT os.soft_deleted AND
        (other.mobile_primary=a.mobile OR other.mobile_lookup=contact_index(a.mobile))))
    FROM payroll_run_items i JOIN payroll_runs r ON r.id=i.payroll_run_id
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.id=$4`,[...keys(s),id]);
}

export async function slip(c:Client,s:Scope,a:Actor,key:string) {
  return (await c.query(`SELECT pgp_sym_decrypt(i.encrypted_statement,$5)::jsonb AS item
    FROM payslips p JOIN payroll_run_items i ON i.id=p.payroll_run_item_id AND i.staff_id=p.staff_id
    JOIN payroll_runs r ON r.id=i.payroll_run_id AND r.institution_id=$1 AND r.campus_id=$2 AND r.status='APPROVED'
    JOIN auth_profiles ap ON ap.id=$6 AND ap.account_id=$4 AND ap.institution_id=$1 AND ap.profile_type='STAFF' AND ap.is_active
    WHERE p.institution_id=$1 AND p.run_month=$3 AND p.recipient_id=$4`,[...keys(s),a.accountId,key,a.profileId])).rows.map((r:{item:unknown})=>r.item);
}
