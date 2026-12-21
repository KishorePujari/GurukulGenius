import { load as loadSchedule } from '../repositories/timetable.js';
import { effective, working, type Schedule } from './schedule-rules.js';
import { resolveFeatureFlag } from './tenant-access-service.js';
import { featureEnabled } from './feature-policy.js';
import { requestedScope } from './tenant-access-service.js';
import { db } from '../db.js';
import {transaction} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import {saveRegister} from '../repositories/attendance-register.js';
import { getAuthContext } from './auth-service.js';
import { hasAnyPermission, resolveTenantAccessFromToken, type TenantAccessProfile } from './tenant-access-service.js';
import fs from 'node:fs/promises';
import path from 'node:path';

const VIEW_ANY = ['attendance.view', 'attendance.manage'];
const MANAGE_ANY = ['attendance.manage'];
const TEACHER_ROLE_CODES = new Set(['PRIMARY_CLASS_TEACHER', 'SECONDARY_CLASS_TEACHER', 'CLASS_COORDINATOR', 'SUBJECT_TEACHER']);
type AttendancePolicyMode = 'ONCE_DAILY' | 'EVERY_PERIOD' | 'EVENT_BASED' | 'MIXED';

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

function toUiAttendanceMode(value: unknown): AttendancePolicyMode {
  const mode = cleanText(value).toUpperCase();
  if (mode === 'DAILY' || mode === 'ONCE_DAILY' || mode === 'ONCE_A_DAY' || mode === 'DIALY') return 'ONCE_DAILY';
  if (mode === 'PERIODIC' || mode === 'EVERY_PERIOD') return 'EVERY_PERIOD';
  if (mode === 'MIXED') return 'MIXED';
  return 'EVENT_BASED';
}

function parseAttachmentDataUrl(input: unknown): { buffer: Buffer; extension: string; mimeType: string } | null {
  const raw = cleanText(input);
  if (!raw) return null;
  const match = raw.match(/^data:([a-zA-Z0-9.+/-]+);base64,(.+)$/);
  if (!match) return null;
  const mimeType = String(match[1] || '').toLowerCase();
  const ext =
    mimeType === 'application/pdf' ? 'pdf'
      : (mimeType === 'image/jpeg' || mimeType === 'image/jpg') ? 'jpg'
        : mimeType === 'image/png' ? 'png'
          : mimeType === 'image/webp' ? 'webp'
            : mimeType === 'image/heic' ? 'heic'
              : '';
  if (!ext) return null;
  const buffer = Buffer.from(String(match[2] || ''), 'base64');
  if (!buffer.length) return null;
  return { buffer, extension: ext, mimeType };
}

async function persistLeaveAttachment(input: {
  institutionId: string;
  studentId: string;
  attachmentDataUrl?: string;
  attachmentUrl?: string;
  attachmentFileName?: string;
}): Promise<{ attachmentPath: string; attachmentFileName: string } | null> {
  const directUrl = cleanText(input.attachmentUrl);
  if (directUrl) {
    return {
      attachmentPath: directUrl,
      attachmentFileName: cleanText(input.attachmentFileName) || 'leave-attachment'
    };
  }

  const parsed = parseAttachmentDataUrl(input.attachmentDataUrl);
  if (!parsed) return null;

  const maxBytes = 8 * 1024 * 1024;
  if (parsed.buffer.length > maxBytes) throw new Error('Attachment too large. Max 8MB allowed.');

  const baseDir = path.resolve(process.cwd(), 'uploads', 'attendance-leave-docs');
  await fs.mkdir(baseDir, { recursive: true });

  const safeInstitution = cleanText(input.institutionId).replace(/[^a-zA-Z0-9-]/g, '').toLowerCase();
  const safeStudent = cleanText(input.studentId).replace(/[^a-zA-Z0-9-]/g, '').toLowerCase();
  const fileName = `${safeInstitution}-${safeStudent}-${Date.now()}.${parsed.extension}`;
  const absolutePath = path.resolve(baseDir, fileName);
  await fs.writeFile(absolutePath, parsed.buffer);

  return {
    attachmentPath: `/${path.posix.join('uploads', 'attendance-leave-docs', fileName)}`,
    attachmentFileName: cleanText(input.attachmentFileName) || fileName
  };
}

function canView(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, VIEW_ANY);
}

function canManage(access: TenantAccessProfile): boolean {
  return hasAnyPermission(access.permissions, MANAGE_ANY);
}

