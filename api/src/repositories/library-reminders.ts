import {env} from '../config.js';
import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import type {Member} from '../services/library.js';

export type Job=Scope & Member & {id:string;book:string;state:string;late:number;stage:string|null};
const keys=(s:Scope)=>[s.institutionId,s.campusId];
export async function claim(c:Client,s?:Scope){
  return (await c.query(`SELECT l.id,l.institution_id AS "institutionId",l.campus_id AS "campusId",l.kind,l.borrower,
    l.title_id AS book,l.state,(now() AT TIME ZONE 'Asia/Kolkata')::date-l.due AS late,l.reminder_stage AS stage
    FROM library_loans l JOIN institutions i ON i.id=l.institution_id AND i.is_active AND i.code<>$1
      AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED')
    JOIN campuses cp ON cp.id=l.campus_id AND cp.institution_id=i.id AND cp.is_active
    WHERE l.remind_at<=now() AND l.state IN ('Waiting','Issued')
    AND ($2::uuid IS NULL OR (l.institution_id=$2 AND l.campus_id=$3))
    ORDER BY l.remind_at,l.id LIMIT 1 FOR UPDATE OF l SKIP LOCKED`,
    [env.DEMO_INSTITUTION_CODE,s?.institutionId,s?.campusId])).rows[0] as Job|undefined;
}
export async function schedule(c:Client,j:Job,stage:string|null,next:number|null,retry=false){
  await c.query(`UPDATE library_loans SET reminder_stage=$4,remind_at=CASE WHEN $6 THEN now()+interval '30 minutes'
    WHEN $5::int IS NOT NULL THEN (due+$5::int+time '09:00') AT TIME ZONE 'Asia/Kolkata' END
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...keys(j),j.id,stage,next,retry]);
}
export async function wake(c:Client,s:Scope,book:string){
  await c.query(`UPDATE library_loans SET remind_at=now() WHERE institution_id=$1 AND campus_id=$2 AND id=(
    SELECT id FROM library_loans WHERE institution_id=$1 AND campus_id=$2 AND title_id=$3 AND state='Waiting'
    ORDER BY created_at,id LIMIT 1) AND reminder_stage IS NULL`,[...keys(s),book]);
}
export async function available(c:Client,j:Job){
  return !!(await c.query(`SELECT FROM library_copies b WHERE b.institution_id=$1 AND b.campus_id=$2 AND b.title_id=$3
    AND b.status='Active' AND NOT EXISTS(SELECT FROM library_loans l WHERE l.institution_id=$1 AND l.campus_id=$2
    AND l.copy_id=b.id AND l.state='Issued') LIMIT 1`,[...keys(j),j.book])).rowCount;
}
export async function profiles(c:Client,j:Job){
  return (await c.query(`SELECT DISTINCT p.id FROM auth_profiles p JOIN auth_accounts a ON a.id=p.account_id
    WHERE p.institution_id=$1 AND p.is_active AND a.is_active AND NOT a.is_locked AND
    (p.campus_id IS NULL OR p.campus_id=$2 OR EXISTS(SELECT FROM auth_profile_campuses pc
      WHERE pc.profile_id=p.id AND pc.campus_id=$2 AND pc.is_active))
    AND (($4='Student' AND EXISTS(SELECT FROM students st WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.id=$3
      AND st.is_active AND NOT st.soft_deleted AND ((st.student_mobile=a.mobile OR st.import_mobile_lookup=contact_index(a.mobile)) OR EXISTS(
        SELECT FROM student_parents sp WHERE sp.student_id=st.id AND (sp.mobile_number=a.mobile OR sp.mobile_lookup=contact_index(a.mobile))))))
      OR ($4='Staff' AND EXISTS(SELECT FROM staff st JOIN staff_contacts sc ON sc.staff_id=st.id
        WHERE st.institution_id=$1 AND st.id=$3 AND (sc.mobile_primary=a.mobile OR sc.mobile_lookup=contact_index(a.mobile))
        AND (st.primary_campus_id=$2 OR EXISTS(SELECT FROM staff_campus_assignments ca
          WHERE ca.staff_id=st.id AND ca.campus_id=$2 AND ca.is_active)))))`,
    [...keys(j),j.borrower,j.kind])).rows as {id:string}[];
}
