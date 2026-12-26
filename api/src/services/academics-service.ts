import { db } from '../db.js';
import type {Target} from './teaching-policy.js';
import { displayName } from './display-name.js';
import {auditProfile,sectionSeats,setSectionDetails} from '../repositories/institution-profile.js';
import { hasAnyPermission, resolveTenantAccessFromToken, type TenantAccessProfile } from './tenant-access-service.js';

const VIEW_ANY = ['academics.view', 'academics.manage'];
const MANAGE_ANY = ['academics.manage'];

function academicAccess(input:{token:string;institutionId?:string;campusId?:string}){
  return resolveTenantAccessFromToken({token:cleanText(input.token),targetInstitutionId:input.institutionId,
    targetCampusId:input.campusId});
}

type ClassSectionRow = {
  sectionId: string;
  sectionName: string;
  sortOrder: number;
  isActive: boolean;
  courseId: string;
  courseCode: string;
  courseName: string;
  campusCourseOfferingId: string;
  campusId: string;
  campusName: string;
  academicYearId: string;
  academicYearName: string;
  classTeacherStaffId: string | null;
  classTeacherName: string | null;
  classTeacherCode: string | null;
  classCoordinatorStaffId: string | null;
  classCoordinatorName: string | null;
  classCoordinatorCode: string | null;
};

type ClassSectionListResult =
  | {
      ok: true;
      canManage: boolean;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: ClassSectionRow[];
    }
  | { ok: false; error: string };

type SectionUpsertResult = { ok: true; sectionId: string } | { ok: false; error: string };

type TeacherCandidateListResult =
  | {
      ok: true;
      canManage: boolean;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<{
        staffId: string;
        staffCode: string;
        fullName: string;
        mobileNumber: string;
        campusId: string | null;
        campusName: string | null;
      }>;
    }
  | { ok: false; error: string };

type SectionAssignmentResult =
  | {
      ok: true;
      canManage: boolean;
      sectionId: string;
      sectionName: string;
      courseId: string;
      courseCode: string;
      courseName: string;
      campusId: string;
      campusName: string;
      academicYearId: string;
      academicYearName: string;
      classTeacher: {
        staffId: string | null;
        staffCode: string | null;
        fullName: string | null;
        mobileNumber: string | null;
        validFrom: string | null;
        validTo: string | null;
        remarks: string | null;
      };
      classCoordinator: {
        staffId: string | null;
        staffCode: string | null;
        fullName: string | null;
        mobileNumber: string | null;
        validFrom: string | null;
        validTo: string | null;
        remarks: string | null;
      };
    }
  | { ok: false; error: string };

type AssignmentUpsertResult = { ok: true; sectionId: string } | { ok: false; error: string };

type CourseSubjectMappingResult =
  | {
      ok: true;
      canManage: boolean;
      courseId: string;
      subjectRows: Array<{
        subjectId: string;
        subjectName: string;
        sortOrder: number;
        mapped: boolean;
        mappedSortOrder: number | null;
      }>;
      mappedSubjectIds: string[];
    }
  | { ok: false; error: string };

type CourseAttendancePolicyMappingResult =
  | {
      ok: true;
      canManage: boolean;
      courseId: string;
      selectedPolicyId: string | null;
      policyRows: Array<{
        policyId: string;
        policyName: string;
        attendanceMode: 'ONCE_DAILY' | 'TWICE_DAILY' | 'EVERY_PERIOD' | 'EVENT_BASED' | 'MIXED';
        isActive: boolean;
      }>;
    }
  | { ok: false; error: string };

type SectionAttendancePolicyMappingResult =
  | {
      ok: true;
      canManage: boolean;
      sectionId: string;
      selectedPolicyId: string | null;
      effectiveFrom: string | null;
      policyRows: Array<{
        policyId: string;
        policyName: string;
        attendanceMode: 'ONCE_DAILY' | 'TWICE_DAILY' | 'EVERY_PERIOD' | 'EVENT_BASED' | 'MIXED';
        isActive: boolean;
      }>;
      historyRows: Array<{
        mappingId: string;
        policyId: string;
        policyName: string;
        attendanceMode: 'ONCE_DAILY' | 'TWICE_DAILY' | 'EVERY_PERIOD' | 'EVENT_BASED' | 'MIXED';
        effectiveFrom: string;
        isActive: boolean;
      }>;
    }
  | { ok: false; error: string };

type SectionAssignmentRoleSettingsResult =
  | {
      ok: true;
      canManage: boolean;
      roles: Array<{
        softwareRoleId: string;
        roleCode: string;
        displayName: string;
        roleType: 'GENERAL' | 'SUBJECT';
        sortOrder: number;
        isEnabled: boolean;
        isActive: boolean;
      }>;
    }
  | { ok: false; error: string };

type SectionAssignmentComposerResult =
  | {
      ok: true;
      canManage: boolean;
      section: {
        sectionId: string;
        sectionName: string;
        campusId: string;
        campusName: string;
        academicYearId: string;
        academicYearName: string;
        courseId: string;
        courseCode: string;
        courseName: string;
      };
      roles: Array<{
        softwareRoleId: string;
        roleCode: string;
        displayName: string;
        roleType: 'GENERAL' | 'SUBJECT';
        sortOrder: number;
      }>;
      subjects: Array<{
        subjectId: string;
        subjectName: string;
        sortOrder: number;
      }>;
      teacherCandidates: Array<{
        staffId: string;
        staffCode: string;
        fullName: string;
        mobileNumber: string;
      }>;
      assignments: Array<{
        assignmentId: string;
        softwareRoleId: string;
        roleCode: string;
        institutionSubjectId: string | null;
        staffId: string;
        validFrom: string | null;
        validTo: string | null;
        remarks: string | null;
      }>;
    }
  | { ok: false; error: string };

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function normalizePage(value: unknown): number {
  const n = Number(value || 1);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.trunc(n));
}

function normalizePageSize(value: unknown): number {
  const n = Number(value || 10);
  if (!Number.isFinite(n)) return 10;
  return Math.max(5, Math.min(100, Math.trunc(n)));
}

function normalizeDate(value: unknown): string | null {
  const text = cleanText(value);
  if (!text) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function normalizeSortOrder(value: unknown): number {
  const n = Number(value || 100);
  if (!Number.isFinite(n)) return 100;
  return Math.max(1, Math.min(9999, Math.trunc(n)));
}

function normalizeOptionalUuid(value: unknown): string | null {
  const text = cleanText(value);
  return text || null;
}

function normalizeSectionName(value: unknown): string {
  return cleanText(value).replace(/\s+/g, ' ').slice(0, 80);
}

function toBool(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null) return fallback;
  return Boolean(value);
}

function canView(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, VIEW_ANY);
}

function canManage(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, MANAGE_ANY);
}

function canChangeSchoolDefaults(access: TenantAccessProfile): boolean {
  return access.roleCode !== 'CAMPUS_ADMIN' && canManage(access);
}

function resolveInstitutionScope(
  access: TenantAccessProfile,
  requestedInstitutionId?: string
): { ok: true; institutionId: string } | { ok: false; error: string } {
  const requested = cleanText(requestedInstitutionId);
  if (access.isCompanyRole) {
    const institutionId = requested || cleanText(access.tenantId);
    if (!institutionId) return { ok: false, error: 'institutionId is required' };
    return { ok: true, institutionId };
  }
  const own = cleanText(access.tenantId);
  if (!own) return { ok: false, error: 'Institution context is required' };
  if (requested && requested !== own) return { ok: false, error: 'Not authorized for institution' };
  return { ok: true, institutionId: own };
}

async function resolveSectionScope(input: {
  campuses:string[];
  sectionId: string;
  institutionId: string;
}): Promise<
  | { ok: true; row: { sectionId: string; campusId: string; academicYearId: string; courseId: string; sectionName: string } }
  | { ok: false; error: string }
> {
  const sectionId = cleanText(input.sectionId);
  if (!sectionId) return { ok: false, error: 'sectionId is required' };
  const institutionId = cleanText(input.institutionId);
  const result = await db.query(
    `SELECT
       cs.id::text AS section_id,
       cs.section_name,
       cco.campus_id::text AS campus_id,
       cco.academic_year_id::text AS academic_year_id,
       cco.course_id::text AS course_id
     FROM campus_course_sections cs
     JOIN campus_course_offerings cco
       ON cco.id = cs.campus_course_offering_id
     WHERE cs.id = $1::uuid
       AND cco.institution_id = $2::uuid
       AND cco.campus_id=ANY($3::uuid[]) AND cs.campus_id=cco.campus_id
     LIMIT 1`,
    [sectionId, institutionId,input.campuses]
  );
  if (!result.rowCount) return { ok: false, error: 'Not authorized for this section' };
  const row = result.rows[0] as Record<string, unknown>;
  return {
    ok: true,
    row: {
      sectionId: String(row.section_id || ''),
      campusId: String(row.campus_id || ''),
      academicYearId: String(row.academic_year_id || ''),
      courseId: String(row.course_id || ''),
      sectionName: String(row.section_name || '')
    }
  };
}

