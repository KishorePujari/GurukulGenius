import type {Client} from './people-import.js';
import {SetupConflict} from './onboarding.js';
import {auditProfile} from './institution-profile.js';
import {teachersAt} from './timetable.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

export type Slot={softwareRoleId:string;institutionSubjectId?:string;staffId?:string;
  expectedId?:string|null;validFrom?:string;validTo?:string;remarks?:string};
type Scope={institutionId:string;campusId:string;sectionId:string};
type Role={softwareRoleId:string;roleCode:string;roleType:string};

export async function readAssignments(c:Client,institution:string,section:string){
  return c.query(`SELECT assignment_id,software_role_id,role_code,institution_subject_id,staff_id,
    valid_from::text,valid_to::text,remarks FROM section_assignment_review
    WHERE institution_id=$1 AND section_id=$2 ORDER BY role_code,assignment_id`,[institution,section]);
}

export async function writeAssignments(c:Client,s:Scope,actor:TenantAccessProfile,roles:Role[],changes:Slot[],replace:boolean){
  const {institutionId,campusId,sectionId}=s;
  const lock=await c.query(`SELECT cs.id FROM campus_course_sections cs
    JOIN campus_course_offerings o ON o.id=cs.campus_course_offering_id AND o.campus_id=cs.campus_id
    WHERE o.institution_id=$1 AND cs.campus_id=$2 AND cs.id=$3 FOR UPDATE OF cs`,[institutionId,campusId,sectionId]);
  if(!lock.rowCount)throw new SetupConflict('Section unavailable.');
  const current=(await readAssignments(c,institutionId,sectionId)).rows as Array<{
    software_role_id:string;institution_subject_id:string|null;role_code:string;assignment_id:string;staff_id:string}>;
  const candidates=new Set((await teachersAt(c,s)).map(t=>t.id));
  const key=(role:string,subject?:string|null)=>role+':'+(subject||'');
  const slots=new Map<string,Slot>();
  for(const change of changes){
    const k=key(change.softwareRoleId,change.institutionSubjectId);
    if(slots.has(k))throw new SetupConflict('Choose one teacher per role and subject.');
    if(change.staffId&&!candidates.has(change.staffId))throw new SetupConflict('Choose an active teacher assigned to this campus.');
    const prior=current.filter(r=>key(r.software_role_id,r.institution_subject_id)===k);
    if(!replace&&(prior.length>1||(change.expectedId!==undefined&&change.expectedId!==(prior[0]?.assignment_id??null))))
      throw new SetupConflict('Assignments changed. Reopen the section before saving.');
    slots.set(k,change);
  }
  if(replace)for(const r of current){
    const k=key(r.software_role_id,r.institution_subject_id);
    if(!slots.has(k)&&roles.some(role=>role.softwareRoleId===r.software_role_id))
      slots.set(k,{softwareRoleId:r.software_role_id,institutionSubjectId:r.institution_subject_id??undefined});
  }
  const heads=new Map<string,string|undefined>(current.filter(r=>!r.institution_subject_id).map(r=>[r.role_code,r.staff_id]));
  const byId=new Map(roles.map(r=>[r.softwareRoleId,r.roleCode]));
  for(const slot of slots.values())heads.set(byId.get(slot.softwareRoleId)!,slot.staffId);
  if(heads.get('PRIMARY_CLASS_TEACHER')&&heads.get('PRIMARY_CLASS_TEACHER')===heads.get('CLASS_COORDINATOR'))
    throw new SetupConflict('Class teacher and coordinator must be different.');
  for(const slot of slots.values()){
    const role=byId.get(slot.softwareRoleId);
    const primary=role==='PRIMARY_CLASS_TEACHER',coordinator=role==='CLASS_COORDINATOR';
    const subject=slot.institutionSubjectId||null;
    const params=[institutionId,sectionId,slot.softwareRoleId,subject,actor.accountId];
    await c.query(`UPDATE class_section_staff_assignments SET is_active=false,updated_at=now(),updated_by=$5
      WHERE institution_id=$1 AND campus_course_section_id=$2 AND software_role_id=$3
        AND institution_subject_id IS NOT DISTINCT FROM $4::uuid AND is_active`,params);
    const mirrored=primary||coordinator||role==='SUBJECT_TEACHER';
    // A legacy row can represent class and subject duties simultaneously.
    if(mirrored)await c.query(`UPDATE staff_teaching_assignments a SET
      is_class_teacher=a.is_class_teacher AND NOT $3,
      is_coordinator=a.is_coordinator AND NOT $4,
      institution_subject_id=NULLIF(a.institution_subject_id,$6),
      is_active=(a.is_class_teacher AND NOT $3) OR (a.is_coordinator AND NOT $4)
        OR NULLIF(a.institution_subject_id,$6) IS NOT NULL,updated_at=now(),updated_by=$5
      FROM staff st WHERE st.id=a.staff_id AND st.institution_id=$1 AND a.campus_course_section_id=$2 AND a.is_active
      AND (($3::boolean AND a.is_class_teacher) OR ($4::boolean AND a.is_coordinator) OR a.institution_subject_id=$6)`,
      [institutionId,sectionId,primary,coordinator,actor.accountId,subject]);
    if(!slot.staffId)continue;
    const values=[slot.staffId,slot.validFrom||null,slot.validTo||null,slot.remarks||null];
    await c.query(`INSERT INTO class_section_staff_assignments
      (institution_id,campus_course_section_id,software_role_id,institution_subject_id,created_by,updated_by,
       staff_id,valid_from,valid_to,remarks) VALUES($1,$2,$3,$4,$5,$5,$6,$7,$8,$9)`,[...params,...values]);
    if(mirrored)await c.query(`INSERT INTO staff_teaching_assignments
      (campus_course_section_id,institution_subject_id,is_class_teacher,is_coordinator,created_by,updated_by,
       staff_id,valid_from,valid_to,remarks) VALUES($1,$2,$3,$4,$5,$5,$6,$7,$8,$9)`,
      [sectionId,subject,primary,coordinator,actor.accountId,...values]);
  }
  if(slots.size)await auditProfile(c,actor,institutionId,'SECTION_STAFF_UPDATED');
}
