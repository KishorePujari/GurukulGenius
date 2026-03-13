import { db } from '../db.js';
import { getAuthContext } from './auth-service.js';
import { hasAnyPermission, resolveTenantAccessFromToken, type TenantAccessProfile } from './tenant-access-service.js';

const VIEW_ANY = ['attendance.view', 'attendance.manage', 'access_control.manage'];
const MANAGE_ANY = ['attendance.manage', 'access_control.manage'];
const TEACHER_ROLE_CODES = new Set(['PRIMARY_CLASS_TEACHER', 'SECONDARY_CLASS_TEACHER', 'CLASS_COORDINATOR', 'SUBJECT_TEACHER']);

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

function normalizeDate(value: unknown): string {
  const text = cleanText(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return '';
  return text;
}

function normalizeOptionalDate(value: unknown): string | null {
  const text = normalizeDate(value);
  return text || null;
}

function normalizePeriodNo(value: unknown): number {
  const n = Number(value || 1);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(20, Math.trunc(n)));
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

async function resolveOwnStaffId(input: {
  accountId: string;
  institutionId: string;
}): Promise<string | null> {
  const out = await db.query(
    `SELECT s.id::text AS id
     FROM auth_accounts a
     JOIN staff_contacts sc ON sc.mobile_primary = a.mobile
     JOIN staff s ON s.id = sc.staff_id
     WHERE a.id = $1::uuid
       AND s.institution_id = $2::uuid
       AND s.soft_deleted = FALSE
       AND s.is_active = TRUE
     ORDER BY s.updated_at DESC
     LIMIT 1`,
    [cleanText(input.accountId), cleanText(input.institutionId)]
  );
  const row = (out.rows[0] as { id?: string } | undefined) || null;
  return cleanText(row?.id);
}

async function resolveSectionScope(input: {
  institutionId: string;
  campusCourseSectionId: string;
}): Promise<
  | {
      ok: true;
      row: {
        sectionId: string;
        sectionName: string;
        campusId: string;
        campusName: string;
        academicYearId: string;
        academicYearName: string;
        courseId: string;
        courseName: string;
      };
    }
  | { ok: false; error: string }
> {
  const out = await db.query(
    `SELECT
       cs.id::text AS section_id,
       cs.section_name,
       cco.campus_id::text AS campus_id,
       c.name AS campus_name,
       cco.academic_year_id::text AS academic_year_id,
       ay.display_name AS academic_year_name,
       cco.course_id::text AS course_id,
       ic.course_name
     FROM campus_course_sections cs
     JOIN campus_course_offerings cco ON cco.id = cs.campus_course_offering_id
     JOIN campuses c ON c.id = cco.campus_id
     LEFT JOIN institution_academic_years ay ON ay.id = cco.academic_year_id
     LEFT JOIN institution_courses ic ON ic.id = cco.course_id
     WHERE cs.id = $1::uuid
       AND cco.institution_id = $2::uuid
       AND cs.is_active = TRUE
       AND cco.is_active = TRUE
     LIMIT 1`,
    [cleanText(input.campusCourseSectionId), cleanText(input.institutionId)]
  );
  if (!out.rowCount) return { ok: false, error: 'Section not found' };
  const row = out.rows[0] as Record<string, unknown>;
  return {
    ok: true,
    row: {
      sectionId: String(row.section_id || ''),
      sectionName: String(row.section_name || ''),
      campusId: String(row.campus_id || ''),
      campusName: String(row.campus_name || ''),
      academicYearId: String(row.academic_year_id || ''),
      academicYearName: String(row.academic_year_name || ''),
      courseId: String(row.course_id || ''),
      courseName: String(row.course_name || '')
    }
  };
}

async function writeAudit(input: {
  institutionId: string;
  campusId?: string | null;
  actorAccountId: string;
  actorProfileId: string;
  actionCode: string;
  entityType: string;
  entityId?: string | null;
  payload?: Record<string, unknown>;
}): Promise<void> {
  await Promise.all([
    db.query(
      `INSERT INTO attendance_action_audit
         (institution_id, campus_id, actor_account_id, actor_profile_id, action_code, entity_type, entity_id, request_payload, created_at)
       VALUES
         ($1::uuid, NULLIF($2, '')::uuid, $3::uuid, $4::uuid, $5, $6, NULLIF($7, '')::uuid, COALESCE($8::jsonb, '{}'::jsonb), NOW())`,
      [
        cleanText(input.institutionId),
        cleanText(input.campusId),
        cleanText(input.actorAccountId),
        cleanText(input.actorProfileId),
        cleanText(input.actionCode),
        cleanText(input.entityType),
        cleanText(input.entityId),
        JSON.stringify(input.payload || {})
      ]
    ),
    db.query(
      `INSERT INTO audit_logs
         (tenant_institution_id, actor_account_id, actor_profile_id, event_code, event_status, module_code, payload_json, created_at)
       VALUES
         ($1::uuid, $2::uuid, $3::uuid, $4, 'SUCCESS', 'ATTENDANCE', COALESCE($5::jsonb, '{}'::jsonb), NOW())`,
      [
        cleanText(input.institutionId),
        cleanText(input.actorAccountId),
        cleanText(input.actorProfileId),
        cleanText(input.actionCode),
        JSON.stringify(input.payload || {})
      ]
    )
  ]);
}

async function recalcSessionSummary(sessionId: string): Promise<void> {
  await db.query(
    `WITH agg AS (
       SELECT
         COUNT(*)::int AS marked_count,
         COUNT(*) FILTER (WHERE status = 'PRESENT')::int AS present_count,
         COUNT(*) FILTER (WHERE status = 'ABSENT')::int AS absent_count,
         COUNT(*) FILTER (WHERE status = 'LEAVE')::int AS leave_count,
         COUNT(*) FILTER (WHERE status = 'LATE')::int AS late_count,
         COUNT(*) FILTER (WHERE status = 'HALF_DAY')::int AS half_day_count
       FROM attendance_entries
       WHERE session_id = $1::uuid
         AND is_active = TRUE
     )
     UPDATE attendance_sessions s
     SET
       marked_count = agg.marked_count,
       present_count = agg.present_count,
       absent_count = agg.absent_count,
       leave_count = agg.leave_count,
       late_count = agg.late_count,
       half_day_count = agg.half_day_count,
       updated_at = NOW()
     FROM agg
     WHERE s.id = $1::uuid`,
    [cleanText(sessionId)]
  );
}

async function resolveStudentIdsForAccount(input: {
  accountId: string;
  institutionId: string;
}): Promise<string[]> {
  const out = await db.query(
    `SELECT DISTINCT s.id::text AS student_id
     FROM auth_accounts a
     JOIN students s
       ON s.institution_id = $2::uuid
      AND s.is_active = TRUE
      AND s.soft_deleted = FALSE
     LEFT JOIN student_parents sp
       ON sp.student_id = s.id
      AND sp.mobile_number = a.mobile
     WHERE a.id = $1::uuid
       AND (
         s.student_mobile = a.mobile
         OR sp.id IS NOT NULL
       )`,
    [cleanText(input.accountId), cleanText(input.institutionId)]
  );
  return (out.rows as Array<{ student_id?: string }>).map((x) => cleanText(x.student_id)).filter(Boolean);
}

async function resolveManageMarkPermission(input: {
  access: TenantAccessProfile;
  institutionId: string;
  sectionId: string;
}): Promise<{ ok: true; staffId: string | null } | { ok: false; error: string }> {
  if (canManage(input.access)) {
    const ownStaffId = await resolveOwnStaffId({
      accountId: input.access.accountId,
      institutionId: input.institutionId
    });
    return { ok: true, staffId: ownStaffId || null };
  }

  const ownStaffId = await resolveOwnStaffId({
    accountId: input.access.accountId,
    institutionId: input.institutionId
  });
  if (!ownStaffId) return { ok: false, error: 'Staff profile not linked to this account' };

  const out = await db.query(
    `SELECT 1
     FROM class_section_staff_assignments a
     JOIN software_class_assignment_roles r ON r.id = a.software_role_id
     WHERE a.institution_id = $1::uuid
       AND a.campus_course_section_id = $2::uuid
       AND a.staff_id = $3::uuid
       AND a.is_active = TRUE
       AND r.is_active = TRUE`,
    [cleanText(input.institutionId), cleanText(input.sectionId), ownStaffId]
  );

  const hasTeacherRole = (input.access.roleCodes || []).some((code) => TEACHER_ROLE_CODES.has(cleanText(code).toUpperCase()) || cleanText(code).toUpperCase() === 'TEACHER');
  if (!out.rowCount && !hasTeacherRole) {
    return { ok: false, error: 'Not allowed to mark attendance for this section' };
  }
  return { ok: true, staffId: ownStaffId };
}

async function canReviewSectionLeave(input: {
  access: TenantAccessProfile;
  institutionId: string;
  sectionId: string;
}): Promise<boolean> {
  const ownStaffId = await resolveOwnStaffId({
    accountId: input.access.accountId,
    institutionId: input.institutionId
  });
  if (!ownStaffId) return false;
  const out = await db.query(
    `SELECT 1
     FROM class_section_staff_assignments a
     JOIN software_class_assignment_roles r ON r.id = a.software_role_id
     WHERE a.institution_id = $1::uuid
       AND a.campus_course_section_id = $2::uuid
       AND a.staff_id = $3::uuid
       AND a.is_active = TRUE
       AND r.is_active = TRUE
       AND r.role_code IN ('PRIMARY_CLASS_TEACHER', 'SECONDARY_CLASS_TEACHER', 'CLASS_COORDINATOR')
     LIMIT 1`,
    [cleanText(input.institutionId), cleanText(input.sectionId), ownStaffId]
  );
  return Boolean(out.rowCount);
}

export async function attendanceServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'attendance-service' };
}