async function resolveCampusOfferingId(client: Pick<typeof db, "query">,input: {
  institutionId: string;
  campusId: string;
  academicYearId: string;
  courseId: string;
  actorAccountId: string;
}): Promise<string> {
  const institutionId = cleanText(input.institutionId);
  const campusId = cleanText(input.campusId);
  const academicYearId = cleanText(input.academicYearId);
  const courseId = cleanText(input.courseId);

  const existing = await client.query(
    `SELECT id::text
     FROM campus_course_offerings
     WHERE institution_id = $1::uuid
       AND campus_id = $2::uuid
       AND academic_year_id = $3::uuid
       AND course_id = $4::uuid
     LIMIT 1`,
    [institutionId, campusId, academicYearId, courseId]
  );
  if (existing.rowCount) return String((existing.rows[0] as { id?: string }).id || '');

  const inserted = await client.query(
    `INSERT INTO campus_course_offerings
      (institution_id, campus_id, academic_year_id, course_id, is_enabled, is_active, seats_filled, created_by, updated_by, created_at, updated_at)
     VALUES
      ($1::uuid, $2::uuid, $3::uuid, $4::uuid, TRUE, TRUE, 0, $5::uuid, $5::uuid, NOW(), NOW())
     ON CONFLICT (campus_id, course_id, academic_year_id)
     DO UPDATE SET
       is_enabled = TRUE,
       is_active = TRUE,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()
     RETURNING id::text`,
    [institutionId, campusId, academicYearId, courseId, input.actorAccountId]
  );
  return String((inserted.rows[0] as { id?: string }).id || '');
}

async function assertTeachingStaffInCampus(input: {
  staffId: string;
  institutionId: string;
  campusId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const result = await db.query(
    `SELECT s.id::text
     FROM staff s
     JOIN staff_employment se
       ON se.staff_id = s.id
     WHERE s.id = $1::uuid
       AND s.institution_id = $2::uuid
       AND se.staff_category = 'TEACHING'
       AND s.is_active = TRUE
       AND s.soft_deleted = FALSE
       AND (
         s.primary_campus_id = $3::uuid
         OR EXISTS (
           SELECT 1
           FROM staff_campus_assignments sca
           WHERE sca.staff_id = s.id
             AND sca.campus_id = $3::uuid
             AND sca.is_active = TRUE
         )
       )
     LIMIT 1`,
    [input.staffId, input.institutionId, input.campusId]
  );
  if (!result.rowCount) return { ok: false, error: 'Selected staff must be active TEACHING staff in the same campus' };
  return { ok: true };
}

export async function academicsServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'academics-service' };
}

