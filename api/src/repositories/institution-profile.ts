import {capacity,sections as enrollmentSections} from './enrollment.js';
import type {db} from '../db.js';
import type {Profile} from '../services/institution-profile.js';
type Client=Pick<typeof db,'query'>;

export async function courseReview(c:Client,institutionId:string,campusId:string,year:string){
  const targets=await enrollmentSections(c,{institutionId,campusId},true,undefined,year);
  const summary=new Map<string,{courseId:string;subjects:number;occupied:number;capacity:number|null}>();
  for(const t of targets){
    const row=summary.get(t.courseId)??{courseId:t.courseId,subjects:0,occupied:0,capacity:0};
    row.occupied+=Number(t.used);
    row.capacity=row.capacity==null||t.seats==null?null:row.capacity+t.seats;
    summary.set(t.courseId,row);
  }
  const counts=await c.query(`SELECT m.course_id,count(*)::int AS n FROM institution_course_subject_map m
    JOIN institution_subjects s ON s.id=m.institution_subject_id AND s.institution_id=$1 AND s.is_active
    WHERE m.institution_id=$1 AND m.is_active AND m.course_id=ANY($2::uuid[]) GROUP BY m.course_id`,
    [institutionId,[...summary.keys()]]);
  for(const r of counts.rows)summary.get(r.course_id)!.subjects=r.n;
  return [...summary.values()];
}

export async function protectOccupiedCourses(c:Client,institutionId:string,campusId:string,year:string,
  enabled:string[],groups?:{courseId:string;sectionNames:string[]}[]){
  await c.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',[institutionId]);
  const targets=await enrollmentSections(c,{institutionId,campusId},true,undefined,year);
  const keep=new Set(enabled);
  const names=new Map(groups?.map(g=>[g.courseId,new Set(g.sectionNames)]));
  if(targets.some(t=>t.used>0 && (!keep.has(t.courseId) ||
    (groups && !t.classOnly && !names.get(t.courseId)?.has(t.label)))))
    throw new Error('Move enrolled students and resolve reservations before removing a course or section.');
}

export async function primaryCampus(c:Client,id:string){
  return (await c.query(`SELECT cp.id,cp.name,cp.address_line1 AS "addressLine1",cp.address_line2 AS "addressLine2",
    cp.country,cp.state,cp.city,cp.district,cp.postal_code AS "postalCode",cp.contact_phone AS "contactPhone",
    cp.contact_email AS "contactEmail",cp.website_url AS "websiteUrl"
    FROM campuses cp LEFT JOIN onboarding_jobs j ON j.institution_id=cp.institution_id AND j.campus_id=cp.id
    WHERE cp.institution_id=$1 AND cp.is_active AND (j.id IS NOT NULL OR cp.code='MAIN')
    ORDER BY (j.id IS NOT NULL) DESC LIMIT 1`,[id])).rows[0];
}

export async function campusBoardOptions(c:Client,institutionId:string){
  const {rows}=await c.query(`SELECT b.id,b.board_name AS name FROM institution_enabled_boards i
    JOIN product_boards b ON b.id=i.board_id
    WHERE i.institution_id=$1 AND i.is_enabled ORDER BY b.board_name`,[institutionId]);
  return rows as {id:string;name:string}[];
}

export async function sectionSeats(c:Client,institution:string,campus:string,ids:string[]){
  const {rows}=await c.query(`SELECT s.id,l.seats,coalesce(d.n,0)+coalesce(a.n,0) AS used
    FROM campus_course_sections s JOIN campus_course_offerings o ON o.id=s.campus_course_offering_id
    LEFT JOIN admission_limits l ON l.institution_id=$1 AND l.campus_id=$2 AND l.section_id=s.id
    LEFT JOIN (SELECT campus_course_section_id AS id,count(*)::int n FROM student_academic_details
      WHERE institution_id=$1 AND campus_id=$2 AND is_current AND is_active AND campus_course_section_id=ANY($3::uuid[]) GROUP BY 1) d ON d.id=s.id
    LEFT JOIN (SELECT section_id AS id,count(*)::int n FROM admission_requests
      WHERE institution_id=$1 AND campus_id=$2 AND status IN ('Reserved','Verified') AND section_id=ANY($3::uuid[]) GROUP BY 1) a ON a.id=s.id
    WHERE o.institution_id=$1 AND o.campus_id=$2 AND s.campus_id=$2 AND s.id=ANY($3::uuid[])`,[institution,campus,ids]);
  return new Map<string,{capacity:number|null;occupied:number}>(rows.map((r:{id:string;seats:number|null;used:number})=>
    [r.id,{capacity:r.seats,occupied:Number(r.used)}]));
}

export async function setSectionDetails(c:Client,institution:string,campus:string,id:string,
  details:{code?:string;name?:string;capacity?:number}){
  const seats=(await sectionSeats(c,institution,campus,[id])).get(id);
  if(!seats || (details.capacity!=null && details.capacity<seats.occupied))return false;
  await c.query(`UPDATE campus_course_sections s SET section_code=$4,section_title=$5
    FROM campus_course_offerings o WHERE o.institution_id=$1 AND o.campus_id=$2 AND s.id=$3
    AND s.campus_id=$2 AND s.campus_course_offering_id=o.id`,[institution,campus,id,details.code||null,details.name||null]);
  if(details.capacity!=null)await capacity(c,{institutionId:institution,campusId:campus},id,details.capacity);
  else await c.query('DELETE FROM admission_limits WHERE institution_id=$1 AND campus_id=$2 AND section_id=$3',[institution,campus,id]);
  return true;
}