function canTakeAttendance(access: TenantAccessProfile): boolean {
  if (canManage(access) || access.isCompanyRole || access.isInstitutionAdminRole) return true;
  const roleCodes = (access.roleCodes || []).map((code) => cleanText(code).toUpperCase());
  return roleCodes.some((code) => code === 'TEACHER' || TEACHER_ROLE_CODES.has(code));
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
     JOIN staff_contacts sc ON (sc.mobile_primary = a.mobile OR sc.mobile_lookup = contact_index(a.mobile))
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

async function resolveEffectiveAttendancePolicyCore(input: {
  institutionId: string;
  campusId?: string;
  courseId?: string;
  sectionId?: string;
  attendanceDate?: string;
}): Promise<{
  source: 'SECTION' | 'COURSE' | 'DEFAULT' | 'NONE';
  policyId: string | null;
  policyName: string;
  attendanceMode: AttendancePolicyMode;
  requiredPeriodsPerDay: number;
  allowLeaveMarking: boolean;
  allowedStatuses: string[];
}> {
  const institutionId = cleanText(input.institutionId);
  const campusId = cleanText(input.campusId);
  const courseId = cleanText(input.courseId);
  const sectionId = cleanText(input.sectionId);
  const attendanceDate = normalizeDate(input.attendanceDate) || new Date().toISOString().slice(0, 10);

  if (sectionId) {
    const sectionOut = await db.query(
      `SELECT
         p.id::text AS policy_id,
         COALESCE(NULLIF(p.policy_name, ''), 'Section Policy') AS policy_name,
         p.attendance_mode,
         p.required_periods_per_day,
         p.allow_leave_marking,
         p.allowed_statuses
       FROM section_attendance_policy_mappings spm
       JOIN attendance_policies p ON p.id = spm.policy_id
       WHERE spm.institution_id = $1::uuid
         AND spm.campus_course_section_id = $2::uuid
         AND spm.is_active = TRUE
         AND spm.effective_from <= $3::date
         AND p.institution_id = $1::uuid
         AND p.is_active = TRUE
       ORDER BY spm.effective_from DESC, spm.updated_at DESC
       LIMIT 1`,
      [institutionId, sectionId, attendanceDate]
    );
    if (sectionOut.rowCount) {
      const row = sectionOut.rows[0] as Record<string, unknown>;
      return {
        source: 'SECTION',
        policyId: String(row.policy_id || '') || null,
        policyName: String(row.policy_name || 'Section Policy'),
        attendanceMode: toUiAttendanceMode(row.attendance_mode),
        requiredPeriodsPerDay: Math.max(1, Number(row.required_periods_per_day || 1)),
        allowLeaveMarking: Boolean(row.allow_leave_marking),
        allowedStatuses: Array.isArray(row.allowed_statuses)
          ? row.allowed_statuses.map((x) => cleanText(x).toUpperCase()).filter(Boolean)
          : ['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY']
      };
    }
  }

  if (courseId) {
    const courseOut = await db.query(
      `SELECT
         p.id::text AS policy_id,
         COALESCE(NULLIF(p.policy_name, ''), 'Course Policy') AS policy_name,
         p.attendance_mode,
         p.required_periods_per_day,
         p.allow_leave_marking,
         p.allowed_statuses
       FROM institution_courses ic
       JOIN attendance_policies p ON p.id = ic.attendance_policy_id
       WHERE ic.id = $1::uuid
         AND ic.institution_id = $2::uuid
         AND p.institution_id = $2::uuid
         AND p.is_active = TRUE
       LIMIT 1`,
      [courseId, institutionId]
    );
    if (courseOut.rowCount) {
      const row = courseOut.rows[0] as Record<string, unknown>;
      return {
        source: 'COURSE',
        policyId: String(row.policy_id || '') || null,
        policyName: String(row.policy_name || 'Course Policy'),
        attendanceMode: toUiAttendanceMode(row.attendance_mode),
        requiredPeriodsPerDay: Math.max(1, Number(row.required_periods_per_day || 1)),
        allowLeaveMarking: Boolean(row.allow_leave_marking),
        allowedStatuses: Array.isArray(row.allowed_statuses)
          ? row.allowed_statuses.map((x) => cleanText(x).toUpperCase()).filter(Boolean)
          : ['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY']
      };
    }
  }

  const defaultOut = await db.query(
    `SELECT
       p.id::text AS policy_id,
       COALESCE(NULLIF(p.policy_name, ''), 'Default Policy') AS policy_name,
       p.attendance_mode,
       p.required_periods_per_day,
       p.allow_leave_marking,
       p.allowed_statuses
     FROM attendance_policies p
     WHERE p.institution_id = $1::uuid
       AND p.is_active = TRUE
       AND (p.campus_id IS NULL OR p.campus_id = NULLIF($2, '')::uuid)
       AND (p.course_id IS NULL OR p.course_id = NULLIF($3, '')::uuid)
     ORDER BY
       CASE WHEN p.campus_id IS NOT NULL THEN 0 ELSE 1 END,
       CASE WHEN p.course_id IS NOT NULL THEN 0 ELSE 1 END,
       p.updated_at DESC
     LIMIT 1`,
    [institutionId, campusId || '', courseId || '']
  );

  if (defaultOut.rowCount) {
    const row = defaultOut.rows[0] as Record<string, unknown>;
    return {
      source: 'DEFAULT',
      policyId: String(row.policy_id || '') || null,
      policyName: String(row.policy_name || 'Default Policy'),
      attendanceMode: toUiAttendanceMode(row.attendance_mode),
      requiredPeriodsPerDay: Math.max(1, Number(row.required_periods_per_day || 1)),
      allowLeaveMarking: Boolean(row.allow_leave_marking),
      allowedStatuses: Array.isArray(row.allowed_statuses)
        ? row.allowed_statuses.map((x) => cleanText(x).toUpperCase()).filter(Boolean)
        : ['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY']
    };
  }

  return {
    source: 'NONE',
    policyId: null,
    policyName: 'Fallback Policy',
    attendanceMode: 'ONCE_DAILY',
    requiredPeriodsPerDay: 1,
    allowLeaveMarking: true,
    allowedStatuses: ['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY']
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
},client:Client=db): Promise<void> {
  await Promise.all([
    client.query(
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
    client.query(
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
      AND (sp.mobile_number = a.mobile OR sp.mobile_lookup = contact_index(a.mobile))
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input) });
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
  const isEnabled = Boolean(row.is_active) && featureEnabled(productEnabled, institutionEnabled);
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
      canTakeAttendance: boolean;
      institutionId: string;
      institutions: Array<{ id: string; name: string }>;
      campuses: Array<{ id: string; name: string }>;
      courses: Array<{ id: string; name: string }>;
      academicYears: Array<{ id: string; name: string; isCurrent: boolean }>;
      sections: Array<{ id: string; name: string; campusId: string; courseId: string; academicYearId: string }>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input) });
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
      `SELECT
         c.id::text AS id,
         c.course_name,
         c.attendance_policy_id::text AS attendance_policy_id,
         COALESCE(NULLIF(p.policy_name, ''), '') AS attendance_policy_name,
         p.attendance_mode
       FROM institution_courses
       c
       LEFT JOIN attendance_policies p ON p.id = c.attendance_policy_id
       WHERE c.institution_id = $1::uuid
         AND c.is_active = TRUE
       ORDER BY c.sort_order ASC, c.course_name ASC`,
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
    canTakeAttendance: canTakeAttendance(resolved.access),
    institutionId: scoped.institutionId,
    institutions: (institutionsRes.rows as Array<{ id?: string; name?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.name || '')
    })),
    campuses: (campusesRes.rows as Array<{ id?: string; name?: string }>).map((x) => ({
      id: String(x.id || ''),
      name: String(x.name || '')
    })),
    courses: (
      coursesRes.rows as Array<{
        id?: string;
        course_name?: string;
        attendance_policy_id?: string;
        attendance_policy_name?: string;
        attendance_mode?: string;
      }>
    ).map((x) => ({
      id: String(x.id || ''),
      name: String(x.course_name || ''),
      attendancePolicyId: String(x.attendance_policy_id || ''),
      attendancePolicyName: String(x.attendance_policy_name || ''),
      attendanceMode: toUiAttendanceMode(x.attendance_mode)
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_POLICY'] });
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
       p.attendance_sources,
       p.allowed_statuses,
       p.teacher_edit_window_hours,
       p.admin_edit_after_lock,
       p.require_reason_for_edit,
       p.mobile_view_mode,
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

export async function getEffectiveAttendancePolicy(input: {
  token: string;
  institutionId?: string;
  campusCourseSectionId?: string;
  campusId?: string;
  courseId?: string;
  attendanceDate?: string;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      source: 'SECTION' | 'COURSE' | 'DEFAULT' | 'NONE';
      policyId: string | null;
      policyName: string;
      attendanceMode: AttendancePolicyMode;
      requiredPeriodsPerDay: number;
      allowLeaveMarking: boolean;
      allowedStatuses: string[];
      sectionId: string | null;
      courseId: string | null;
      campusId: string | null;
      attendanceDate: string;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_POLICY', 'ATTENDANCE_TAKE', 'ATTENDANCE_REVIEW'] });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view attendance policy' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  let sectionId = cleanText(input.campusCourseSectionId);
  let sectionCourseId = cleanText(input.courseId);
  let sectionCampusId = cleanText(input.campusId);
  if (sectionId) {
    const scope = await resolveSectionScope({
      institutionId: scoped.institutionId,
      campusCourseSectionId: sectionId
    });
    if (!scope.ok) return scope;
    sectionCourseId = scope.row.courseId;
    sectionCampusId = scope.row.campusId;
  } else {
    sectionId = '';
  }

  const attendanceDate = normalizeDate(input.attendanceDate) || new Date().toISOString().slice(0, 10);
  const policy = await resolveEffectiveAttendancePolicyCore({
    institutionId: scoped.institutionId,
    campusId: sectionCampusId,
    courseId: sectionCourseId,
    sectionId,
    attendanceDate
  });

  return {
    ok: true,
    canManage: canManage(resolved.access),
    source: policy.source,
    policyId: policy.policyId,
    policyName: policy.policyName,
    attendanceMode: policy.attendanceMode,
    requiredPeriodsPerDay: policy.requiredPeriodsPerDay,
    allowLeaveMarking: policy.allowLeaveMarking,
    allowedStatuses: policy.allowedStatuses,
    sectionId: sectionId || null,
    courseId: sectionCourseId || null,
    campusId: sectionCampusId || null,
    attendanceDate
  };
}

export async function upsertAttendancePolicy(input: {
  token: string;
  policyId?: string;
  institutionId?: string;
  policyCode?: string;
  policyName?: string;
  attendanceMode?: string;
  attendanceSources?: string[];
  allowedStatuses?: string[];
  teacherEditWindowHours?: number;
  adminEditAfterLock?: boolean;
  requireReasonForEdit?: boolean;
  mobileViewMode?: string;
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_POLICY'] });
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
      : mode === 'MIXED'
        ? 'MIXED'
        : 'EVENT_BASED';
  const requiredPeriods = Math.max(1, Math.min(20, Math.trunc(Number(input.requiredPeriodsPerDay || 1))));
  const sortOrder = Math.max(1, Math.min(9999, Math.trunc(Number(input.sortOrder || 100))));
  const teacherEditWindowHours = Math.max(0, Math.min(168, Math.trunc(Number(input.teacherEditWindowHours || 0))));
  const reminderMinutes = Number.isFinite(Number(input.reminderMinutesBefore))
    ? Math.max(0, Math.min(240, Math.trunc(Number(input.reminderMinutesBefore || 0))))
    : null;
  const cutoffText = cleanText(input.cutoffTime);
  const cutoffTime = /^\d{2}:\d{2}(:\d{2})?$/.test(cutoffText) ? cutoffText : null;
  const allowedSourceSet = new Set(['MANUAL', 'RFID', 'BIOMETRIC', 'QR', 'MIXED']);
  const allowedStatusSet = new Set(['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY']);
  const attendanceSources = Array.from(new Set((input.attendanceSources || [])
    .map((x) => cleanText(x).toUpperCase())
    .filter((x) => allowedSourceSet.has(x))));
  const allowedStatuses = Array.from(new Set((input.allowedStatuses || [])
    .map((x) => cleanText(x).toUpperCase())
    .filter((x) => allowedStatusSet.has(x))));
  const mobileViewRaw = cleanText(input.mobileViewMode).toUpperCase();
  const mobileViewMode = ['TABLE', 'GALLERY', 'FOCUS_CAROUSEL'].includes(mobileViewRaw) ? mobileViewRaw : 'GALLERY';

  const out = await db.query(
    `INSERT INTO attendance_policies
      (
        id,
        institution_id,
        policy_code,
        policy_name,
        attendance_mode,
        attendance_sources,
        allowed_statuses,
        teacher_edit_window_hours,
        admin_edit_after_lock,
        require_reason_for_edit,
        mobile_view_mode,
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
        $6::jsonb,
        $7::jsonb,
        $8,
        $9,
        $10,
        $11,
        $12,
        $13,
        NULLIF($14, '')::time,
        $15,
        $16,
        $17,
        $18,
        $19,
        $20,
        $21::uuid,
        $21::uuid,
        NOW(),
        NOW()
      )
     ON CONFLICT (id)
     DO UPDATE SET
       policy_code = EXCLUDED.policy_code,
       policy_name = EXCLUDED.policy_name,
       attendance_mode = EXCLUDED.attendance_mode,
       attendance_sources = EXCLUDED.attendance_sources,
       allowed_statuses = EXCLUDED.allowed_statuses,
       teacher_edit_window_hours = EXCLUDED.teacher_edit_window_hours,
       admin_edit_after_lock = EXCLUDED.admin_edit_after_lock,
       require_reason_for_edit = EXCLUDED.require_reason_for_edit,
       mobile_view_mode = EXCLUDED.mobile_view_mode,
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
      JSON.stringify(attendanceSources.length ? attendanceSources : ['MANUAL']),
      JSON.stringify(allowedStatuses.length ? allowedStatuses : ['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY']),
      teacherEditWindowHours,
      input.adminEditAfterLock !== false,
      input.requireReasonForEdit !== false,
      mobileViewMode,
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
      attendanceMode,
      attendanceSources: attendanceSources.length ? attendanceSources : ['MANUAL'],
      allowedStatuses: allowedStatuses.length ? allowedStatuses : ['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY'],
      teacherEditWindowHours,
      adminEditAfterLock: input.adminEditAfterLock !== false,
      requireReasonForEdit: input.requireReasonForEdit !== false,
      mobileViewMode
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
  expectedVersion?:string;
  requestId?:string;
  profileId?:string;
  campusId?:string;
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
      version:string;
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_TAKE'] });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to mark attendance' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const sectionScope = await resolveSectionScope({
    institutionId: scoped.institutionId,
    campusCourseSectionId: input.campusCourseSectionId
  });
  if (!sectionScope.ok) return sectionScope;

  if ((input.profileId && input.profileId!==resolved.access.profileId) ||
      (input.campusId && input.campusId!==sectionScope.row.campusId) ||
      !resolved.access.allowedCampusIds.includes(sectionScope.row.campusId))
    return {ok:false,error:'Not authorized for this profile or campus.'};
  const date = normalizeDate(input.attendanceDate);
  if (!date) return { ok: false, error: 'Valid attendanceDate is required' };
  let periodNo = normalizePeriodNo(input.periodNo);

  const effectivePolicy = await resolveEffectiveAttendancePolicyCore({
    institutionId: scoped.institutionId,
    campusId: sectionScope.row.campusId,
    courseId: sectionScope.row.courseId,
    sectionId: sectionScope.row.sectionId,
    attendanceDate: date
  });
  if (effectivePolicy.attendanceMode === 'ONCE_DAILY') periodNo = 1;

  const manageCheck = await resolveManageMarkPermission({
    access: resolved.access,
    institutionId: scoped.institutionId,
    sectionId: sectionScope.row.sectionId
  });
  if (!manageCheck.ok) return manageCheck;
  const scheduleScope={institutionId:scoped.institutionId,campusId:sectionScope.row.campusId,yearId:sectionScope.row.academicYearId};
  if ((await resolveFeatureFlag({...scheduleScope,featureCode:'TIMETABLE'})).isEnabled) {
    const timetable=await loadSchedule(db,scheduleScope,false,true);
    const plan:Schedule|null=timetable?.published;
    if (plan && date>=timetable.start && date<=timetable.end) {
      if (!working(plan,date)) return {ok:false,error:'Attendance is closed for this non-working day.'};
      if (effectivePolicy.attendanceMode==='EVERY_PERIOD' &&
          plan.slots.some(s=>s.kind==='Lesson' && s.section===sectionScope.row.sectionId)) {
        const lesson=effective(plan,date).find(s=>s.kind==='Lesson' && s.section===sectionScope.row.sectionId && s.period===periodNo);
        if (!lesson || lesson.kind!=='Lesson') return {ok:false,error:'No published lesson for this period.'};
        if (resolved.access.roleCode==='TEACHER' && lesson.teacher!==manageCheck.staffId) {
          return {ok:false,error:'This period is assigned to another teacher.'};
        }
      }
    }
  }

  const studentsOut = await db.query(
    `SELECT DISTINCT s.id::text AS student_id
     FROM student_academic_details sad
     JOIN students s ON s.id = sad.student_id AND s.institution_id=sad.institution_id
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

  if (input.expectedVersion!==undefined && (inputMap.size!==sectionStudentIds.length ||
      input.entries.length!==sectionStudentIds.length || sectionStudentIds.some(id=>!inputMap.has(id)) ||
      periodNo!==input.periodNo)) return {ok:false,error:'Conflict: roster or attendance policy changed. Reload the class.'};
  const entries=sectionStudentIds.map(studentId=>{
    const entry=inputMap.get(studentId);
    return {studentId,status:approvedLeaveSet.has(studentId)?'LEAVE':entry?.status??'ABSENT',
      inTime:entry?.inTime??'',outTime:entry?.outTime??'',remarks:entry?.remarks??''};
  });
  return transaction(async client=>{
    const saved=await saveRegister(client,{...scheduleScope,sectionId:sectionScope.row.sectionId,date,period:periodNo,
      accountId:resolved.access.accountId,staffId:manageCheck.staffId,notes:cleanText(input.notes),
      requestId:input.requestId,expectedVersion:input.expectedVersion,entries});
    if (!saved) return {ok:false as const,error:'Conflict: attendance changed or was locked. Reload and review before saving.'};
    const countRow=saved.row;
    const sessionId=String(countRow.id);
    if (!saved.replay) await writeAudit({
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
    },client);

    return {
      ok: true as const,
      version:String(countRow.version),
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
  });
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_TAKE', 'ATTENDANCE_REVIEW'] });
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
       (extract(epoch from s.updated_at)*1000000)::bigint::text AS version,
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_TAKE', 'ATTENDANCE_REVIEW'] });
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
      diagnostics: {
        sessions: number;
        mappedActors: number;
        unmappedActors: number;
      };
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_COMPLIANCE'] });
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
             FROM section_attendance_policy_mappings spm
             JOIN attendance_policies p ON p.id = spm.policy_id
             WHERE spm.institution_id = cco.institution_id
               AND spm.campus_course_section_id = cs.id
               AND spm.is_active = TRUE
               AND spm.effective_from <= $4::date
               AND p.institution_id = cco.institution_id
               AND p.is_active = TRUE
             ORDER BY spm.effective_from DESC, spm.updated_at DESC
             LIMIT 1
           ),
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
         staff_id AS actor_key,
         SUM(required_periods * $3::int)::int AS expected_periods
       FROM assigned
       GROUP BY staff_id
     ),
     actual_raw AS (
       SELECT
         COALESCE(
           s.taken_by_staff_id::text,
           sm.id::text,
           CASE
             WHEN COALESCE(s.taken_by_account_id, s.created_by, s.updated_by) IS NULL THEN 'unmapped'
             ELSE ('acct:' || COALESCE(s.taken_by_account_id, s.created_by, s.updated_by)::text)
           END
         ) AS actor_key,
         COALESCE(sm.full_name, ap.display_name, aa.mobile, 'Unmapped Marker') AS actor_name,
         COALESCE(NULLIF(sm.employee_code, ''), aa.mobile, LEFT(COALESCE(s.taken_by_account_id::text, ''), 8)) AS actor_code,
         COUNT(*)::int AS actual_periods,
         COUNT(DISTINCT s.attendance_date)::int AS marked_days
       FROM attendance_sessions s
       LEFT JOIN auth_accounts aa
         ON aa.id = COALESCE(s.taken_by_account_id, s.created_by, s.updated_by)
       LEFT JOIN LATERAL (
         SELECT p.display_name
         FROM auth_profiles p
         WHERE p.account_id = COALESCE(s.taken_by_account_id, s.created_by, s.updated_by)
           AND p.institution_id = s.institution_id
           AND p.is_active = TRUE
         ORDER BY p.is_default DESC, p.updated_at DESC
         LIMIT 1
       ) ap ON TRUE
       LEFT JOIN staff_contacts sc
         ON (sc.mobile_primary = aa.mobile OR sc.mobile_lookup = contact_index(aa.mobile))
       LEFT JOIN staff sm
         ON sm.id = sc.staff_id
        AND sm.institution_id = s.institution_id
        AND sm.soft_deleted = FALSE
        AND sm.is_active = TRUE
       WHERE s.institution_id = $1::uuid
         AND s.is_active = TRUE
         AND s.attendance_date BETWEEN $4::date AND $5::date
         AND (
           s.taken_by_staff_id IS NOT NULL
           OR sm.id IS NOT NULL
           OR s.taken_by_account_id IS NOT NULL
           OR s.created_by IS NOT NULL
           OR s.updated_by IS NOT NULL
         )
         AND ($2::uuid IS NULL OR s.campus_id = $2::uuid)
       GROUP BY 1, 2, 3
     ),
     actual AS (
       SELECT
         actor_key,
         MAX(actor_name) AS actor_name,
         MAX(actor_code) AS actor_code,
         SUM(actual_periods)::int AS actual_periods,
         SUM(marked_days)::int AS marked_days
       FROM actual_raw
       WHERE COALESCE(actor_key, '') <> ''
       GROUP BY actor_key
     ),
     staff_base AS (
       SELECT actor_key FROM expected
       UNION
       SELECT actor_key FROM actual
     )
     SELECT
       sb.actor_key AS staff_id,
       COALESCE(st.full_name, a.actor_name, '-') AS full_name,
       COALESCE(NULLIF(st.employee_code, ''), a.actor_code, '-') AS employee_code,
       COALESCE(e.expected_periods, 0) AS expected_periods,
       COALESCE(a.actual_periods, 0) AS actual_periods,
       COALESCE(a.marked_days, 0) AS marked_days,
       CASE
         WHEN COALESCE(e.expected_periods, 0) <= 0 THEN CASE WHEN COALESCE(a.actual_periods, 0) > 0 THEN 100 ELSE 0 END
         ELSE ROUND((COALESCE(a.actual_periods, 0)::numeric / e.expected_periods::numeric) * 100, 2)
       END AS compliance_percent
     FROM staff_base sb
     LEFT JOIN expected e ON e.actor_key = sb.actor_key
     LEFT JOIN actual a ON a.actor_key = sb.actor_key
     LEFT JOIN staff st ON st.id::text = sb.actor_key
     ORDER BY compliance_percent DESC, st.full_name ASC`,
    [scoped.institutionId, campusId || null, monthInfo.dayCount, monthInfo.fromDate, monthInfo.toDate]
  );

  const diagOut = await db.query(
    `WITH actor_map AS (
       SELECT
         s.id::text AS session_id,
         COALESCE(
           s.taken_by_staff_id::text,
           sm.id::text,
           CASE
             WHEN COALESCE(s.taken_by_account_id, s.created_by, s.updated_by) IS NULL THEN NULL
             ELSE ('acct:' || COALESCE(s.taken_by_account_id, s.created_by, s.updated_by)::text)
           END
         ) AS actor_key
       FROM attendance_sessions s
       LEFT JOIN auth_accounts aa
         ON aa.id = COALESCE(s.taken_by_account_id, s.created_by, s.updated_by)
       LEFT JOIN staff_contacts sc
         ON (sc.mobile_primary = aa.mobile OR sc.mobile_lookup = contact_index(aa.mobile))
       LEFT JOIN staff sm
         ON sm.id = sc.staff_id
        AND sm.institution_id = s.institution_id
        AND sm.soft_deleted = FALSE
        AND sm.is_active = TRUE
       WHERE s.institution_id = $1::uuid
         AND s.is_active = TRUE
         AND s.attendance_date BETWEEN $2::date AND $3::date
         AND ($4::uuid IS NULL OR s.campus_id = $4::uuid)
     )
     SELECT
       COUNT(*)::int AS sessions,
       COUNT(*) FILTER (WHERE COALESCE(actor_key, '') <> '')::int AS mapped_actors,
       COUNT(*) FILTER (WHERE COALESCE(actor_key, '') = '')::int AS unmapped_actors
     FROM actor_map`,
    [scoped.institutionId, monthInfo.fromDate, monthInfo.toDate, campusId || null]
  );
  const diagRow = (diagOut.rows[0] as { sessions?: number; mapped_actors?: number; unmapped_actors?: number } | undefined) || {};

  return {
    ok: true,
    month: monthInfo.month,
    diagnostics: {
      sessions: Number(diagRow.sessions || 0),
      mappedActors: Number(diagRow.mapped_actors || 0),
      unmappedActors: Number(diagRow.unmapped_actors || 0)
    },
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
  attachmentDataUrl?: string;
  attachmentFileName?: string;
  attachmentMimeType?: string;
  attachmentUrl?: string;
}): Promise<{ ok: true; leaveRequestId: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_LEAVES'] });
  if (!resolved.ok) return resolved;

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  if (!hasAnyPermission(resolved.access.permissions, ['attendance.view', 'attendance.manage'])) {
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

  const duplicateOut = await db.query(
    `SELECT
       id::text AS leave_request_id,
       status,
       from_date::text AS from_date,
       to_date::text AS to_date
     FROM student_leave_requests
     WHERE institution_id = $1::uuid
       AND student_id = $2::uuid
       AND is_active = TRUE
       AND status IN ('PENDING', 'APPROVED')
       AND from_date <= $4::date
       AND to_date >= $3::date
     LIMIT 1`,
    [scoped.institutionId, studentId, fromDate, toDate]
  );
  if (duplicateOut.rowCount) {
    const duplicate = (duplicateOut.rows[0] as { status?: string; from_date?: string; to_date?: string } | undefined) || {};
    const duplicateStatus = cleanText(duplicate.status).toUpperCase();
    if (duplicateStatus === 'APPROVED') {
      return {
        ok: false,
        error: `Leave already approved between ${cleanText(duplicate.from_date) || fromDate} and ${cleanText(duplicate.to_date) || toDate}`
      };
    }
    return {
      ok: false,
      error: `Leave request already exists between ${cleanText(duplicate.from_date) || fromDate} and ${cleanText(duplicate.to_date) || toDate}`
    };
  }

  const attachment = await persistLeaveAttachment({
    institutionId: scoped.institutionId,
    studentId,
    attachmentDataUrl: input.attachmentDataUrl,
    attachmentUrl: input.attachmentUrl,
    attachmentFileName: input.attachmentFileName
  });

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
        attachment_path,
        attachment_file_name,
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
        NULLIF($10, ''),
        NULLIF($11, ''),
        'PENDING',
        $12::uuid,
        $13::uuid,
        TRUE,
        $12::uuid,
        $12::uuid,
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
      attachment ? cleanText(attachment.attachmentPath) : '',
      attachment ? cleanText(attachment.attachmentFileName) : '',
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
      totalDays,
      hasAttachment: Boolean(attachment && attachment.attachmentPath)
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
      canRequest: boolean;
      canCancel: boolean;
      canReview: boolean;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_LEAVES'] });
  if (!resolved.ok) return resolved;

  if (!hasAnyPermission(resolved.access.permissions, ['attendance.view', 'attendance.manage'])) {
    return { ok: false, error: 'Not allowed to view leave requests' };
  }

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  const canRequest = hasAnyPermission(resolved.access.permissions, ['attendance.view', 'attendance.manage']);
  const roleCodes = (resolved.access.roleCodes || []).map((code) => cleanText(code).toUpperCase());
  const teacherReviewerAccess = !resolved.access.isCompanyRole
    && !resolved.access.isInstitutionAdminRole
    && !canManage(resolved.access)
    && roleCodes.some((code) => code === 'TEACHER' || TEACHER_ROLE_CODES.has(code));
  const requesterScoped = !teacherReviewerAccess && !resolved.access.isCompanyRole && !resolved.access.isInstitutionAdminRole && !canManage(resolved.access);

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

  if (teacherReviewerAccess) {
    const ownStaffId = await resolveOwnStaffId({
      accountId: resolved.access.accountId,
      institutionId: scoped.institutionId
    });
    if (!ownStaffId) return { ok: true, canRequest, canCancel: false, canReview: false, page: 1, pageSize, total: 0, totalPages: 1, rows: [] };
    params.push(ownStaffId);
    where.push(`EXISTS (
      SELECT 1
      FROM class_section_staff_assignments a
      JOIN software_class_assignment_roles role_map ON role_map.id = a.software_role_id
      WHERE a.institution_id = r.institution_id
        AND a.campus_course_section_id = r.campus_course_section_id
        AND a.staff_id = $${params.length}::uuid
        AND a.is_active = TRUE
        AND role_map.is_active = TRUE
        AND role_map.role_code IN ('PRIMARY_CLASS_TEACHER', 'SECONDARY_CLASS_TEACHER', 'CLASS_COORDINATOR')
    )`);
  }

  if (requesterScoped) {
    const linkedStudentIds = await resolveStudentIdsForAccount({ accountId: resolved.access.accountId, institutionId: scoped.institutionId });
    if (!linkedStudentIds.length) return { ok: true, canRequest, canCancel: false, canReview: false, page: 1, pageSize, total: 0, totalPages: 1, rows: [] };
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
       r.attachment_path,
       r.attachment_file_name,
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
    canRequest,
    canCancel: canRequest,
    canReview: canManage(resolved.access) || resolved.access.isInstitutionAdminRole || teacherReviewerAccess,
    page: safePage,
    pageSize,
    total,
    totalPages,
    rows: rowsOut.rows as Array<Record<string, unknown>>
  };
}

type AttendanceReportType =
  | 'DAILY_REGISTER'
  | 'MONTHLY_REGISTER'
  | 'STUDENT_SUMMARY'
  | 'CLASS_SUMMARY'
  | 'TEACHER_COMPLIANCE'
  | 'LEAVE_REPORT';

function normalizeReportType(value: unknown): AttendanceReportType {
  const raw = cleanText(value).toUpperCase();
  if (
    raw === 'DAILY_REGISTER' ||
    raw === 'MONTHLY_REGISTER' ||
    raw === 'STUDENT_SUMMARY' ||
    raw === 'CLASS_SUMMARY' ||
    raw === 'TEACHER_COMPLIANCE' ||
    raw === 'LEAVE_REPORT'
  ) {
    return raw;
  }
  return 'DAILY_REGISTER';
}

function reportMonthFromDateRange(fromDate: string): string {
  const d = normalizeDate(fromDate) || new Date().toISOString().slice(0, 10);
  return d.slice(0, 7);
}

export async function listAttendanceReports(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  courseId?: string;
  sectionId?: string;
  academicYearId?: string;
  fromDate?: string;
  toDate?: string;
  reportType?: string;
  page?: number;
  pageSize?: number;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      reportType: AttendanceReportType;
      fromDate: string;
      toDate: string;
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_REVIEW'] });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not authorized to view attendance reports' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const reportType = normalizeReportType(input.reportType);
  const defaultBounds = monthsBounds('');
  const fromDate = normalizeDate(input.fromDate) || defaultBounds.fromDate;
  const toDate = normalizeDate(input.toDate) || defaultBounds.toDate;
  if (fromDate > toDate) return { ok: false, error: 'fromDate cannot be after toDate' };

  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const offset = (page - 1) * pageSize;

  const campusId = cleanText(input.campusId);
  const courseId = cleanText(input.courseId);
  const sectionId = cleanText(input.sectionId);
  const academicYearId = cleanText(input.academicYearId);

  if (reportType === 'TEACHER_COMPLIANCE') {
    const out = await getAttendanceCompliance({
      token: input.token,
      institutionId: scoped.institutionId,
      campusId: campusId || undefined,
      month: reportMonthFromDateRange(fromDate)
    });
    if (!out.ok) return out;
    const allRows = (out.rows || []).map((x) => ({
      teacherName: cleanText(x.full_name),
      teacherCode: cleanText(x.employee_code),
      expectedEntries: Number(x.expected_periods || 0),
      markedEntries: Number(x.actual_periods || 0),
      markedDays: Number(x.marked_days || 0),
      compliancePercent: Number(x.compliance_percent || 0)
    }));
    const total = allRows.length;
    const rows = allRows.slice(offset, offset + pageSize);
    return {
      ok: true,
      institutionId: scoped.institutionId,
      reportType,
      fromDate,
      toDate,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      rows
    };
  }

  if (reportType === 'LEAVE_REPORT') {
    const where: string[] = ['r.institution_id = $1::uuid', 'r.is_active = TRUE', 'r.from_date <= $3::date', 'r.to_date >= $2::date'];
    const baseParams: unknown[] = [scoped.institutionId, fromDate, toDate];
    if (campusId) {
      baseParams.push(campusId);
      where.push(`r.campus_id = $${baseParams.length}::uuid`);
    }
    const countOut = await db.query(
      `SELECT COUNT(*)::int AS total
       FROM student_leave_requests r
       WHERE ${where.join(' AND ')}`,
      baseParams
    );
    const total = Number(((countOut.rows[0] as { total?: number } | undefined) || {}).total || 0);
    const rowsParams = [...baseParams, pageSize, offset];
    const rowsOut = await db.query(
      `SELECT
         r.request_no,
         r.status,
         r.from_date::text AS from_date,
         r.to_date::text AS to_date,
         r.reason,
         s.full_name AS student_name,
         COALESCE(s.roll_number, s.admission_number, '') AS student_roll,
         cs.section_name,
         c.name AS campus_name,
         req.mobile AS requested_by_mobile
       FROM student_leave_requests r
       LEFT JOIN students s ON s.id = r.student_id
       LEFT JOIN campus_course_sections cs ON cs.id = r.campus_course_section_id
       LEFT JOIN campuses c ON c.id = r.campus_id
       LEFT JOIN auth_accounts req ON req.id = r.requested_by_account_id
       WHERE ${where.join(' AND ')}
       ORDER BY r.created_at DESC
       LIMIT $${rowsParams.length - 1} OFFSET $${rowsParams.length}`,
      rowsParams
    );
    return {
      ok: true,
      institutionId: scoped.institutionId,
      reportType,
      fromDate,
      toDate,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      rows: (rowsOut.rows as Array<Record<string, unknown>>).map((x) => ({
        requestNo: cleanText(x.request_no),
        studentName: cleanText(x.student_name),
        studentRoll: cleanText(x.student_roll),
        campusName: cleanText(x.campus_name),
        sectionName: cleanText(x.section_name),
        fromDate: cleanText(x.from_date),
        toDate: cleanText(x.to_date),
        status: cleanText(x.status),
        requestedByMobile: cleanText(x.requested_by_mobile),
        reason: cleanText(x.reason)
      }))
    };
  }

  const where: string[] = ['ses.institution_id = $1::uuid', 'ses.attendance_date BETWEEN $2::date AND $3::date'];
  const baseParams: unknown[] = [scoped.institutionId, fromDate, toDate];

  if (campusId) {
    baseParams.push(campusId);
    where.push(`cco.campus_id = $${baseParams.length}::uuid`);
  }
  if (courseId) {
    baseParams.push(courseId);
    where.push(`cco.course_id = $${baseParams.length}::uuid`);
  }
  if (sectionId) {
    baseParams.push(sectionId);
    where.push(`cs.id = $${baseParams.length}::uuid`);
  }
  if (academicYearId) {
    baseParams.push(academicYearId);
    where.push(`cco.academic_year_id = $${baseParams.length}::uuid`);
  }

  let groupedColumns = '';
  let selectColumns = '';
  if (reportType === 'DAILY_REGISTER') {
    groupedColumns = 'ses.attendance_date, c.name, ic.course_name, cs.section_name';
    selectColumns = `
      ses.attendance_date::text AS bucket,
      c.name AS campus_name,
      ic.course_name,
      cs.section_name`;
  } else if (reportType === 'MONTHLY_REGISTER') {
    groupedColumns = "DATE_TRUNC('month', ses.attendance_date), c.name, ic.course_name, cs.section_name";
    selectColumns = `
      TO_CHAR(DATE_TRUNC('month', ses.attendance_date), 'YYYY-MM') AS bucket,
      c.name AS campus_name,
      ic.course_name,
      cs.section_name`;
  } else if (reportType === 'STUDENT_SUMMARY') {
    groupedColumns = 'st.id, st.full_name, st.roll_number, st.admission_number, c.name, ic.course_name, cs.section_name';
    selectColumns = `
      st.id::text AS student_id,
      st.full_name AS student_name,
      COALESCE(st.roll_number, st.admission_number, '') AS student_roll,
      c.name AS campus_name,
      ic.course_name,
      cs.section_name`;
  } else {
    groupedColumns = 'cs.id, cs.section_name, c.name, ic.course_name';
    selectColumns = `
      cs.id::text AS section_id,
      cs.section_name,
      c.name AS campus_name,
      ic.course_name`;
  }

  const countOut = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM (
       SELECT ${groupedColumns}
       FROM attendance_sessions ses
       JOIN attendance_entries e ON e.session_id = ses.id AND e.is_active = TRUE
       JOIN students st ON st.id = e.student_id AND st.soft_deleted = FALSE
       JOIN campus_course_sections cs ON cs.id = ses.campus_course_section_id
       JOIN campus_course_offerings cco ON cco.id = cs.campus_course_offering_id
       JOIN campuses c ON c.id = cco.campus_id
       LEFT JOIN institution_courses ic ON ic.id = cco.course_id
       WHERE ${where.join(' AND ')}
       GROUP BY ${groupedColumns}
     ) t`,
    baseParams
  );
  const total = Number(((countOut.rows[0] as { total?: number } | undefined) || {}).total || 0);

  const rowsParams = [...baseParams, pageSize, offset];
  const rowsOut = await db.query(
    `SELECT
       ${selectColumns},
       COUNT(*) FILTER (WHERE e.status = 'PRESENT')::int AS present_count,
       COUNT(*) FILTER (WHERE e.status = 'ABSENT')::int AS absent_count,
       COUNT(*) FILTER (WHERE e.status = 'LEAVE')::int AS leave_count,
       COUNT(*) FILTER (WHERE e.status = 'LATE')::int AS late_count,
       COUNT(*) FILTER (WHERE e.status = 'HALF_DAY')::int AS half_day_count,
       COUNT(e.id)::int AS total_marked
     FROM attendance_sessions ses
     JOIN attendance_entries e ON e.session_id = ses.id AND e.is_active = TRUE
     JOIN students st ON st.id = e.student_id AND st.soft_deleted = FALSE
     JOIN campus_course_sections cs ON cs.id = ses.campus_course_section_id
     JOIN campus_course_offerings cco ON cco.id = cs.campus_course_offering_id
     JOIN campuses c ON c.id = cco.campus_id
     LEFT JOIN institution_courses ic ON ic.id = cco.course_id
     WHERE ${where.join(' AND ')}
     GROUP BY ${groupedColumns}
     ORDER BY 1 DESC
     LIMIT $${rowsParams.length - 1} OFFSET $${rowsParams.length}`,
    rowsParams
  );

  const rows = (rowsOut.rows as Array<Record<string, unknown>>).map((x) => {
    const totalMarked = Number(x.total_marked || 0);
    const effectivePresent = Number(x.present_count || 0) + Number(x.late_count || 0) + Number(x.half_day_count || 0);
    const attendancePercent = totalMarked > 0 ? Number(((effectivePresent / totalMarked) * 100).toFixed(2)) : 0;
    return {
      ...x,
      attendance_percent: attendancePercent
    };
  });

  return {
    ok: true,
    institutionId: scoped.institutionId,
    reportType,
    fromDate,
    toDate,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows
  };
}

export async function reviewStudentLeaveRequest(input: {
  token: string;
  institutionId?: string;
  leaveRequestId: string;
  decision: 'APPROVE' | 'REJECT' | 'CANCEL';
  note?: string;
}): Promise<{ ok: true; leaveRequestId: string; status: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_LEAVES'] });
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
  const reviewerAllowed = canManage(resolved.access) || resolved.access.isInstitutionAdminRole || teacherCanReview;
  const requesterAllowed = hasAnyPermission(resolved.access.permissions, ['attendance.view', 'attendance.manage']);

  if (input.decision === 'CANCEL') {
    if (currentStatus !== 'PENDING') return { ok: false, error: 'Only pending requests can be cancelled' };
    if (!reviewerAllowed) {
      if (!requesterAllowed) return { ok: false, error: 'Not allowed to cancel leave requests' };
      const linkedIds = await resolveStudentIdsForAccount({
        accountId: resolved.access.accountId,
        institutionId: scoped.institutionId
      });
      if (!linkedIds.includes(cleanText(row.student_id))) {
        return { ok: false, error: 'Not allowed to cancel leave requests for this student' };
      }
    }
  } else if (!reviewerAllowed) {
    return { ok: false, error: 'Not allowed to review leave requests' };
  }

  let targetStatus = 'PENDING';
  if (input.decision === 'APPROVE') targetStatus = 'APPROVED';
  if (input.decision === 'REJECT') targetStatus = 'REJECTED';
  if (input.decision === 'CANCEL') targetStatus = 'CANCELLED';

  if (input.decision === 'CANCEL') {
    await db.query(
      `UPDATE student_leave_requests
       SET
         status = 'CANCELLED',
         updated_by = $1::uuid,
         updated_at = NOW()
       WHERE id = $2::uuid
         AND institution_id = $3::uuid`,
      [resolved.access.accountId, leaveRequestId, scoped.institutionId]
    );
  } else {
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
  }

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
    actionCode: input.decision === 'CANCEL' ? 'STUDENT_LEAVE_REQUEST_CANCEL' : 'STUDENT_LEAVE_REQUEST_REVIEW',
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

export async function listAttendanceCorrectionRequests(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  sectionId?: string;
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_REVIEW'] });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to view attendance corrections' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const campusId = cleanText(input.campusId);
  const sectionId = cleanText(input.sectionId);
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
  if (sectionId) {
    params.push(sectionId);
    where.push(`r.campus_course_section_id = $${params.length}::uuid`);
  }
  if (status && ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'].includes(status)) {
    params.push(status);
    where.push(`r.status = $${params.length}`);
  }
  if (fromDate) {
    params.push(fromDate);
    where.push(`r.attendance_date >= $${params.length}::date`);
  }
  if (toDate) {
    params.push(toDate);
    where.push(`r.attendance_date <= $${params.length}::date`);
  }

  if (!resolved.access.isCompanyRole && !resolved.access.isInstitutionAdminRole && !canManage(resolved.access)) {
    const ownStaffId = await resolveOwnStaffId({
      accountId: resolved.access.accountId,
      institutionId: scoped.institutionId
    });
    if (ownStaffId) {
      params.push(ownStaffId);
      where.push(
        `(r.requested_by_account_id = $${params.length - 0}::uuid
          OR EXISTS (
            SELECT 1
            FROM class_section_staff_assignments a
            JOIN software_class_assignment_roles sr ON sr.id = a.software_role_id
            WHERE a.institution_id = r.institution_id
              AND a.campus_course_section_id = r.campus_course_section_id
              AND a.staff_id = $${params.length}::uuid
              AND a.is_active = TRUE
              AND sr.is_active = TRUE
          ))`
      );
    } else {
      params.push(resolved.access.accountId);
      where.push(`r.requested_by_account_id = $${params.length}::uuid`);
    }
  }

  const countOut = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM attendance_correction_requests r
     WHERE ${where.join(' AND ')}`,
    params
  );
  const total = Number(((countOut.rows[0] as { total?: number } | undefined) || {}).total || 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);

  params.push(pageSize);
  params.push((safePage - 1) * pageSize);

  const rowsOut = await db.query(
    `SELECT
       r.id::text AS correction_request_id,
       r.campus_id::text AS campus_id,
       c.name AS campus_name,
       r.campus_course_section_id::text AS section_id,
       cs.section_name,
       r.session_id::text AS session_id,
       r.student_id::text AS student_id,
       s.full_name AS student_name,
       COALESCE(s.admission_number, s.student_unique_id, '') AS student_ref,
       r.attendance_date::text AS attendance_date,
       r.period_no,
       r.old_status,
       r.requested_status,
       r.reason,
       r.status,
       requester.mobile AS requested_by_mobile,
       reviewer.mobile AS reviewed_by_mobile,
       r.review_notes,
       r.reviewed_at::text AS reviewed_at,
       r.created_at::text AS created_at
     FROM attendance_correction_requests r
     JOIN students s ON s.id = r.student_id
     LEFT JOIN campuses c ON c.id = r.campus_id
     LEFT JOIN campus_course_sections cs ON cs.id = r.campus_course_section_id
     LEFT JOIN auth_accounts requester ON requester.id = r.requested_by_account_id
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

export async function requestAttendanceCorrection(input: {
  token: string;
  institutionId?: string;
  sectionId: string;
  studentId: string;
  attendanceDate: string;
  periodNo?: number;
  requestedStatus: 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE' | 'HALF_DAY';
  reason: string;
}): Promise<{ ok: true; correctionRequestId: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_REVIEW'] });
  if (!resolved.ok) return resolved;
  if (!canView(resolved.access)) return { ok: false, error: 'Not allowed to request attendance correction' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const sectionScope = await resolveSectionScope({
    institutionId: scoped.institutionId,
    campusCourseSectionId: input.sectionId
  });
  if (!sectionScope.ok) return sectionScope;

  const attendanceDate = normalizeDate(input.attendanceDate);
  if (!attendanceDate) return { ok: false, error: 'Valid attendanceDate is required' };
  const requestedStatus = cleanText(input.requestedStatus).toUpperCase();
  if (!['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY'].includes(requestedStatus)) {
    return { ok: false, error: 'requestedStatus is invalid' };
  }
  const reason = cleanText(input.reason);
  if (!reason || reason.length < 5) return { ok: false, error: 'Reason is required (min 5 chars)' };
  const periodNo = normalizePeriodNo(input.periodNo);
  const studentId = cleanText(input.studentId);
  if (!studentId) return { ok: false, error: 'studentId is required' };

  const permission = await resolveManageMarkPermission({
    access: resolved.access,
    institutionId: scoped.institutionId,
    sectionId: sectionScope.row.sectionId
  });
  if (!permission.ok && !resolved.access.isInstitutionAdminRole && !resolved.access.isCompanyRole) {
    return { ok: false, error: 'Not allowed to request correction for this section' };
  }

  const studentOut = await db.query(
    `SELECT 1
     FROM student_academic_details sad
     JOIN students s ON s.id = sad.student_id
     WHERE sad.institution_id = $1::uuid
       AND sad.campus_course_section_id = $2::uuid
       AND sad.student_id = $3::uuid
       AND sad.is_active = TRUE
       AND s.soft_deleted = FALSE
     LIMIT 1`,
    [scoped.institutionId, sectionScope.row.sectionId, studentId]
  );
  if (!studentOut.rowCount) return { ok: false, error: 'Student is not mapped to selected section' };

  const entryOut = await db.query(
    `SELECT
       ses.id::text AS session_id,
       e.status AS old_status
     FROM attendance_sessions ses
     LEFT JOIN attendance_entries e
       ON e.session_id = ses.id
      AND e.student_id = $4::uuid
      AND e.is_active = TRUE
     WHERE ses.institution_id = $1::uuid
       AND ses.campus_course_section_id = $2::uuid
       AND ses.attendance_date = $3::date
       AND ses.period_no = $5
       AND ses.is_active = TRUE
     LIMIT 1`,
    [scoped.institutionId, sectionScope.row.sectionId, attendanceDate, studentId, periodNo]
  );

  const row = (entryOut.rows[0] as Record<string, unknown> | undefined) || null;
  const sessionId = row ? cleanText(row.session_id) : '';
  const oldStatus = row ? cleanText(row.old_status).toUpperCase() : 'NOT_MARKED';
  if (oldStatus === requestedStatus) return { ok: false, error: 'Requested status is same as current status' };

  const out = await db.query(
    `INSERT INTO attendance_correction_requests
      (
        institution_id,
        campus_id,
        campus_course_section_id,
        session_id,
        student_id,
        attendance_date,
        period_no,
        old_status,
        requested_status,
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
        $3::uuid,
        NULLIF($4, '')::uuid,
        $5::uuid,
        $6::date,
        $7,
        $8,
        $9,
        $10,
        'PENDING',
        $11::uuid,
        $12::uuid,
        TRUE,
        $11::uuid,
        $11::uuid,
        NOW(),
        NOW()
      )
     RETURNING id::text AS correction_request_id`,
    [
      scoped.institutionId,
      sectionScope.row.campusId,
      sectionScope.row.sectionId,
      sessionId || '',
      studentId,
      attendanceDate,
      periodNo,
      oldStatus || 'NOT_MARKED',
      requestedStatus,
      reason,
      resolved.access.accountId,
      resolved.access.profileId
    ]
  );

  const correctionRequestId = cleanText(((out.rows[0] as { correction_request_id?: string } | undefined) || {}).correction_request_id);
  if (!correctionRequestId) return { ok: false, error: 'Unable to create correction request' };

  await writeAudit({
    institutionId: scoped.institutionId,
    campusId: sectionScope.row.campusId,
    actorAccountId: resolved.access.accountId,
    actorProfileId: resolved.access.profileId,
    actionCode: 'ATTENDANCE_CORRECTION_REQUEST_CREATE',
    entityType: 'ATTENDANCE_CORRECTION_REQUEST',
    entityId: correctionRequestId,
    payload: {
      sectionId: sectionScope.row.sectionId,
      studentId,
      attendanceDate,
      periodNo,
      oldStatus,
      requestedStatus
    }
  });

  return { ok: true, correctionRequestId };
}

export async function reviewAttendanceCorrection(input: {
  token: string;
  institutionId?: string;
  correctionRequestId: string;
  decision: 'APPROVE' | 'REJECT' | 'CANCEL';
  note?: string;
}): Promise<{ ok: true; correctionRequestId: string; status: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_REVIEW'] });
  if (!resolved.ok) return resolved;

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;
  if (!(canManage(resolved.access) || resolved.access.isInstitutionAdminRole || resolved.access.isCompanyRole)) {
    return { ok: false, error: 'Not allowed to review attendance corrections' };
  }

  const correctionRequestId = cleanText(input.correctionRequestId);
  if (!correctionRequestId) return { ok: false, error: 'correctionRequestId is required' };

  const currentOut = await db.query(
    `SELECT
       r.id::text AS correction_request_id,
       r.campus_id::text AS campus_id,
       r.campus_course_section_id::text AS section_id,
       r.session_id::text AS session_id,
       r.student_id::text AS student_id,
       r.attendance_date::text AS attendance_date,
       r.period_no,
       r.old_status,
       r.requested_status,
       r.status,
       ses.id::text AS existing_session_id
     FROM attendance_correction_requests r
     LEFT JOIN attendance_sessions ses
       ON ses.institution_id = r.institution_id
      AND ses.campus_course_section_id = r.campus_course_section_id
      AND ses.attendance_date = r.attendance_date
      AND ses.period_no = r.period_no
      AND ses.is_active = TRUE
     WHERE r.id = $1::uuid
       AND r.institution_id = $2::uuid
       AND r.is_active = TRUE
     LIMIT 1`,
    [correctionRequestId, scoped.institutionId]
  );
  if (!currentOut.rowCount) return { ok: false, error: 'Correction request not found' };
  const row = currentOut.rows[0] as Record<string, unknown>;
  const currentStatus = cleanText(row.status).toUpperCase();
  if (currentStatus !== 'PENDING' && input.decision !== 'CANCEL') {
    return { ok: false, error: 'Only pending requests can be reviewed' };
  }

  let targetStatus = 'PENDING';
  if (input.decision === 'APPROVE') targetStatus = 'APPROVED';
  if (input.decision === 'REJECT') targetStatus = 'REJECTED';
  if (input.decision === 'CANCEL') targetStatus = 'CANCELLED';

  let sessionId = cleanText(row.existing_session_id) || cleanText(row.session_id);
  const sectionId = cleanText(row.section_id);
  const attendanceDate = cleanText(row.attendance_date);
  const periodNo = Number(row.period_no || 1);
  const studentId = cleanText(row.student_id);
  const requestedStatus = cleanText(row.requested_status).toUpperCase();

  if (targetStatus === 'APPROVED') {
    if (!sessionId) {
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
            NULLIF($2, '')::uuid,
            NULL,
            $3::uuid,
            $4::date,
            $5,
            NULL,
            $6::uuid,
            'SUBMITTED',
            'Auto-created from correction approval',
            TRUE,
            $6::uuid,
            $6::uuid,
            NOW(),
            NOW()
          )
         RETURNING id::text AS session_id`,
        [scoped.institutionId, cleanText(row.campus_id), sectionId, attendanceDate, periodNo, resolved.access.accountId]
      );
      sessionId = cleanText(((sessionOut.rows[0] as { session_id?: string } | undefined) || {}).session_id);
    }

    await db.query(
      `INSERT INTO attendance_entries
        (
          session_id,
          institution_id,
          student_id,
          status,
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
          NULLIF($5, ''),
          $6::uuid,
          NOW(),
          TRUE,
          $6::uuid,
          $6::uuid,
          NOW(),
          NOW()
        )
       ON CONFLICT (session_id, student_id)
       DO UPDATE SET
         status = EXCLUDED.status,
         remarks = EXCLUDED.remarks,
         marked_by_account_id = EXCLUDED.marked_by_account_id,
         marked_at = NOW(),
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW(),
         is_active = TRUE`,
      [
        sessionId,
        scoped.institutionId,
        studentId,
        requestedStatus,
        `Correction approved${cleanText(input.note) ? `: ${cleanText(input.note)}` : ''}`,
        resolved.access.accountId
      ]
    );
    if (sessionId) await recalcSessionSummary(sessionId);
  }

  await db.query(
    `UPDATE attendance_correction_requests
     SET
       status = $1,
       reviewed_by_account_id = $2::uuid,
       reviewed_at = NOW(),
       review_notes = NULLIF($3, ''),
       session_id = COALESCE(NULLIF($4, '')::uuid, session_id),
       updated_by = $2::uuid,
       updated_at = NOW()
     WHERE id = $5::uuid
       AND institution_id = $6::uuid`,
    [targetStatus, resolved.access.accountId, cleanText(input.note), sessionId || '', correctionRequestId, scoped.institutionId]
  );

  await writeAudit({
    institutionId: scoped.institutionId,
    campusId: cleanText(row.campus_id) || null,
    actorAccountId: resolved.access.accountId,
    actorProfileId: resolved.access.profileId,
    actionCode: 'ATTENDANCE_CORRECTION_REQUEST_REVIEW',
    entityType: 'ATTENDANCE_CORRECTION_REQUEST',
    entityId: correctionRequestId,
    payload: {
      decision: input.decision,
      status: targetStatus,
      sectionId,
      studentId,
      attendanceDate,
      periodNo,
      requestedStatus
    }
  });

  return { ok: true, correctionRequestId, status: targetStatus };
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_PARENT_VIEW'] });
  if (!resolved.ok) return resolved;

  if (!hasAnyPermission(resolved.access.permissions, ['attendance.view', 'attendance.manage'])) {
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
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_PARENT_VIEW', 'ATTENDANCE_LEAVES'] });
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