export async function listClassSections(input: {
  token: string;
  institutionId?: string;
  campusId: string;
  academicYearId: string;
  courseId?: string;
  search?: string;
  page?: number;
  pageSize?: number;
  isActive?: boolean;
}): Promise<ClassSectionListResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view class sections' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const campusId = cleanText(input.campusId);
  const academicYearId = cleanText(input.academicYearId);
  const courseId = cleanText(input.courseId);
  if (!campusId) return { ok: false, error: 'campusId is required' };
  if (!academicYearId) return { ok: false, error: 'academicYearId is required' };

  const search = cleanText(input.search).toLowerCase();
  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const offset = (page - 1) * pageSize;

  const whereParts: string[] = [
    'cco.institution_id = $1::uuid',
    'cco.campus_id = $2::uuid',
    'cco.academic_year_id = $3::uuid'
  ];
  const params: unknown[] = [institutionId, campusId, academicYearId];

  if (courseId) {
    params.push(courseId);
    whereParts.push(`cco.course_id = $${params.length}::uuid`);
  }
  if (typeof input.isActive === 'boolean') {
    params.push(input.isActive);
    whereParts.push(`cs.is_active = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    whereParts.push(
      `(LOWER(cs.section_name) LIKE $${idx}
        OR LOWER(cs.section_code) LIKE $${idx}
        OR LOWER(cs.section_title) LIKE $${idx}
        OR LOWER(COALESCE(ic.course_code, '')) LIKE $${idx}
        OR LOWER(COALESCE(ic.course_name, '')) LIKE $${idx})`
    );
  }
  const whereSql = `WHERE ${whereParts.join(' AND ')}`;

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM campus_course_sections cs
     JOIN campus_course_offerings cco
       ON cco.id = cs.campus_course_offering_id
     JOIN institution_courses ic
       ON ic.id = cco.course_id
     ${whereSql}`,
    params
  );
  const total = Number((countResult.rows[0] as { total?: number } | undefined)?.total || 0);

  params.push(pageSize, offset);
  const listResult = await db.query(
    `SELECT
       cs.id::text AS section_id,
       cs.section_name,cs.section_code,cs.section_title,
       cs.sort_order,
       cs.is_active,
       cco.id::text AS campus_course_offering_id,
       cco.course_id::text AS course_id,
       ic.course_code,
       ic.course_name,
       cco.campus_id::text AS campus_id,
       c.name AS campus_name,
       cco.academic_year_id::text AS academic_year_id,
       iay.display_name AS academic_year_name,
       ct.staff_id::text AS class_teacher_staff_id,
       ct.staff_code AS class_teacher_code,
       ct.full_name AS class_teacher_name,
       cc.staff_id::text AS class_coordinator_staff_id,
       cc.staff_code AS class_coordinator_code,
       cc.full_name AS class_coordinator_name
     FROM campus_course_sections cs
     JOIN campus_course_offerings cco
       ON cco.id = cs.campus_course_offering_id
     JOIN institution_courses ic
       ON ic.id = cco.course_id
     JOIN campuses c
       ON c.id = cco.campus_id
     JOIN institution_academic_years iay
       ON iay.id = cco.academic_year_id
     LEFT JOIN LATERAL (
       SELECT
         s.id AS staff_id,
         COALESCE(NULLIF(s.employee_code, ''), s.staff_unique_id) AS staff_code,
         CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, '')) AS full_name
       FROM staff_teaching_assignments sta
       JOIN staff s
         ON s.id = sta.staff_id
       WHERE sta.campus_course_section_id = cs.id
         AND sta.is_active = TRUE
         AND sta.is_class_teacher = TRUE
       ORDER BY sta.updated_at DESC, sta.created_at DESC
       LIMIT 1
     ) ct ON TRUE
     LEFT JOIN LATERAL (
       SELECT
         s.id AS staff_id,
         COALESCE(NULLIF(s.employee_code, ''), s.staff_unique_id) AS staff_code,
         CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, '')) AS full_name
       FROM staff_teaching_assignments sta
       JOIN staff s
         ON s.id = sta.staff_id
       WHERE sta.campus_course_section_id = cs.id
         AND sta.is_active = TRUE
         AND sta.is_coordinator = TRUE
       ORDER BY sta.updated_at DESC, sta.created_at DESC
       LIMIT 1
     ) cc ON TRUE
     ${whereSql}
     ORDER BY ic.sort_order ASC, LOWER(ic.course_name) ASC, cs.sort_order ASC, LOWER(cs.section_name) ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  const seats=await sectionSeats(db,institutionId,campusId,listResult.rows.map((r:{section_id:string})=>r.section_id));
  return {
    ok: true,
    canManage: canManage(resolved.access),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: (listResult.rows as Array<Record<string, unknown>>).map((row) => ({
      sectionId: String(row.section_id || ''),
      sectionName: String(row.section_name || ''),
      sectionCode:row.section_code,
      sectionTitle:row.section_title,
      ...seats.get(String(row.section_id)),
      sortOrder: Number(row.sort_order || 100),
      isActive: Boolean(row.is_active),
      courseId: String(row.course_id || ''),
      courseCode: String(row.course_code || ''),
      courseName: String(row.course_name || ''),
      campusCourseOfferingId: String(row.campus_course_offering_id || ''),
      campusId: String(row.campus_id || ''),
      campusName: String(row.campus_name || ''),
      academicYearId: String(row.academic_year_id || ''),
      academicYearName: String(row.academic_year_name || ''),
      classTeacherStaffId: row.class_teacher_staff_id ? String(row.class_teacher_staff_id) : null,
      classTeacherName: row.class_teacher_name ? String(row.class_teacher_name) : null,
      classTeacherCode: row.class_teacher_code ? String(row.class_teacher_code) : null,
      classCoordinatorStaffId: row.class_coordinator_staff_id ? String(row.class_coordinator_staff_id) : null,
      classCoordinatorName: row.class_coordinator_name ? String(row.class_coordinator_name) : null,
      classCoordinatorCode: row.class_coordinator_code ? String(row.class_coordinator_code) : null
    }))
  };
}

export async function upsertClassSection(input: {
  token: string;
  institutionId?: string;
  sectionId?: string;
  campusId: string;
  academicYearId: string;
  courseId: string;
  sectionName: string;
  details?:{code?:string;name?:string;displayName?:string;capacity?:number};
  sortOrder?: number;
  isActive?: boolean;
}): Promise<SectionUpsertResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to manage class sections' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const details=input.details && {...input.details,
    name:displayName(input.details.name), displayName:displayName(input.details.displayName)};
  const sectionName = normalizeSectionName(details?(details.displayName||details.name||details.code):input.sectionName);
  if (!sectionName) return { ok: false, error: 'sectionName is required' };

  const campusId = cleanText(input.campusId);
  const academicYearId = cleanText(input.academicYearId);
  const courseId = cleanText(input.courseId);
  if (!campusId) return { ok: false, error: 'campusId is required' };
  if (!academicYearId) return { ok: false, error: 'academicYearId is required' };
  if (!courseId) return { ok: false, error: 'courseId is required' };

  const actorId = cleanText(resolved.access.accountId);
  const sortOrder = normalizeSortOrder(input.sortOrder);
  const isActive = toBool(input.isActive, true);
  const sectionId = cleanText(input.sectionId);

  const references=await db.query(`SELECT FROM institution_courses c JOIN institution_academic_years y
    ON y.institution_id=c.institution_id WHERE c.institution_id=$1 AND c.id=$2 AND y.id=$3`,
    [institutionId,courseId,academicYearId]);
  if(!references.rowCount)return {ok:false,error:'Not authorized for course or year'};
  if(!resolved.access.allowedCampusIds.includes(campusId))return {ok:false,error:'Campus unavailable'};
  const client=await db.connect();
  try{
    await client.query('BEGIN');
    // Serialize capacity changes with admissions for this institution.
    const site=await client.query(`SELECT FROM institutions i JOIN campuses c ON c.institution_id=i.id
      WHERE i.id=$1 AND c.id=$2 FOR UPDATE OF i`,[institutionId,campusId]);
    if(!site.rowCount)throw new Error('scope');
    const offeringId=await resolveCampusOfferingId(client,{institutionId,campusId,academicYearId,courseId,actorAccountId:actorId});
    const saved=sectionId
      ? await client.query(`UPDATE campus_course_sections SET section_name=$2,sort_order=$3,is_active=$4,
          updated_by=$5,updated_at=now() WHERE id=$1 AND campus_course_offering_id=$6 AND campus_id=$7 RETURNING id`,
          [sectionId,sectionName,sortOrder,isActive,actorId,offeringId,campusId])
      : await client.query(`INSERT INTO campus_course_sections
          (campus_id,course_id,campus_course_offering_id,section_name,sort_order,is_active,created_by,updated_by)
          VALUES($1,$2,$3,$4,$5,$6,$7,$7)
          ON CONFLICT(campus_course_offering_id,section_name) DO UPDATE SET
            sort_order=$5,is_active=$6,updated_by=$7,updated_at=now() WHERE $8::boolean RETURNING id`,
          [campusId,courseId,offeringId,sectionName,sortOrder,isActive,actorId,!details]);
    const id=saved.rows[0]?.id;
    if(!id)throw new Error(sectionId?'scope':'duplicate');
    if(!isActive && (await sectionSeats(client,institutionId,campusId,[id])).get(id)?.occupied)
      throw new Error('occupied');
    if(details && !await setSectionDetails(client,institutionId,campusId,id,details))throw new Error('capacity');
    await auditProfile(client,resolved.access,institutionId,'CAMPUS_SECTION_SAVED');
    await client.query('COMMIT');
    return {ok:true,sectionId:id};
  }catch(e){
    await client.query('ROLLBACK');
    const message=e instanceof Error?e.message:'';
    return {ok:false,error:message==='capacity'?'Capacity cannot be below enrolled and reserved seats.':
      message==='occupied'?'Move enrolled students and resolve reservations before deactivating this section.':
      message==='duplicate'||(e as {code?:string}).code==='23505'?'Use a distinct section code, name and display name.':
      'Unable to save this section. Check the campus, academic year and course.'};
  }finally{client.release();}
}

export async function listTeacherCandidates(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<TeacherCandidateListResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view teacher candidates' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const campusId = normalizeOptionalUuid(input.campusId);
  const search = cleanText(input.search).toLowerCase();
  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const offset = (page - 1) * pageSize;

  const params: unknown[] = [institutionId, campusId,resolved.access.allowedCampusIds];
  const whereParts: string[] = [
    's.institution_id = $1::uuid',
    "se.staff_category = 'TEACHING'",
    's.is_active = TRUE',
    's.soft_deleted = FALSE',
    `(
      ($2::uuid IS NULL AND (s.primary_campus_id=ANY($3::uuid[]) OR EXISTS (
        SELECT FROM staff_campus_assignments sca WHERE sca.staff_id=s.id AND sca.is_active
        AND sca.campus_id=ANY($3::uuid[]))))
      OR s.primary_campus_id = $2::uuid
      OR EXISTS (
        SELECT 1
        FROM staff_campus_assignments sca
        WHERE sca.staff_id = s.id
          AND sca.campus_id = $2::uuid
          AND sca.is_active = TRUE
      )
    )`
  ];
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    whereParts.push(
      `(LOWER(COALESCE(NULLIF(s.employee_code, ''), s.staff_unique_id, '')) LIKE $${idx}
        OR LOWER(CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, ''))) LIKE $${idx}
        OR LOWER(COALESCE(sc.mobile_primary, '')) LIKE $${idx})`
    );
  }
  const whereSql = `WHERE ${whereParts.join(' AND ')}`;

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM staff s
     JOIN staff_employment se
       ON se.staff_id = s.id
     LEFT JOIN staff_contacts sc
       ON sc.staff_id = s.id
     ${whereSql}`,
    params
  );
  const total = Number((countResult.rows[0] as { total?: number } | undefined)?.total || 0);

  params.push(pageSize, offset);
  const listResult = await db.query(
    `SELECT
       s.id::text AS staff_id,
       COALESCE(NULLIF(s.employee_code, ''), s.staff_unique_id) AS staff_code,
       CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, '')) AS full_name,
       COALESCE(sc.mobile_primary, '') AS mobile_number,
       s.primary_campus_id::text AS campus_id,
       c.name AS campus_name
     FROM staff s
     JOIN staff_employment se
       ON se.staff_id = s.id
     LEFT JOIN staff_contacts sc
       ON sc.staff_id = s.id
     LEFT JOIN campuses c
       ON c.id = s.primary_campus_id
     ${whereSql}
     ORDER BY LOWER(CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, ''))) ASC, COALESCE(NULLIF(s.employee_code, ''), s.staff_unique_id) ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    ok: true,
    canManage: canManage(resolved.access),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: (listResult.rows as Array<Record<string, unknown>>).map((row) => ({
      staffId: String(row.staff_id || ''),
      staffCode: String(row.staff_code || ''),
      fullName: String(row.full_name || ''),
      mobileNumber: String(row.mobile_number || ''),
      campusId: row.campus_id ? String(row.campus_id) : null,
      campusName: row.campus_name ? String(row.campus_name) : null
    }))
  };
}

export async function getSectionAssignments(input: {
  token: string;
  institutionId?: string;
  sectionId: string;
}): Promise<SectionAssignmentResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view section assignments' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const sectionId = cleanText(input.sectionId);
  if (!sectionId) return { ok: false, error: 'sectionId is required' };

  const scope=await resolveSectionScope({sectionId,institutionId,campuses:resolved.access.allowedCampusIds});
  if(!scope.ok)return scope;
  const result = await db.query(
    `SELECT
       cs.id::text AS section_id,
       cs.section_name,
       cco.course_id::text AS course_id,
       ic.course_code,
       ic.course_name,
       cco.campus_id::text AS campus_id,
       c.name AS campus_name,
       cco.academic_year_id::text AS academic_year_id,
       iay.display_name AS academic_year_name,
       ct.staff_id::text AS class_teacher_staff_id,
       ct.staff_code AS class_teacher_code,
       ct.full_name AS class_teacher_name,
       ct.mobile_number AS class_teacher_mobile,
       ct.valid_from AS class_teacher_valid_from,
       ct.valid_to AS class_teacher_valid_to,
       ct.remarks AS class_teacher_remarks,
       cc.staff_id::text AS class_coordinator_staff_id,
       cc.staff_code AS class_coordinator_code,
       cc.full_name AS class_coordinator_name,
       cc.mobile_number AS class_coordinator_mobile,
       cc.valid_from AS class_coordinator_valid_from,
       cc.valid_to AS class_coordinator_valid_to,
       cc.remarks AS class_coordinator_remarks
     FROM campus_course_sections cs
     JOIN campus_course_offerings cco
       ON cco.id = cs.campus_course_offering_id
     JOIN institution_courses ic
       ON ic.id = cco.course_id
     JOIN campuses c
       ON c.id = cco.campus_id
     JOIN institution_academic_years iay
       ON iay.id = cco.academic_year_id
     LEFT JOIN LATERAL (
       SELECT
         s.id AS staff_id,
         COALESCE(NULLIF(s.employee_code, ''), s.staff_unique_id) AS staff_code,
         CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, '')) AS full_name,
         COALESCE(sc.mobile_primary, '') AS mobile_number,
         sta.valid_from,
         sta.valid_to,
         sta.remarks
       FROM staff_teaching_assignments sta
       JOIN staff s
         ON s.id = sta.staff_id
       LEFT JOIN staff_contacts sc
         ON sc.staff_id = s.id
       WHERE sta.campus_course_section_id = cs.id
         AND sta.is_active = TRUE
         AND sta.is_class_teacher = TRUE
       ORDER BY sta.updated_at DESC, sta.created_at DESC
       LIMIT 1
     ) ct ON TRUE
     LEFT JOIN LATERAL (
       SELECT
         s.id AS staff_id,
         COALESCE(NULLIF(s.employee_code, ''), s.staff_unique_id) AS staff_code,
         CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, '')) AS full_name,
         COALESCE(sc.mobile_primary, '') AS mobile_number,
         sta.valid_from,
         sta.valid_to,
         sta.remarks
       FROM staff_teaching_assignments sta
       JOIN staff s
         ON s.id = sta.staff_id
       LEFT JOIN staff_contacts sc
         ON sc.staff_id = s.id
       WHERE sta.campus_course_section_id = cs.id
         AND sta.is_active = TRUE
         AND sta.is_coordinator = TRUE
       ORDER BY sta.updated_at DESC, sta.created_at DESC
       LIMIT 1
     ) cc ON TRUE
     WHERE cs.id = $1::uuid
       AND cco.institution_id = $2::uuid
     LIMIT 1`,
    [sectionId, institutionId]
  );
  if (!result.rowCount) return { ok: false, error: 'Section not found' };
  const row = result.rows[0] as Record<string, unknown>;

  return {
    ok: true,
    canManage: canManage(resolved.access),
    sectionId: String(row.section_id || ''),
    sectionName: String(row.section_name || ''),
    courseId: String(row.course_id || ''),
    courseCode: String(row.course_code || ''),
    courseName: String(row.course_name || ''),
    campusId: String(row.campus_id || ''),
    campusName: String(row.campus_name || ''),
    academicYearId: String(row.academic_year_id || ''),
    academicYearName: String(row.academic_year_name || ''),
    classTeacher: {
      staffId: row.class_teacher_staff_id ? String(row.class_teacher_staff_id) : null,
      staffCode: row.class_teacher_code ? String(row.class_teacher_code) : null,
      fullName: row.class_teacher_name ? String(row.class_teacher_name) : null,
      mobileNumber: row.class_teacher_mobile ? String(row.class_teacher_mobile) : null,
      validFrom: row.class_teacher_valid_from ? String(row.class_teacher_valid_from) : null,
      validTo: row.class_teacher_valid_to ? String(row.class_teacher_valid_to) : null,
      remarks: row.class_teacher_remarks ? String(row.class_teacher_remarks) : null
    },
    classCoordinator: {
      staffId: row.class_coordinator_staff_id ? String(row.class_coordinator_staff_id) : null,
      staffCode: row.class_coordinator_code ? String(row.class_coordinator_code) : null,
      fullName: row.class_coordinator_name ? String(row.class_coordinator_name) : null,
      mobileNumber: row.class_coordinator_mobile ? String(row.class_coordinator_mobile) : null,
      validFrom: row.class_coordinator_valid_from ? String(row.class_coordinator_valid_from) : null,
      validTo: row.class_coordinator_valid_to ? String(row.class_coordinator_valid_to) : null,
      remarks: row.class_coordinator_remarks ? String(row.class_coordinator_remarks) : null
    }
  };
}

export async function upsertSectionAssignments(input: {
  token: string;
  institutionId?: string;
  sectionId: string;
  classTeacherStaffId?: string;
  classCoordinatorStaffId?: string;
  validFrom?: string;
  validTo?: string;
  remarks?: string;
}): Promise<AssignmentUpsertResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to manage section assignments' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const sectionId = cleanText(input.sectionId);
  if (!sectionId) return { ok: false, error: 'sectionId is required' };

  const sectionScope = await resolveSectionScope({ sectionId, institutionId,campuses:resolved.access.allowedCampusIds });
  if (!sectionScope.ok) return sectionScope;
  const campusId = sectionScope.row.campusId;
  const actorId = cleanText(resolved.access.accountId);

  const classTeacherStaffId = normalizeOptionalUuid(input.classTeacherStaffId);
  const classCoordinatorStaffId = normalizeOptionalUuid(input.classCoordinatorStaffId);
  if (classTeacherStaffId && classCoordinatorStaffId && classTeacherStaffId === classCoordinatorStaffId) {
    return { ok: false, error: 'Class Teacher and Coordinator must be different staff members' };
  }

  const validFrom = normalizeDate(input.validFrom);
  const validTo = normalizeDate(input.validTo);
  if ((input.validFrom && !validFrom) || (input.validTo && !validTo)) {
    return { ok: false, error: 'Invalid date format. Use YYYY-MM-DD' };
  }
  if (validFrom && validTo && validFrom > validTo) return { ok: false, error: 'validFrom cannot be after validTo' };
  const remarks = cleanText(input.remarks).slice(0, 1000);

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `UPDATE staff_teaching_assignments
       SET is_active = FALSE,
           updated_by = $2::uuid,
           updated_at = NOW()
       WHERE campus_course_section_id = $1::uuid
         AND is_active = TRUE
         AND is_class_teacher = TRUE`,
      [sectionId, actorId]
    );

    if (classTeacherStaffId) {
      const candidate = await assertTeachingStaffInCampus({
        staffId: classTeacherStaffId,
        institutionId,
        campusId
      });
      if (!candidate.ok) {
        await client.query('ROLLBACK');
        return candidate;
      }
      await client.query(
        `INSERT INTO staff_teaching_assignments
          (staff_id, campus_course_section_id, is_class_teacher, is_coordinator, valid_from, valid_to, remarks, is_active, created_by, updated_by, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, TRUE, FALSE, $3::date, $4::date, $5, TRUE, $6::uuid, $6::uuid, NOW(), NOW())`,
        [classTeacherStaffId, sectionId, validFrom, validTo, remarks || null, actorId]
      );
    }

    await client.query(
      `UPDATE staff_teaching_assignments
       SET is_active = FALSE,
           updated_by = $2::uuid,
           updated_at = NOW()
       WHERE campus_course_section_id = $1::uuid
         AND is_active = TRUE
         AND is_coordinator = TRUE`,
      [sectionId, actorId]
    );

    if (classCoordinatorStaffId) {
      const candidate = await assertTeachingStaffInCampus({
        staffId: classCoordinatorStaffId,
        institutionId,
        campusId
      });
      if (!candidate.ok) {
        await client.query('ROLLBACK');
        return candidate;
      }
      await client.query(
        `INSERT INTO staff_teaching_assignments
          (staff_id, campus_course_section_id, is_class_teacher, is_coordinator, valid_from, valid_to, remarks, is_active, created_by, updated_by, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, FALSE, TRUE, $3::date, $4::date, $5, TRUE, $6::uuid, $6::uuid, NOW(), NOW())`,
        [classCoordinatorStaffId, sectionId, validFrom, validTo, remarks || null, actorId]
      );
    }

    await client.query('COMMIT');
    return { ok: true, sectionId };
  } catch (error) {
    await client.query('ROLLBACK');
    return { ok: false, error: error instanceof Error ? error.message : 'Failed to update section assignments' };
  } finally {
    client.release();
  }
}

async function fetchEffectiveSectionAssignmentRoles(input: {
  institutionId: string;
  onlyEnabled?: boolean;
}): Promise<
  Array<{
    softwareRoleId: string;
    roleCode: string;
    displayName: string;
    roleType: 'GENERAL' | 'SUBJECT';
    sortOrder: number;
    isEnabled: boolean;
    isActive: boolean;
  }>
> {
  const params: unknown[] = [input.institutionId];
  const whereEnabled = input.onlyEnabled
    ? `AND COALESCE(ir.is_enabled, TRUE) = TRUE
       AND COALESCE(ir.is_active, TRUE) = TRUE`
    : '';
  const result = await db.query(
    `SELECT
       sr.id::text AS software_role_id,
       sr.role_code,
       COALESCE(NULLIF(ir.display_name_override, ''), sr.display_name) AS display_name,
       sr.role_type,
       COALESCE(ir.sort_order, sr.sort_order) AS sort_order,
       COALESCE(ir.is_enabled, TRUE) AS is_enabled,
       COALESCE(ir.is_active, TRUE) AS institution_row_active,
       sr.is_active AS software_row_active
     FROM software_class_assignment_roles sr
     LEFT JOIN institution_class_assignment_roles ir
       ON ir.software_role_id = sr.id
      AND ir.institution_id = $1::uuid
     WHERE sr.is_active = TRUE
       ${whereEnabled}
     ORDER BY COALESCE(ir.sort_order, sr.sort_order) ASC, LOWER(sr.display_name) ASC, sr.role_code ASC`,
    params
  );
  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    softwareRoleId: String(row.software_role_id || ''),
    roleCode: String(row.role_code || ''),
    displayName: String(row.display_name || ''),
    roleType: String(row.role_type || 'GENERAL') === 'SUBJECT' ? 'SUBJECT' : 'GENERAL',
    sortOrder: Number(row.sort_order || 100),
    isEnabled: Boolean(row.is_enabled),
    isActive: Boolean(row.software_row_active) && Boolean(row.institution_row_active)
  }));
}

async function fetchTeacherCandidatesForCampus(input: {
  institutionId: string;
  campusId: string;
}): Promise<
  Array<{
    staffId: string;
    staffCode: string;
    fullName: string;
    mobileNumber: string;
  }>
> {
  const result = await db.query(
    `SELECT
       s.id::text AS staff_id,
       COALESCE(NULLIF(s.employee_code, ''), s.staff_unique_id) AS staff_code,
       CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, '')) AS full_name,
       COALESCE(sc.mobile_primary, '') AS mobile_number
     FROM staff s
     JOIN staff_employment se
       ON se.staff_id = s.id
     LEFT JOIN staff_contacts sc
       ON sc.staff_id = s.id
     WHERE s.institution_id = $1::uuid
       AND se.staff_category = 'TEACHING'
       AND s.is_active = TRUE
       AND s.soft_deleted = FALSE
       AND (
         s.primary_campus_id = $2::uuid
         OR EXISTS (
           SELECT 1
           FROM staff_campus_assignments sca
           WHERE sca.staff_id = s.id
             AND sca.campus_id = $2::uuid
             AND sca.is_active = TRUE
         )
       )
     ORDER BY LOWER(CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, ''))) ASC, COALESCE(NULLIF(s.employee_code, ''), s.staff_unique_id) ASC`,
    [input.institutionId, input.campusId]
  );
  return (result.rows as Array<Record<string, unknown>>).map((row) => ({
    staffId: String(row.staff_id || ''),
    staffCode: String(row.staff_code || ''),
    fullName: String(row.full_name || ''),
    mobileNumber: String(row.mobile_number || '')
  }));
}

function canManageSoftwareRoles(access: TenantAccessProfile): boolean {
  return access.isCompanyRole && canManage(access);
}

export async function getCourseSubjectMappings(input: {
  token: string;
  institutionId?: string;
  courseId: string;
}): Promise<CourseSubjectMappingResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view course-subject mappings' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const courseId = cleanText(input.courseId);
  if (!courseId) return { ok: false, error: 'courseId is required' };

  const courseCheck = await db.query(
    `SELECT id::text
     FROM institution_courses
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
     LIMIT 1`,
    [courseId, institutionId]
  );
  if (!courseCheck.rowCount) return { ok: false, error: 'Course not found' };

  const result = await db.query(
    `SELECT
       s.id::text AS subject_id,
       s.subject_name,
       s.sort_order,
       m.is_active AS mapped_active,
       m.timetable_target,
       m.sort_order AS mapped_sort_order
     FROM institution_subjects s
     LEFT JOIN institution_course_subject_map m
       ON m.institution_subject_id = s.id
      AND m.course_id = $2::uuid
      AND m.institution_id = $1::uuid
     WHERE s.institution_id = $1::uuid
     ORDER BY m.is_active DESC NULLS LAST, m.sort_order, LOWER(s.subject_name), s.id`,
    [institutionId, courseId]
  );

  const subjectRows = (result.rows as Array<Record<string, unknown>>).map((row) => {
    const mapped = Boolean(row.mapped_active);
    return {
      subjectId: String(row.subject_id || ''),
      subjectName: String(row.subject_name || ''),
      sortOrder: Number(row.sort_order || 100),
      mapped,
      target:row.timetable_target,
      mappedSortOrder: mapped ? Number(row.mapped_sort_order || 100) : null
    };
  });

  return {
    ok: true,
    canManage: canChangeSchoolDefaults(resolved.access),
    courseId,
    mappedSubjectIds: subjectRows.filter((row) => row.mapped).map((row) => row.subjectId),
    subjectRows
  };
}

export async function upsertCourseSubjectMappings(input: {
  targets?:Record<string,Target|null>;
  token: string;
  institutionId?: string;
  courseId: string;
  subjectIds: string[];
}): Promise<{ ok: true; courseId: string } | { ok: false; error: string }> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canChangeSchoolDefaults(resolved.access)) return { ok: false, error: 'Not allowed to manage course-subject mappings' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const courseId = cleanText(input.courseId);
  if (!courseId) return { ok: false, error: 'courseId is required' };

  const subjectIds = Array.from(
    new Set((Array.isArray(input.subjectIds) ? input.subjectIds : []).map((value) => cleanText(value)).filter(Boolean))
  );
  const actorId = cleanText(resolved.access.accountId) || null;

  const courseCheck = await db.query(
    `SELECT id::text
     FROM institution_courses
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
     LIMIT 1`,
    [courseId, institutionId]
  );
  if (!courseCheck.rowCount) return { ok: false, error: 'Course not found' };

  if (subjectIds.length) {
    const validSubjects = await db.query(
      `SELECT id::text
       FROM institution_subjects
       WHERE institution_id = $1::uuid
         AND id = ANY($2::uuid[])`,
      [institutionId, subjectIds]
    );
    const validSet = new Set((validSubjects.rows as Array<Record<string, unknown>>).map((row) => String(row.id || '')));
    const invalid = subjectIds.find((id) => !validSet.has(id));
    if (invalid) return { ok: false, error: 'One or more subjects are invalid for this institution' };
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    // Serialize replacements, including the first mapping for a course.
    await client.query('SELECT id FROM institution_courses WHERE institution_id=$1 AND id=$2 FOR UPDATE',
      [institutionId,courseId]);
    await client.query(
      `UPDATE institution_course_subject_map
       SET is_active = FALSE,
           updated_by = $3::uuid,
           updated_at = NOW()
       WHERE institution_id = $1::uuid
         AND course_id = $2::uuid`,
      [institutionId, courseId, actorId]
    );

    for (let index = 0; index < subjectIds.length; index += 1) {
      const subjectId = subjectIds[index];
      await client.query(
        `INSERT INTO institution_course_subject_map
          (institution_id, course_id, institution_subject_id, sort_order, is_active, created_by, updated_by, created_at, updated_at,timetable_target)
         VALUES
          ($1::uuid, $2::uuid, $3::uuid, $4, TRUE, $5::uuid, $5::uuid, NOW(), NOW(),$6)
         ON CONFLICT (course_id, institution_subject_id)
         DO UPDATE SET
           timetable_target=CASE WHEN $7::boolean THEN EXCLUDED.timetable_target ELSE institution_course_subject_map.timetable_target END,
           sort_order = EXCLUDED.sort_order,
           is_active = TRUE,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [institutionId, courseId, subjectId, (index + 1) * 10, actorId,input.targets?.[subjectId],input.targets?.[subjectId]!==undefined]
      );
    }
    await auditProfile(client,resolved.access,institutionId,'COURSE_SUBJECTS_SAVED');
    await client.query('COMMIT');
    return { ok: true, courseId };
  } catch (error) {
    await client.query('ROLLBACK');
    return { ok: false, error: error instanceof Error ? error.message : 'Failed to save course-subject mappings' };
  } finally {
    client.release();
  }
}