// null inherits institution boards; [] explicitly selects none.
export async function saveCampusBoards(c:Client,institution:string,campus:string,boards:string[]|null){
  const site=await c.query('UPDATE campuses SET boards_configured=$3 WHERE institution_id=$1 AND id=$2',
    [institution,campus,boards!==null]);
  if(!site.rowCount)throw new Error('Campus unavailable.');
  await c.query('DELETE FROM campus_enabled_boards WHERE institution_id=$1 AND campus_id=$2',[institution,campus]);
  if(!boards?.length)return;
  const selected=await c.query(`INSERT INTO campus_enabled_boards(institution_id,campus_id,board_id)
    SELECT $1,$2,board_id FROM institution_enabled_boards
    WHERE institution_id=$1 AND is_enabled AND board_id=ANY($3::uuid[])`,[institution,campus,boards]);
  if(selected.rowCount!==boards.length)throw new Error('Select only boards enabled for this institution.');
}

// A section may already own attendance, seat limits or enrollment records.
// Reconcile the enabled offerings without replacing those section IDs.
export async function saveSections(c:Client,institution:string,campus:string,year:string,actor:string|null,
  groups:{courseId:string;sectionNames:string[]}[]){
  const sections=groups.flatMap(g=>g.sectionNames.map((name,i)=>({course:g.courseId,name,position:(i+1)*10})));
  await c.query(`WITH offerings AS (
      SELECT id,course_id FROM campus_course_offerings
      WHERE institution_id=$1 AND campus_id=$2 AND academic_year_id=$3 AND is_enabled AND is_active
    ), requested AS (
      SELECT o.id,o.course_id,x.name,min(x.position) AS position FROM offerings o
      JOIN jsonb_to_recordset($5) x(course uuid,name text,position int) ON x.course=o.course_id
      GROUP BY o.id,o.course_id,x.name
    ), retired AS (
      UPDATE campus_course_sections s SET is_active=false,updated_at=now(),updated_by=$4
      FROM offerings o WHERE s.campus_course_offering_id=o.id AND s.campus_id=$2 AND s.is_active
      AND NOT EXISTS (SELECT FROM requested r WHERE r.id=o.id AND r.name=s.section_name)
    )
    INSERT INTO campus_course_sections AS current_section
      (campus_id,course_id,campus_course_offering_id,section_name,sort_order,is_active,created_by,updated_by)
    SELECT $2,course_id,id,name,position,true,$4,$4 FROM requested
    ON CONFLICT(campus_course_offering_id,section_name) DO UPDATE
      SET sort_order=excluded.sort_order,is_active=true,updated_by=$4,updated_at=now()
      WHERE NOT current_section.is_active OR current_section.sort_order IS DISTINCT FROM excluded.sort_order`,
    [institution,campus,year,actor,JSON.stringify(sections)]);
}

export async function createInstitution(c:Client,actor:{accountId:string;profileId:string},
  p:Profile & {code:string;name:string;shortTitle?:string;institutionType?:string;importActivation?:string},
  state:'DRAFT'|'ONBOARDING'){
  const {rows:[{id}]}=await c.query(`INSERT INTO institutions
    (code,name,title,short_title,legal_name,tagline,logo_url,favicon_url,primary_color,secondary_color,accent_color,
    theme_json,pdf_watermark_text,default_language,timezone,currency_code,otp_login_enabled,is_active,
    launch_state,core_defaults,institution_type,import_activation)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17,$18,$19,true,$20,$21)
    RETURNING id`,[p.code,p.name,p.title||p.name,p.shortTitle||null,p.legalName||null,p.tagline||null,
    p.logoUrl||null,p.faviconUrl||null,p.primaryColor||'#2B9348',p.secondaryColor||'#55A630',p.accentColor||'#1A2C17',
    JSON.stringify(p.themeJson||{}),p.pdfWatermarkText||null,p.defaultLanguage||'en',p.timezone||'Asia/Kolkata',
    p.currencyCode||'INR',p.otpLoginEnabled??(state==='DRAFT'),p.isActive??true,state,p.institutionType||null,p.importActivation||'NONE']);
  await auditProfile(c,actor,id,'INSTITUTION_CREATED');
  return String(id);
}

export async function auditProfile(c:Client,actor:{accountId:string;profileId:string},id:string,event:string){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','INSTITUTION_MANAGEMENT','{}',now())`,[id,actor.accountId,actor.profileId,event]);
}

export async function saveBoards(c:Client,id:string,boards:string[],actor:string){
  const selected=[...new Set(boards)];
  const saved=await c.query(`INSERT INTO institution_enabled_boards(institution_id,board_id,is_enabled,created_by,updated_by)
    SELECT $1,b.id,true,$3,$3 FROM product_boards b WHERE b.id=ANY($2::uuid[]) AND
      (b.is_active OR EXISTS(SELECT FROM institution_enabled_boards m WHERE m.institution_id=$1 AND m.board_id=b.id AND m.is_enabled))
    ON CONFLICT(institution_id,board_id) DO UPDATE SET is_enabled=true,updated_by=$3,updated_at=now()`,
    [id,selected,actor]);
  if(saved.rowCount!==selected.length)throw new Error('Board unavailable. Refresh the form.');
  await c.query(`UPDATE institution_enabled_boards SET is_enabled=false,updated_by=$3,updated_at=now()
    WHERE institution_id=$1 AND is_enabled AND NOT (board_id=ANY($2::uuid[]))`,[id,selected,actor]);
}
