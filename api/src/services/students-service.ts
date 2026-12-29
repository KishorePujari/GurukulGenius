import * as enrollment from '../repositories/enrollment.js';
import {displayName} from './display-name.js';
import { db } from '../db.js';
import {catalogue,campusState,type Template} from '../repositories/registration-catalogue.js';
import {fieldsFor,templateFor,admissionRequired} from './registration-catalogue.js';
import {designFor} from '../repositories/registration-design.js';
import {designerAccess,mergeModes,type Design} from './registration-design.js';
import {storeRegistration,registrationBoards,type Submission} from '../repositories/registration-answers.js';
import {validateRegistration,value} from './registration-answers.js';
import {linkedStudentIdsForProfile} from '../repositories/timetable.js';
import type {TenantAccessProfile} from './tenant-access-service.js';
import { env } from '../config.js';
import * as medical from '../repositories/school-health.js';
import { assertTenantPermission, hasAnyPermission, resolveTenantAccessFromToken } from './tenant-access-service.js';
import fs from 'node:fs/promises';
import path from 'node:path';

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function cleanDigits(value: unknown): string {
  return cleanText(value).replace(/\D+/g, '');
}

function asDate(value: unknown): string | null {
  const v = cleanText(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

function boolOrNull(value: unknown): boolean | null {
  if (value === true || value === false) return value;
  const v = cleanText(value).toLowerCase();
  if (v === 'true') return true;
  if (v === 'false') return false;
  return null;
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || cleanText(value) === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n;
}

function toArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const v = cleanText(item);
    if (v) out.push(v);
  }
  return Array.from(new Set(out));
}

function maskLast4(value: unknown): string {
  const raw = cleanDigits(value);
  if (!raw) return '';
  const tail = raw.slice(-4);
  return `XXXX-XXXX-${tail}`;
}

function studentPiiSecret(): string {
  const v = cleanText(env.STUDENT_PII_SECRET);
  return v || env.JWT_ACCESS_SECRET;
}

function fullName(firstName: unknown, middleName: unknown, lastName: unknown): string {
  return [cleanText(firstName), cleanText(middleName), cleanText(lastName)].filter(Boolean).join(' ').trim();
}

function resolveInstitutionId(access: { isCompanyRole: boolean; tenantId: string }, requestedInstitutionId?: string): string {
  if (access.isCompanyRole) return cleanText(requestedInstitutionId) || cleanText(access.tenantId);
  return cleanText(access.tenantId);
}

function buildStudentUniqueId(seed?: string): string {
  const suffix = (seed || Math.random().toString(36).slice(2)).replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10);
  return `STU${suffix || '0000000001'}`;
}

function parseImageDataUrl(input: string): { mimeType: string; buffer: Buffer; extension: string } | null {
  const text = cleanText(input);
  const match = text.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  const mimeType = String(match[1] || '').toLowerCase();
  const base64Payload = String(match[2] || '');
  const extension = mimeType === 'image/png'
    ? 'png'
    : mimeType === 'image/webp'
      ? 'webp'
      : (mimeType === 'image/jpg' || mimeType === 'image/jpeg')
        ? 'jpg'
        : '';
  if (!extension) return null;
  const buffer = Buffer.from(base64Payload, 'base64');
  if (!buffer.length) return null;
  return { mimeType, buffer, extension };
}

import {saveFile} from './managed-files.js';
async function persistStudentPhotoById(client:import('../repositories/people-import.js').Client,school:string,campus:string,actor:string,studentId: string, rawPhotoUrl: string): Promise<string> {
  const decoded = parseImageDataUrl(rawPhotoUrl);
  if (!decoded) return cleanText(rawPhotoUrl);

  const maxBytes = 8 * 1024 * 1024;
  if (decoded.buffer.length > maxBytes) throw new Error('Student photo is too large. Max 8MB allowed.');

  const safeId = cleanText(studentId).toLowerCase();
  if (!/^[0-9a-f-]{36}$/.test(safeId)) throw new Error('Invalid student id for photo storage.');

  const url='/uploads/student-photos/'+safeId+'.'+decoded.extension;
  await saveFile(school,actor,url,decoded.buffer,client,campus);
  return url;
}

function canViewSensitiveStudentFields(access: { isCompanyRole: boolean; roleCodes: string[] }): boolean {
  if (access.isCompanyRole) return true;
  const roles = new Set((access.roleCodes || []).map((x) => cleanText(x).toUpperCase()));
  return roles.has('SUPER_ADMIN') || roles.has('CHAIRMAN_FOUNDER');
}

type StudentPayload = {
  revision?:string;
  registration?:unknown;
  studentId?: string;
  institutionId?: string;
  campusId?: string;
  identity?: Record<string, unknown>;
  governmentIds?: Record<string, unknown>;
  social?: Record<string, unknown>;
  contact?: Record<string, unknown>;
  academic?: Record<string, unknown>;
  parents?: Array<Record<string, unknown>>;
  guardians?: Array<Record<string, unknown>>;
  transport?: Record<string, unknown>;
  health?: Record<string, unknown>;
  hostel?: Record<string, unknown>;
  scholarship?: Array<Record<string, unknown>>;
  documents?: Array<Record<string, unknown>>;
  consent?: Record<string, unknown>;
  isActive?: boolean;
};

type StudentFieldPolicyRule = {
  fieldKey: string;
  visible: boolean;
  required: boolean;
  editable: boolean;
  defaultValueJson: Record<string, unknown> | null;
  validationRuleJson: Record<string, unknown> | null;
};

type StudentFieldPolicyOverrideRule = {
  fieldKey: string;
  visibleOverride: boolean | null;
  requiredOverride: boolean | null;
  editableOverride: boolean | null;
  defaultValueOverrideJson: Record<string, unknown> | null;
  validationRuleOverrideJson: Record<string, unknown> | null;
};

function defaultRule(fieldKey:string):StudentFieldPolicyRule {
  return {fieldKey,visible:true,required:false,editable:true,defaultValueJson:null,validationRuleJson:null};
}

function asObjectOrNull(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function rowToSoftwarePolicy(row: Record<string, unknown>): StudentFieldPolicyRule {
  return {
    fieldKey: cleanText(row.field_key),
    visible: Boolean(row.visible),
    required: Boolean(row.required),
    editable: Boolean(row.editable),
    defaultValueJson: asObjectOrNull(row.default_value_json),
    validationRuleJson: asObjectOrNull(row.validation_rule_json)
  };
}

function rowToOverridePolicy(row: Record<string, unknown>): StudentFieldPolicyOverrideRule {
  return {
    fieldKey: cleanText(row.field_key),
    visibleOverride: row.visible_override === null || row.visible_override === undefined ? null : Boolean(row.visible_override),
    requiredOverride: row.required_override === null || row.required_override === undefined ? null : Boolean(row.required_override),
    editableOverride: row.editable_override === null || row.editable_override === undefined ? null : Boolean(row.editable_override),
    defaultValueOverrideJson: asObjectOrNull(row.default_value_override_json),
    validationRuleOverrideJson: asObjectOrNull(row.validation_rule_override_json)
  };
}

function studentManager(actor:TenantAccessProfile){
  return !['PARENT','STUDENT','TEACHER'].includes(actor.roleCode)&&actor.permissions.includes('students.manage');
}

export async function studentsServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'students-service' };
}

export async function listStudentLookups(input: {
  token: string;
  institutionId?: string;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      institutionId: string;
      institutions: Array<{ id: string; name: string }>;
      campuses: Array<{ id: string; name: string }>;
      boards: Array<{ id: string; name: string }>;
      courses: Array<{ id: string; name: string }>;
      academicYears: Array<{ id: string; yearCode: string; displayName: string; isCurrent: boolean }>;
      sections: Array<{ id: string; name: string; courseId: string; campusId: string }>;
    }
  | { ok: false; error: string }
> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['students.view', 'students.manage'],
    errorMessage: 'Not allowed to view students'
  });
  if (!auth.ok) return auth;

  const institutionId = resolveInstitutionId(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };

  const [institutionRows, campusRows, boardRows, courseRows, yearRows, sectionRows] = await Promise.all([
    auth.access.isCompanyRole
      ? db.query(`SELECT id::text AS id, name FROM institutions WHERE is_active = TRUE ORDER BY name ASC`)
      : db.query(`SELECT id::text AS id, name FROM institutions WHERE id = $1::uuid AND is_active = TRUE`, [institutionId]),
    db.query(
      `SELECT id::text AS id, name,CASE WHEN boards_configured THEN ARRAY(
         SELECT m.board_id FROM campus_enabled_boards m WHERE m.institution_id=$1 AND m.campus_id=campuses.id
       ) END AS boards
       FROM campuses
       WHERE institution_id = $1::uuid
         AND id=ANY($2::uuid[])
         AND is_active = TRUE
       ORDER BY name ASC`,
      [institutionId,auth.access.allowedCampusIds]
    ),
    registrationBoards(db,institutionId),
    db.query(
      `SELECT k.id::text, k.course_name,jsonb_agg(jsonb_build_object('campus',o.campus_id,'year',o.academic_year_id)) AS offerings
       FROM institution_courses k JOIN campus_course_offerings o ON o.course_id=k.id AND o.institution_id=k.institution_id
       WHERE k.institution_id=$1 AND k.is_active AND o.is_enabled AND o.is_active AND o.campus_id=ANY($2::uuid[])
       GROUP BY k.id ORDER BY k.sort_order,k.course_name`,
      [institutionId,auth.access.allowedCampusIds]
    ),
    db.query(
      `SELECT id::text AS id, year_code, display_name, is_current
       FROM institution_academic_years
       WHERE institution_id = $1::uuid
         AND is_active = TRUE
       ORDER BY is_current DESC, COALESCE(start_date, DATE '1900-01-01') DESC, year_code DESC`,
      [institutionId]
    ),
    db.query(
      `SELECT
         cs.id::text AS id,
         cs.section_name,
         cco.academic_year_id,
         cco.course_id::text AS course_id,
         cco.campus_id::text AS campus_id
       FROM campus_course_sections cs
       JOIN campus_course_offerings cco
         ON cco.id = cs.campus_course_offering_id
       JOIN campuses c
         ON c.id = cco.campus_id
       WHERE c.institution_id = $1::uuid
         AND c.id=ANY($2::uuid[]) AND c.is_active AND cco.institution_id=$1 AND cs.campus_id=c.id
         AND cs.is_active = TRUE
         AND cco.is_active = TRUE
       ORDER BY cco.campus_id, cco.course_id, cs.sort_order ASC, cs.section_name ASC`,
      [institutionId,auth.access.allowedCampusIds]
    )
  ]);

  return {
    ok: true,
    canManage: studentManager(auth.access),
    institutionId,
    institutions: (institutionRows.rows as Array<{ id?: string; name?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.name || '')
    })),
    campuses: (campusRows.rows as Array<{ id?: string; name?: string;boards?:string[] }>).map((x) => ({
      boardIds:x.boards,
      id: String(x.id || ''),
      name: String(x.name || '')
    })),
    boards: (boardRows.rows as Array<{ id?: string; board_name?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.board_name || '')
    })),
    courses: (courseRows.rows as Array<{ id?: string; course_name?: string;offerings:unknown }>).map((x) => ({
      offerings:x.offerings,
      id: String(x.id || ''),
      name: String(x.course_name || '')
    })),
    academicYears: (yearRows.rows as Array<{ id?: string; year_code?: string; display_name?: string; is_current?: boolean }>).map((x) => ({
      id: String(x.id || ''),
      yearCode: String(x.year_code || ''),
      displayName: String(x.display_name || x.year_code || ''),
      isCurrent: Boolean(x.is_current)
    })),
    sections: (sectionRows.rows as Array<{ id?: string; section_name?: string; course_id?: string; campus_id?: string;academic_year_id:string }>).map((x) => ({
      year:x.academic_year_id,
      id: String(x.id || ''),
      name: String(x.section_name || ''),
      courseId: String(x.course_id || ''),
      campusId: String(x.campus_id || '')
    }))
  };
}