function toPolicyMode(value: unknown): 'ONCE_DAILY' | 'TWICE_DAILY' | 'EVERY_PERIOD' | 'EVENT_BASED' | 'MIXED' {
  const mode = cleanText(value).toUpperCase();
  if (mode === 'DAILY' || mode === 'ONCE_DAILY') return 'ONCE_DAILY';
  if (mode === 'TWICE_DAILY') return 'TWICE_DAILY';
  if (mode === 'PERIODIC' || mode === 'EVERY_PERIOD') return 'EVERY_PERIOD';
  if (mode === 'MIXED') return 'MIXED';
  return 'EVENT_BASED';
}

export async function getCourseAttendancePolicyMappings(input: {
  token: string;
  institutionId?: string;
  courseId: string;
}): Promise<CourseAttendancePolicyMappingResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view attendance policy mappings' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const courseId = cleanText(input.courseId);
  if (!courseId) return { ok: false, error: 'courseId is required' };

  const courseOut = await db.query(
    `SELECT id::text AS course_id, attendance_policy_id::text AS attendance_policy_id
     FROM institution_courses
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
     LIMIT 1`,
    [courseId, institutionId]
  );
  if (!courseOut.rowCount) return { ok: false, error: 'Course not found' };

  const policyOut = await db.query(
    `SELECT
       p.id::text AS policy_id,
       COALESCE(NULLIF(p.policy_name, ''), 'Policy') AS policy_name,
       p.attendance_mode,
       p.is_active
     FROM attendance_policies p
     WHERE p.institution_id = $1::uuid
       AND p.is_active = TRUE
       AND p.campus_id IS NULL
       AND p.course_id IS NULL
     ORDER BY LOWER(COALESCE(NULLIF(p.policy_name, ''), 'Policy')) ASC, p.updated_at DESC`,
    [institutionId]
  );

  const selectedPolicyId = String((courseOut.rows[0] as Record<string, unknown>).attendance_policy_id || '') || null;
  return {
    ok: true,
    canManage: canChangeSchoolDefaults(resolved.access),
    courseId,
    selectedPolicyId,
    policyRows: (policyOut.rows as Array<Record<string, unknown>>).map((row) => ({
      policyId: String(row.policy_id || ''),
      policyName: String(row.policy_name || ''),
      attendanceMode: toPolicyMode(row.attendance_mode),
      isActive: Boolean(row.is_active)
    }))
  };
}

