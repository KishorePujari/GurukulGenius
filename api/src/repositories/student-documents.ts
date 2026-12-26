import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
export type Settings={cards:boolean;bonafide:boolean;transfer:boolean;signer:string};
export async function settings(c:Client,s:Scope):Promise<Settings>{
  return (await c.query(`SELECT cards,bonafide,transfer,signer FROM student_document_settings
    WHERE institution_id=$1 AND campus_id=$2`,keys(s))).rows[0]??
    {cards:false,bonafide:false,transfer:false,signer:'Authorised signatory'};
}
export async function save(c:Client,s:Scope,v:Settings){
  await c.query(`INSERT INTO student_document_settings(institution_id,campus_id,cards,bonafide,transfer,signer)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(institution_id,campus_id)
    DO UPDATE SET cards=$3,bonafide=$4,transfer=$5,signer=$6`,[...keys(s),v.cards,v.bonafide,v.transfer,v.signer]);
}

export async function roster(c:Client,s:Scope,section:string,page:number){
  return (await c.query(`SELECT st.id,st.full_name AS name,st.admission_number AS admission,d.roll_number AS roll
    FROM students st JOIN student_academic_details d ON d.student_id=st.id AND d.institution_id=$1 AND d.campus_id=$2
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
    AND d.is_current AND d.is_active AND d.campus_course_section_id=$3
    ORDER BY d.roll_number,st.id LIMIT 51 OFFSET $4`,[...keys(s),section,(page-1)*50])).rows;
}
export async function record(c:Client,s:Scope,student:string,actor:string,kind:string,details:object){
  return (await c.query(`INSERT INTO student_events(institution_id,campus_id,student_id,actor_id,kind,details,document_no,created_at)
    VALUES($1,$2,$3,$4,$5,$6,nextval('student_document_serial'),clock_timestamp()) RETURNING id`,
    [...keys(s),student,actor,kind,JSON.stringify(details)])).rows[0].id as string;
}
export async function matching(c:Client,s:Scope,student:string,kind:string,details:object){
  return (await c.query(`SELECT id FROM student_events WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3
    AND kind=$4 AND document_no IS NOT NULL AND revoked_at IS NULL
    AND (kind='Transfer' OR details-'signer'=$5::jsonb-'signer') ORDER BY document_no DESC LIMIT 1`,
    [...keys(s),student,kind,JSON.stringify(details)])).rows[0]?.id as string|undefined;
}
export async function read(c:Client,s:Scope,reference:string){
  return (await c.query(`SELECT e.id,e.kind,e.document_no AS serial,e.created_at AS date,e.details,
    CASE WHEN e.revoked_at IS NOT NULL THEN 'Revoked'
      WHEN e.kind='ID Card' AND NOT EXISTS(SELECT FROM student_academic_details d
        JOIN institution_academic_years y ON y.id=d.academic_year_id AND y.institution_id=$1 AND y.is_active
        WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.student_id=e.student_id AND d.is_active AND d.is_current
        AND st.is_active AND st.campus_id=$2 AND st.full_name=e.details->>'name'
        AND st.admission_number=e.details->>'admission'
        AND (d.campus_course_section_id::text=e.details->>'section' OR
          (d.campus_course_section_id IS NULL AND d.campus_course_offering_id::text=e.details->>'offering'))
        AND d.id::text=e.details->>'enrollment' AND d.roll_number IS NOT DISTINCT FROM (e.details->>'roll')
        AND (now() AT TIME ZONE 'Asia/Kolkata')::date BETWEEN y.start_date AND y.end_date)
        THEN 'Outside valid placement' ELSE 'Valid' END AS state,
    CASE WHEN e.kind='ID Card' AND st.campus_id=$2 AND st.is_active AND st.profile_photo_url LIKE '/uploads/student-photos/%'
      THEN st.profile_photo_url END AS photo
    FROM student_events e JOIN students st ON st.id=e.student_id AND st.institution_id=$1 AND NOT st.soft_deleted
    WHERE e.institution_id=$1 AND e.campus_id=$2 AND e.id=$3 AND e.document_no IS NOT NULL`,
    [...keys(s),reference])).rows[0];
}
export async function revoke(c:Client,s:Scope,id:string,actor:string,reason:string){
  return (await c.query(`UPDATE student_events SET revoked_at=now(),revoked_by=$4,revocation=$5
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3 AND document_no IS NOT NULL AND revoked_at IS NULL`,
    [...keys(s),id,actor,reason])).rowCount;
}