export async function getAttendanceCapabilityStatus(input: {
  token: string;
  institutionId?: string;
  featureCode: string;
}): Promise<{ ok: true; isEnabled: boolean; canManage: boolean; featureCode: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({
    token: input.token,
    targetInstitutionId: input.institutionId
  });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view attendance' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const featureCode = cleanText(input.featureCode).toUpperCase();
  if (!featureCode) return { ok: false, error: 'featureCode is required' };

  const out = await db.query(
    `SELECT
       c.feature_code,
       c.is_active,
       pf.is_enabled AS product_enabled,
       inf.is_enabled AS institution_enabled
     FROM product_capabilities c
     LEFT JOIN feature_flags pf
       ON pf.feature_code = c.feature_code
      AND pf.scope_type = 'PRODUCT'
      AND pf.scope_ref_id IS NULL
     LEFT JOIN feature_flags inf
       ON inf.feature_code = c.feature_code
      AND inf.scope_type = 'INSTITUTION'
      AND inf.scope_ref_id = $2::uuid
     WHERE c.feature_code = $1
     LIMIT 1`,
    [featureCode, scoped.institutionId]
  );

  if (!out.rowCount) {
    return { ok: true, isEnabled: true, canManage: canManage(resolved.access), featureCode };
  }

  const row = out.rows[0] as {
    is_active?: boolean;
    product_enabled?: boolean | null;
    institution_enabled?: boolean | null;
  };
  const productEnabled = row.product_enabled == null ? true : Boolean(row.product_enabled);
  const institutionEnabled = row.institution_enabled == null ? null : Boolean(row.institution_enabled);
  const isEnabled = Boolean(row.is_active) && (institutionEnabled == null ? productEnabled : institutionEnabled);
  return { ok: true, isEnabled, canManage: canManage(resolved.access), featureCode };
}

export async function listAttendanceLookups(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  courseId?: string;
  academicYearId?: string;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      institutionId: string;
      institutions: Array<{ id: string; name: string }>;
      campuses: Array<{ id: string; name: string }>;
      courses: Array<{ id: string; name: string }>;
      academicYears: Array<{ id: string; name: string; isCurrent: boolean }>;
      sections: Array<{ id: string; name: string; campusId: string; courseId: string; academicYearId: string }>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({
    token: input.token,
    targetInstitutionId: input.institutionId
  });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view attendance' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const campusId = cleanText(input.campusId);
  const courseId = cleanText(input.courseId);
  const academicYearId = cleanText(input.academicYearId);

  const institutionsPromise = resolved.access.isCompanyRole
    ? db.query(`SELECT id::text AS id, name FROM institutions WHERE is_active = TRUE ORDER BY name ASC`)
    : db.query(`SELECT id::text AS id, name FROM institutions WHERE id = $1::uuid AND is_active = TRUE`, [scoped.institutionId]);

  const [institutionsRes, campusesRes, coursesRes, yearsRes, sectionsRes] = await Promise.all([
    institutionsPromise,
    db.query(
      `SELECT id::text AS id, name
       FROM campuses
       WHERE institution_id = $1::uuid
         AND is_active = TRUE
       ORDER BY name ASC`,
      [scoped.institutionId]
    ),
    db.query(
      `SELECT id::text AS id, course_name
       FROM institution_courses
       WHERE institution_id = $1::uuid
         AND is_active = TRUE
       ORDER BY sort_order ASC, course_name ASC`,
      [scoped.institutionId]
    ),
    db.query(
      `SELECT id::text AS id, display_name, is_current
       FROM institution_academic_years
       WHERE institution_id = $1::uuid
         AND is_active = TRUE
       ORDER BY is_current DESC, COALESCE(start_date, DATE '1900-01-01') DESC`,
      [scoped.institutionId]
    ),
    db.query(
      `SELECT
         cs.id::text AS id,
         cs.section_name,
         cco.campus_id::text AS campus_id,
         cco.course_id::text AS course_id,
         cco.academic_year_id::text AS academic_year_id
       FROM campus_course_sections cs
       JOIN campus_course_offerings cco ON cco.id = cs.campus_course_offering_id
       WHERE cco.institution_id = $1::uuid
         AND cs.is_active = TRUE
         AND cco.is_active = TRUE
         AND ($2::uuid IS NULL OR cco.campus_id = $2::uuid)
         AND ($3::uuid IS NULL OR cco.course_id = $3::uuid)
         AND ($4::uuid IS NULL OR cco.academic_year_id = $4::uuid)
       ORDER BY cs.section_name ASC`,
      [scoped.institutionId, campusId || null, courseId || null, academicYearId || null]
    )
  ]);

  return {
    ok: true,
    canManage: canManage(resolved.access),
    institutionId: scoped.institutionId,
    institutions: (institutionsRes.rows as Array<{ id?: string; name?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.name || '')
    })),
    campuses: (campusesRes.rows as Array<{ id?: string; name?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.name || '')
    })),
    courses: (coursesRes.rows as Array<{ id?: string; course_name?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.course_name || '')
    })),
    academicYears: (yearsRes.rows as Array<{ id?: string; display_name?: string; is_current?: boolean }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.display_name || ''),
      isCurrent: Boolean(x.is_current)
    })),
    sections: (sectionsRes.rows as Array<{ id?: string; section_name?: string; campus_id?: string; course_id?: string; academic_year_id?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.section_name || ''),
      campusId: String(x.campus_id || ''),
      courseId: String(x.course_id || ''),
      academicYearId: String(x.academic_year_id || '')
    }))
  };
}