export async function upsertCourseAttendancePolicyMapping(input: {
  token: string;
  institutionId?: string;
  courseId: string;
  policyId?: string | null;
}): Promise<{ ok: true; courseId: string; policyId: string | null } | { ok: false; error: string }> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canChangeSchoolDefaults(resolved.access)) return { ok: false, error: 'Not allowed to manage attendance policy mappings' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const courseId = cleanText(input.courseId);
  const policyId = cleanText(input.policyId || '');
  if (!courseId) return { ok: false, error: 'courseId is required' };

  const courseOut = await db.query(
    `SELECT id::text AS course_id
     FROM institution_courses
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
     LIMIT 1`,
    [courseId, institutionId]
  );
  if (!courseOut.rowCount) return { ok: false, error: 'Course not found' };

  if (policyId) {
    const policyOut = await db.query(
      `SELECT id::text
       FROM attendance_policies
       WHERE id = $1::uuid
         AND institution_id = $2::uuid
         AND is_active = TRUE
         AND campus_id IS NULL
         AND course_id IS NULL
       LIMIT 1`,
      [policyId, institutionId]
    );
    if (!policyOut.rowCount) return { ok: false, error: 'Selected attendance policy is invalid for this institution' };
  }

  await db.query(
    `UPDATE institution_courses
     SET attendance_policy_id = NULLIF($3, '')::uuid,
         updated_by = NULLIF($4, '')::uuid,
         updated_at = NOW()
     WHERE id = $1::uuid
       AND institution_id = $2::uuid`,
    [courseId, institutionId, policyId, cleanText(resolved.access.accountId)]
  );

  await db.query(
    `INSERT INTO audit_logs
      (tenant_institution_id, actor_account_id, actor_profile_id, event_code, event_status, module_code, payload_json, created_at)
     VALUES
      ($1::uuid, $2::uuid, $3::uuid, 'COURSE_ATTENDANCE_POLICY_MAPPING_UPSERT', 'SUCCESS', 'ACADEMICS', $4::jsonb, NOW())`,
    [
      institutionId,
      cleanText(resolved.access.accountId),
      cleanText(resolved.access.profileId),
      JSON.stringify({
        courseId,
        policyId: policyId || null
      })
    ]
  );

  return { ok: true, courseId, policyId: policyId || null };
}