export async function listStudents(input: {
  token: string;
  sectionId?: string;
  institutionId?: string;
  page?: number;
  pageSize?: number;
  search?: string;
  campusId?: string;
  academicYearId?: string;
  isActive?: boolean;
  archived?: boolean;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    targetCampusId: input.campusId,
    anyOf: ['students.view', 'students.manage'],
    errorMessage: 'Not allowed to view students'
  });
  if (!auth.ok) return auth;

  const institutionId = resolveInstitutionId(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.max(5, Math.min(100, Number(input.pageSize || 10)));
  const search = cleanText(input.search).toLowerCase();
  const campusId = cleanText(input.campusId);
  const academicYearId = cleanText(input.academicYearId);

  const params: unknown[] = [institutionId];
  const where: string[] = ['s.institution_id = $1::uuid'];
  if(['PARENT','STUDENT'].includes(auth.access.roleCode)){
    params.push(await linkedStudentIdsForProfile(institutionId,auth.access));
    where.push(`s.id=ANY($${params.length}::uuid[])`);
  }else{
    params.push(auth.access.allowedCampusIds);
    where.push(`s.campus_id = ANY($${params.length}::uuid[])`);
  }
  if(auth.access.roleCode==='TEACHER'){
    params.push(auth.access.accountId);
    where.push(`s.is_active AND NOT s.soft_deleted AND EXISTS (
      SELECT FROM staff st JOIN staff_contacts sc ON sc.staff_id=st.id
      JOIN auth_accounts actor ON actor.id=$${params.length} AND (actor.mobile=sc.mobile_primary OR sc.mobile_lookup=contact_index(actor.mobile))
      WHERE st.institution_id=s.institution_id AND st.is_active AND NOT st.soft_deleted AND (
        EXISTS (SELECT FROM class_section_staff_assignments m WHERE m.staff_id=st.id AND m.institution_id=s.institution_id
          AND m.campus_course_section_id=sad.campus_course_section_id AND m.is_active
          AND current_date BETWEEN coalesce(m.valid_from,current_date) AND coalesce(m.valid_to,current_date))
        OR EXISTS (SELECT FROM staff_teaching_assignments m WHERE m.staff_id=st.id
          AND m.campus_course_section_id=sad.campus_course_section_id AND m.is_active
          AND current_date BETWEEN coalesce(m.valid_from,current_date) AND coalesce(m.valid_to,current_date))))`);
  }
  if (search) {
    params.push(`%${search}%`);
    where.push(`(
      LOWER(COALESCE(s.full_name, '')) LIKE $${params.length}
      OR LOWER(COALESCE(s.admission_number, '')) LIKE $${params.length}
      OR LOWER(COALESCE(s.student_unique_id, '')) LIKE $${params.length}
      OR LOWER(COALESCE(s.student_mobile, '')) LIKE $${params.length}
    )`);
  }
  if (campusId) {
    params.push(campusId);
    where.push(`s.campus_id = $${params.length}::uuid`);
  }
  if (input.sectionId) {
    params.push(input.sectionId);
    where.push(`sad.institution_id=s.institution_id AND sad.campus_course_section_id=$${params.length}::uuid`);
  }
  if (academicYearId) {
    params.push(academicYearId);
    where.push(`sad.academic_year_id = $${params.length}::uuid`);
  }
  if (input.isActive !== undefined) {
    params.push(Boolean(input.isActive));
    where.push(`s.is_active = $${params.length}`);
  }
  if (input.archived === true) where.push('s.soft_deleted = TRUE');
  else where.push('s.soft_deleted = FALSE');

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM students s
     LEFT JOIN student_academic_details sad
       ON sad.student_id = s.id AND sad.institution_id=s.institution_id AND sad.campus_id=s.campus_id
      AND sad.is_current = TRUE
      AND sad.is_active = TRUE
     ${whereSql}`,
    params
  );
  const total = Number((countRes.rows[0] as { total?: number } | undefined)?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const offset = (page - 1) * pageSize;
  params.push(pageSize, offset);

  const listRes = await db.query(
    `SELECT
       s.id::text AS student_id,
       s.updated_at::text AS revision,s.first_name,s.middle_name,s.last_name,sad.board_id,
       CASE WHEN $${params.length+1}::boolean THEN (SELECT jsonb_object_agg(p.parent_type,
         jsonb_build_object('first',p.first_name,'middle',p.middle_name,'last',p.last_name,
           'mobile',CASE WHEN p.mobile_number IS NOT NULL THEN '******'||right(p.mobile_number,4) END))
         FROM student_parents p WHERE p.student_id=s.id) END AS family,
       s.student_unique_id,
       s.admission_number,
       s.full_name,
       s.gender,
       s.date_of_birth::text,
       s.student_mobile,
       s.student_email,
       s.whatsapp_number,
       s.profile_photo_url,
       (SELECT photo_version FROM storage_links WHERE institution_id=s.institution_id AND path=s.profile_photo_url
        AND kind='student-photos' AND detached_at IS NULL) AS photo_version,
       s.is_active,
       s.soft_deleted,
       s.campus_id::text AS campus_id,
       c.name AS campus_name,
       sad.id::text AS academic_id,
       sad.academic_year_id::text AS academic_year_id,
       ay.display_name AS academic_year_name,
       sad.roll_number,
       sad.course_id::text AS course_id,
       ic.course_name,
       sad.campus_course_section_id::text AS campus_course_section_id,
       cs.section_name,
       gid.aadhaar_masked,
       gid.pan_masked
     FROM students s
     LEFT JOIN campuses c
       ON c.id = s.campus_id AND c.institution_id=s.institution_id
     LEFT JOIN student_academic_details sad
       ON sad.student_id = s.id AND sad.institution_id=s.institution_id AND sad.campus_id=s.campus_id
      AND sad.is_current = TRUE
      AND sad.is_active = TRUE
     LEFT JOIN institution_academic_years ay
       ON ay.id = sad.academic_year_id AND ay.institution_id=s.institution_id
     LEFT JOIN institution_courses ic
       ON ic.id = sad.course_id AND ic.institution_id=s.institution_id
     LEFT JOIN campus_course_sections cs
       ON cs.id = sad.campus_course_section_id AND cs.campus_id=s.campus_id
     LEFT JOIN student_government_ids gid
       ON gid.student_id = s.id
     ${whereSql}
     ORDER BY s.updated_at DESC, s.created_at DESC
     LIMIT $${params.length - 1}
     OFFSET $${params.length}`,
    [...params,studentManager(auth.access)]
  );

  return {
    ok: true,
    canManage: studentManager(auth.access),
    page,
    pageSize,
    total,
    totalPages,
    rows: listRes.rows.map((row: any) => ({
      revision:row.revision,boardId:row.board_id,firstName:row.first_name,middleName:row.middle_name,lastName:row.last_name,
      family:row.family,
      studentId: String(row.student_id || ''),
      studentUniqueId: String(row.student_unique_id || ''),
      admissionNumber: String(row.admission_number || ''),
      fullName: String(row.full_name || ''),
      gender: String(row.gender || ''),
      dateOfBirth: row.date_of_birth ? String(row.date_of_birth) : null,
      studentMobile: String(row.student_mobile || ''),
      studentEmail: String(row.student_email || ''),
      whatsappNumber: String(row.whatsapp_number || ''),
      profilePhotoUrl: String(row.profile_photo_url || ''),
      photoVersion: row.photo_version,
      isActive: Boolean(row.is_active),
      softDeleted: Boolean(row.soft_deleted),
      campusId: String(row.campus_id || ''),
      campusName: String(row.campus_name || ''),
      academicYearId: String(row.academic_year_id || ''),
      academicYearName: String(row.academic_year_name || ''),
      rollNumber: String(row.roll_number || ''),
      courseId: String(row.course_id || ''),
      courseName: String(row.course_name || ''),
      sectionId: String(row.campus_course_section_id || ''),
      sectionName: String(row.section_name || ''),
      aadhaarMasked: String(row.aadhaar_masked || ''),
      panMasked: String(row.pan_masked || '')
    }))
  };
}

export async function upsertStudent(input: {
  token: string;
  payload: StudentPayload;
}): Promise<{ ok: true; studentId: string } | { ok: false; error: string }> {
  const payload = (input.payload || {}) as StudentPayload;
  const destination=cleanText(payload.campusId||payload.academic?.campusId);
  if(!destination||payload.academic?.campusId&&destination!==payload.academic.campusId)
    return {ok:false,error:'Invalid campus selection'};
  const auth = await assertTenantPermission({
    token: input.token,
    targetCampusId:destination,
    targetInstitutionId: payload.institutionId,
    anyOf: ['students.manage'],
    errorMessage: 'Not allowed to manage students'
  });
  if (!auth.ok) return auth;

  if(!studentManager(auth.access))return {ok:false,error:'Not allowed to manage students'};
  const institutionId = resolveInstitutionId(auth.access, payload.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };

  const studentId = cleanText(payload.studentId);
  const identity = payload.identity || {};
  const govt = payload.governmentIds || {};
  const social = payload.social || {};
  const contact = payload.contact || {};
  const academic = payload.academic || {};
  const transport = payload.transport || {};
  const health = Object.fromEntries(Object.entries(payload.health || {}).filter(([,v])=>v!=null && v!==''));
  const hasHealth = Object.keys(health).length>0;
  if(hasHealth && auth.access.disabledFeatures.has('HEALTH_RECORDS'))
    return {ok:false,error:'Medical intake is disabled for this institution.'};
  if(hasHealth && medical.secret().length<32)return {ok:false,error:'Configure HEALTH_RECORD_SECRET before saving medical intake.'};
  const hostel = payload.hostel || {};
  const consent = payload.consent || {};
  const actorAccountId = cleanText(auth.access.accountId) || null;

  const firstName = displayName(identity.firstName);
  const middleName = displayName(identity.middleName) || null;
  const lastName = displayName(identity.lastName) || null;
  const computedFullName = fullName(firstName, middleName, lastName);
  if (!firstName) return { ok: false, error: 'First name is required' };

  const aadhaarRaw = cleanDigits(govt.aadhaarNumber);
  const panRaw = cleanText(govt.pan);
  const passportRaw = cleanText(govt.passportNumber);
  const voterRaw = cleanText(govt.voterId);
  const secret = studentPiiSecret();

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const site={institutionId,campusId:destination};
    await enrollment.lock(client,site);
    const old=studentId?await enrollment.student(client,site,studentId):null;
    if(studentId&&!old)throw Error('Student not found for this campus. Use Student Lifecycle for transfers.');
    if(payload.revision&&payload.revision!==old?.revision)throw Error('Student changed. Refresh and reopen the record.');
    await enrollment.checkAdmissionNumber(client,site,studentId,cleanText(identity.admissionNumber));
    const year=cleanText(academic.academicYearId);
    const course=cleanText(academic.courseId),section=cleanText(academic.sectionId);
    const offering=cleanText(academic.campusCourseOfferingId);
    const roll=(cleanText(academic.rollNumber)||(year?cleanText(old?.roll):'')).toUpperCase();
    let target:enrollment.Section|undefined;
    if(year||course||section||offering||roll){
      if(!year||!course)throw Error('Choose the academic year and class before allocating a student.');
      if(old?.year&&old.year!==year)throw Error('Use Student Lifecycle to change academic year.');
      const choices=(await enrollment.sections(client,site,true,undefined,year))
        .filter(t=>t.courseId===course&&(!offering||t.offering===offering));
      if(!section&&choices.some(t=>!t.classOnly))throw Error('Choose a section for this class.');
      target=choices.find(t=>t.classOnly?!section:t.id===section);
      if(!target)throw Error('Not authorized for this academic selection');
      const same=old?.year===year&&old.courseId===course&&(old.section||'')===section;
      if(!same&&target.seats!==null&&target.used>=target.seats)throw Error('No seats available. Choose another class or section.');
      if(roll&&!/^[A-Z0-9][A-Z0-9./_-]{0,39}$/.test(roll)&&roll!==old?.roll?.toUpperCase())throw Error('Invalid roll number.');
      await enrollment.checkRoll(client,site,studentId||null,target,roll);
    }
    let resolvedStudentId = studentId;
    let entry:Submission|undefined;
    const {rows:boards}=await registrationBoards(client,institutionId,destination);
    if(academic.boardId&&!boards.some((b:{id:string})=>b.id===academic.boardId))throw Error('Choose a board enabled for this campus.');
    if(!studentId){
      const board=cleanText(academic.boardId)||(boards.length===1?boards[0].id:'');
      const policy=await resolveRegistration(client,institutionId,destination,board);
      if(!policy.ok)throw Error(policy.error);
      if(policy.publishedRevision){
        if(boards.length>1&&!board&&policy.rules.some(f=>f.fieldKey==='academic.boardId'&&f.visible&&f.editable))
          throw Error('Select the education board.');
        const fields=policy.rules.filter(f=>f.stage&&f.inputType!=='document'&&!(target?.classOnly&&f.fieldKey==='academic.sectionId')&&!["identity.bloodGroup","academic.institutionId","academic.campusId","identity.fullName","object"].includes(f.fieldKey));
        const fixed:Record<string,string>={};
        for(const f of fields){
          if(f.fieldKey.startsWith('custom.')||/^(identity\.(motherTongue|nameKannada|nameTelugu)|academic\.(firstLanguage|secondLanguage|thirdLanguage|previousUdiseCode)|parents\.guardian\..+|governmentIds\.(pen|apaar|sats|childInfo|isms)|consent\.apaar)$/.test(f.fieldKey))continue;
          fixed[f.fieldKey]='';
          const [group,key,leaf]=f.fieldKey.split('.');
          const source=group==='parents'?payload.parents?.find(p=>p.parentType===key.toUpperCase()):
            (payload as Record<string,Record<string,unknown>>)[group];
          if(source&&Object.hasOwn(source,leaf||key))fixed[f.fieldKey]=value(source[leaf||key]);
        }
        fixed['social.nationality']=value(identity.nationality);
        entry=validateRegistration(policy.publishedRevision,fields,payload.registration,fixed);
      }
    }
    let finalPhotoUrl = cleanText(identity.photoUrl);
    if (resolvedStudentId) {
      const updateRes = await client.query(
        `UPDATE students
         SET campus_id = NULLIF($1, '')::uuid,
             admission_number = COALESCE(NULLIF($2, ''),admission_number),
             first_name = $3,
             middle_name = COALESCE(NULLIF($4, ''),middle_name),
             last_name = COALESCE(NULLIF($5, ''),last_name),
             full_name = $6,
             gender = COALESCE(NULLIF($7, ''),gender),
             date_of_birth = COALESCE(NULLIF($8, '')::date,date_of_birth),
             blood_group = COALESCE(NULLIF($9, ''),blood_group),
             profile_photo_url = COALESCE(NULLIF($10, ''),profile_photo_url),
             nationality = COALESCE(NULLIF($11, ''),nationality),
             student_mobile = COALESCE(NULLIF($12, ''),student_mobile),
             import_mobile_cipher = CASE WHEN NULLIF($12,'') IS NULL THEN import_mobile_cipher END,
             import_mobile_mask = CASE WHEN NULLIF($12,'') IS NULL THEN import_mobile_mask END,
             import_mobile_lookup = CASE WHEN NULLIF($12,'') IS NULL THEN import_mobile_lookup END,
             student_email = COALESCE(NULLIF($13, ''),student_email),
             whatsapp_number = COALESCE(NULLIF($14, ''),whatsapp_number),
             is_active = COALESCE($15, is_active),
             updated_by = NULLIF($16, '')::uuid,
             updated_at = NOW()
         WHERE id = $17::uuid
           AND institution_id = $18::uuid
           AND campus_id=ANY($19::uuid[])
         RETURNING id::text AS student_id`,
        [
          destination,
          cleanText(identity.admissionNumber),
          firstName,
          middleName,
          lastName,
          computedFullName,
          cleanText(identity.gender),
          asDate(identity.dateOfBirth),
          cleanText(identity.bloodGroup),
          finalPhotoUrl,
          cleanText(identity.nationality),
          cleanDigits(identity.studentMobile),
          cleanText(identity.studentEmail).toLowerCase(),
          cleanDigits(identity.whatsappNumber),
          payload.isActive ?? null,
          actorAccountId,
          resolvedStudentId,
          institutionId,auth.access.roleCode==='CAMPUS_ADMIN'?[destination]:auth.access.allowedCampusIds
        ]
      );
      if (!updateRes.rowCount) throw new Error('Student not found for institution');
      resolvedStudentId = String((updateRes.rows[0] as any).student_id || resolvedStudentId);
    } else {
      const uniqueId = cleanText(identity.studentUniqueId) || buildStudentUniqueId(Date.now().toString(36));
      const insertRes = await client.query(
        `INSERT INTO students (
          institution_id, campus_id, student_unique_id, admission_number,
          first_name, middle_name, last_name, full_name, gender, date_of_birth, blood_group, profile_photo_url,
          nationality, student_mobile, student_email, whatsapp_number,
          is_active, soft_deleted, created_by, updated_by, created_at, updated_at
        ) VALUES (
          $1::uuid, NULLIF($2, '')::uuid, $3, NULLIF($4, ''),
          $5, NULLIF($6, ''), NULLIF($7, ''), $8, NULLIF($9, ''), NULLIF($10, '')::date, NULLIF($11, ''), NULLIF($12, ''),
          NULLIF($13, ''), NULLIF($14, ''), NULLIF($15, ''), NULLIF($16, ''),
          COALESCE($17, TRUE), FALSE, NULLIF($18, '')::uuid, NULLIF($19, '')::uuid, NOW(), NOW()
        )
        RETURNING id::text AS student_id`,
        [
          institutionId,
          destination,
          uniqueId,
          cleanText(identity.admissionNumber),
          firstName,
          middleName,
          lastName,
          computedFullName,
          cleanText(identity.gender),
          asDate(identity.dateOfBirth),
          cleanText(identity.bloodGroup),
          finalPhotoUrl,
          cleanText(identity.nationality),
          cleanDigits(identity.studentMobile),
          cleanText(identity.studentEmail).toLowerCase(),
          cleanDigits(identity.whatsappNumber),
          payload.isActive === undefined ? true : Boolean(payload.isActive),
          actorAccountId,
          actorAccountId
        ]
      );
      resolvedStudentId = String((insertRes.rows[0] as any).student_id || '');
    }

    if (finalPhotoUrl) {
      const storedPhotoUrl = await persistStudentPhotoById(client,institutionId,destination,auth.access.accountId,resolvedStudentId, finalPhotoUrl);
      if (storedPhotoUrl !== finalPhotoUrl) {
        finalPhotoUrl = storedPhotoUrl;
        await client.query(
          `UPDATE students
           SET profile_photo_url = NULLIF($1, ''),
               updated_by = NULLIF($2, '')::uuid,
               updated_at = NOW()
           WHERE id = $3::uuid
             AND institution_id = $4::uuid`,
          [finalPhotoUrl, actorAccountId, resolvedStudentId, institutionId]
        );
      }
    }

    await client.query(
      `INSERT INTO student_government_ids (
        student_id, aadhaar_encrypted, aadhaar_masked, aadhaar_name, aadhaar_verified, aadhaar_linked_mobile,
        pan_encrypted, pan_masked, passport_encrypted, passport_masked, voter_id_encrypted, voter_id_masked,
        created_by, updated_by, created_at, updated_at
      ) VALUES (
        $1::uuid,
        CASE WHEN NULLIF($2, '') IS NULL THEN NULL ELSE pgp_sym_encrypt($2, $3) END,
        NULLIF($4, ''),
        NULLIF($5, ''),
        COALESCE($6, FALSE),
        NULLIF($7, ''),
        CASE WHEN NULLIF($8, '') IS NULL THEN NULL ELSE pgp_sym_encrypt($8, $3) END,
        NULLIF($9, ''),
        CASE WHEN NULLIF($10, '') IS NULL THEN NULL ELSE pgp_sym_encrypt($10, $3) END,
        NULLIF($11, ''),
        CASE WHEN NULLIF($12, '') IS NULL THEN NULL ELSE pgp_sym_encrypt($12, $3) END,
        NULLIF($13, ''),
        NULLIF($14, '')::uuid,
        NULLIF($14, '')::uuid,
        NOW(),
        NOW()
      )
      ON CONFLICT (student_id) DO UPDATE
        SET aadhaar_encrypted = COALESCE(EXCLUDED.aadhaar_encrypted,student_government_ids.aadhaar_encrypted),
            aadhaar_masked = COALESCE(EXCLUDED.aadhaar_masked,student_government_ids.aadhaar_masked),
            aadhaar_name = COALESCE(EXCLUDED.aadhaar_name,student_government_ids.aadhaar_name),
            aadhaar_verified = COALESCE($6,student_government_ids.aadhaar_verified),
            aadhaar_linked_mobile = COALESCE(EXCLUDED.aadhaar_linked_mobile,student_government_ids.aadhaar_linked_mobile),
            pan_encrypted = COALESCE(EXCLUDED.pan_encrypted,student_government_ids.pan_encrypted),
            pan_masked = COALESCE(EXCLUDED.pan_masked,student_government_ids.pan_masked),
            passport_encrypted = COALESCE(EXCLUDED.passport_encrypted,student_government_ids.passport_encrypted),
            passport_masked = COALESCE(EXCLUDED.passport_masked,student_government_ids.passport_masked),
            voter_id_encrypted = COALESCE(EXCLUDED.voter_id_encrypted,student_government_ids.voter_id_encrypted),
            voter_id_masked = COALESCE(EXCLUDED.voter_id_masked,student_government_ids.voter_id_masked),
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()`,
      [
        resolvedStudentId,
        aadhaarRaw,
        secret,
        maskLast4(aadhaarRaw),
        cleanText(govt.aadhaarName),
        boolOrNull(govt.aadhaarVerified),
        cleanDigits(govt.aadhaarLinkedMobile),
        panRaw.toUpperCase(),
        panRaw ? `XXXX-${panRaw.slice(-4).toUpperCase()}` : '',
        passportRaw.toUpperCase(),
        passportRaw ? `XXXX-${passportRaw.slice(-4).toUpperCase()}` : '',
        voterRaw.toUpperCase(),
        voterRaw ? `XXXX-${voterRaw.slice(-4).toUpperCase()}` : '',
        actorAccountId
      ]
    );

    await client.query(
      `INSERT INTO student_social_details (
        student_id, religion, caste, category, sub_caste, minority_status, economically_weaker_section, disability_status,
        disability_type, rte_beneficiary, income_certificate_number, caste_certificate_number, created_by, updated_by, created_at, updated_at
      ) VALUES (
        $1::uuid, NULLIF($2, ''), NULLIF($3, ''), NULLIF($4, ''), NULLIF($5, ''), $6, $7, $8, NULLIF($9, ''),
        $10, NULLIF($11, ''), NULLIF($12, ''), NULLIF($13, '')::uuid, NULLIF($13, '')::uuid, NOW(), NOW()
      )
      ON CONFLICT (student_id) DO UPDATE
        SET religion = COALESCE(EXCLUDED.religion,student_social_details.religion),
            caste = COALESCE(EXCLUDED.caste,student_social_details.caste),
            category = COALESCE(EXCLUDED.category,student_social_details.category),
            sub_caste = COALESCE(EXCLUDED.sub_caste,student_social_details.sub_caste),
            minority_status = COALESCE(EXCLUDED.minority_status,student_social_details.minority_status),
            economically_weaker_section = COALESCE(EXCLUDED.economically_weaker_section,student_social_details.economically_weaker_section),
            disability_status = COALESCE(EXCLUDED.disability_status,student_social_details.disability_status),
            disability_type = COALESCE(EXCLUDED.disability_type,student_social_details.disability_type),
            rte_beneficiary = COALESCE(EXCLUDED.rte_beneficiary,student_social_details.rte_beneficiary),
            income_certificate_number = COALESCE(EXCLUDED.income_certificate_number,student_social_details.income_certificate_number),
            caste_certificate_number = COALESCE(EXCLUDED.caste_certificate_number,student_social_details.caste_certificate_number),
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()`,
      [
        resolvedStudentId,
        cleanText(social.religion),
        cleanText(social.caste),
        cleanText(social.category).toUpperCase(),
        cleanText(social.subCaste),
        boolOrNull(social.minorityStatus),
        boolOrNull(social.economicallyWeakerSection),
        boolOrNull(social.disabilityStatus),
        cleanText(social.disabilityType),
        boolOrNull(social.rteBeneficiary),
        cleanText(social.incomeCertificateNumber),
        cleanText(social.casteCertificateNumber),
        actorAccountId
      ]
    );

    await client.query(
      `INSERT INTO student_contacts (
        student_id,
        current_address_line1, current_address_line2, current_city, current_district, current_state, current_pincode, current_country,
        permanent_address_line1, permanent_address_line2, permanent_city, permanent_district, permanent_state, permanent_pincode, permanent_country,
        created_by, updated_by, created_at, updated_at
      ) VALUES (
        $1::uuid,
        NULLIF($2, ''), NULLIF($3, ''), NULLIF($4, ''), NULLIF($5, ''), NULLIF($6, ''), NULLIF($7, ''), NULLIF($8, ''),
        NULLIF($9, ''), NULLIF($10, ''), NULLIF($11, ''), NULLIF($12, ''), NULLIF($13, ''), NULLIF($14, ''), NULLIF($15, ''),
        NULLIF($16, '')::uuid, NULLIF($16, '')::uuid, NOW(), NOW()
      )
      ON CONFLICT (student_id) DO UPDATE
        SET current_address_line1 = COALESCE(EXCLUDED.current_address_line1,student_contacts.current_address_line1),
            current_address_line2 = COALESCE(EXCLUDED.current_address_line2,student_contacts.current_address_line2),
            current_city = COALESCE(EXCLUDED.current_city,student_contacts.current_city),
            current_district = COALESCE(EXCLUDED.current_district,student_contacts.current_district),
            current_state = COALESCE(EXCLUDED.current_state,student_contacts.current_state),
            current_pincode = COALESCE(EXCLUDED.current_pincode,student_contacts.current_pincode),
            current_country = COALESCE(EXCLUDED.current_country,student_contacts.current_country),
            permanent_address_line1 = COALESCE(EXCLUDED.permanent_address_line1,student_contacts.permanent_address_line1),
            permanent_address_line2 = COALESCE(EXCLUDED.permanent_address_line2,student_contacts.permanent_address_line2),
            permanent_city = COALESCE(EXCLUDED.permanent_city,student_contacts.permanent_city),
            permanent_district = COALESCE(EXCLUDED.permanent_district,student_contacts.permanent_district),
            permanent_state = COALESCE(EXCLUDED.permanent_state,student_contacts.permanent_state),
            permanent_pincode = COALESCE(EXCLUDED.permanent_pincode,student_contacts.permanent_pincode),
            permanent_country = COALESCE(EXCLUDED.permanent_country,student_contacts.permanent_country),
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()`,
      [
        resolvedStudentId,
        cleanText(contact.currentAddressLine1),
        cleanText(contact.currentAddressLine2),
        cleanText(contact.currentCity),
        cleanText(contact.currentDistrict),
        cleanText(contact.currentState),
        cleanText(contact.currentPincode),
        cleanText(contact.currentCountry),
        cleanText(contact.permanentAddressLine1),
        cleanText(contact.permanentAddressLine2),
        cleanText(contact.permanentCity),
        cleanText(contact.permanentDistrict),
        cleanText(contact.permanentState),
        cleanText(contact.permanentPincode),
        cleanText(contact.permanentCountry),
        actorAccountId
      ]
    );

    if(target){
      if(old?.enrollment&&!old.year)
        await client.query(`UPDATE student_academic_details SET academic_year_id=$3
          WHERE student_id=$1 AND institution_id=$2 AND is_current AND is_active AND academic_year_id IS NULL`,
          [resolvedStudentId,institutionId,year]);
      const academicWrite=await client.query(
      `INSERT INTO student_academic_details (
        student_id, academic_year_id, institution_id, campus_id, board_id, course_id, campus_course_offering_id, campus_course_section_id,
        roll_number, stream, electives, medium_of_instruction, admission_date, admission_type, admission_category,
        previous_school_name, previous_school_board, tc_number, tc_date, previous_year_marks_percent, is_current, is_active,
        created_by, updated_by, created_at, updated_at
      ) VALUES (
        $1::uuid, NULLIF($2, '')::uuid, $3::uuid, NULLIF($4, '')::uuid, NULLIF($5, '')::uuid, NULLIF($6, '')::uuid, NULLIF($7, '')::uuid, NULLIF($8, '')::uuid,
        NULLIF($9, ''), NULLIF($10, ''), $11::text[], NULLIF($12, ''), NULLIF($13, '')::date, NULLIF($14, ''), NULLIF($15, ''),
        NULLIF($16, ''), NULLIF($17, ''), NULLIF($18, ''), NULLIF($19, '')::date, $20, TRUE, TRUE,
        NULLIF($21, '')::uuid, NULLIF($21, '')::uuid, NOW(), NOW()
      )
      ON CONFLICT (student_id, academic_year_id) DO UPDATE
        SET institution_id = EXCLUDED.institution_id,
            campus_id = EXCLUDED.campus_id,
            board_id = COALESCE(EXCLUDED.board_id,student_academic_details.board_id),
            course_id = EXCLUDED.course_id,
            campus_course_offering_id = EXCLUDED.campus_course_offering_id,
            campus_course_section_id = EXCLUDED.campus_course_section_id,
            roll_number = COALESCE(EXCLUDED.roll_number,student_academic_details.roll_number),
            stream = COALESCE(EXCLUDED.stream,student_academic_details.stream),
            electives = CASE WHEN cardinality(EXCLUDED.electives)>0 THEN EXCLUDED.electives ELSE student_academic_details.electives END,
            medium_of_instruction = COALESCE(EXCLUDED.medium_of_instruction,student_academic_details.medium_of_instruction),
            admission_date = COALESCE(EXCLUDED.admission_date,student_academic_details.admission_date),
            admission_type = COALESCE(EXCLUDED.admission_type,student_academic_details.admission_type),
            admission_category = COALESCE(EXCLUDED.admission_category,student_academic_details.admission_category),
            previous_school_name = COALESCE(EXCLUDED.previous_school_name,student_academic_details.previous_school_name),
            previous_school_board = COALESCE(EXCLUDED.previous_school_board,student_academic_details.previous_school_board),
            tc_number = COALESCE(EXCLUDED.tc_number,student_academic_details.tc_number),
            tc_date = COALESCE(EXCLUDED.tc_date,student_academic_details.tc_date),
            previous_year_marks_percent = COALESCE(EXCLUDED.previous_year_marks_percent,student_academic_details.previous_year_marks_percent),
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()
        WHERE student_academic_details.institution_id=EXCLUDED.institution_id
          AND student_academic_details.campus_id=EXCLUDED.campus_id
          AND student_academic_details.is_current AND student_academic_details.is_active`,
      [
        resolvedStudentId,
        cleanText(academic.academicYearId),
        institutionId,
        cleanText(payload.campusId || academic.campusId),
        cleanText(academic.boardId),
        cleanText(academic.courseId),
        target.offering,
        cleanText(academic.sectionId),
        roll,
        cleanText(academic.stream),
        toArray(academic.electives),
        cleanText(academic.mediumOfInstruction),
        asDate(academic.admissionDate),
        cleanText(academic.admissionType).toUpperCase(),
        cleanText(academic.admissionCategory),
        cleanText(academic.previousSchoolName),
        cleanText(academic.previousSchoolBoard),
        cleanText(academic.tcNumber),
        asDate(academic.tcDate),
        numberOrNull(academic.previousYearMarksPercent),
        actorAccountId
      ]
    );

      if(!academicWrite.rowCount)throw Error('Not authorized to overwrite historical enrollment');
      if(!old?.enrollment||old.courseId!==course||(old.section||'')!==section||(old.roll||'')!==roll)
        await enrollment.event(client,site,resolvedStudentId,auth.access,old?.enrollment?'Reallocated':'Enrolled',{
          previous:old?.enrollment?{course:old.course,label:old.label,term:old.term,roll:old.roll}:null,
          next:{course:target.course,label:target.label,term:target.term,roll,offering:target.offering,section:section||null}
        });
    }

    const parentList = Array.isArray(payload.parents) ? payload.parents : [];
    for (const parent of parentList) {
      const parentType = cleanText(parent.parentType).toUpperCase();
      if (parentType !== 'FATHER' && parentType !== 'MOTHER') continue;
      const pFirst = displayName(parent.firstName);
      const pMiddle = displayName(parent.middleName) || null;
      const pLast = displayName(parent.lastName) || null;
      const pFull = fullName(pFirst, pMiddle, pLast);
      if (!Object.entries(parent).some(([key,value])=>key!=='parentType' && cleanText(value))) continue;
      const phone=cleanDigits(parent.mobileNumber);
      if(phone&&!pFull)throw Error('Enter the parent name with their mobile number.');
      if(phone&&env.STUDENT_PII_SECRET.trim().length<32)throw Error('Parent contact encryption is not configured.');
      const pAadhaar = cleanDigits(parent.aadhaarNumber);
      const pPan = cleanText(parent.pan).toUpperCase();
      await client.query(
        `INSERT INTO student_parents (
          student_id, parent_type, first_name, middle_name, last_name, full_name, mobile_number, imported_mobile, mobile_lookup, email,
          occupation, employer_name, qualification, annual_income,
          aadhaar_encrypted, aadhaar_masked, pan_encrypted, pan_masked,
          created_by, updated_by, created_at, updated_at
        ) VALUES (
          $1::uuid, $2, NULLIF($3, ''), NULLIF($4, ''), NULLIF($5, ''), NULLIF($6, ''),
          CASE WHEN $7<>'' THEN '******'||right($7,4) END,pgp_sym_encrypt(NULLIF($7,''),$14),
          contact_index(NULLIF($7,'')),NULLIF($8, ''),
          NULLIF($9, ''), NULLIF($10, ''), NULLIF($11, ''), $12,
          CASE WHEN NULLIF($13, '') IS NULL THEN NULL ELSE pgp_sym_encrypt($13, $14) END, NULLIF($15, ''),
          CASE WHEN NULLIF($16, '') IS NULL THEN NULL ELSE pgp_sym_encrypt($16, $14) END, NULLIF($17, ''),
          NULLIF($18, '')::uuid, NULLIF($18, '')::uuid, NOW(), NOW()
        )
        ON CONFLICT (student_id, parent_type) DO UPDATE
          SET first_name = COALESCE(EXCLUDED.first_name,student_parents.first_name),
              middle_name = COALESCE(EXCLUDED.middle_name,student_parents.middle_name),
              last_name = COALESCE(EXCLUDED.last_name,student_parents.last_name),
              full_name = COALESCE(EXCLUDED.full_name,student_parents.full_name),
              mobile_number = COALESCE(EXCLUDED.mobile_number,student_parents.mobile_number),
              imported_mobile = COALESCE(EXCLUDED.imported_mobile,student_parents.imported_mobile),
              mobile_lookup = COALESCE(EXCLUDED.mobile_lookup,student_parents.mobile_lookup),
              email = COALESCE(EXCLUDED.email,student_parents.email),
              occupation = COALESCE(EXCLUDED.occupation,student_parents.occupation),
              employer_name = COALESCE(EXCLUDED.employer_name,student_parents.employer_name),
              qualification = COALESCE(EXCLUDED.qualification,student_parents.qualification),
              annual_income = COALESCE(EXCLUDED.annual_income,student_parents.annual_income),
              aadhaar_encrypted = COALESCE(EXCLUDED.aadhaar_encrypted,student_parents.aadhaar_encrypted),
              aadhaar_masked = COALESCE(EXCLUDED.aadhaar_masked,student_parents.aadhaar_masked),
              pan_encrypted = COALESCE(EXCLUDED.pan_encrypted,student_parents.pan_encrypted),
              pan_masked = COALESCE(EXCLUDED.pan_masked,student_parents.pan_masked),
              updated_by = EXCLUDED.updated_by,
              updated_at = NOW()`,
        [
          resolvedStudentId,
          parentType,
          pFirst,
          pMiddle,
          pLast,
          pFull,
          phone,
          cleanText(parent.email).toLowerCase(),
          cleanText(parent.occupation),
          cleanText(parent.employerName),
          cleanText(parent.qualification),
          numberOrNull(parent.annualIncome),
          pAadhaar,
          secret,
          maskLast4(pAadhaar),
          pPan,
          pPan ? `XXXX-${pPan.slice(-4)}` : '',
          actorAccountId
        ]
      );
    }

    await client.query(
      `INSERT INTO student_transport (
        student_id, transport_required, route_id, pickup_point, drop_point, bus_id, rfid_card_number, commute_type,
        created_by, updated_by, created_at, updated_at
      ) VALUES (
        $1::uuid, COALESCE($2, FALSE), NULLIF($3, '')::uuid, NULLIF($4, ''), NULLIF($5, ''), NULLIF($6, '')::uuid, NULLIF($7, ''), NULLIF($8, ''),
        NULLIF($9, '')::uuid, NULLIF($9, '')::uuid, NOW(), NOW()
      )
      ON CONFLICT (student_id) DO UPDATE
        SET transport_required = COALESCE($2,student_transport.transport_required),
            route_id = COALESCE(EXCLUDED.route_id,student_transport.route_id),
            pickup_point = COALESCE(EXCLUDED.pickup_point,student_transport.pickup_point),
            drop_point = COALESCE(EXCLUDED.drop_point,student_transport.drop_point),
            bus_id = COALESCE(EXCLUDED.bus_id,student_transport.bus_id),
            rfid_card_number = COALESCE(EXCLUDED.rfid_card_number,student_transport.rfid_card_number),
            commute_type = COALESCE(EXCLUDED.commute_type,student_transport.commute_type),
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()`,
      [
        resolvedStudentId,
        boolOrNull(transport.transportRequired),
        cleanText(transport.routeId),
        cleanText(transport.pickupPoint),
        cleanText(transport.dropPoint),
        cleanText(transport.busId),
        cleanText(transport.rfidCardNumber),
        cleanText(transport.commuteType).toUpperCase(),
        actorAccountId
      ]
    );

    if(hasHealth)await medical.intake(client,institutionId,resolvedStudentId,auth.access,health);

    await client.query(
      `INSERT INTO student_hostel (
        student_id, hostel_required, room_number, warden_staff_id, mess_type, guardian_local_contact,
        created_by, updated_by, created_at, updated_at
      ) VALUES (
        $1::uuid, COALESCE($2, FALSE), NULLIF($3, ''), NULLIF($4, '')::uuid, NULLIF($5, ''), NULLIF($6, ''),
        NULLIF($7, '')::uuid, NULLIF($7, '')::uuid, NOW(), NOW()
      )
      ON CONFLICT (student_id) DO UPDATE
        SET hostel_required = COALESCE($2,student_hostel.hostel_required),
            room_number = COALESCE(EXCLUDED.room_number,student_hostel.room_number),
            warden_staff_id = COALESCE(EXCLUDED.warden_staff_id,student_hostel.warden_staff_id),
            mess_type = COALESCE(EXCLUDED.mess_type,student_hostel.mess_type),
            guardian_local_contact = COALESCE(EXCLUDED.guardian_local_contact,student_hostel.guardian_local_contact),
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()`,
      [
        resolvedStudentId,
        boolOrNull(hostel.hostelRequired),
        cleanText(hostel.roomNumber),
        cleanText(hostel.wardenStaffId),
        cleanText(hostel.messType).toUpperCase(),
        cleanText(hostel.guardianLocalContact),
        actorAccountId
      ]
    );

    const consentGiven = boolOrNull(consent.sensitiveDataConsent);
    if (consentGiven !== null) {
      await client.query(
        `INSERT INTO student_consent_logs (
          student_id, consent_type, consent_given, consent_text, consent_source, consented_by_account_id, consented_at, created_at
        ) VALUES (
          $1::uuid, 'SENSITIVE_ID_PROCESSING', $2, NULLIF($3, ''), NULLIF($4, ''), NULLIF($5, '')::uuid, NOW(), NOW()
        )`,
        [
          resolvedStudentId,
          consentGiven,
          cleanText(consent.consentText),
          cleanText(consent.source) || 'ADMISSION_FORM',
          actorAccountId
        ]
      );
    }

    await enrollment.audit(client,site,auth.access,studentId?'Student_updated':'Student_created',resolvedStudentId);
    if(entry)await storeRegistration(client,{institutionId,campusId:destination},resolvedStudentId,entry);
    await client.query('COMMIT');
    return { ok: true, studentId: resolvedStudentId };
  } catch (err: any) {
    await client.query('ROLLBACK');
    if(err?.code==='23505')return {ok:false,error:'A student with these details already exists. Review the admission number and class.'};
    if(err?.code)return {ok:false,error:'Unable to save. Check the student details and class allocation.'};
    const msg = cleanText(err?.message || 'Failed to save student');
    if (msg.toLowerCase().includes('does not exist')) {
      return { ok: false, error: 'Student tables not found. Please run latest migrations.' };
    }
    return { ok: false, error: msg };
  } finally {
    client.release();
  }
}

export async function getStudentSensitiveDetails(input: {
  token: string;
  institutionId?: string;
  studentId: string;
  reason: string;
}): Promise<
  | {
      ok: true;
      student: {
        registration:Submission|null;
        studentId: string;
        fullName: string;
        aadhaarMasked: string;
        aadhaarNumber: string | null;
        panMasked: string;
        panNumber: string | null;
        passportMasked: string;
        passportNumber: string | null;
        voterIdMasked: string;
        voterIdNumber: string | null;
      };
      parents: Array<{
        parentType: string;
        fullName: string;
        aadhaarMasked: string;
        aadhaarNumber: string | null;
        panMasked: string;
        panNumber: string | null;
      }>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token,targetInstitutionId:input.institutionId });
  if (!resolved.ok) return resolved;
  if (!hasAnyPermission(resolved.access.permissions, ['students.view', 'students.manage'])) {
    return { ok: false, error: 'Not allowed to view students' };
  }
  if (!canViewSensitiveStudentFields(resolved.access)) {
    return { ok: false, error: 'Not authorized to view sensitive student fields' };
  }

  const reason = cleanText(input.reason);
  if (reason.length < 8) return { ok: false, error: 'Access reason is required (min 8 chars)' };

  const institutionId = resolveInstitutionId(resolved.access, input.institutionId);
  const studentId = cleanText(input.studentId);
  if (!institutionId || !studentId) return { ok: false, error: 'institutionId and studentId are required' };

  const secret = studentPiiSecret();
  const studentRes = await db.query(
    `SELECT
       s.id::text AS student_id,
       s.full_name,
       (SELECT pgp_sym_decrypt(r.answers_cipher,$5)::jsonb FROM student_registration_answers r
         WHERE r.student_id=s.id AND r.institution_id=s.institution_id AND r.campus_id=s.campus_id) AS registration,
       COALESCE(gid.aadhaar_masked, '') AS aadhaar_masked,
       CASE WHEN gid.aadhaar_encrypted IS NULL THEN NULL ELSE pgp_sym_decrypt(gid.aadhaar_encrypted, $1)::text END AS aadhaar_number,
       COALESCE(gid.pan_masked, '') AS pan_masked,
       CASE WHEN gid.pan_encrypted IS NULL THEN NULL ELSE pgp_sym_decrypt(gid.pan_encrypted, $1)::text END AS pan_number,
       COALESCE(gid.passport_masked, '') AS passport_masked,
       CASE WHEN gid.passport_encrypted IS NULL THEN NULL ELSE pgp_sym_decrypt(gid.passport_encrypted, $1)::text END AS passport_number,
       COALESCE(gid.voter_id_masked, '') AS voter_id_masked,
       CASE WHEN gid.voter_id_encrypted IS NULL THEN NULL ELSE pgp_sym_decrypt(gid.voter_id_encrypted, $1)::text END AS voter_id_number
     FROM students s
     LEFT JOIN student_government_ids gid ON gid.student_id = s.id
     WHERE s.id = $2::uuid
       AND s.institution_id = $3::uuid
       AND s.campus_id=ANY($4::uuid[])
     LIMIT 1`,
    [secret, studentId, institutionId,resolved.access.allowedCampusIds,env.STUDENT_PII_SECRET]
  );
  const srow = (studentRes.rows[0] as Record<string, unknown> | undefined) || null;
  if (!srow) return { ok: false, error: 'Student not found for institution' };

  const parentRes = await db.query(
    `SELECT
       parent_type,
       full_name,
       COALESCE(aadhaar_masked, '') AS aadhaar_masked,
       CASE WHEN aadhaar_encrypted IS NULL THEN NULL ELSE pgp_sym_decrypt(aadhaar_encrypted, $1)::text END AS aadhaar_number,
       COALESCE(pan_masked, '') AS pan_masked,
       CASE WHEN pan_encrypted IS NULL THEN NULL ELSE pgp_sym_decrypt(pan_encrypted, $1)::text END AS pan_number
     FROM student_parents
     WHERE student_id = $2::uuid
       AND EXISTS(SELECT FROM students WHERE id=$2 AND institution_id=$3 AND campus_id=ANY($4::uuid[]))
     ORDER BY parent_type ASC`,
    [secret, studentId,institutionId,resolved.access.allowedCampusIds]
  );

  await db.query(
    `INSERT INTO student_sensitive_access_audit (
      student_id, actor_account_id, actor_profile_id, field_name, action_type, access_reason, created_at
    )
    SELECT
      $1::uuid,
      NULLIF($2, '')::uuid,
      NULLIF($3, '')::uuid,
      field_name,
      'READ',
      $4,
      NOW()
    FROM UNNEST(ARRAY[
      'STUDENT_AADHAAR',
      'STUDENT_PAN',
      'STUDENT_PASSPORT',
      'STUDENT_VOTER_ID',
      'PARENT_AADHAAR',
      'PARENT_PAN'
    ]::text[]) AS field_name`,
    [studentId, cleanText(resolved.access.accountId), cleanText(resolved.access.profileId), reason]
  );

  return {
    ok: true,
    student: {
      registration:srow.registration as Submission|null,
      studentId: String(srow.student_id || ''),
      fullName: String(srow.full_name || ''),
      aadhaarMasked: String(srow.aadhaar_masked || ''),
      aadhaarNumber: srow.aadhaar_number ? String(srow.aadhaar_number) : null,
      panMasked: String(srow.pan_masked || ''),
      panNumber: srow.pan_number ? String(srow.pan_number) : null,
      passportMasked: String(srow.passport_masked || ''),
      passportNumber: srow.passport_number ? String(srow.passport_number) : null,
      voterIdMasked: String(srow.voter_id_masked || ''),
      voterIdNumber: srow.voter_id_number ? String(srow.voter_id_number) : null
    },
    parents: (parentRes.rows as Array<Record<string, unknown>>).map((row) => ({
      parentType: String(row.parent_type || ''),
      fullName: String(row.full_name || ''),
      aadhaarMasked: String(row.aadhaar_masked || ''),
      aadhaarNumber: row.aadhaar_number ? String(row.aadhaar_number) : null,
      panMasked: String(row.pan_masked || ''),
      panNumber: row.pan_number ? String(row.pan_number) : null
    }))
  };
}

export async function archiveStudent(input: {
  token: string;
  institutionId?: string;
  studentId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['students.manage'],
    errorMessage: 'Not allowed to manage students'
  });
  if (!auth.ok) return auth;
  if(!studentManager(auth.access))return {ok:false,error:'Not allowed to manage students'};
  const institutionId = resolveInstitutionId(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };
  const out = await db.query(
    `UPDATE students
     SET soft_deleted = TRUE,
         is_active = FALSE,
         updated_by = NULLIF($1, '')::uuid,
         updated_at = NOW()
     WHERE id = $2::uuid
       AND institution_id = $3::uuid
       AND campus_id=ANY($4::uuid[])
       AND soft_deleted = FALSE
     RETURNING id::text AS id`,
    [cleanText(auth.access.accountId), cleanText(input.studentId), institutionId,auth.access.allowedCampusIds]
  );
  if (!out.rowCount) return { ok: false, error: 'Student not found for archive' };
  return { ok: true };
}

export async function restoreStudent(input: {
  token: string;
  institutionId?: string;
  studentId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['students.manage'],
    errorMessage: 'Not allowed to manage students'
  });
  if (!auth.ok) return auth;
  if(!studentManager(auth.access))return {ok:false,error:'Not allowed to manage students'};
  const institutionId = resolveInstitutionId(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };
  try {
    const out = await db.query(
      `UPDATE students
     SET soft_deleted = FALSE,
         is_active = TRUE,
         updated_by = NULLIF($1, '')::uuid,
         updated_at = NOW()
     WHERE id = $2::uuid
       AND institution_id = $3::uuid
       AND campus_id=ANY($4::uuid[]) AND soft_deleted
     RETURNING id::text AS id`,
    [cleanText(auth.access.accountId), cleanText(input.studentId), institutionId,auth.access.allowedCampusIds]
  );
    if (!out.rowCount) return { ok: false, error: 'Student not found for restore' };
    return { ok: true };
  } catch (error) {
    if ((error as {code?:string}).code==='GG001') return {ok:false,error:'Renew or increase student capacity before restoring.'};
    throw error;
  }
}

export async function getStudentFieldPolicySoftware(input: {
  token: string;
}): Promise<
  | { ok: true; rules: StudentFieldPolicyRule[]; templates:(Template & {fields:ReturnType<typeof fieldsFor>})[] }
  | { ok: false; error: string }
> {
  const auth = await assertTenantPermission({
    token: input.token,
    anyOf: ['students.manage'],
    errorMessage: 'Not allowed to view student field policy'
  });
  if (!auth.ok) return auth;
  if (!auth.access.isCompanyRole || auth.access.disabledFeatures.has('STUDENT_MANAGEMENT'))
    return { ok: false, error: 'Not allowed to view software policy' };

  try {
    const out = await db.query(
      `SELECT field_key, visible, required, editable, default_value_json, validation_rule_json
       FROM student_field_policy_software
       WHERE is_active = TRUE
       ORDER BY field_key ASC`
    );
    const fromDb = new Map(
      (out.rows as Array<Record<string, unknown>>)
        .map((row) => rowToSoftwarePolicy(row))
        .filter((row) => row.fieldKey)
        .map((row) => [row.fieldKey, row] as const)
    );
    const {fields,templates}=await catalogue();
    const keys = new Set<string>([...fields.map(f=>f.fieldKey), ...fromDb.keys()]);
    const rules = Array.from(keys)
      .sort((a, b) => a.localeCompare(b))
      .map(key=>fromDb.get(key)||defaultRule(key));
    return {ok:true,rules,templates:templates.map(t=>({...t,fields:fieldsFor(fields,t.code)}))};
  } catch (err: any) {
    const msg = cleanText(err?.message || 'Failed to load software field policy');
    if (msg.toLowerCase().includes('does not exist')) {
      return { ok: false, error: 'Student field policy tables not found. Please run latest migrations.' };
    }
    return { ok: false, error: msg };
  }
}

export async function upsertStudentFieldPolicySoftware(input: {
  token: string;
  rules: Array<{
    fieldKey: string;
    visible?: boolean;
    required?: boolean;
    editable?: boolean;
    defaultValueJson?: Record<string, unknown> | null;
    validationRuleJson?: Record<string, unknown> | null;
  }>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!Array.isArray(input.rules) || !input.rules.length) return { ok: false, error: 'rules are required' };
  const auth = await assertTenantPermission({
    token: input.token,
    anyOf: ['students.manage'],
    errorMessage: 'Not allowed to manage student field policy'
  });
  if (!auth.ok) return auth;
  if (!auth.access.isCompanyRole || auth.access.disabledFeatures.has('STUDENT_MANAGEMENT'))
    return { ok: false, error: 'Not allowed to manage software policy' };

  const actorId = cleanText(auth.access.accountId) || null;
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    for (const item of input.rules) {
      const fieldKey = cleanText(item.fieldKey);
      if (!fieldKey) continue;

      const prev = await client.query(
        `SELECT visible, required, editable, default_value_json, validation_rule_json
         FROM student_field_policy_software
         WHERE field_key = $1
         LIMIT 1`,
        [fieldKey]
      );
      const oldValue = prev.rowCount
        ? prev.rows[0]
        : {
            visible: true,
            required: false,
            editable: true,
            default_value_json: null,
            validation_rule_json: null
          };

      await client.query(
        `INSERT INTO student_field_policy_software (
          field_key, visible, required, editable, default_value_json, validation_rule_json, is_active, created_by, updated_by, created_at, updated_at
        ) VALUES (
          $1, COALESCE($2, TRUE), COALESCE($3, FALSE), COALESCE($4, TRUE), $5::jsonb, $6::jsonb, TRUE, NULLIF($7, '')::uuid, NULLIF($7, '')::uuid, NOW(), NOW()
        )
        ON CONFLICT (field_key) DO UPDATE
          SET visible = COALESCE(EXCLUDED.visible, student_field_policy_software.visible),
              required = COALESCE(EXCLUDED.required, student_field_policy_software.required),
              editable = COALESCE(EXCLUDED.editable, student_field_policy_software.editable),
              default_value_json = EXCLUDED.default_value_json,
              validation_rule_json = EXCLUDED.validation_rule_json,
              is_active = TRUE,
              updated_by = EXCLUDED.updated_by,
              updated_at = NOW()`,
        [
          fieldKey,
          item.visible ?? true,
          item.required ?? false,
          item.editable ?? true,
          item.defaultValueJson ? JSON.stringify(item.defaultValueJson) : null,
          item.validationRuleJson ? JSON.stringify(item.validationRuleJson) : null,
          actorId
        ]
      );

      const newValue = {
        visible: item.visible ?? true,
        required: item.required ?? false,
        editable: item.editable ?? true,
        default_value_json: item.defaultValueJson || null,
        validation_rule_json: item.validationRuleJson || null
      };

      await client.query(
        `INSERT INTO student_field_policy_audit (
          scope_type, scope_ref_id, field_key, old_value_json, new_value_json, changed_by, changed_at
        ) VALUES (
          'SOFTWARE', NULL, $1, $2::jsonb, $3::jsonb, NULLIF($4, '')::uuid, NOW()
        )`,
        [fieldKey, JSON.stringify(oldValue), JSON.stringify(newValue), actorId]
      );
    }
    await client.query('COMMIT');
    return { ok: true };
  } catch (err: any) {
    await client.query('ROLLBACK');
    const msg = cleanText(err?.message || 'Failed to save software field policy');
    if (msg.toLowerCase().includes('does not exist')) {
      return { ok: false, error: 'Student field policy tables not found. Please run latest migrations.' };
    }
    return { ok: false, error: msg };
  } finally {
    client.release();
  }
}

export async function getStudentFieldPolicyInstitution(input: {
  token: string;
  institutionId?: string;
}): Promise<
  | { ok: true; institutionId: string; rules: StudentFieldPolicyOverrideRule[] }
  | { ok: false; error: string }
> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['students.manage'],
    errorMessage: 'Not allowed to view institution student field policy'
  });
  if (!auth.ok) return auth;
  const institutionId = resolveInstitutionId(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };

  try {
    const out = await db.query(
      `SELECT field_key, visible_override, required_override, editable_override, default_value_override_json, validation_rule_override_json
       FROM student_field_policy_institution
       WHERE institution_id = $1::uuid
         AND is_active = TRUE
       ORDER BY field_key ASC`,
      [institutionId]
    );
    return {
      ok: true,
      institutionId,
      rules: (out.rows as Array<Record<string, unknown>>).map((row) => rowToOverridePolicy(row))
    };
  } catch (err: any) {
    const msg = cleanText(err?.message || 'Failed to load institution field policy');
    if (msg.toLowerCase().includes('does not exist')) {
      return { ok: false, error: 'Student field policy tables not found. Please run latest migrations.' };
    }
    return { ok: false, error: msg };
  }
}

export async function upsertStudentFieldPolicyInstitution(input: {
  token: string;
  institutionId?: string;
  rules: Array<{
    fieldKey: string;
    visibleOverride?: boolean | null;
    requiredOverride?: boolean | null;
    editableOverride?: boolean | null;
    defaultValueOverrideJson?: Record<string, unknown> | null;
    validationRuleOverrideJson?: Record<string, unknown> | null;
  }>;
}): Promise<{ ok: true; institutionId: string } | { ok: false; error: string }> {
  if (!Array.isArray(input.rules) || !input.rules.length) return { ok: false, error: 'rules are required' };
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['students.manage'],
    errorMessage: 'Not allowed to manage institution student field policy'
  });
  if (!auth.ok) return auth;
  if(!designerAccess(auth.access)&&!auth.access.isCompanyRole)return {ok:false,error:'Not allowed to manage school settings'};
  const institutionId = resolveInstitutionId(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };

  const actorId = cleanText(auth.access.accountId) || null;
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    for (const item of input.rules) {
      const fieldKey = cleanText(item.fieldKey);
      if (!fieldKey) continue;

      const prev = await client.query(
        `SELECT visible_override, required_override, editable_override, default_value_override_json, validation_rule_override_json
         FROM student_field_policy_institution
         WHERE institution_id = $1::uuid
           AND field_key = $2
         LIMIT 1`,
        [institutionId, fieldKey]
      );
      const oldValue = prev.rowCount
        ? prev.rows[0]
        : {
            visible_override: null,
            required_override: null,
            editable_override: null,
            default_value_override_json: null,
            validation_rule_override_json: null
          };

      await client.query(
        `INSERT INTO student_field_policy_institution (
          institution_id, field_key, visible_override, required_override, editable_override,
          default_value_override_json, validation_rule_override_json, is_active, created_by, updated_by, created_at, updated_at
        ) VALUES (
          $1::uuid, $2, $3, $4, $5, $6::jsonb, $7::jsonb, TRUE, NULLIF($8, '')::uuid, NULLIF($8, '')::uuid, NOW(), NOW()
        )
        ON CONFLICT (institution_id, field_key) DO UPDATE
          SET visible_override = EXCLUDED.visible_override,
              required_override = EXCLUDED.required_override,
              editable_override = EXCLUDED.editable_override,
              default_value_override_json = EXCLUDED.default_value_override_json,
              validation_rule_override_json = EXCLUDED.validation_rule_override_json,
              is_active = TRUE,
              updated_by = EXCLUDED.updated_by,
              updated_at = NOW()`,
        [
          institutionId,
          fieldKey,
          item.visibleOverride === undefined ? null : item.visibleOverride,
          item.requiredOverride === undefined ? null : item.requiredOverride,
          item.editableOverride === undefined ? null : item.editableOverride,
          item.defaultValueOverrideJson ? JSON.stringify(item.defaultValueOverrideJson) : null,
          item.validationRuleOverrideJson ? JSON.stringify(item.validationRuleOverrideJson) : null,
          actorId
        ]
      );

      const newValue = {
        visible_override: item.visibleOverride === undefined ? null : item.visibleOverride,
        required_override: item.requiredOverride === undefined ? null : item.requiredOverride,
        editable_override: item.editableOverride === undefined ? null : item.editableOverride,
        default_value_override_json: item.defaultValueOverrideJson || null,
        validation_rule_override_json: item.validationRuleOverrideJson || null
      };
      await client.query(
        `INSERT INTO student_field_policy_audit (
          scope_type, scope_ref_id, field_key, old_value_json, new_value_json, changed_by, changed_at
        ) VALUES (
          'INSTITUTION', $1::uuid, $2, $3::jsonb, $4::jsonb, NULLIF($5, '')::uuid, NOW()
        )`,
        [institutionId, fieldKey, JSON.stringify(oldValue), JSON.stringify(newValue), actorId]
      );
    }
    await client.query('COMMIT');
    return { ok: true, institutionId };
  } catch (err: any) {
    await client.query('ROLLBACK');
    const msg = cleanText(err?.message || 'Failed to save institution field policy');
    if (msg.toLowerCase().includes('does not exist')) {
      return { ok: false, error: 'Student field policy tables not found. Please run latest migrations.' };
    }
    return { ok: false, error: msg };
  } finally {
    client.release();
  }
}

export async function getStudentFieldPolicyBoard(input: {
  token: string;
  institutionId?: string;
  boardId?: string;
}): Promise<
  | { ok: true; institutionId: string; boardId: string | null; rules: StudentFieldPolicyOverrideRule[] }
  | { ok: false; error: string }
> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['students.manage'],
    errorMessage: 'Not allowed to view board student field policy'
  });
  if (!auth.ok) return auth;
  const institutionId = resolveInstitutionId(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };
  const boardId = cleanText(input.boardId);

  try {
    const params: unknown[] = [institutionId];
    let where = `WHERE institution_id = $1::uuid AND is_active = TRUE`;
    if (boardId) {
      params.push(boardId);
      where += ` AND board_id = $2::uuid`;
    }
    const out = await db.query(
      `SELECT field_key, visible_override, required_override, editable_override, default_value_override_json, validation_rule_override_json
       FROM student_field_policy_board
       ${where}
       ORDER BY field_key ASC`,
      params
    );
    return {
      ok: true,
      institutionId,
      boardId: boardId || null,
      rules: (out.rows as Array<Record<string, unknown>>).map((row) => rowToOverridePolicy(row))
    };
  } catch (err: any) {
    const msg = cleanText(err?.message || 'Failed to load board field policy');
    if (msg.toLowerCase().includes('does not exist')) {
      return { ok: false, error: 'Student field policy tables not found. Please run latest migrations.' };
    }
    return { ok: false, error: msg };
  }
}

export async function upsertStudentFieldPolicyBoard(input: {
  token: string;
  institutionId?: string;
  boardId: string;
  rules: Array<{
    fieldKey: string;
    visibleOverride?: boolean | null;
    requiredOverride?: boolean | null;
    editableOverride?: boolean | null;
    defaultValueOverrideJson?: Record<string, unknown> | null;
    validationRuleOverrideJson?: Record<string, unknown> | null;
  }>;
}): Promise<{ ok: true; institutionId: string; boardId: string } | { ok: false; error: string }> {
  if (!Array.isArray(input.rules) || !input.rules.length) return { ok: false, error: 'rules are required' };
  const boardId = cleanText(input.boardId);
  if (!boardId) return { ok: false, error: 'boardId is required' };

  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    anyOf: ['students.manage'],
    errorMessage: 'Not allowed to manage board student field policy'
  });
  if (!auth.ok) return auth;
  if(!designerAccess(auth.access)&&!auth.access.isCompanyRole)return {ok:false,error:'Not allowed to manage school settings'};
  const institutionId = resolveInstitutionId(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };
  const actorId = cleanText(auth.access.accountId) || null;

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    for (const item of input.rules) {
      const fieldKey = cleanText(item.fieldKey);
      if (!fieldKey) continue;

      const prev = await client.query(
        `SELECT visible_override, required_override, editable_override, default_value_override_json, validation_rule_override_json
         FROM student_field_policy_board
         WHERE institution_id = $1::uuid
           AND board_id = $2::uuid
           AND field_key = $3
         LIMIT 1`,
        [institutionId, boardId, fieldKey]
      );
      const oldValue = prev.rowCount
        ? prev.rows[0]
        : {
            visible_override: null,
            required_override: null,
            editable_override: null,
            default_value_override_json: null,
            validation_rule_override_json: null
          };

      await client.query(
        `INSERT INTO student_field_policy_board (
          institution_id, board_id, field_key, visible_override, required_override, editable_override,
          default_value_override_json, validation_rule_override_json, is_active, created_by, updated_by, created_at, updated_at
        ) VALUES (
          $1::uuid, $2::uuid, $3, $4, $5, $6, $7::jsonb, $8::jsonb, TRUE, NULLIF($9, '')::uuid, NULLIF($9, '')::uuid, NOW(), NOW()
        )
        ON CONFLICT (institution_id, board_id, field_key) DO UPDATE
          SET visible_override = EXCLUDED.visible_override,
              required_override = EXCLUDED.required_override,
              editable_override = EXCLUDED.editable_override,
              default_value_override_json = EXCLUDED.default_value_override_json,
              validation_rule_override_json = EXCLUDED.validation_rule_override_json,
              is_active = TRUE,
              updated_by = EXCLUDED.updated_by,
              updated_at = NOW()`,
        [
          institutionId,
          boardId,
          fieldKey,
          item.visibleOverride === undefined ? null : item.visibleOverride,
          item.requiredOverride === undefined ? null : item.requiredOverride,
          item.editableOverride === undefined ? null : item.editableOverride,
          item.defaultValueOverrideJson ? JSON.stringify(item.defaultValueOverrideJson) : null,
          item.validationRuleOverrideJson ? JSON.stringify(item.validationRuleOverrideJson) : null,
          actorId
        ]
      );

      const newValue = {
        visible_override: item.visibleOverride === undefined ? null : item.visibleOverride,
        required_override: item.requiredOverride === undefined ? null : item.requiredOverride,
        editable_override: item.editableOverride === undefined ? null : item.editableOverride,
        default_value_override_json: item.defaultValueOverrideJson || null,
        validation_rule_override_json: item.validationRuleOverrideJson || null
      };
      await client.query(
        `INSERT INTO student_field_policy_audit (
          scope_type, scope_ref_id, field_key, old_value_json, new_value_json, changed_by, changed_at
        ) VALUES (
          'BOARD', $1::uuid, $2, $3::jsonb, $4::jsonb, NULLIF($5, '')::uuid, NOW()
        )`,
        [boardId, fieldKey, JSON.stringify(oldValue), JSON.stringify(newValue), actorId]
      );
    }
    await client.query('COMMIT');
    return { ok: true, institutionId, boardId };
  } catch (err: any) {
    await client.query('ROLLBACK');
    const msg = cleanText(err?.message || 'Failed to save board field policy');
    if (msg.toLowerCase().includes('does not exist')) {
      return { ok: false, error: 'Student field policy tables not found. Please run latest migrations.' };
    }
    return { ok: false, error: msg };
  } finally {
    client.release();
  }
}

export async function getStudentFieldPolicyEffective(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  boardId?: string;
},preview?:Design,campusPreview=false): Promise<
  | { ok: true; institutionId:string; campusId:string|null; boardId:string|null; template:Template; rules:StudentFieldPolicyRule[];publishedRevision:number;availableBoards?:{id:string;name:string}[] }
  | { ok: false; error: string }
> {
  const auth = await assertTenantPermission({
    token: input.token,
    targetInstitutionId: input.institutionId,
    targetCampusId: input.campusId,
    anyOf: ['students.view', 'students.manage'],
    errorMessage: 'Not allowed to view student field policy'
  });
  if (!auth.ok) return auth;
  if(auth.access.disabledFeatures.has('STUDENT_MANAGEMENT'))return {ok:false,error:'Not allowed to view student field policy'};
  const institutionId = resolveInstitutionId(auth.access, input.institutionId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };
  const boardId = cleanText(input.boardId);

  try {
    // An omitted campus on a designer preview means the school baseline, not the actor's campus.
    const campusId=input.campusId || (preview ? null : (institutionId===auth.access.tenantId && auth.access.campusId)
      || (auth.access.allowedCampusIds.length===1?auth.access.allowedCampusIds[0]:null));
    const boards=(await registrationBoards(db,institutionId,campusId)).rows;
    if(boardId&&!boards.some((b:{id:string})=>b.id===boardId))return {ok:false,error:'Board unavailable for this campus.'};
    const result=await resolveRegistration(db,institutionId,campusId,boardId||(boards.length===1?boards[0].id:''),preview,campusPreview);
    return preview && result.ok ? {...result,availableBoards:boards.map((b:{id:string;board_name:string})=>({id:b.id,name:b.board_name}))} : result;
  }catch{
    return {ok:false,error:'Unable to resolve registration settings.'};
  }
}

export async function resolveRegistration(client:Pick<typeof db,'query'>,institutionId:string,campusId:string|null,boardId='',preview?:Design,campusPreview=false){
    const campus=campusId?await campusState(institutionId,campusId,client):null;
    if(campusId&&!campus)return {ok:false as const,error:'Not authorized for campus'};
    const settings=await designFor(institutionId,client);
    const local=campusId?await designFor(institutionId,client,'student',campusId):null;
    const school=preview&&!campusPreview?preview:settings.published;
    const overrides=preview&&campusPreview?preview:local?.published??[];
    const registry=await catalogue(client);
    const softwareRows=await client.query(
        `SELECT field_key, visible, required, editable, default_value_json, validation_rule_json
         FROM student_field_policy_software
         WHERE is_active = TRUE`
      );
    const instRows=await client.query(
        `SELECT field_key, visible_override, required_override, editable_override, default_value_override_json, validation_rule_override_json
         FROM student_field_policy_institution
         WHERE institution_id = $1::uuid
           AND is_active = TRUE`,
        [institutionId]
      );
    const boardRows=boardId
        ? await client.query(
            `SELECT field_key, visible_override, required_override, editable_override, default_value_override_json, validation_rule_override_json
             FROM student_field_policy_board
             WHERE institution_id = $1::uuid
               AND board_id = $2::uuid
               AND is_active = TRUE`,
            [institutionId, boardId]
          )
        : { rows: [] as Array<Record<string, unknown>> };

    const softwareMap = new Map<string, StudentFieldPolicyRule>();
    for (const row of softwareRows.rows as Array<Record<string, unknown>>) {
      const normalized = rowToSoftwarePolicy(row);
      if (normalized.fieldKey) softwareMap.set(normalized.fieldKey, normalized);
    }
    const instMap = new Map<string, StudentFieldPolicyOverrideRule>();
    for (const row of instRows.rows as Array<Record<string, unknown>>) {
      const normalized = rowToOverridePolicy(row);
      if (normalized.fieldKey) instMap.set(normalized.fieldKey, normalized);
    }
    const boardMap = new Map<string, StudentFieldPolicyOverrideRule>();
    for (const row of (boardRows.rows as Array<Record<string, unknown>>)) {
      const normalized = rowToOverridePolicy(row);
      if (normalized.fieldKey) boardMap.set(normalized.fieldKey, normalized);
    }

    const template=templateFor(registry.templates,campus?.state);
    const selected=new Map(fieldsFor(registry.fields,template.code).map(f=>[f.fieldKey,f]));
    const known=new Set(registry.fields.map(f=>f.fieldKey));
    const changes=new Map(mergeModes(school,overrides).map(f=>[f.fieldKey,f]));
    const keys = new Set<string>([
      ...selected.keys(),
      ...changes.keys(),
      ...softwareMap.keys(),
      ...instMap.keys(),
      ...boardMap.keys()
    ]);

    const rules = Array.from(keys)
      .filter(key=>(!known.has(key)||selected.has(key))&&(!key.startsWith('custom.')||changes.has(key)))
      .sort((a, b) => a.localeCompare(b))
      .map((fieldKey) => {
        const field=selected.get(fieldKey);
        const software = softwareMap.get(fieldKey) || {
          ...defaultRule(fieldKey),visible:field?.recommendation!=='Hidden',required:field?.recommendation==='Required'
        };
        const inst = instMap.get(fieldKey);
        const board = boardMap.get(fieldKey);

        const change=changes.get(fieldKey);
        const mode=change?.mode==='inherit'?undefined:change?.mode;
        const protectedField=software.required&&software.visible&&software.editable;
        const visible = board?.visibleOverride ?? (protectedField|| (mode?mode!=='hidden':inst?.visibleOverride ?? software.visible));
        const editable = board?.editableOverride ?? inst?.editableOverride ?? software.editable;
        const required = field?.stage!=='Reporting'&&admissionRequired(fieldKey,
          board?.requiredOverride ?? (protectedField|| (mode?mode==='required':inst?.requiredOverride ?? software.required)),visible,editable);
        const defaultValueJson =
          board?.defaultValueOverrideJson ??
          inst?.defaultValueOverrideJson ??
          software.defaultValueJson ??
          null;
        const validationRuleJson =
          board?.validationRuleOverrideJson ??
          inst?.validationRuleOverrideJson ??
          software.validationRuleJson ??
          null;

        return {
          ...field,
          configured:!!change||!!inst||!!board||softwareMap.has(fieldKey),
          ...(preview&&{boardRule:board?.visibleOverride!=null||board?.requiredOverride!=null}),
          ...(change&&{label:change.label??field?.label,inputType:field?.inputType??change.inputType,
            stage:field?.stage??change.stage,sensitive:field?.sensitive??true,choices:change.choices,
            when:change.when,min:change.min,max:change.max}),
          fieldKey,
          visible,
          required,
          editable,
          defaultValueJson,
          validationRuleJson
        };
      });

    return { ok:true as const,institutionId,campusId,template,boardId:boardId||null,rules,publishedRevision:Math.max(settings.stamp,local?.stamp??0) };
}