export async function listAttendancePolicies(input: {
  token: string;
  institutionId?: string;
  search?: string;
  isActive?: boolean;
  page?: number;
  pageSize?: number;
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.institutionId });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view attendance policies' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const search = cleanText(input.search).toLowerCase();
  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const params: unknown[] = [scoped.institutionId];
  const where: string[] = ['p.institution_id = $1::uuid', 'p.campus_id IS NULL', 'p.course_id IS NULL'];
  if (search) {
    params.push(`%${search}%`);
    where.push(`LOWER(COALESCE(p.policy_code, '') || ' ' || COALESCE(p.policy_name, '') || ' ' || COALESCE(p.attendance_mode, '')) LIKE $${params.length}`);
  }
  if (input.isActive !== undefined) {
    params.push(Boolean(input.isActive));
    where.push(`p.is_active = $${params.length}`);
  }

  const countOut = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM attendance_policies p
     WHERE ${where.join(' AND ')}`,
    params
  );
  const total = Number(((countOut.rows[0] as { total?: number } | undefined) || {}).total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  params.push(pageSize);
  params.push((safePage - 1) * pageSize);

  const out = await db.query(
    `SELECT
       p.id::text AS policy_id,
       p.policy_code,
       p.policy_name,
       p.attendance_mode,
       p.required_periods_per_day,
       p.allow_leave_marking,
       p.cutoff_time::text AS cutoff_time,
       p.auto_absent_after_cutoff,
       p.notify_teacher_reminder,
       p.reminder_minutes_before,
       p.notify_parent_on_absent,
       p.sort_order,
       p.is_active,
       p.updated_at
     FROM attendance_policies p
     WHERE ${where.join(' AND ')}
     ORDER BY p.sort_order ASC, LOWER(COALESCE(p.policy_name, '')) ASC
     LIMIT $${params.length - 1}
     OFFSET $${params.length}`,
    params
  );

  return {
    ok: true,
    canManage: canManage(resolved.access),
    page: safePage,
    pageSize,
    total,
    totalPages,
    rows: out.rows as Array<Record<string, unknown>>
  };
}

export async function upsertAttendancePolicy(input: {
  token: string;
  policyId?: string;
  institutionId?: string;
  policyCode?: string;
  policyName?: string;
  attendanceMode?: string;
  requiredPeriodsPerDay?: number;
  allowLeaveMarking?: boolean;
  cutoffTime?: string;
  autoAbsentAfterCutoff?: boolean;
  notifyTeacherReminder?: boolean;
  reminderMinutesBefore?: number;
  notifyParentOnAbsent?: boolean;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<{ ok: true; policyId: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.institutionId });
  if (!resolved.ok) return resolved;
  if (!canManage(resolved.access)) return { ok: false, error: 'Not allowed to manage attendance policies' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const code = cleanText(input.policyCode).toUpperCase();
  const mode = cleanText(input.attendanceMode).toUpperCase();
  const attendanceMode = mode === 'DAILY' || mode === 'ONCE_DAILY'
    ? 'DAILY'
    : mode === 'PERIODIC' || mode === 'EVERY_PERIOD'
      ? 'PERIODIC'
      : 'EVENT_BASED';
  const requiredPeriods = Math.max(1, Math.min(20, Math.trunc(Number(input.requiredPeriodsPerDay || 1))));
  const sortOrder = Math.max(1, Math.min(9999, Math.trunc(Number(input.sortOrder || 100))));
  const reminderMinutes = Number.isFinite(Number(input.reminderMinutesBefore))
    ? Math.max(0, Math.min(240, Math.trunc(Number(input.reminderMinutesBefore || 0))))
    : null;
  const cutoffText = cleanText(input.cutoffTime);
  const cutoffTime = /^\d{2}:\d{2}(:\d{2})?$/.test(cutoffText) ? cutoffText : null;

  const out = await db.query(
    `INSERT INTO attendance_policies
      (
        id,
        institution_id,
        policy_code,
        policy_name,
        attendance_mode,
        required_periods_per_day,
        allow_leave_marking,
        cutoff_time,
        auto_absent_after_cutoff,
        notify_teacher_reminder,
        reminder_minutes_before,
        notify_parent_on_absent,
        sort_order,
        is_active,
        created_by,
        updated_by,
        created_at,
        updated_at
      )
     VALUES
      (
        COALESCE(NULLIF($1, '')::uuid, gen_random_uuid()),
        $2::uuid,
        NULLIF($3, ''),
        NULLIF($4, ''),
        $5,
        $6,
        $7,
        NULLIF($8, '')::time,
        $9,
        $10,
        $11,
        $12,
        $13,
        $14,
        $15::uuid,
        $15::uuid,
        NOW(),
        NOW()
      )
     ON CONFLICT (id)
     DO UPDATE SET
       policy_code = EXCLUDED.policy_code,
       policy_name = EXCLUDED.policy_name,
       attendance_mode = EXCLUDED.attendance_mode,
       required_periods_per_day = EXCLUDED.required_periods_per_day,
       allow_leave_marking = EXCLUDED.allow_leave_marking,
       cutoff_time = EXCLUDED.cutoff_time,
       auto_absent_after_cutoff = EXCLUDED.auto_absent_after_cutoff,
       notify_teacher_reminder = EXCLUDED.notify_teacher_reminder,
       reminder_minutes_before = EXCLUDED.reminder_minutes_before,
       notify_parent_on_absent = EXCLUDED.notify_parent_on_absent,
       sort_order = EXCLUDED.sort_order,
       is_active = EXCLUDED.is_active,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()
     RETURNING id::text AS policy_id`,
    [
      cleanText(input.policyId),
      scoped.institutionId,
      code || null,
      cleanText(input.policyName),
      attendanceMode,
      requiredPeriods,
      input.allowLeaveMarking !== false,
      cutoffTime || '',
      Boolean(input.autoAbsentAfterCutoff),
      Boolean(input.notifyTeacherReminder),
      reminderMinutes,
      input.notifyParentOnAbsent !== false,
      sortOrder,
      input.isActive !== false,
      cleanText(resolved.access.accountId)
    ]
  );

  const policyId = String(((out.rows[0] as { policy_id?: string } | undefined) || {}).policy_id || '');
  if (!policyId) return { ok: false, error: 'Unable to save attendance policy' };

  await writeAudit({
    institutionId: scoped.institutionId,
    campusId: null,
    actorAccountId: resolved.access.accountId,
    actorProfileId: resolved.access.profileId,
    actionCode: 'ATTENDANCE_POLICY_UPSERT',
    entityType: 'ATTENDANCE_POLICY',
    entityId: policyId,
    payload: {
      policyId,
      policyCode: code || null,
      attendanceMode
    }
  });

  return { ok: true, policyId };
}

async function resolveApprovedLeaveDaysByStudent(input: {
  institutionId: string;
  sectionId: string;
  attendanceDate: string;
}): Promise<Set<string>> {
  const out = await db.query(
    `SELECT DISTINCT student_id::text
     FROM student_leave_requests
     WHERE institution_id = $1::uuid
       AND campus_course_section_id = $2::uuid
       AND status = 'APPROVED'
       AND from_date <= $3::date
       AND to_date >= $3::date
       AND is_active = TRUE`,
    [cleanText(input.institutionId), cleanText(input.sectionId), cleanText(input.attendanceDate)]
  );
  return new Set((out.rows as Array<{ student_id?: string }>).map((x) => cleanText(x.student_id)).filter(Boolean));
}

export async function upsertAttendanceSession(input: {
  token: string;
  institutionId?: string;
  campusCourseSectionId: string;
  attendanceDate: string;
  periodNo?: number;
  notes?: string;
  entries: Array<{
    studentId: string;
    status: 'PRESENT' | 'ABSENT' | 'LEAVE' | 'LATE' | 'HALF_DAY';
    remarks?: string;
    inTime?: string;
    outTime?: string;
  }>;
}): Promise<
  | {
      ok: true;
      sessionId: string;
      sectionId: string;
      attendanceDate: string;
      periodNo: number;
      counts: {
        markedCount: number;
        presentCount: number;
        absentCount: number;
        leaveCount: number;
        lateCount: number;
        halfDayCount: number;
      };
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.institutionId });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to mark attendance' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const sectionScope = await resolveSectionScope({
    institutionId: scoped.institutionId,
    campusCourseSectionId: input.campusCourseSectionId
  });
  if (!sectionScope.ok) return sectionScope;

  const date = normalizeDate(input.attendanceDate);
  if (!date) return { ok: false, error: 'Valid attendanceDate is required' };
  const periodNo = normalizePeriodNo(input.periodNo);

  const manageCheck = await resolveManageMarkPermission({
    access: resolved.access,
    institutionId: scoped.institutionId,
    sectionId: sectionScope.row.sectionId
  });
  if (!manageCheck.ok) return manageCheck;

  const studentsOut = await db.query(
    `SELECT DISTINCT s.id::text AS student_id
     FROM student_academic_details sad
     JOIN students s ON s.id = sad.student_id
     WHERE sad.institution_id = $1::uuid
       AND sad.campus_course_section_id = $2::uuid
       AND sad.is_active = TRUE
       AND sad.is_current = TRUE
       AND s.is_active = TRUE
       AND s.soft_deleted = FALSE`,
    [scoped.institutionId, sectionScope.row.sectionId]
  );
  const sectionStudentIds = (studentsOut.rows as Array<{ student_id?: string }>).map((x) => cleanText(x.student_id)).filter(Boolean);
  if (!sectionStudentIds.length) return { ok: false, error: 'No active students mapped to section' };

  const approvedLeaveSet = await resolveApprovedLeaveDaysByStudent({
    institutionId: scoped.institutionId,
    sectionId: sectionScope.row.sectionId,
    attendanceDate: date
  });

  const inputMap = new Map<string, { status: 'PRESENT' | 'ABSENT' | 'LEAVE' | 'LATE' | 'HALF_DAY'; remarks: string; inTime: string; outTime: string }>();
  for (const row of input.entries || []) {
    const studentId = cleanText(row.studentId);
    if (!studentId) continue;
    const rawStatus = cleanText(row.status).toUpperCase();
    const status = ['PRESENT', 'ABSENT', 'LEAVE', 'LATE', 'HALF_DAY'].includes(rawStatus)
      ? (rawStatus as 'PRESENT' | 'ABSENT' | 'LEAVE' | 'LATE' | 'HALF_DAY')
      : 'ABSENT';
    inputMap.set(studentId, {
      status,
      remarks: cleanText(row.remarks),
      inTime: cleanText(row.inTime),
      outTime: cleanText(row.outTime)
    });
  }

  const sessionOut = await db.query(
    `INSERT INTO attendance_sessions
      (
        institution_id,
        campus_id,
        academic_year_id,
        campus_course_section_id,
        attendance_date,
        period_no,
        taken_by_staff_id,
        taken_by_account_id,
        status,
        notes,
        is_active,
        created_by,
        updated_by,
        created_at,
        updated_at
      )
     VALUES
      (
        $1::uuid,
        $2::uuid,
        NULLIF($3, '')::uuid,
        $4::uuid,
        $5::date,
        $6,
        NULLIF($7, '')::uuid,
        $8::uuid,
        'SUBMITTED',
        NULLIF($9, ''),
        TRUE,
        $8::uuid,
        $8::uuid,
        NOW(),
        NOW()
      )
     ON CONFLICT (campus_course_section_id, attendance_date, period_no)
     DO UPDATE SET
       taken_by_staff_id = EXCLUDED.taken_by_staff_id,
       taken_by_account_id = EXCLUDED.taken_by_account_id,
       status = 'SUBMITTED',
       notes = EXCLUDED.notes,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW(),
       is_active = TRUE
     RETURNING id::text AS session_id`,
    [
      scoped.institutionId,
      sectionScope.row.campusId,
      sectionScope.row.academicYearId,
      sectionScope.row.sectionId,
      date,
      periodNo,
      manageCheck.staffId || '',
      resolved.access.accountId,
      cleanText(input.notes)
    ]
  );
  const sessionId = cleanText(((sessionOut.rows[0] as { session_id?: string } | undefined) || {}).session_id);
  if (!sessionId) return { ok: false, error: 'Unable to create attendance session' };

  for (const studentId of sectionStudentIds) {
    const override = inputMap.get(studentId);
    let status: 'PRESENT' | 'ABSENT' | 'LEAVE' | 'LATE' | 'HALF_DAY' = 'ABSENT';
    if (approvedLeaveSet.has(studentId)) status = 'LEAVE';
    else if (override) status = override.status;

    const remarks = override?.remarks || '';
    const inTime = /^\d{2}:\d{2}(:\d{2})?$/.test(override?.inTime || '') ? (override?.inTime || '') : '';
    const outTime = /^\d{2}:\d{2}(:\d{2})?$/.test(override?.outTime || '') ? (override?.outTime || '') : '';

    await db.query(
      `INSERT INTO attendance_entries
        (
          session_id,
          institution_id,
          student_id,
          status,
          in_time,
          out_time,
          remarks,
          marked_by_account_id,
          marked_at,
          is_active,
          created_by,
          updated_by,
          created_at,
          updated_at
        )
       VALUES
        (
          $1::uuid,
          $2::uuid,
          $3::uuid,
          $4,
          NULLIF($5, '')::time,
          NULLIF($6, '')::time,
          NULLIF($7, ''),
          $8::uuid,
          NOW(),
          TRUE,
          $8::uuid,
          $8::uuid,
          NOW(),
          NOW()
        )
       ON CONFLICT (session_id, student_id)
       DO UPDATE SET
         status = EXCLUDED.status,
         in_time = EXCLUDED.in_time,
         out_time = EXCLUDED.out_time,
         remarks = EXCLUDED.remarks,
         marked_by_account_id = EXCLUDED.marked_by_account_id,
         marked_at = NOW(),
         is_active = TRUE,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [sessionId, scoped.institutionId, studentId, status, inTime, outTime, remarks, resolved.access.accountId]
    );
  }

  await recalcSessionSummary(sessionId);

  const countsOut = await db.query(
    `SELECT
       marked_count,
       present_count,
       absent_count,
       leave_count,
       late_count,
       half_day_count
     FROM attendance_sessions
     WHERE id = $1::uuid
     LIMIT 1`,
    [sessionId]
  );

  const countRow = ((countsOut.rows[0] as Record<string, unknown> | undefined) || {}) as Record<string, unknown>;

  await writeAudit({
    institutionId: scoped.institutionId,
    campusId: sectionScope.row.campusId,
    actorAccountId: resolved.access.accountId,
    actorProfileId: resolved.access.profileId,
    actionCode: 'ATTENDANCE_SESSION_UPSERT',
    entityType: 'ATTENDANCE_SESSION',
    entityId: sessionId,
    payload: {
      sectionId: sectionScope.row.sectionId,
      attendanceDate: date,
      periodNo,
      markedCount: Number(countRow.marked_count || 0)
    }
  });

  return {
    ok: true,
    sessionId,
    sectionId: sectionScope.row.sectionId,
    attendanceDate: date,
    periodNo,
    counts: {
      markedCount: Number(countRow.marked_count || 0),
      presentCount: Number(countRow.present_count || 0),
      absentCount: Number(countRow.absent_count || 0),
      leaveCount: Number(countRow.leave_count || 0),
      lateCount: Number(countRow.late_count || 0),
      halfDayCount: Number(countRow.half_day_count || 0)
    }
  };
}