export async function getSectionAttendancePolicyMappings(input: {
  token: string;
  institutionId?: string;
  sectionId: string;
  attendanceDate?: string;
}): Promise<SectionAttendancePolicyMappingResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view attendance policy mappings' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const sectionId = cleanText(input.sectionId);
  if (!sectionId) return { ok: false, error: 'sectionId is required' };

  const sectionOut = await resolveSectionScope({ sectionId, institutionId,campuses:resolved.access.allowedCampusIds });
  if (!sectionOut.ok) return sectionOut;

  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(cleanText(input.attendanceDate))
    ? cleanText(input.attendanceDate)
    : new Date().toISOString().slice(0, 10);

  const selectedOut = await db.query(
    `SELECT
       m.policy_id::text AS policy_id,
       m.effective_from::text AS effective_from
     FROM section_attendance_policy_mappings m
     JOIN attendance_policies p ON p.id=m.policy_id AND p.institution_id=m.institution_id
       AND (p.campus_id IS NULL OR p.campus_id=$4::uuid)
       AND (p.course_id IS NULL OR p.course_id=$5::uuid)
       AND p.is_active
     WHERE m.institution_id = $1::uuid
       AND m.campus_course_section_id = $2::uuid
       AND m.is_active = TRUE
       AND m.effective_from <= $3::date
     ORDER BY m.effective_from DESC, m.updated_at DESC
     LIMIT 1`,
    [institutionId, sectionId, dateText, sectionOut.row.campusId, sectionOut.row.courseId]
  );

  const policyOut = await db.query(
    `SELECT
       p.id::text AS policy_id,
       COALESCE(NULLIF(p.policy_name, ''), 'Policy') AS policy_name,
       p.attendance_mode,
       p.is_active
     FROM attendance_policies p
     WHERE p.institution_id = $1::uuid
       AND p.is_active = TRUE
       AND p.campus_id IS NULL
       AND p.course_id IS NULL
     ORDER BY LOWER(COALESCE(NULLIF(p.policy_name, ''), 'Policy')) ASC, p.updated_at DESC`,
    [institutionId]
  );

  const historyOut = await db.query(
    `SELECT
       m.id::text AS mapping_id,
       m.policy_id::text AS policy_id,
       COALESCE(NULLIF(p.policy_name, ''), 'Policy') AS policy_name,
       p.attendance_mode,
       m.effective_from::text AS effective_from,
       m.is_active
     FROM section_attendance_policy_mappings m
     JOIN attendance_policies p ON p.id = m.policy_id AND p.institution_id=m.institution_id
       AND (p.campus_id IS NULL OR p.campus_id=$3::uuid)
       AND (p.course_id IS NULL OR p.course_id=$4::uuid)
     WHERE m.institution_id = $1::uuid
       AND m.campus_course_section_id = $2::uuid
     ORDER BY m.effective_from DESC, m.updated_at DESC
     LIMIT 50`,
    [institutionId, sectionId, sectionOut.row.campusId, sectionOut.row.courseId]
  );

  const selected = (selectedOut.rows[0] as Record<string, unknown> | undefined) || null;
  return {
    ok: true,
    canManage: canManage(resolved.access),
    sectionId,
    selectedPolicyId: selected ? String(selected.policy_id || '') || null : null,
    effectiveFrom: selected ? String(selected.effective_from || '') || null : null,
    policyRows: (policyOut.rows as Array<Record<string, unknown>>).map((row) => ({
      policyId: String(row.policy_id || ''),
      policyName: String(row.policy_name || ''),
      attendanceMode: toPolicyMode(row.attendance_mode),
      isActive: Boolean(row.is_active)
    })),
    historyRows: (historyOut.rows as Array<Record<string, unknown>>).map((row) => ({
      mappingId: String(row.mapping_id || ''),
      policyId: String(row.policy_id || ''),
      policyName: String(row.policy_name || ''),
      attendanceMode: toPolicyMode(row.attendance_mode),
      effectiveFrom: String(row.effective_from || ''),
      isActive: Boolean(row.is_active)
    }))
  };
}

