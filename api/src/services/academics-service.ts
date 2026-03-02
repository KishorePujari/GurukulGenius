import { db } from '../db.js';
import { hasAnyPermission, resolveTenantAccessFromToken, type TenantAccessProfile } from './tenant-access-service.js';

const VIEW_ANY = ['academics.view', 'academics.manage', 'access_control.manage'];
const MANAGE_ANY = ['academics.manage', 'access_control.manage'];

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
     LIMIT 1`,
    [sectionId, institutionId]
  );
  if (!result.rowCount) return { ok: false, error: 'Section not found' };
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

async function resolveCampusOfferingId(input: {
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

  const existing = await db.query(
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

  const inserted = await db.query(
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
     WHERE s.id = $1::uuid
       AND s.institution_id = $2::uuid
       AND s.staff_type = 'TEACHING'
       AND s.is_active = TRUE
       AND s.is_deleted = FALSE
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
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token),
    targetInstitutionId: cleanText(input.institutionId) || undefined
  });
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
       cs.section_name,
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
         s.staff_code,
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
         s.staff_code,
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
  sortOrder?: number;
  isActive?: boolean;
}): Promise<SectionUpsertResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token),
    targetInstitutionId: cleanText(input.institutionId) || undefined
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to manage class sections' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const sectionName = normalizeSectionName(input.sectionName);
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

  const offeringId = await resolveCampusOfferingId({
    institutionId,
    campusId,
    academicYearId,
    courseId,
    actorAccountId: actorId
  });
  if (!offeringId) return { ok: false, error: 'Unable to resolve campus course offering' };

  if (sectionId) {
    const existing = await resolveSectionScope({ sectionId, institutionId });
    if (!existing.ok) return existing;
    if (existing.row.campusId !== campusId || existing.row.academicYearId !== academicYearId || existing.row.courseId !== courseId) {
      return { ok: false, error: 'Section cannot be moved across campus/year/course. Create a new section instead.' };
    }
    const updated = await db.query(
      `UPDATE campus_course_sections
       SET section_name = $2,
           sort_order = $3,
           is_active = $4,
           updated_by = $5::uuid,
           updated_at = NOW()
       WHERE id = $1::uuid
       RETURNING id::text`,
      [sectionId, sectionName, sortOrder, isActive, actorId]
    );
    if (!updated.rowCount) return { ok: false, error: 'Section not found' };
    return { ok: true, sectionId: String((updated.rows[0] as { id?: string }).id || '') };
  }

  const inserted = await db.query(
    `INSERT INTO campus_course_sections
      (campus_id, course_id, campus_course_offering_id, section_name, sort_order, is_active, created_by, updated_by, created_at, updated_at)
     VALUES
      ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7::uuid, $7::uuid, NOW(), NOW())
     ON CONFLICT (campus_course_offering_id, section_name)
     DO UPDATE SET
       sort_order = EXCLUDED.sort_order,
       is_active = EXCLUDED.is_active,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()
     RETURNING id::text`,
    [campusId, courseId, offeringId, sectionName, sortOrder, isActive, actorId]
  );
  return { ok: true, sectionId: String((inserted.rows[0] as { id?: string }).id || '') };
}

export async function listTeacherCandidates(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<TeacherCandidateListResult> {
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token),
    targetInstitutionId: cleanText(input.institutionId) || undefined
  });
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

  const params: unknown[] = [institutionId, campusId];
  const whereParts: string[] = [
    's.institution_id = $1::uuid',
    "s.staff_type = 'TEACHING'",
    's.is_active = TRUE',
    's.is_deleted = FALSE',
    `(
      $2::uuid IS NULL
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
      `(LOWER(COALESCE(s.staff_code, '')) LIKE $${idx}
        OR LOWER(CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, ''))) LIKE $${idx}
        OR LOWER(COALESCE(s.mobile_number, '')) LIKE $${idx})`
    );
  }
  const whereSql = `WHERE ${whereParts.join(' AND ')}`;

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM staff s
     ${whereSql}`,
    params
  );
  const total = Number((countResult.rows[0] as { total?: number } | undefined)?.total || 0);

  params.push(pageSize, offset);
  const listResult = await db.query(
    `SELECT
       s.id::text AS staff_id,
       s.staff_code,
       CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, '')) AS full_name,
       COALESCE(s.mobile_number, '') AS mobile_number,
       s.primary_campus_id::text AS campus_id,
       c.name AS campus_name
     FROM staff s
     LEFT JOIN campuses c
       ON c.id = s.primary_campus_id
     ${whereSql}
     ORDER BY LOWER(CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, ''))) ASC, s.staff_code ASC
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
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token),
    targetInstitutionId: cleanText(input.institutionId) || undefined
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view section assignments' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const sectionId = cleanText(input.sectionId);
  if (!sectionId) return { ok: false, error: 'sectionId is required' };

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
         s.staff_code,
         CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, '')) AS full_name,
         s.mobile_number,
         sta.valid_from,
         sta.valid_to,
         sta.remarks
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
         s.staff_code,
         CONCAT_WS(' ', s.first_name, NULLIF(s.middle_name, ''), NULLIF(s.last_name, '')) AS full_name,
         s.mobile_number,
         sta.valid_from,
         sta.valid_to,
         sta.remarks
       FROM staff_teaching_assignments sta
       JOIN staff s
         ON s.id = sta.staff_id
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
  const resolved = await resolveTenantAccessFromToken({
    token: cleanText(input.token),
    targetInstitutionId: cleanText(input.institutionId) || undefined
  });
  if (!resolved.ok) return { ok: false, error: resolved.error };
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to manage section assignments' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const institutionId = scoped.institutionId;
  const sectionId = cleanText(input.sectionId);
  if (!sectionId) return { ok: false, error: 'sectionId is required' };

  const sectionScope = await resolveSectionScope({ sectionId, institutionId });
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