export async function listSectionAttendance(input: {
  token: string;
  institutionId?: string;
  campusCourseSectionId: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.institutionId });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view attendance' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const sectionId = cleanText(input.campusCourseSectionId);
  if (!sectionId) return { ok: false, error: 'campusCourseSectionId is required' };

  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const fromDate = normalizeOptionalDate(input.fromDate);
  const toDate = normalizeOptionalDate(input.toDate);

  const where: string[] = ['s.institution_id = $1::uuid', 's.campus_course_section_id = $2::uuid', 's.is_active = TRUE'];
  const params: unknown[] = [scoped.institutionId, sectionId];
  if (fromDate) {
    params.push(fromDate);
    where.push(`s.attendance_date >= $${params.length}::date`);
  }
  if (toDate) {
    params.push(toDate);
    where.push(`s.attendance_date <= $${params.length}::date`);
  }

  const countOut = await db.query(`SELECT COUNT(*)::int AS total FROM attendance_sessions s WHERE ${where.join(' AND ')}`, params);
  const total = Number(((countOut.rows[0] as { total?: number } | undefined) || {}).total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  params.push(pageSize);
  params.push((safePage - 1) * pageSize);

  const rowsOut = await db.query(
    `SELECT
       s.id::text AS session_id,
       s.attendance_date::text AS attendance_date,
       s.period_no,
       s.marked_count,
       s.present_count,
       s.absent_count,
       s.leave_count,
       s.late_count,
       s.half_day_count,
       s.notes,
       s.status,
       st.id::text AS taken_by_staff_id,
       st.full_name AS taken_by_staff_name,
       st.employee_code AS taken_by_staff_code
     FROM attendance_sessions s
     LEFT JOIN staff st ON st.id = s.taken_by_staff_id
     WHERE ${where.join(' AND ')}
     ORDER BY s.attendance_date DESC, s.period_no DESC
     LIMIT $${params.length - 1}
     OFFSET $${params.length}`,
    params
  );

  return {
    ok: true,
    canManage: canManage(resolved.access),
    page: safePage,
    pageSize,
    total,
    totalPages,
    rows: rowsOut.rows as Array<Record<string, unknown>>
  };
}