export async function upsertSectionAttendancePolicyMapping(input: {
  token: string;
  institutionId?: string;
  sectionId: string;
  policyId?: string | null;
  effectiveFrom: string;
  isActive?: boolean;
}): Promise<{ ok: true; sectionId: string; policyId: string | null; effectiveFrom: string } | { ok: false; error: string }> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to manage attendance policy mappings' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const sectionId = cleanText(input.sectionId);
  const policyId = cleanText(input.policyId || '');
  const effectiveFrom = cleanText(input.effectiveFrom);
  if (!sectionId) return { ok: false, error: 'sectionId is required' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)) return { ok: false, error: 'effectiveFrom is required' };

  const sectionOut = await resolveSectionScope({ sectionId, institutionId,campuses:resolved.access.allowedCampusIds });
  if (!sectionOut.ok) return sectionOut;

  if (!policyId) {
    await db.query(
      `UPDATE section_attendance_policy_mappings
       SET is_active = FALSE,
           updated_by = NULLIF($4, '')::uuid,
           updated_at = NOW()
       WHERE institution_id = $1::uuid
         AND campus_course_section_id = $2::uuid
         AND effective_from = $3::date`,
      [institutionId, sectionId, effectiveFrom, cleanText(resolved.access.accountId)]
    );
  } else {
    const policyOut = await db.query(
      `SELECT id::text
       FROM attendance_policies
       WHERE id = $1::uuid
         AND institution_id = $2::uuid
         AND is_active = TRUE
         AND (campus_id IS NULL OR campus_id=$3::uuid)
         AND (course_id IS NULL OR course_id=$4::uuid)
       LIMIT 1`,
      [policyId, institutionId, sectionOut.row.campusId, sectionOut.row.courseId]
    );
    if (!policyOut.rowCount) return { ok: false, error: 'Not authorized for this section policy' };

    await db.query(
      `INSERT INTO section_attendance_policy_mappings
        (institution_id, campus_course_section_id, policy_id, effective_from, is_active, created_by, updated_by, created_at, updated_at)
       VALUES
        ($1::uuid, $2::uuid, $3::uuid, $4::date, $5, NULLIF($6, '')::uuid, NULLIF($6, '')::uuid, NOW(), NOW())
       ON CONFLICT (campus_course_section_id, effective_from)
       DO UPDATE SET
         policy_id = EXCLUDED.policy_id,
         is_active = EXCLUDED.is_active,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [institutionId, sectionId, policyId, effectiveFrom, input.isActive !== false, cleanText(resolved.access.accountId)]
    );
  }

  await db.query(
    `INSERT INTO audit_logs
      (tenant_institution_id, actor_account_id, actor_profile_id, event_code, event_status, module_code, payload_json, created_at)
     VALUES
      ($1::uuid, $2::uuid, $3::uuid, 'SECTION_ATTENDANCE_POLICY_MAPPING_UPSERT', 'SUCCESS', 'ACADEMICS', $4::jsonb, NOW())`,
    [
      institutionId,
      cleanText(resolved.access.accountId),
      cleanText(resolved.access.profileId),
      JSON.stringify({
        sectionId,
        courseId: sectionOut.row.courseId,
        policyId: policyId || null,
        effectiveFrom,
        isActive: input.isActive !== false
      })
    ]
  );

  return { ok: true, sectionId, policyId: policyId || null, effectiveFrom };
}

export async function listSoftwareSectionAssignmentRoles(input: {
  token: string;
}): Promise<SectionAssignmentRoleSettingsResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view assignment roles' };
  if (!resolved.access.isCompanyRole) return { ok: false, error: 'Not allowed to manage software assignment roles' };

  const result = await db.query(
    `SELECT
       id::text AS software_role_id,
       role_code,
       display_name,
       role_type,
       sort_order,
       is_active
     FROM software_class_assignment_roles
     ORDER BY sort_order ASC, LOWER(display_name) ASC, role_code ASC`
  );

  return {
    ok: true,
    canManage: canManageSoftwareRoles(resolved.access),
    roles: (result.rows as Array<Record<string, unknown>>).map((row) => ({
      softwareRoleId: String(row.software_role_id || ''),
      roleCode: String(row.role_code || ''),
      displayName: String(row.display_name || ''),
      roleType: String(row.role_type || 'GENERAL') === 'SUBJECT' ? 'SUBJECT' : 'GENERAL',
      sortOrder: Number(row.sort_order || 100),
      isEnabled: Boolean(row.is_active),
      isActive: Boolean(row.is_active)
    }))
  };
}

export async function upsertSoftwareSectionAssignmentRoles(input: {
  token: string;
  roles: Array<{
    softwareRoleId?: string;
    roleCode: string;
    displayName: string;
    roleType: 'GENERAL' | 'SUBJECT';
    sortOrder?: number;
    isActive?: boolean;
  }>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManageSoftwareRoles(resolved.access)) return { ok: false, error: 'Not allowed to manage software assignment roles' };

  const roles = Array.isArray(input.roles) ? input.roles : [];
  if (!roles.length) return { ok: false, error: 'At least one role is required' };
  const actorId = cleanText(resolved.access.accountId) || null;

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    for (const row of roles) {
      const roleCode = cleanText(row.roleCode).toUpperCase();
      const displayName = cleanText(row.displayName);
      const roleType = String(row.roleType || 'GENERAL') === 'SUBJECT' ? 'SUBJECT' : 'GENERAL';
      const isActive = row.isActive === undefined ? true : Boolean(row.isActive);
      const sortOrder = normalizeSortOrder(row.sortOrder);
      if (!roleCode) throw new Error('roleCode is required');
      if (!displayName) throw new Error('displayName is required');
      await client.query(
        `INSERT INTO software_class_assignment_roles
          (id, role_code, display_name, role_type, sort_order, is_active, created_by, updated_by, created_at, updated_at)
         VALUES
          (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7::uuid, $7::uuid, NOW(), NOW())
         ON CONFLICT (role_code) DO UPDATE
         SET display_name = EXCLUDED.display_name,
             role_type = EXCLUDED.role_type,
             sort_order = EXCLUDED.sort_order,
             is_active = EXCLUDED.is_active,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()`,
        [cleanText(row.softwareRoleId) || null, roleCode, displayName, roleType, sortOrder, isActive, actorId]
      );
    }

    await client.query(
      `INSERT INTO institution_class_assignment_roles
        (institution_id, software_role_id, display_name_override, sort_order, is_enabled, is_active, created_at, updated_at)
       SELECT i.id, sr.id, NULL, sr.sort_order, TRUE, TRUE, NOW(), NOW()
       FROM institutions i
       JOIN software_class_assignment_roles sr ON sr.is_active = TRUE
       ON CONFLICT (institution_id, software_role_id) DO NOTHING`
    );
    await client.query('COMMIT');
    return { ok: true };
  } catch (error) {
    await client.query('ROLLBACK');
    return { ok: false, error: error instanceof Error ? error.message : 'Failed to save software assignment roles' };
  } finally {
    client.release();
  }
}

export async function listInstitutionSectionAssignmentRoles(input: {
  token: string;
  institutionId?: string;
}): Promise<SectionAssignmentRoleSettingsResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view assignment roles' };
  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const roles = await fetchEffectiveSectionAssignmentRoles({
    institutionId: scoped.institutionId,
    onlyEnabled: false
  });
  return {
    ok: true,
    canManage: canChangeSchoolDefaults(resolved.access),
    roles
  };
}

export async function upsertInstitutionSectionAssignmentRoles(input: {
  token: string;
  institutionId?: string;
  roles: Array<{
    softwareRoleId: string;
    displayName?: string;
    sortOrder?: number;
    isEnabled?: boolean;
    isActive?: boolean;
  }>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canChangeSchoolDefaults(resolved.access)) return { ok: false, error: 'Not allowed to manage assignment roles' };
  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const roles = Array.isArray(input.roles) ? input.roles : [];
  if (!roles.length) return { ok: false, error: 'At least one role is required' };
  const actorId = cleanText(resolved.access.accountId) || null;

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    for (const row of roles) {
      const softwareRoleId = cleanText(row.softwareRoleId);
      if (!softwareRoleId) throw new Error('softwareRoleId is required');
      await client.query(
        `INSERT INTO institution_class_assignment_roles
          (institution_id, software_role_id, display_name_override, sort_order, is_enabled, is_active, created_by, updated_by, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, NULLIF($3, ''), $4, $5, $6, $7::uuid, $7::uuid, NOW(), NOW())
         ON CONFLICT (institution_id, software_role_id)
         DO UPDATE SET
           display_name_override = EXCLUDED.display_name_override,
           sort_order = EXCLUDED.sort_order,
           is_enabled = EXCLUDED.is_enabled,
           is_active = EXCLUDED.is_active,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [
          scoped.institutionId,
          softwareRoleId,
          cleanText(row.displayName),
          normalizeSortOrder(row.sortOrder),
          row.isEnabled === undefined ? true : Boolean(row.isEnabled),
          row.isActive === undefined ? true : Boolean(row.isActive),
          actorId
        ]
      );
    }
    await client.query('COMMIT');
    return { ok: true };
  } catch (error) {
    await client.query('ROLLBACK');
    return { ok: false, error: error instanceof Error ? error.message : 'Failed to save institution assignment roles' };
  } finally {
    client.release();
  }
}

export async function getSectionAssignmentComposer(input: {
  token: string;
  institutionId?: string;
  sectionId: string;
}): Promise<SectionAssignmentComposerResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view section assignment composer' };
  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const sectionId = cleanText(input.sectionId);
  if (!sectionId) return { ok: false, error: 'sectionId is required' };

  const scope=await resolveSectionScope({sectionId,institutionId,campuses:resolved.access.allowedCampusIds});
  if(!scope.ok)return scope;
  const sectionResult = await db.query(
    `SELECT
       cs.id::text AS section_id,
       cs.section_name,
       cco.course_id::text AS course_id,
       ic.course_code,
       ic.course_name,
       cco.campus_id::text AS campus_id,
       c.name AS campus_name,
       cco.academic_year_id::text AS academic_year_id,
       iay.display_name AS academic_year_name
     FROM campus_course_sections cs
     JOIN campus_course_offerings cco
       ON cco.id = cs.campus_course_offering_id
     JOIN institution_courses ic
       ON ic.id = cco.course_id
     JOIN campuses c
       ON c.id = cco.campus_id
     JOIN institution_academic_years iay
       ON iay.id = cco.academic_year_id
     WHERE cs.id = $1::uuid
       AND cco.institution_id = $2::uuid
     LIMIT 1`,
    [sectionId, institutionId]
  );
  if (!sectionResult.rowCount) return { ok: false, error: 'Section not found' };
  const sectionRow = sectionResult.rows[0] as Record<string, unknown>;

  const [roles, subjects, teacherCandidates, assignmentsResult] = await Promise.all([
    fetchEffectiveSectionAssignmentRoles({ institutionId, onlyEnabled: true }),
    db.query(
      `SELECT
         s.id::text AS subject_id,
         s.subject_name,
         COALESCE(m.sort_order, s.sort_order) AS sort_order
       FROM institution_course_subject_map m
       JOIN institution_subjects s
         ON s.id = m.institution_subject_id
       WHERE m.institution_id = $1::uuid
         AND m.course_id = $2::uuid
         AND m.is_active = TRUE
         AND s.is_active = TRUE
       ORDER BY COALESCE(m.sort_order, s.sort_order) ASC, LOWER(s.subject_name) ASC`,
      [institutionId, String(sectionRow.course_id || '')]
    ),
    fetchTeacherCandidatesForCampus({
      institutionId,
      campusId: String(sectionRow.campus_id || '')
    }),
    db.query(
      `SELECT
         a.id::text AS assignment_id,
         a.software_role_id::text AS software_role_id,
         sr.role_code,
         a.institution_subject_id::text AS institution_subject_id,
         a.staff_id::text AS staff_id,
         a.valid_from,
         a.valid_to,
         a.remarks
       FROM class_section_staff_assignments a
       JOIN software_class_assignment_roles sr
         ON sr.id = a.software_role_id
       WHERE a.institution_id = $1::uuid
         AND a.campus_course_section_id = $2::uuid
         AND a.is_active = TRUE
       ORDER BY sr.sort_order ASC, LOWER(sr.display_name) ASC, a.updated_at DESC`,
      [institutionId, sectionId]
    )
  ]);

  return {
    ok: true,
    canManage: canManage(resolved.access),
    section: {
      sectionId: String(sectionRow.section_id || ''),
      sectionName: String(sectionRow.section_name || ''),
      campusId: String(sectionRow.campus_id || ''),
      campusName: String(sectionRow.campus_name || ''),
      academicYearId: String(sectionRow.academic_year_id || ''),
      academicYearName: String(sectionRow.academic_year_name || ''),
      courseId: String(sectionRow.course_id || ''),
      courseCode: String(sectionRow.course_code || ''),
      courseName: String(sectionRow.course_name || '')
    },
    roles: roles.map((item) => ({
      softwareRoleId: item.softwareRoleId,
      roleCode: item.roleCode,
      displayName: item.displayName,
      roleType: item.roleType,
      sortOrder: item.sortOrder
    })),
    subjects: (subjects.rows as Array<Record<string, unknown>>).map((row) => ({
      subjectId: String(row.subject_id || ''),
      subjectName: String(row.subject_name || ''),
      sortOrder: Number(row.sort_order || 100)
    })),
    teacherCandidates,
    assignments: (assignmentsResult.rows as Array<Record<string, unknown>>).map((row) => ({
      assignmentId: String(row.assignment_id || ''),
      softwareRoleId: String(row.software_role_id || ''),
      roleCode: String(row.role_code || ''),
      institutionSubjectId: row.institution_subject_id ? String(row.institution_subject_id) : null,
      staffId: String(row.staff_id || ''),
      validFrom: row.valid_from ? String(row.valid_from) : null,
      validTo: row.valid_to ? String(row.valid_to) : null,
      remarks: row.remarks ? String(row.remarks) : null
    }))
  };
}

export async function upsertSectionRoleAssignments(input: {
  token: string;
  institutionId?: string;
  sectionId: string;
  assignments: Array<{
    softwareRoleId: string;
    institutionSubjectId?: string;
    staffId?: string;
  }>;
  validFrom?: string;
  validTo?: string;
  remarks?: string;
}): Promise<AssignmentUpsertResult> {
  const resolved = await academicAccess(input);
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to manage section assignments' };
  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const sectionId = cleanText(input.sectionId);
  if (!sectionId) return { ok: false, error: 'sectionId is required' };

  const sectionScope = await resolveSectionScope({ sectionId, institutionId,campuses:resolved.access.allowedCampusIds });
  if (!sectionScope.ok) return sectionScope;
  const campusId = sectionScope.row.campusId;

  const [effectiveRoles, mappedSubjects] = await Promise.all([
    fetchEffectiveSectionAssignmentRoles({ institutionId, onlyEnabled: true }),
    db.query(
      `SELECT institution_subject_id::text AS institution_subject_id
       FROM institution_course_subject_map
       WHERE institution_id = $1::uuid
         AND course_id = $2::uuid
         AND is_active = TRUE`,
      [institutionId, sectionScope.row.courseId]
    )
  ]);
  const roleById = new Map(effectiveRoles.map((row) => [row.softwareRoleId, row]));
  const mappedSubjectSet = new Set((mappedSubjects.rows as Array<Record<string, unknown>>).map((row) => String(row.institution_subject_id || '')));

  const rawAssignments = Array.isArray(input.assignments) ? input.assignments : [];
  const normalizedAssignments = rawAssignments
    .map((row) => ({
      softwareRoleId: cleanText(row.softwareRoleId),
      institutionSubjectId: cleanText(row.institutionSubjectId) || null,
      staffId: cleanText(row.staffId) || null
    }))
    .filter((row) => row.softwareRoleId);

  const slotSet = new Set<string>();
  for (const row of normalizedAssignments) {
    const role = roleById.get(row.softwareRoleId);
    if (!role) return { ok: false, error: 'One or more assignment roles are invalid or disabled' };
    if (role.roleType === 'SUBJECT') {
      if (!row.institutionSubjectId) return { ok: false, error: `Subject is required for ${role.displayName}` };
      if (!mappedSubjectSet.has(row.institutionSubjectId)) {
        return { ok: false, error: `Subject mapping is missing for role ${role.displayName}` };
      }
    } else {
      row.institutionSubjectId = null;
    }
    if (!row.staffId) continue;
    const slot = `${row.softwareRoleId}:${row.institutionSubjectId || '-'}`;
    if (slotSet.has(slot)) return { ok: false, error: 'Duplicate role assignment slot detected' };
    slotSet.add(slot);
    const candidate = await assertTeachingStaffInCampus({
      staffId: row.staffId,
      institutionId,
      campusId
    });
    if (!candidate.ok) return candidate;
  }

  const actorId = cleanText(resolved.access.accountId) || null;
  const validFrom = normalizeDate(input.validFrom);
  const validTo = normalizeDate(input.validTo);
  if ((input.validFrom && !validFrom) || (input.validTo && !validTo)) {
    return { ok: false, error: 'Invalid date format. Use YYYY-MM-DD' };
  }
  if (validFrom && validTo && validFrom > validTo) return { ok: false, error: 'validFrom cannot be after validTo' };
  const remarks = cleanText(input.remarks).slice(0, 1000) || null;

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `UPDATE class_section_staff_assignments
       SET is_active = FALSE,
           updated_by = $2::uuid,
           updated_at = NOW()
       WHERE institution_id = $1::uuid
         AND campus_course_section_id = $3::uuid
         AND is_active = TRUE`,
      [institutionId, actorId, sectionId]
    );

    for (const row of normalizedAssignments) {
      if (!row.staffId) continue;
      await client.query(
        `INSERT INTO class_section_staff_assignments
          (institution_id, campus_course_section_id, software_role_id, institution_subject_id, staff_id, valid_from, valid_to, remarks, is_active, created_by, updated_by, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::date, $7::date, $8, TRUE, $9::uuid, $9::uuid, NOW(), NOW())`,
        [
          institutionId,
          sectionId,
          row.softwareRoleId,
          row.institutionSubjectId,
          row.staffId,
          validFrom,
          validTo,
          remarks,
          actorId
        ]
      );
    }

    await client.query(
      `UPDATE staff_teaching_assignments
       SET is_active = FALSE,
           updated_by = $2::uuid,
           updated_at = NOW()
       WHERE campus_course_section_id = $1::uuid
         AND is_active = TRUE`,
      [sectionId, actorId]
    );

    for (const row of normalizedAssignments) {
      if (!row.staffId) continue;
      const role = roleById.get(row.softwareRoleId);
      if (!role) continue;
      const isClassTeacher = role.roleCode === 'PRIMARY_CLASS_TEACHER';
      const isCoordinator = role.roleCode === 'CLASS_COORDINATOR';
      const subjectId = role.roleCode === 'SUBJECT_TEACHER' ? row.institutionSubjectId : null;
      if (!isClassTeacher && !isCoordinator && !subjectId) continue;
      await client.query(
        `INSERT INTO staff_teaching_assignments
          (staff_id, institution_subject_id, campus_course_section_id, is_class_teacher, is_coordinator, valid_from, valid_to, remarks, is_active, created_by, updated_by, created_at, updated_at)
         VALUES
          ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::date, $7::date, $8, TRUE, $9::uuid, $9::uuid, NOW(), NOW())`,
        [row.staffId, subjectId, sectionId, isClassTeacher, isCoordinator, validFrom, validTo, remarks, actorId]
      );
    }

    await client.query('COMMIT');
    return { ok: true, sectionId };
  } catch (error) {
    await client.query('ROLLBACK');
    return { ok: false, error: error instanceof Error ? error.message : 'Failed to update section assignments' };
  } finally {
    client.release();
  }
}