export async function listAttendanceEntries(input: {
  token: string;
  institutionId?: string;
  sessionId: string;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.institutionId });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view attendance entries' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const sessionId = cleanText(input.sessionId);
  if (!sessionId) return { ok: false, error: 'sessionId is required' };

  const rowsOut = await db.query(
    `SELECT
       e.id::text AS entry_id,
       e.student_id::text AS student_id,
       s.student_unique_id,
       s.admission_number,
       s.full_name,
       e.status,
       e.in_time::text AS in_time,
       e.out_time::text AS out_time,
       e.remarks
     FROM attendance_entries e
     JOIN attendance_sessions ses ON ses.id = e.session_id
     JOIN students s ON s.id = e.student_id
     WHERE e.session_id = $1::uuid
       AND ses.institution_id = $2::uuid
       AND e.is_active = TRUE
     ORDER BY s.full_name ASC`,
    [sessionId, scoped.institutionId]
  );

  return {
    ok: true,
    canManage: canManage(resolved.access),
    rows: rowsOut.rows as Array<Record<string, unknown>>
  };
}

function monthsBounds(monthText: string): { month: string; fromDate: string; toDate: string; dayCount: number } {
  const normalized = /^\d{4}-\d{2}$/.test(monthText) ? monthText : '';
  const now = new Date();
  const month = normalized || `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const [yy, mm] = month.split('-').map((x) => Number(x));
  const fromDate = `${month}-01`;
  const toDateObj = new Date(Date.UTC(yy, mm, 0));
  const toDate = `${month}-${String(toDateObj.getUTCDate()).padStart(2, '0')}`;
  return { month, fromDate, toDate, dayCount: toDateObj.getUTCDate() };
}

export async function getAttendanceCompliance(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  month?: string;
}): Promise<
  | {
      ok: true;
      month: string;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.institutionId });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view attendance compliance' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const campusId = cleanText(input.campusId);
  const monthInfo = monthsBounds(cleanText(input.month));

  const out = await db.query(
    `WITH section_required AS (
     SELECT
         cco.id::text AS offering_id,
         cs.id::text AS section_id,
         cco.campus_id::text AS campus_id,
         cco.course_id::text AS course_id,
         COALESCE(
           (
             SELECT p.required_periods_per_day
             FROM institution_courses ic
             JOIN attendance_policies p ON p.id = ic.attendance_policy_id
             WHERE ic.id = cco.course_id
               AND ic.institution_id = cco.institution_id
               AND p.is_active = TRUE
               AND p.institution_id = cco.institution_id
             LIMIT 1
           ),
           (
             SELECT p.required_periods_per_day
             FROM attendance_policies p
             WHERE p.institution_id = cco.institution_id
               AND p.is_active = TRUE
               AND (p.campus_id IS NULL OR p.campus_id = cco.campus_id)
               AND (p.course_id IS NULL OR p.course_id = cco.course_id)
             ORDER BY
               CASE WHEN p.campus_id IS NOT NULL THEN 0 ELSE 1 END,
               CASE WHEN p.course_id IS NOT NULL THEN 0 ELSE 1 END,
               p.updated_at DESC
             LIMIT 1
           ),
           1
         )::int AS required_periods
       FROM campus_course_sections cs
       JOIN campus_course_offerings cco ON cco.id = cs.campus_course_offering_id
       WHERE cco.institution_id = $1::uuid
         AND cs.is_active = TRUE
         AND cco.is_active = TRUE
         AND ($2::uuid IS NULL OR cco.campus_id = $2::uuid)
     ),
     assigned AS (
       SELECT DISTINCT
         a.staff_id::text AS staff_id,
         sr.section_id,
         sr.required_periods
       FROM class_section_staff_assignments a
       JOIN software_class_assignment_roles r ON r.id = a.software_role_id
       JOIN section_required sr ON sr.section_id = a.campus_course_section_id::text
       WHERE a.institution_id = $1::uuid
         AND a.is_active = TRUE
         AND r.is_active = TRUE
         AND r.role_type = 'GENERAL'
     ),
     expected AS (
       SELECT
         staff_id,
         SUM(required_periods * $3::int)::int AS expected_periods
       FROM assigned
       GROUP BY staff_id
     ),
     actual AS (
       SELECT
         COALESCE(s.taken_by_staff_id::text, '') AS staff_id,
         COUNT(*)::int AS actual_periods,
         COUNT(DISTINCT s.attendance_date)::int AS marked_days
       FROM attendance_sessions s
       WHERE s.institution_id = $1::uuid
         AND s.is_active = TRUE
         AND s.attendance_date BETWEEN $4::date AND $5::date
         AND ($2::uuid IS NULL OR s.campus_id = $2::uuid)
       GROUP BY COALESCE(s.taken_by_staff_id::text, '')
     )
     SELECT
       e.staff_id,
       st.full_name,
       st.employee_code,
       COALESCE(e.expected_periods, 0) AS expected_periods,
       COALESCE(a.actual_periods, 0) AS actual_periods,
       COALESCE(a.marked_days, 0) AS marked_days,
       CASE
         WHEN COALESCE(e.expected_periods, 0) <= 0 THEN 0
         ELSE ROUND((COALESCE(a.actual_periods, 0)::numeric / e.expected_periods::numeric) * 100, 2)
       END AS compliance_percent
     FROM expected e
     LEFT JOIN actual a ON a.staff_id = e.staff_id
     LEFT JOIN staff st ON st.id::text = e.staff_id
     ORDER BY compliance_percent DESC, st.full_name ASC`,
    [scoped.institutionId, campusId || null, monthInfo.dayCount, monthInfo.fromDate, monthInfo.toDate]
  );

  return {
    ok: true,
    month: monthInfo.month,
    rows: out.rows as Array<Record<string, unknown>>
  };
}

export async function requestStudentLeave(input: {
  token: string;
  institutionId?: string;
  studentId: string;
  fromDate: string;
  toDate: string;
  reason?: string;
}): Promise<{ ok: true; leaveRequestId: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.institutionId });
  if (!resolved.ok) return resolved;

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  if (!hasAnyPermission(resolved.access.permissions, ['attendance.view', 'attendance.manage', 'students.view', 'students.manage', 'access_control.manage'])) {
    return { ok: false, error: 'Not allowed to request leave' };
  }

  const studentId = cleanText(input.studentId);
  const fromDate = normalizeDate(input.fromDate);
  const toDate = normalizeDate(input.toDate);
  if (!studentId || !fromDate || !toDate) return { ok: false, error: 'studentId, fromDate and toDate are required' };
  if (fromDate > toDate) return { ok: false, error: 'fromDate cannot be after toDate' };

  const studentOut = await db.query(
    `SELECT
       s.id::text AS student_id,
       s.campus_id::text AS campus_id,
       sad.academic_year_id::text AS academic_year_id,
       sad.campus_course_section_id::text AS section_id
     FROM students s
     LEFT JOIN student_academic_details sad
       ON sad.student_id = s.id
      AND sad.is_current = TRUE
      AND sad.is_active = TRUE
     WHERE s.id = $1::uuid
       AND s.institution_id = $2::uuid
       AND s.soft_deleted = FALSE
     LIMIT 1`,
    [studentId, scoped.institutionId]
  );
  if (!studentOut.rowCount) return { ok: false, error: 'Student not found for institution' };

  const row = studentOut.rows[0] as Record<string, unknown>;

  if (!resolved.access.isCompanyRole && !resolved.access.isInstitutionAdminRole && !canManage(resolved.access)) {
    const linkedIds = await resolveStudentIdsForAccount({
      accountId: resolved.access.accountId,
      institutionId: scoped.institutionId
    });
    if (!linkedIds.includes(studentId)) return { ok: false, error: 'Not allowed to request leave for this student' };
  }

  const start = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);
  const totalDays = Math.max(1, Math.floor((end.getTime() - start.getTime()) / 86400000) + 1);

  const out = await db.query(
    `INSERT INTO student_leave_requests
      (
        institution_id,
        campus_id,
        academic_year_id,
        student_id,
        campus_course_section_id,
        from_date,
        to_date,
        total_days,
        reason,
        status,
        requested_by_account_id,
        requested_by_profile_id,
        is_active,
        created_by,
        updated_by,
        created_at,
        updated_at
      )
     VALUES
      (
        $1::uuid,
        NULLIF($2, '')::uuid,
        NULLIF($3, '')::uuid,
        $4::uuid,
        NULLIF($5, '')::uuid,
        $6::date,
        $7::date,
        $8,
        NULLIF($9, ''),
        'PENDING',
        $10::uuid,
        $11::uuid,
        TRUE,
        $10::uuid,
        $10::uuid,
        NOW(),
        NOW()
      )
     RETURNING id::text AS leave_request_id`,
    [
      scoped.institutionId,
      cleanText(row.campus_id),
      cleanText(row.academic_year_id),
      studentId,
      cleanText(row.section_id),
      fromDate,
      toDate,
      totalDays,
      cleanText(input.reason),
      resolved.access.accountId,
      resolved.access.profileId
    ]
  );

  const leaveRequestId = cleanText(((out.rows[0] as { leave_request_id?: string } | undefined) || {}).leave_request_id);
  if (!leaveRequestId) return { ok: false, error: 'Unable to create leave request' };

  await writeAudit({
    institutionId: scoped.institutionId,
    campusId: cleanText(row.campus_id) || null,
    actorAccountId: resolved.access.accountId,
    actorProfileId: resolved.access.profileId,
    actionCode: 'STUDENT_LEAVE_REQUEST_CREATE',
    entityType: 'STUDENT_LEAVE_REQUEST',
    entityId: leaveRequestId,
    payload: {
      studentId,
      fromDate,
      toDate,
      totalDays
    }
  });

  return { ok: true, leaveRequestId };
}

export async function listStudentLeaveRequests(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  studentId?: string;
  status?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}): Promise<
  | {
      ok: true;
      canReview: boolean;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.institutionId });
  if (!resolved.ok) return resolved;

  if (!hasAnyPermission(resolved.access.permissions, ['attendance.view', 'attendance.manage', 'students.view', 'students.manage', 'access_control.manage'])) {
    return { ok: false, error: 'Not allowed to view leave requests' };
  }

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const campusId = cleanText(input.campusId);
  const studentId = cleanText(input.studentId);
  const status = cleanText(input.status).toUpperCase();
  const fromDate = normalizeOptionalDate(input.fromDate);
  const toDate = normalizeOptionalDate(input.toDate);
  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);

  const where: string[] = ['r.institution_id = $1::uuid', 'r.is_active = TRUE'];
  const params: unknown[] = [scoped.institutionId];

  if (campusId) {
    params.push(campusId);
    where.push(`r.campus_id = $${params.length}::uuid`);
  }
  if (studentId) {
    params.push(studentId);
    where.push(`r.student_id = $${params.length}::uuid`);
  }
  if (status && ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'].includes(status)) {
    params.push(status);
    where.push(`r.status = $${params.length}`);
  }
  if (fromDate) {
    params.push(fromDate);
    where.push(`r.from_date >= $${params.length}::date`);
  }
  if (toDate) {
    params.push(toDate);
    where.push(`r.to_date <= $${params.length}::date`);
  }

  if (!resolved.access.isCompanyRole && !resolved.access.isInstitutionAdminRole && !canManage(resolved.access)) {
    const linkedStudentIds = await resolveStudentIdsForAccount({ accountId: resolved.access.accountId, institutionId: scoped.institutionId });
    if (!linkedStudentIds.length) return { ok: true, canReview: false, page: 1, pageSize, total: 0, totalPages: 1, rows: [] };
    params.push(linkedStudentIds);
    where.push(`r.student_id = ANY($${params.length}::uuid[])`);
  }

  const countOut = await db.query(`SELECT COUNT(*)::int AS total FROM student_leave_requests r WHERE ${where.join(' AND ')}`, params);
  const total = Number(((countOut.rows[0] as { total?: number } | undefined) || {}).total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  params.push(pageSize);
  params.push((safePage - 1) * pageSize);

  const rowsOut = await db.query(
    `SELECT
       r.id::text AS leave_request_id,
       r.student_id::text AS student_id,
       s.student_unique_id,
       s.admission_number,
       s.full_name AS student_name,
       r.campus_id::text AS campus_id,
       c.name AS campus_name,
       r.campus_course_section_id::text AS section_id,
       cs.section_name,
       r.from_date::text AS from_date,
       r.to_date::text AS to_date,
       r.total_days,
       r.reason,
       r.status,
       r.review_notes,
       r.reviewed_at::text AS reviewed_at,
       r.created_at::text AS created_at,
       reviewer.mobile AS reviewed_by_mobile
     FROM student_leave_requests r
     JOIN students s ON s.id = r.student_id
     LEFT JOIN campuses c ON c.id = r.campus_id
     LEFT JOIN campus_course_sections cs ON cs.id = r.campus_course_section_id
     LEFT JOIN auth_accounts reviewer ON reviewer.id = r.reviewed_by_account_id
     WHERE ${where.join(' AND ')}
     ORDER BY r.created_at DESC
     LIMIT $${params.length - 1}
     OFFSET $${params.length}`,
    params
  );

  return {
    ok: true,
    canReview: canManage(resolved.access) || resolved.access.isInstitutionAdminRole,
    page: safePage,
    pageSize,
    total,
    totalPages,
    rows: rowsOut.rows as Array<Record<string, unknown>>
  };
}

export async function reviewStudentLeaveRequest(input: {
  token: string;
  institutionId?: string;
  leaveRequestId: string;
  decision: 'APPROVE' | 'REJECT' | 'CANCEL';
  note?: string;
}): Promise<{ ok: true; leaveRequestId: string; status: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.institutionId });
  if (!resolved.ok) return resolved;

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const leaveRequestId = cleanText(input.leaveRequestId);
  if (!leaveRequestId) return { ok: false, error: 'leaveRequestId is required' };

  const currentOut = await db.query(
    `SELECT
       id::text AS leave_request_id,
       student_id::text AS student_id,
       campus_course_section_id::text AS section_id,
       from_date::text AS from_date,
       to_date::text AS to_date,
       status,
       campus_id::text AS campus_id
     FROM student_leave_requests
     WHERE id = $1::uuid
       AND institution_id = $2::uuid
       AND is_active = TRUE
     LIMIT 1`,
    [leaveRequestId, scoped.institutionId]
  );
  if (!currentOut.rowCount) return { ok: false, error: 'Leave request not found' };

  const row = currentOut.rows[0] as Record<string, unknown>;
  const currentStatus = cleanText(row.status).toUpperCase();
  if (currentStatus !== 'PENDING' && input.decision !== 'CANCEL') {
    return { ok: false, error: 'Only pending requests can be reviewed' };
  }

  const teacherCanReview = await canReviewSectionLeave({
    access: resolved.access,
    institutionId: scoped.institutionId,
    sectionId: cleanText(row.section_id)
  });
  if (!(canManage(resolved.access) || resolved.access.isInstitutionAdminRole || teacherCanReview)) {
    return { ok: false, error: 'Not allowed to review leave requests' };
  }

  let targetStatus = 'PENDING';
  if (input.decision === 'APPROVE') targetStatus = 'APPROVED';
  if (input.decision === 'REJECT') targetStatus = 'REJECTED';
  if (input.decision === 'CANCEL') targetStatus = 'CANCELLED';

  await db.query(
    `UPDATE student_leave_requests
     SET
       status = $1,
       reviewed_by_account_id = $2::uuid,
       reviewed_at = NOW(),
       review_notes = NULLIF($3, ''),
       updated_by = $2::uuid,
       updated_at = NOW()
     WHERE id = $4::uuid
       AND institution_id = $5::uuid`,
    [targetStatus, resolved.access.accountId, cleanText(input.note), leaveRequestId, scoped.institutionId]
  );

  if (targetStatus === 'APPROVED') {
    const sessionsOut = await db.query(
      `SELECT id::text AS session_id
       FROM attendance_sessions
       WHERE institution_id = $1::uuid
         AND campus_course_section_id = NULLIF($2, '')::uuid
         AND attendance_date BETWEEN $3::date AND $4::date
         AND is_active = TRUE`,
      [scoped.institutionId, cleanText(row.section_id), cleanText(row.from_date), cleanText(row.to_date)]
    );

    for (const sessionRow of sessionsOut.rows as Array<{ session_id?: string }>) {
      const sessionId = cleanText(sessionRow.session_id);
      if (!sessionId) continue;

      await db.query(
        `UPDATE attendance_entries
         SET
           status = 'LEAVE',
           updated_by = $1::uuid,
           updated_at = NOW()
         WHERE session_id = $2::uuid
           AND student_id = $3::uuid
           AND is_active = TRUE`,
        [resolved.access.accountId, sessionId, cleanText(row.student_id)]
      );

      await recalcSessionSummary(sessionId);
    }
  }

  await writeAudit({
    institutionId: scoped.institutionId,
    campusId: cleanText(row.campus_id) || null,
    actorAccountId: resolved.access.accountId,
    actorProfileId: resolved.access.profileId,
    actionCode: 'STUDENT_LEAVE_REQUEST_REVIEW',
    entityType: 'STUDENT_LEAVE_REQUEST',
    entityId: leaveRequestId,
    payload: {
      decision: input.decision,
      status: targetStatus
    }
  });

  return {
    ok: true,
    leaveRequestId,
    status: targetStatus
  };
}

export async function getWardAttendanceSummary(input: {
  token: string;
  institutionId?: string;
  studentId?: string;
  month?: string;
}): Promise<
  | {
      ok: true;
      month: string;
      student: {
        studentId: string;
        fullName: string;
        sectionId: string | null;
        sectionName: string | null;
      };
      totals: {
        present: number;
        absent: number;
        leave: number;
        late: number;
        halfDay: number;
        totalMarked: number;
        attendancePercent: number;
      };
      daily: Array<{ date: string; present: number; absent: number; leave: number; late: number; halfDay: number }>;
      peer: {
        sectionStrength: number;
        medianPercent: number;
        myPercentile: number;
        myPercent: number;
      };
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.institutionId });
  if (!resolved.ok) return resolved;

  if (!hasAnyPermission(resolved.access.permissions, ['attendance.view', 'attendance.manage', 'students.view', 'students.manage', 'access_control.manage'])) {
    return { ok: false, error: 'Not allowed to view ward attendance' };
  }

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const linkedStudentIds = await resolveStudentIdsForAccount({
    accountId: resolved.access.accountId,
    institutionId: scoped.institutionId
  });

  const requestedStudentId = cleanText(input.studentId);
  let studentId = requestedStudentId;
  if (!studentId) studentId = linkedStudentIds[0] || '';
  if (!studentId) return { ok: false, error: 'No linked ward found for this account' };

  if (!resolved.access.isCompanyRole && !resolved.access.isInstitutionAdminRole && !canManage(resolved.access)) {
    if (!linkedStudentIds.includes(studentId)) return { ok: false, error: 'Not allowed to view this ward' };
  }

  const studentOut = await db.query(
    `SELECT
       s.id::text AS student_id,
       s.full_name,
       sad.campus_course_section_id::text AS section_id,
       cs.section_name
     FROM students s
     LEFT JOIN student_academic_details sad
       ON sad.student_id = s.id
      AND sad.is_current = TRUE
      AND sad.is_active = TRUE
     LEFT JOIN campus_course_sections cs ON cs.id = sad.campus_course_section_id
     WHERE s.id = $1::uuid
       AND s.institution_id = $2::uuid
       AND s.soft_deleted = FALSE
     LIMIT 1`,
    [studentId, scoped.institutionId]
  );
  if (!studentOut.rowCount) return { ok: false, error: 'Student not found' };

  const studentRow = studentOut.rows[0] as Record<string, unknown>;
  const sectionId = cleanText(studentRow.section_id);
  const monthInfo = monthsBounds(cleanText(input.month));

  const totalsOut = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE e.status = 'PRESENT')::int AS present_count,
       COUNT(*) FILTER (WHERE e.status = 'ABSENT')::int AS absent_count,
       COUNT(*) FILTER (WHERE e.status = 'LEAVE')::int AS leave_count,
       COUNT(*) FILTER (WHERE e.status = 'LATE')::int AS late_count,
       COUNT(*) FILTER (WHERE e.status = 'HALF_DAY')::int AS half_day_count,
       COUNT(*)::int AS total_marked
     FROM attendance_entries e
     JOIN attendance_sessions s ON s.id = e.session_id
     WHERE e.student_id = $1::uuid
       AND e.institution_id = $2::uuid
       AND e.is_active = TRUE
       AND s.attendance_date BETWEEN $3::date AND $4::date`,
    [studentId, scoped.institutionId, monthInfo.fromDate, monthInfo.toDate]
  );

  const totalsRow = ((totalsOut.rows[0] as Record<string, unknown> | undefined) || {}) as Record<string, unknown>;
  const present = Number(totalsRow.present_count || 0);
  const late = Number(totalsRow.late_count || 0);
  const halfDay = Number(totalsRow.half_day_count || 0);
  const totalMarked = Number(totalsRow.total_marked || 0);
  const effectivePresent = present + late + halfDay;
  const attendancePercent = totalMarked > 0 ? Number(((effectivePresent / totalMarked) * 100).toFixed(2)) : 0;

  const dailyOut = await db.query(
    `SELECT
       s.attendance_date::text AS attendance_date,
       COUNT(*) FILTER (WHERE e.status = 'PRESENT')::int AS present_count,
       COUNT(*) FILTER (WHERE e.status = 'ABSENT')::int AS absent_count,
       COUNT(*) FILTER (WHERE e.status = 'LEAVE')::int AS leave_count,
       COUNT(*) FILTER (WHERE e.status = 'LATE')::int AS late_count,
       COUNT(*) FILTER (WHERE e.status = 'HALF_DAY')::int AS half_day_count
     FROM attendance_entries e
     JOIN attendance_sessions s ON s.id = e.session_id
     WHERE e.student_id = $1::uuid
       AND e.institution_id = $2::uuid
       AND e.is_active = TRUE
       AND s.attendance_date BETWEEN $3::date AND $4::date
     GROUP BY s.attendance_date
     ORDER BY s.attendance_date ASC`,
    [studentId, scoped.institutionId, monthInfo.fromDate, monthInfo.toDate]
  );

  let peer = {
    sectionStrength: 0,
    medianPercent: 0,
    myPercentile: 0,
    myPercent: attendancePercent
  };

  if (sectionId) {
    const peerOut = await db.query(
      `WITH section_students AS (
         SELECT DISTINCT sad.student_id
         FROM student_academic_details sad
         JOIN students s ON s.id = sad.student_id
         WHERE sad.institution_id = $1::uuid
           AND sad.campus_course_section_id = $2::uuid
           AND sad.is_current = TRUE
           AND sad.is_active = TRUE
           AND s.is_active = TRUE
           AND s.soft_deleted = FALSE
       ),
       per_student AS (
         SELECT
           ss.student_id,
           CASE
             WHEN COUNT(e.id) = 0 THEN 0::numeric
             ELSE ROUND(
               (
                 COUNT(e.id) FILTER (WHERE e.status IN ('PRESENT', 'LATE', 'HALF_DAY'))::numeric
                 / COUNT(e.id)::numeric
               ) * 100,
               2
             )
           END AS attendance_percent
         FROM section_students ss
         LEFT JOIN attendance_entries e
           ON e.student_id = ss.student_id
          AND e.institution_id = $1::uuid
          AND e.is_active = TRUE
         LEFT JOIN attendance_sessions ses
           ON ses.id = e.session_id
          AND ses.attendance_date BETWEEN $3::date AND $4::date
         GROUP BY ss.student_id
       )
       SELECT
         COUNT(*)::int AS strength,
         COALESCE(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY attendance_percent), 0)::numeric(10,2) AS median_percent,
         COALESCE(
           ROUND(
             (
               COUNT(*) FILTER (WHERE attendance_percent <= (SELECT attendance_percent FROM per_student WHERE student_id = $5::uuid LIMIT 1))::numeric
               / NULLIF(COUNT(*)::numeric, 0)
             ) * 100,
             2
           ),
           0
         ) AS my_percentile
       FROM per_student`,
      [scoped.institutionId, sectionId, monthInfo.fromDate, monthInfo.toDate, studentId]
    );
    const peerRow = ((peerOut.rows[0] as Record<string, unknown> | undefined) || {}) as Record<string, unknown>;
    peer = {
      sectionStrength: Number(peerRow.strength || 0),
      medianPercent: Number(peerRow.median_percent || 0),
      myPercentile: Number(peerRow.my_percentile || 0),
      myPercent: attendancePercent
    };
  }

  return {
    ok: true,
    month: monthInfo.month,
    student: {
      studentId,
      fullName: String(studentRow.full_name || ''),
      sectionId: sectionId || null,
      sectionName: cleanText(studentRow.section_name) || null
    },
    totals: {
      present,
      absent: Number(totalsRow.absent_count || 0),
      leave: Number(totalsRow.leave_count || 0),
      late,
      halfDay,
      totalMarked,
      attendancePercent
    },
    daily: (dailyOut.rows as Array<Record<string, unknown>>).map((x) => ({
      date: String(x.attendance_date || ''),
      present: Number(x.present_count || 0),
      absent: Number(x.absent_count || 0),
      leave: Number(x.leave_count || 0),
      late: Number(x.late_count || 0),
      halfDay: Number(x.half_day_count || 0)
    })),
    peer
  };
}

export async function listWardOptions(input: {
  token: string;
  institutionId?: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      rows: Array<{ studentId: string; fullName: string; admissionNumber: string; sectionName: string }>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, targetInstitutionId: input.institutionId });
  if (!resolved.ok) return resolved;

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const linkedStudentIds = await resolveStudentIdsForAccount({
    accountId: resolved.access.accountId,
    institutionId: scoped.institutionId
  });
  if (!linkedStudentIds.length) return { ok: true, institutionId: scoped.institutionId, rows: [] };

  const out = await db.query(
    `SELECT
       s.id::text AS student_id,
       s.full_name,
       COALESCE(s.admission_number, s.student_unique_id, '') AS admission_number,
       cs.section_name
     FROM students s
     LEFT JOIN student_academic_details sad
       ON sad.student_id = s.id
      AND sad.is_current = TRUE
      AND sad.is_active = TRUE
     LEFT JOIN campus_course_sections cs
       ON cs.id = sad.campus_course_section_id
     WHERE s.id = ANY($1::uuid[])
       AND s.institution_id = $2::uuid
       AND s.soft_deleted = FALSE
     ORDER BY s.full_name ASC`,
    [linkedStudentIds, scoped.institutionId]
  );

  return {
    ok: true,
    institutionId: scoped.institutionId,
    rows: (out.rows as Array<Record<string, unknown>>).map((x) => ({
      studentId: String(x.student_id || ''),
      fullName: String(x.full_name || ''),
      admissionNumber: String(x.admission_number || ''),
      sectionName: String(x.section_name || '')
    }))
  };
}
