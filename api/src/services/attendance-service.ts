import {compliance} from '../repositories/attendance-compliance.js';
import {wardDays,wardPeers} from '../repositories/ward-trends.js';
import {wardTrend} from './ward-trends.js';
import {SummaryCache} from './summary-cache.js';
import { linkedStudentIdsForProfile } from '../repositories/timetable.js';
import { load as loadSchedule } from '../repositories/timetable.js';
import { dailyWork } from './daily-work.js';
import { assignedSections, rosterRows, upcomingLeave } from '../repositories/offline-rosters.js';
import { delta } from './offline-data.js';
import { effective, applies, dayRule, plusDays, type Schedule } from './schedule-rules.js';
import { resolveFeatureFlag } from './tenant-access-service.js';
import { featureEnabled } from './feature-policy.js';
import { requestedScope } from './tenant-access-service.js';
import { db } from '../db.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {workflowTransaction,type Receipt} from '../repositories/offline-workflows.js';
import type {Client} from '../repositories/people-import.js';
import * as alerts from '../repositories/transport-alerts.js';
import {resolvePreference} from './notifications-service.js';
import {lockLeaveRegister,subjectNames,claimAttendanceAlerts,saveRegister} from '../repositories/attendance-register.js';
import { getAuthContext } from './auth-service.js';
import { hasAnyPermission, resolveTenantAccessFromToken, type TenantAccessProfile } from './tenant-access-service.js';
import fs from 'node:fs/promises';
import path from 'node:path';

const VIEW_ANY = ['attendance.view', 'attendance.manage'];
const MANAGE_ANY = ['attendance.manage'];
const TEACHER_ROLE_CODES = new Set(['PRIMARY_CLASS_TEACHER', 'SECONDARY_CLASS_TEACHER', 'CLASS_COORDINATOR', 'SUBJECT_TEACHER']);
type AttendancePolicyMode = 'ONCE_DAILY' | 'TWICE_DAILY' | 'EVERY_PERIOD' | 'EVENT_BASED' | 'MIXED';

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
  if (mode === 'TWICE_DAILY') return 'TWICE_DAILY';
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

import {saveFile} from './managed-files.js';
async function persistLeaveAttachment(input: {
  client:Client;campus:string;actor:string;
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

  const safeInstitution = cleanText(input.institutionId).replace(/[^a-zA-Z0-9-]/g, '').toLowerCase();
  const safeStudent = cleanText(input.studentId).replace(/[^a-zA-Z0-9-]/g, '').toLowerCase();
  const fileName = `${safeInstitution}-${safeStudent}-${Date.now()}.${parsed.extension}`;
  await saveFile(input.institutionId,input.actor,'/uploads/attendance-leave-docs/'+fileName,parsed.buffer,input.client,input.campus);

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
     LIMIT 2`,
    [cleanText(input.accountId), cleanText(input.institutionId)]
  );
  if (out.rowCount !== 1) return null;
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

function registerRules(row:Record<string,unknown>){
  return {hours:Number(row.teacher_edit_window_hours??0),adminOverride:!!row.admin_edit_after_lock,
    reason:!!row.require_reason_for_edit,lateAfter:String(row.late_after||'').slice(0,5),
    cutoff:String(row.cutoff_time||'').slice(0,5),autoAbsent:!!row.auto_absent_after_cutoff,
    absent:row.notify_parent_on_absent!==false,late:!!row.notify_parent_on_late};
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
  afternoonStart?: string;
      requiredPeriodsPerDay: number;
  allowLeaveMarking: boolean;
  allowedStatuses: string[];
  rules:ReturnType<typeof registerRules>;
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
         to_char(p.afternoon_start,'HH24:MI') AS afternoon_start, p.required_periods_per_day,
         p.allow_leave_marking,p.late_after,p.cutoff_time,p.auto_absent_after_cutoff,
         p.notify_parent_on_absent,p.notify_parent_on_late,p.teacher_edit_window_hours,p.admin_edit_after_lock,
         p.require_reason_for_edit,
         p.allowed_statuses
       FROM section_attendance_policy_mappings spm
       JOIN attendance_policies p ON p.id = spm.policy_id
       WHERE spm.institution_id = $1::uuid
         AND spm.campus_course_section_id = $2::uuid
         AND spm.is_active = TRUE
         AND spm.effective_from <= $3::date
         AND p.institution_id = $1::uuid
         AND (p.campus_id IS NULL OR p.campus_id=$4::uuid)
         AND (p.course_id IS NULL OR p.course_id=$5::uuid)
         AND p.is_active = TRUE
       ORDER BY spm.effective_from DESC, spm.updated_at DESC
       LIMIT 1`,
      [institutionId, sectionId, attendanceDate, campusId || null, courseId || null]
    );
    if (sectionOut.rowCount) {
      const row = sectionOut.rows[0] as Record<string, unknown>;
      return {
        source: 'SECTION',
        policyId: String(row.policy_id || '') || null,
        policyName: String(row.policy_name || 'Section Policy'),
        attendanceMode: toUiAttendanceMode(row.attendance_mode),
        afternoonStart: String(row.afternoon_start), requiredPeriodsPerDay: Math.max(1, Number(row.required_periods_per_day || 1)),
        rules:registerRules(row),allowLeaveMarking: Boolean(row.allow_leave_marking),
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
         to_char(p.afternoon_start,'HH24:MI') AS afternoon_start, p.required_periods_per_day,
         p.allow_leave_marking,p.late_after,p.cutoff_time,p.auto_absent_after_cutoff,
         p.notify_parent_on_absent,p.notify_parent_on_late,p.teacher_edit_window_hours,p.admin_edit_after_lock,
         p.require_reason_for_edit,
         p.allowed_statuses
       FROM institution_courses ic
       JOIN attendance_policies p ON p.id = ic.attendance_policy_id
       WHERE ic.id = $1::uuid
         AND ic.institution_id = $2::uuid
         AND p.institution_id = $2::uuid
         AND (p.campus_id IS NULL OR p.campus_id=$3::uuid)
         AND (p.course_id IS NULL OR p.course_id=ic.id)
         AND p.is_active = TRUE
       LIMIT 1`,
      [courseId, institutionId,campusId||null]
    );
    if (courseOut.rowCount) {
      const row = courseOut.rows[0] as Record<string, unknown>;
      return {
        source: 'COURSE',
        policyId: String(row.policy_id || '') || null,
        policyName: String(row.policy_name || 'Course Policy'),
        attendanceMode: toUiAttendanceMode(row.attendance_mode),
        afternoonStart: String(row.afternoon_start), requiredPeriodsPerDay: Math.max(1, Number(row.required_periods_per_day || 1)),
        rules:registerRules(row),allowLeaveMarking: Boolean(row.allow_leave_marking),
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
       to_char(p.afternoon_start,'HH24:MI') AS afternoon_start, p.required_periods_per_day,
       p.allow_leave_marking,p.late_after,p.cutoff_time,p.auto_absent_after_cutoff,
         p.notify_parent_on_absent,p.notify_parent_on_late,p.teacher_edit_window_hours,p.admin_edit_after_lock,
         p.require_reason_for_edit,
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
      afternoonStart: String(row.afternoon_start), requiredPeriodsPerDay: Math.max(1, Number(row.required_periods_per_day || 1)),
      rules:registerRules(row),allowLeaveMarking: Boolean(row.allow_leave_marking),
      allowedStatuses: Array.isArray(row.allowed_statuses)
        ? row.allowed_statuses.map((x) => cleanText(x).toUpperCase()).filter(Boolean)
        : ['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY']
    };
  }

  return {
    source: 'NONE',
    policyId: null,
    policyName: 'Fallback Policy',
    rules:registerRules({teacher_edit_window_hours:168,admin_edit_after_lock:true}),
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

async function recalcSessionSummary(sessionId: string,client:Client=db): Promise<void> {
  await client.query(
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


async function canReadRegister(actor:TenantAccessProfile,section:string){
  if(['PARENT','STUDENT','VENDOR'].includes(actor.roleCode))return false;
  if(actor.roleCode==='TEACHER'||TEACHER_ROLE_CODES.has(actor.roleCode)){
    const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
    return (await assignedSections(db,actor,today,section)).length>0;
  }
  return canManage(actor)||actor.isCompanyRole||actor.isInstitutionAdminRole;
}

async function resolveManageMarkPermission(input: {
  access: TenantAccessProfile;
  institutionId: string;
  sectionId: string;
}): Promise<{ ok: true; staffId: string | null } | { ok: false; error: string }> {
  if(['PARENT','STUDENT','VENDOR'].includes(input.access.roleCode))
    return {ok:false,error:'Not allowed to mark this section'};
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
  if (!ownStaffId) return { ok: false, error: 'Not allowed to mark attendance without a linked staff profile' };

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

  if (!out.rowCount && !(await canReadRegister(input.access,input.sectionId))) {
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
  currentLesson?: boolean;
  institutionId?: string;
  campusId?: string;
  courseId?: string;
  academicYearId?: string;
}): Promise<
  | {
      ok: true;
      canManage: boolean;
      canTakeAttendance: boolean;
      currentLesson?: { sectionId: string; day: string; period: number };
      singleAssignment?: string;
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
         AND id=ANY($2::uuid[])
         AND is_active = TRUE
       ORDER BY name ASC`,
      [scoped.institutionId,resolved.access.allowedCampusIds]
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
         AND cco.campus_id=ANY($5::uuid[])
       ORDER BY cs.section_name ASC`,
      [scoped.institutionId, campusId || null, courseId || null, academicYearId || null,resolved.access.allowedCampusIds]
    )
  ]);

  const current = input.currentLesson && canTakeAttendance(resolved.access)
    ? (await dailyWork(db, resolved.access, scoped.institutionId, campusId)).filter(p => p.phase === 'Now')
    : [];
  const lesson = current.length === 1 ? current[0] : undefined;
  const actor=resolved.access;
  const assigned=input.currentLesson && !current.length && actor.roleCode==='TEACHER' &&
    actor.tenantId===scoped.institutionId && canTakeAttendance(actor)
    ? (await assignedSections(db,actor,new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date())))
      .filter(s=>!campusId||s.campusId===campusId) : [];
  return {
    ok: true,
    canManage: canManage(resolved.access),
    canTakeAttendance: canTakeAttendance(resolved.access),
    currentLesson: lesson && { sectionId: lesson.sectionId, day: lesson.day, period: lesson.period },
    singleAssignment: assigned.length===1?assigned[0].id:undefined,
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
  params.push(resolved.access.allowedCampusIds);
  const where: string[] = ['p.institution_id = $1::uuid', '(p.campus_id IS NULL OR p.campus_id=ANY($2::uuid[]))', 'p.course_id IS NULL'];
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
       p.id::text AS policy_id,p.campus_id,
       p.policy_code,
       p.policy_name,
       p.attendance_mode,
       p.attendance_sources,
       p.allowed_statuses,
       p.teacher_edit_window_hours,
       p.admin_edit_after_lock,
       p.require_reason_for_edit,
       p.mobile_view_mode,
       to_char(p.afternoon_start,'HH24:MI') AS afternoon_start, p.required_periods_per_day,
       p.allow_leave_marking,
       p.cutoff_time::text AS cutoff_time,p.late_after,p.notify_parent_on_late,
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
    canManage: resolved.access.roleCode!=='CAMPUS_ADMIN' && canManage(resolved.access),
    page: safePage,
    pageSize,
    total,
    totalPages,
    rows: out.rows as Array<Record<string, unknown>>
  };
}

export function attendanceDay(plan:Schedule,section:string,date:string,mode:AttendancePolicyMode){
  const events=plan.events.filter(e=>applies(e,section)&&e.from<=date&&e.to>=date);
  const scheduled=mode==='EVERY_PERIOD'&&plan.slots.some(s=>s.kind==='Lesson'&&s.section===section);
  const lessons=scheduled?effective(plan,date).flatMap(s=>s.kind==='Lesson'&&s.section===section?
    [{period:s.period,teacher:s.teacher,subject:s.subject,start:s.start,end:s.end}]:[]):null;
  return {lessons,summary:{...dayRule(plan,date,section),
    events:events.map(e=>({kind:e.kind,title:e.title})),periods:lessons?.map(l=>l.period)??null}};
}

async function publishedDay(s:{institutionId:string;campusId:string;yearId:string},section:string,date:string,mode:AttendancePolicyMode){
  if(!s.yearId||!(await resolveFeatureFlag({...s,featureCode:'TIMETABLE'})).isEnabled)return null;
  const row=await loadSchedule(db,s,false,true);
  if(!row?.published)return null;
  if(date<row.start||date>row.end)return {lessons:null,summary:{working:false,pattern:null,cutoff:undefined,
    events:[{kind:'Closed',title:'Outside the selected academic year'}],periods:null}};
  return attendanceDay(row.published,section,date,mode);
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
      afternoonStart?: string;
      requiredPeriodsPerDay: number;
      allowLeaveMarking: boolean;
      allowedStatuses: string[];
      sectionId: string | null;
      rules:ReturnType<typeof registerRules>;
      slots?:{period:number;start:string;end:string;subject?:string}[];
      calendar:NonNullable<Awaited<ReturnType<typeof publishedDay>>>['summary']|null;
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
  let yearId='';
  if (sectionId) {
    const scope = await resolveSectionScope({
      institutionId: scoped.institutionId,
      campusCourseSectionId: sectionId
    });
    if (!scope.ok) return scope;
    sectionCourseId = scope.row.courseId;
    sectionCampusId = scope.row.campusId;
    yearId=scope.row.academicYearId;
    if(!resolved.access.allowedCampusIds.includes(sectionCampusId))return {ok:false,error:'Not authorized for this campus.'};
  } else {
    if(sectionCampusId&&!resolved.access.allowedCampusIds.includes(sectionCampusId))return {ok:false,error:'Not authorized for this campus.'};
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

  const day=await publishedDay({institutionId:scoped.institutionId,campusId:sectionCampusId,yearId},sectionId,attendanceDate,policy.attendanceMode);
  if(day?.summary.cutoff&&policy.attendanceMode==='TWICE_DAILY'){
    policy.attendanceMode='ONCE_DAILY';policy.requiredPeriodsPerDay=1;
  }
  const names=await subjectNames(db,scoped.institutionId,day?.lessons?.map(l=>l.subject)??[]);
  return {
    ok: true,
    rules:policy.rules,
    calendar:day?.summary??null,
    slots:day?.lessons?.map(({period,start,end,subject})=>({period,start,end,subject:names.get(subject)})),
    canManage: canManage(resolved.access),
    source: policy.source,
    policyId: policy.policyId,
    policyName: policy.policyName,
    attendanceMode: policy.attendanceMode,
    afternoonStart: policy.afternoonStart,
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
  policyCampusId?:string;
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
  afternoonStart?: string;
  cutoffTime?: string;
  autoAbsentAfterCutoff?: boolean;
  notifyTeacherReminder?: boolean;
  reminderMinutesBefore?: number;
  notifyParentOnAbsent?: boolean;
  notifyParentOnLate?: boolean;
  lateAfter?: string;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<{ ok: true; policyId: string } | { ok: false; error: string }> {
  const resolved = await resolveTenantAccessFromToken({ token: input.token, ...requestedScope(input), attendanceScope: ['ATTENDANCE_POLICY'] });
  if (!resolved.ok) return resolved;
  if (resolved.access.roleCode==='CAMPUS_ADMIN' || !canManage(resolved.access)) return { ok: false, error: 'Not allowed to manage attendance policies' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  if(input.policyCampusId&&!resolved.access.allowedCampusIds.includes(input.policyCampusId))
    return {ok:false,error:'Not authorized for this campus.'};
  const code = cleanText(input.policyCode).toUpperCase();
  const mode = cleanText(input.attendanceMode).toUpperCase();
  const attendanceMode = mode === 'DAILY' || mode === 'ONCE_DAILY'
    ? 'DAILY'
    : mode === 'PERIODIC' || mode === 'EVERY_PERIOD'
      ? 'PERIODIC'
      : mode === 'TWICE_DAILY' ? 'TWICE_DAILY' : mode === 'MIXED'
        ? 'MIXED'
        : 'EVENT_BASED';
  const requiredPeriods = attendanceMode === 'TWICE_DAILY' ? 2 : Math.max(1, Math.min(20, Math.trunc(Number(input.requiredPeriodsPerDay || 1))));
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
  if(input.lateAfter&&allowedStatuses.length&&!allowedStatuses.includes('LATE'))
    return {ok:false,error:'Allow Late before setting an arrival time.'};
  if(input.autoAbsentAfterCutoff&&(!cutoffTime||allowedStatuses.length&&!allowedStatuses.includes('ABSENT')))
    return {ok:false,error:'Set a cutoff and allow Absent before enabling automatic absence.'};
  const mobileViewRaw = cleanText(input.mobileViewMode).toUpperCase();
  const mobileViewMode = ['TABLE', 'GALLERY', 'FOCUS_CAROUSEL'].includes(mobileViewRaw) ? mobileViewRaw : 'GALLERY';

  const out = await db.query(
    `INSERT INTO attendance_policies
      (
        id,
        institution_id,campus_id,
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
        late_after,notify_parent_on_late,afternoon_start, cutoff_time,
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
        $2::uuid,$26::uuid,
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
        $24::time,$25,$23::time, NULLIF($14, '')::time,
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
       late_after=excluded.late_after,notify_parent_on_late=excluded.notify_parent_on_late,
       afternoon_start = EXCLUDED.afternoon_start,
       cutoff_time = EXCLUDED.cutoff_time,
       auto_absent_after_cutoff = EXCLUDED.auto_absent_after_cutoff,
       notify_teacher_reminder = EXCLUDED.notify_teacher_reminder,
       reminder_minutes_before = EXCLUDED.reminder_minutes_before,
       notify_parent_on_absent = EXCLUDED.notify_parent_on_absent,
       sort_order = EXCLUDED.sort_order,
       is_active = EXCLUDED.is_active,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()
     WHERE attendance_policies.institution_id=EXCLUDED.institution_id AND attendance_policies.course_id IS NULL
       AND (excluded.campus_id IS NULL OR attendance_policies.campus_id=excluded.campus_id)
       AND (attendance_policies.campus_id IS NULL OR attendance_policies.campus_id=ANY($22::uuid[]))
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
      cleanText(resolved.access.accountId),
      resolved.access.allowedCampusIds,
      input.afternoonStart || '12:00',input.lateAfter||null,!!input.notifyParentOnLate,input.policyCampusId||null
    ]
  );

  const policyId = String(((out.rows[0] as { policy_id?: string } | undefined) || {}).policy_id || '');
  if (!policyId) return { ok: false, error: 'Not authorized for attendance policy' };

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
},client:Client): Promise<Set<string>> {
  const out = await client.query(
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

export async function offlineRoster(token:string,input?:{institutionId:string;profileId:string;campusId:string|null;
  directory?:true;
  versions:{id:string;revision:string}[]}) {
  const resolved=await resolveTenantAccessFromToken({token,attendanceScope:['ATTENDANCE_TAKE']});
  if(!resolved.ok)return resolved;
  const a=resolved.access;
  if(a.roleCode!=='TEACHER'||!canManage(a))return {ok:false,error:'Not allowed to download class lists.'};
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  const campus=a.campusId || (a.allowedCampusIds.length===1?a.allowedCampusIds[0]:null);
  if(input && (a.isCompanyRole || input.institutionId!==a.tenantId || input.profileId!==a.profileId ||
      input.campusId!==(a.campusId||null)))return {ok:false,error:'Profile changed.'};
  if(input && !campus)return {ok:true,profileId:a.profileId,institutionId:a.tenantId,day,
    needsCampus:a.allowedCampusIds.length>1,...delta([],input.versions)};
  if(campus && !a.campusId){
    const check=await resolveTenantAccessFromToken({token,targetCampusId:campus,attendanceScope:['ATTENDANCE_TAKE']});
    if(!check.ok || check.access.profileId!==a.profileId || check.access.tenantId!==a.tenantId ||
      check.access.roleCode!=='TEACHER'||!canManage(check.access))return {ok:false,error:'Class lists unavailable.'};
  }
  const sections=(await assignedSections(db,a,day)).filter(x=>!campus || x.campusId===campus);
  const {students,taken}=await rosterRows(db,a,sections.map(s=>s.id),day);
  return buildOfflineRoster(a,day,campus,sections,students,taken,input);
}

export async function buildOfflineRoster(a:Parameters<typeof assignedSections>[1],day:string,campus:string|null,
  sections:Awaited<ReturnType<typeof assignedSections>>,students:Awaited<ReturnType<typeof rosterRows>>['students'],
  taken:Awaited<ReturnType<typeof rosterRows>>['taken'],input?:Parameters<typeof offlineRoster>[1]){
  const staff=input?.directory?await resolveOwnStaffId({accountId:a.accountId,institutionId:a.tenantId}):null;
  const absences=staff?await upcomingLeave(db,a,staff,sections.map(s=>s.id),day):[];
  const upcoming:Record<string,unknown[]>={};
  const lessons=await dailyWork(db,a,a.tenantId,campus);
  // Read each published calendar once, not once per assigned section.
  const plans=new Map<string,Schedule|null>();
  const titles=new Map<string,Map<string,string>>();
  const classes=[];
  for(const section of sections){
    const members=students.filter(x=>x.section===section.id);
    if(!members.length)continue;
    const policy=await resolveEffectiveAttendancePolicyCore({institutionId:a.tenantId,campusId:section.campusId,
      courseId:section.courseId,sectionId:section.id,attendanceDate:day});
    const scope={institutionId:a.tenantId,campusId:section.campusId,yearId:section.yearId};
    const key=scope.campusId+':'+scope.yearId;
    if(!plans.has(key)){
      const enabled=(await resolveFeatureFlag({...scope,featureCode:'TIMETABLE'})).isEnabled;
      plans.set(key,enabled?(await loadSchedule(db,scope,false,true))?.published??null:null);
    }
    const plan=plans.get(key);
    if(plan&&!titles.has(key))titles.set(key,await subjectNames(db,a.tenantId,[...new Set(plan.slots.flatMap(x=>x.kind==='Lesson'?[x.subject]:[]))]));
    const names=titles.get(key);
    const modeFor=(date:string)=>plan&&dayRule(plan,date,section.id).cutoff&&policy.attendanceMode==='TWICE_DAILY'?'ONCE_DAILY':policy.attendanceMode;
    const settings={rules:policy.rules,allowedStatuses:policy.allowedStatuses,allowLeaveMarking:policy.allowLeaveMarking,requiredPeriodsPerDay:policy.requiredPeriodsPerDay};
    const calendar=plan?attendanceDay(plan,section.id,day,policy.attendanceMode):null;
    if(staff){
      const scheduled=policy.attendanceMode==='EVERY_PERIOD'&&plan?.slots.some(s=>s.kind==='Lesson'&&s.section===section.id);
      const membersById=new Set(members.map(s=>s.id));
      for(let offset=1;offset<=7;offset++){
        const date=plusDays(day,offset);
        if(date>section.assignedUntil)break;
        const absent=absences.filter(l=>l.start<=date&&date<=l.finish);
        if(absent.some(l=>!l.section))continue;
        const periods=plan?effective(plan,date).flatMap(s=>s.kind==='Lesson'&&s.section===section.id&&s.teacher===staff?
          [{period:s.period,start:s.start,end:s.end,subject:names?.get(s.subject)}]:[]):[];
        (upcoming[date]??=[]).push({...settings,id:section.id,periods,closed:!!plan&&(!dayRule(plan,date,section.id).working||!!scheduled&&!periods.length),
          attendanceMode:modeFor(date),afternoonStart:policy.afternoonStart,daily:modeFor(date)==='ONCE_DAILY',requiredPeriodsPerDay:modeFor(date)==='ONCE_DAILY'?1:policy.requiredPeriodsPerDay,
          leave:absent.filter(l=>l.section===section.id&&l.student&&membersById.has(l.student)).map(l=>l.student)});
      }
    }
    const periods=lessons.filter(l=>l.sectionId===section.id&&l.day===day)
      .filter(l=>!calendar?.lessons||calendar.lessons.some(slot=>slot.period===l.period))
      .map(({period,start,end})=>({period,start,end,subject:names?.get(calendar?.lessons?.find(l=>l.period===period)?.subject??'')}));
    classes.push({...settings,id:section.id,campusId:section.campusId,label:section.label,yearId:section.yearId,yearEnd:section.yearEnd,periods,
      closed:calendar?.summary.working===false || (!!calendar?.lessons&&!periods.length),
      attendanceMode:modeFor(day),afternoonStart:policy.afternoonStart,
      daily:modeFor(day)==='ONCE_DAILY',requiredPeriodsPerDay:modeFor(day)==='ONCE_DAILY'?1:policy.requiredPeriodsPerDay,taken:taken.filter(x=>x.section===section.id).map(x=>x.period),
      students:members.map(({id,name,roll,leave,photo,photoVersion})=>({id,name,roll,leave,
        ...(input?.directory&&photo&&photoVersion?{photo,photoVersion}:{})}))});
  }
  await writeAudit({institutionId:a.tenantId,actorAccountId:a.accountId,actorProfileId:a.profileId,
    actionCode:'ATTENDANCE_OFFLINE_DOWNLOAD',entityType:'AUTH_PROFILE',entityId:a.profileId,
    payload:{classes:classes.length,students:students.length}});
  if(input?.directory){
    const directory=classes.map(({id,campusId,label,yearId,yearEnd,students})=>({
      id,campusId,label,yearId,yearEnd,students:students.map(({leave,...student})=>student)
    }));
    const daily=classes.map(({students,...settings})=>({...settings,
      leave:students.filter(s=>s.leave).map(s=>s.id)}));
    return {ok:true,profileId:a.profileId,institutionId:a.tenantId,day,daily,upcoming,...delta(directory,input.versions)};
  }
  return {ok:true,profileId:a.profileId,institutionId:a.tenantId,day,
    ...(input?delta(classes,input.versions):{classes})};
}

export async function upsertAttendanceSession(input: {
  offlineClass?:boolean;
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
  if(input.offlineClass){
    const a=resolved.access;
    const midnight=Date.parse(date+'T00:00:00+05:30');
    if(!Number.isFinite(midnight)||midnight>Date.now()||Date.now()>=midnight+32*3600000)
      return {ok:false,error:'Conflict: offline attendance window closed. Review the register.'};
    if(!canManage(a)||a.roleCode!=='TEACHER'||!input.profileId||!input.campusId||input.expectedVersion!=='0'||
       !input.requestId||input.institutionId!==a.tenantId ||
       !(await assignedSections(db,a,date,sectionScope.row.sectionId)).length)
      return {ok:false,error:'Not authorized for this offline class.'};
  }
  let periodNo = normalizePeriodNo(input.periodNo);

  const effectivePolicy = await resolveEffectiveAttendancePolicyCore({
    institutionId: scoped.institutionId,
    campusId: sectionScope.row.campusId,
    courseId: sectionScope.row.courseId,
    sectionId: sectionScope.row.sectionId,
    attendanceDate: date
  });
  if (effectivePolicy.attendanceMode === 'ONCE_DAILY') periodNo = 1;
  if (effectivePolicy.attendanceMode === 'TWICE_DAILY' && ![1,2].includes(periodNo))
    return {ok:false,error:'Choose morning or afternoon attendance.'};

  const manageCheck = await resolveManageMarkPermission({
    access: resolved.access,
    institutionId: scoped.institutionId,
    sectionId: sectionScope.row.sectionId
  });
  if (!manageCheck.ok) return manageCheck;
  const scheduleScope={institutionId:scoped.institutionId,campusId:sectionScope.row.campusId,yearId:sectionScope.row.academicYearId};
  const day=await publishedDay(scheduleScope,sectionScope.row.sectionId,date,effectivePolicy.attendanceMode);
  if(day&&!day.summary.working)return {ok:false,error:'Attendance is closed for this non-working day.'};
  if(day?.summary.cutoff&&effectivePolicy.attendanceMode==='TWICE_DAILY'&&periodNo===2)
    return {ok:false,error:'No afternoon register on a half-day.'};
  if(day?.lessons){
    const lesson=day.lessons.find(l=>l.period===periodNo);
    if(!lesson)return {ok:false,error:'No published lesson for this period.'};
    if(resolved.access.roleCode==='TEACHER'&&lesson.teacher!==manageCheck.staffId)
      return {ok:false,error:'This period is assigned to another teacher.'};
  }else if(resolved.access.roleCode==='TEACHER'&&!(await assignedSections(db,resolved.access,date,sectionScope.row.sectionId)).length){
    return {ok:false,error:'Not allowed to mark this class'};
  }

  const studentsOut = await db.query(
    `SELECT DISTINCT s.id::text AS student_id
     FROM student_academic_details sad
     JOIN students s ON s.id = sad.student_id AND s.institution_id=sad.institution_id AND s.campus_id=sad.campus_id
     WHERE sad.institution_id = $1::uuid
       AND sad.campus_course_section_id = $2::uuid
       AND sad.campus_id = $3::uuid
       AND sad.is_active = TRUE
       AND sad.is_current = TRUE
       AND s.is_active = TRUE
       AND s.soft_deleted = FALSE`,
    [scoped.institutionId, sectionScope.row.sectionId, sectionScope.row.campusId]
  );
  const sectionStudentIds = (studentsOut.rows as Array<{ student_id?: string }>).map((x) => cleanText(x.student_id)).filter(Boolean);
  if (!sectionStudentIds.length) return { ok: false, error: 'No active students mapped to section' };

  return transaction(async client=>{
    await lockLeaveRegister(client,scoped.institutionId,sectionScope.row.sectionId);
    const approvedLeaveSet = await resolveApprovedLeaveDaysByStudent({
      institutionId: scoped.institutionId,
      sectionId: sectionScope.row.sectionId,
      attendanceDate: date
    },client);

    const rules=effectivePolicy.rules;
    const inputMap = new Map<string, { status: 'PRESENT' | 'ABSENT' | 'LEAVE' | 'LATE' | 'HALF_DAY'; remarks: string; inTime: string; outTime: string }>();
    for (const row of input.entries || []) {
      const studentId = cleanText(row.studentId);
      if (!studentId||inputMap.has(studentId))return {ok:false,error:'Each student must appear once.'};
      const rawStatus = cleanText(row.status).toUpperCase();
      const status = ['PRESENT', 'ABSENT', 'LEAVE', 'LATE', 'HALF_DAY'].includes(rawStatus)
        ? (rawStatus as 'PRESENT' | 'ABSENT' | 'LEAVE' | 'LATE' | 'HALF_DAY')
        : 'ABSENT';
      const arrival=cleanText(row.inTime);
      const mark=status==='PRESENT'&&rules.lateAfter&&arrival.slice(0,5)>rules.lateAfter?'LATE':status;
      if(!approvedLeaveSet.has(studentId)&&(!effectivePolicy.allowedStatuses.includes(mark)||mark==='LEAVE'&&!effectivePolicy.allowLeaveMarking))
        return {ok:false,error:'This mark is not allowed by the class attendance policy.'};
      inputMap.set(studentId, {
        status:mark,
        remarks: cleanText(row.remarks),
        inTime: cleanText(row.inTime),
        outTime: cleanText(row.outTime)
      });
    }

    const roster = new Set(sectionStudentIds);
    if ([...inputMap.keys()].some(id => !roster.has(id))) {
      return {ok:false,error:'Not authorized for this roster'};
    }
    if (inputMap.size!==sectionStudentIds.length ||
        input.entries.length!==sectionStudentIds.length || sectionStudentIds.some(id=>!inputMap.has(id)) ||
        (input.periodNo!==undefined&&periodNo!==input.periodNo)) return {ok:false,error:'Conflict: roster or attendance policy changed. Reload the class.'};
    const entries=sectionStudentIds.map(studentId=>{
      const entry=inputMap.get(studentId);
      return {studentId,status:approvedLeaveSet.has(studentId)?'LEAVE':entry?.status??'ABSENT',
        inTime:entry?.inTime??'',outTime:entry?.outTime??'',remarks:entry?.remarks??''};
    });
    const saved=await saveRegister(client,{...scheduleScope,sectionId:sectionScope.row.sectionId,date,period:periodNo,
      accountId:resolved.access.accountId,staffId:manageCheck.staffId,notes:cleanText(input.notes),
      rules:{...rules,teacher:resolved.access.roleCode==='TEACHER'||TEACHER_ROLE_CODES.has(resolved.access.roleCode)},
      subjectId:day?.lessons?.find(l=>l.period===periodNo)?.subject,
      requestId:input.requestId,expectedVersion:input.expectedVersion,entries});
    if (!saved) return {ok:false as const,error:'Conflict: attendance changed or editing is closed. Reload or request a correction.'};
    if(!saved.replay){
      for(const status of ['ABSENT','LATE']){
        if(status==='ABSENT'?!rules.absent:!rules.late)continue;
        const ids=entries.filter(e=>e.status===status).map(e=>e.studentId);
        if(!ids.length)continue;
        const code='STUDENT_ABSENT_ALERT';
        const config=await alerts.policy(client,scheduleScope,code);
        if(!config)continue;
        const fresh=await claimAttendanceAlerts(client,scheduleScope,date,status,ids);
        if(!fresh.length)continue;
        const recipients=(await alerts.audience(client,scheduleScope,fresh,'attendance')).filter(x=>
          resolvePreference(config.catalog,{roleCode:'PARENT',institutionId:scoped.institutionId},
            config.defaults,config.policies,config.flags,new Map(x.preference===null?[]:[[code,x.preference]])).enabled);
        if(recipients.length)await alerts.enqueue(client,scheduleScope,recipients.map(x=>x.id),'Attendance update',
          status==='ABSENT'?'Your child was marked absent today. Open Attendance for details.':
            'Your child was marked late today. Open Attendance for details.',
          {role:'PARENT',code,sender:'Attendance',deepLink:'attendance_parent.html',priority:'HIGH'});
      }
    }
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

  if(!await canReadRegister(resolved.access,sectionId))return {ok:false,error:'Not allowed to read this register'};
  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const fromDate = normalizeOptionalDate(input.fromDate);
  const toDate = normalizeOptionalDate(input.toDate);

  const where: string[] = ['s.institution_id = $1::uuid', 's.campus_course_section_id = $2::uuid', 's.is_active = TRUE'];
  const params: unknown[] = [scoped.institutionId, sectionId,resolved.access.allowedCampusIds];
  where.push('s.campus_id=ANY($3::uuid[])');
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
       s.period_no,sub.subject_name,s.created_at,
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
     LEFT JOIN staff st ON st.id = s.taken_by_staff_id AND st.institution_id=s.institution_id
     LEFT JOIN institution_subjects sub ON sub.id=s.subject_id AND sub.institution_id=s.institution_id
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

  const session=await db.query(`SELECT campus_course_section_id FROM attendance_sessions
    WHERE id=$1 AND institution_id=$2 AND campus_id=ANY($3::uuid[]) AND is_active`,
    [sessionId,scoped.institutionId,resolved.access.allowedCampusIds]);
  const section=session.rows[0]?.campus_course_section_id;
  if(!section||!await canReadRegister(resolved.access,section))return {ok:false,error:'Not allowed to read this register'};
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
       AND ses.campus_id=ANY($3::uuid[]) AND ses.campus_course_section_id=$4 AND ses.is_active
       AND e.institution_id=ses.institution_id AND s.institution_id=ses.institution_id AND s.campus_id=ses.campus_id
       AND e.is_active = TRUE
     ORDER BY s.full_name ASC`,
    [sessionId,scoped.institutionId,resolved.access.allowedCampusIds,section]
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

const complianceCache=new SummaryCache<Awaited<ReturnType<typeof compliance>>>(15000,128,8*1024*1024);
export async function getAttendanceCompliance(input: {
  refresh?: boolean;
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
  if (!canView(resolved.access)||['PARENT','STUDENT','VENDOR'].includes(resolved.access.roleCode))
    return { ok: false, error: 'Not allowed to view attendance compliance' };

  const scoped = resolveInstitutionScope(resolved.access, input.institutionId);
  if (!scoped.ok) return scoped;

  const campusId = cleanText(input.campusId);
  const monthInfo = monthsBounds(cleanText(input.month));

  const campusIds=campusId?[campusId]:[...resolved.access.allowedCampusIds].sort();
  if(campusId&&!resolved.access.allowedCampusIds.includes(campusId))return {ok:false,error:'Not authorized for this campus.'};
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  if(monthInfo.toDate>today){
    monthInfo.toDate=today;
    monthInfo.dayCount=Math.max(0,1+(Date.parse(today)-Date.parse(monthInfo.fromDate))/86400000);
  }
  const key=JSON.stringify([scoped.institutionId,campusIds,monthInfo.month,today]);
  const data=await complianceCache.read(key,()=>compliance(scoped.institutionId,campusIds,monthInfo),input.refresh);
  return {ok:true,month:monthInfo.month,...data};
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
}, receipt?:Receipt): Promise<{ ok: true; leaveRequestId: string } | { ok: false; error: string }> {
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
      AND sad.institution_id=s.institution_id AND sad.campus_id=s.campus_id
      AND sad.is_current = TRUE
      AND sad.is_active = TRUE
     WHERE s.id = $1::uuid
       AND s.institution_id = $2::uuid
       AND s.is_active
       AND s.soft_deleted = FALSE
     LIMIT 1`,
    [studentId, scoped.institutionId]
  );
  if (!studentOut.rowCount) return { ok: false, error: 'Student not found for institution' };

  const row = studentOut.rows[0] as Record<string, unknown>;

  const actor=resolved.access;
  if (['PARENT','STUDENT'].includes(actor.roleCode)) {
    const linkedIds = await linkedStudentIdsForProfile(scoped.institutionId, resolved.access);
    if (!linkedIds.includes(studentId)) return { ok: false, error: 'Not allowed to request leave for this student' };
  } else if (!actor.allowedCampusIds.includes(cleanText(row.campus_id)) ||
      (actor.roleCode==='TEACHER'&&!row.section_id) || !await canReadRegister(actor,cleanText(row.section_id))) {
    return {ok:false,error:'Not allowed to request leave for this student'};
  }

  const start = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);
  const totalDays = Math.max(1, Math.floor((end.getTime() - start.getTime()) / 86400000) + 1);

  const campus=cleanText(row.campus_id);
  if(receipt && receipt.campusId!==campus)return {ok:false,error:'Student campus changed'};
  const scopedActor=await resolveTenantAccessFromToken({token:input.token,targetInstitutionId:scoped.institutionId,
    targetCampusId:campus,attendanceScope:['ATTENDANCE_LEAVES'],
    linkedStudentCampus:async a=>a.profileId===actor.profileId && !actor.allowedCampusIds.length});
  if(!scopedActor.ok || scopedActor.access.profileId!==actor.profileId ||
    !hasAnyPermission(scopedActor.access.permissions,['attendance.view','attendance.manage']))
    return {ok:false,error:'Leave requests unavailable for this campus'};
  try {
    return await workflowTransaction(receipt,{...actor,allowedCampusIds:[campus]},async client=>{
      // Serialize the overlap check for online requests and queue retries alike.
      const locked=await client.query(`SELECT id FROM students WHERE institution_id=$1 AND campus_id=$2
        AND id=$3 AND is_active AND NOT soft_deleted FOR UPDATE`,[scoped.institutionId,campus,studentId]);
      if(!locked.rowCount)throw new SetupConflict('Student unavailable');
      const duplicateOut = await client.query(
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
        if(receipt)throw new SetupConflict('Leave dates overlap');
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
        client,campus,actor:resolved.access.accountId,
        institutionId: scoped.institutionId,
        studentId,
        attachmentDataUrl: input.attachmentDataUrl,
        attachmentUrl: input.attachmentUrl,
        attachmentFileName: input.attachmentFileName
      });

      const out = await client.query(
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
      if (!leaveRequestId) throw new SetupConflict('Unable to create leave request');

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
      },client);

      return { ok: true as const, leaveRequestId };
    });
  } catch(error){
    if(error instanceof SetupConflict)return {ok:false,error:error.message};
    throw error;
  }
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
    && roleCodes.some((code) => code === 'TEACHER' || TEACHER_ROLE_CODES.has(code));
  const requesterScoped = ['PARENT','STUDENT','VENDOR'].includes(resolved.access.roleCode) ||
    (!teacherReviewerAccess && !resolved.access.isCompanyRole && !resolved.access.isInstitutionAdminRole && !canManage(resolved.access));

  const campusId = cleanText(input.campusId);
  const studentId = cleanText(input.studentId);
  const status = cleanText(input.status).toUpperCase();
  const fromDate = normalizeOptionalDate(input.fromDate);
  const toDate = normalizeOptionalDate(input.toDate);
  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);

  const where: string[] = ['r.institution_id = $1::uuid', 'r.is_active = TRUE'];
  const params: unknown[] = [scoped.institutionId];
  if(!requesterScoped){
    params.push(resolved.access.allowedCampusIds);
    where.push('r.campus_id=ANY($2::uuid[])');
  }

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
    const linkedStudentIds = await linkedStudentIdsForProfile(scoped.institutionId, resolved.access);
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
  if(['PARENT','STUDENT','VENDOR'].includes(resolved.access.roleCode))
    return {ok:false,error:'Not authorized to view attendance reports'};
  const sections=resolved.access.roleCode==='TEACHER'?
    (await assignedSections(db,resolved.access,new Date(Date.now()+19800000).toISOString().slice(0,10))).map(r=>r.id):null;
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
    const baseParams: unknown[] = [scoped.institutionId,fromDate,toDate,resolved.access.allowedCampusIds,sections];
    where.push('r.campus_id=ANY($4::uuid[])','($5::uuid[] IS NULL OR r.campus_course_section_id=ANY($5))');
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
         r.id::text AS request_no,
         r.status,
         r.from_date::text AS from_date,
         r.to_date::text AS to_date,
         r.reason,
         s.full_name AS student_name,
         COALESCE(s.admission_number, '') AS student_roll,
         cs.section_name,
         c.name AS campus_name,
         req.mobile AS requested_by_mobile
       FROM student_leave_requests r
       LEFT JOIN students s ON s.id=r.student_id AND s.institution_id=r.institution_id AND s.campus_id=r.campus_id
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
  const baseParams: unknown[] = [scoped.institutionId,fromDate,toDate,resolved.access.allowedCampusIds,sections];
  where.push('ses.campus_id=ANY($4::uuid[])','($5::uuid[] IS NULL OR ses.campus_course_section_id=ANY($5))',
    'ses.campus_id=cco.campus_id AND cco.institution_id=ses.institution_id AND e.institution_id=ses.institution_id AND st.institution_id=ses.institution_id');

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
    groupedColumns = 'st.id, st.full_name, st.admission_number, c.name, ic.course_name, cs.section_name';
    selectColumns = `
      st.id::text AS student_id,
      st.full_name AS student_name,
      COALESCE(st.admission_number, '') AS student_roll,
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
  const reviewerAllowed = canView(resolved.access) && resolved.access.allowedCampusIds.includes(cleanText(row.campus_id)) &&
    !['PARENT','STUDENT','VENDOR'].includes(resolved.access.roleCode) &&
    (resolved.access.roleCode==='TEACHER'?teacherCanReview:canManage(resolved.access)||resolved.access.isInstitutionAdminRole);
  const requesterAllowed = hasAnyPermission(resolved.access.permissions, ['attendance.view', 'attendance.manage']);

  if (input.decision === 'CANCEL') {
    if (currentStatus !== 'PENDING') return { ok: false, error: 'Only pending requests can be cancelled' };
    if (!reviewerAllowed) {
      if (!requesterAllowed) return { ok: false, error: 'Not allowed to cancel leave requests' };
      const linkedIds = await linkedStudentIdsForProfile(scoped.institutionId, resolved.access);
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

  return transaction(async client=>{
    await lockLeaveRegister(client,scoped.institutionId,cleanText(row.section_id));
    if (input.decision === 'CANCEL') {
      const cancelled=await client.query(
        `UPDATE student_leave_requests
         SET
           status = 'CANCELLED',
           updated_by = $1::uuid,
           updated_at = NOW()
         WHERE id = $2::uuid
           AND institution_id = $3::uuid AND is_active AND status='PENDING'`,
        [resolved.access.accountId, leaveRequestId, scoped.institutionId]
      );
      if(!cancelled.rowCount)return {ok:false as const,error:'Leave request already reviewed'};
    } else {
      const reviewed=await client.query(
        `UPDATE student_leave_requests
         SET
           status = $1,
           reviewed_by_account_id = $2::uuid,
           reviewed_at = NOW(),
           review_notes = NULLIF($3, ''),
           updated_by = $2::uuid,
           updated_at = NOW()
         WHERE id = $4::uuid
           AND institution_id = $5::uuid AND is_active AND status='PENDING'`,
        [targetStatus, resolved.access.accountId, cleanText(input.note), leaveRequestId, scoped.institutionId]
      );
      if(!reviewed.rowCount)return {ok:false as const,error:'Leave request already reviewed'};
    }

    if (targetStatus === 'APPROVED') {
      const sessionsOut = await client.query(
        `SELECT id::text AS session_id
         FROM attendance_sessions
         WHERE institution_id = $1::uuid
           AND campus_course_section_id = NULLIF($2, '')::uuid
           AND attendance_date BETWEEN $3::date AND $4::date
           AND campus_id=$5 AND is_active AND status<>'LOCKED' ORDER BY id FOR UPDATE`,
        [scoped.institutionId, cleanText(row.section_id), cleanText(row.from_date), cleanText(row.to_date),row.campus_id]
      );

      for (const sessionRow of sessionsOut.rows as Array<{ session_id?: string }>) {
        const sessionId = cleanText(sessionRow.session_id);
        if (!sessionId) continue;

        await client.query(
          `UPDATE attendance_entries
           SET
             status = 'LEAVE',
             updated_by = $1::uuid,
             updated_at = NOW()
           WHERE session_id = $2::uuid
             AND student_id = $3::uuid AND institution_id=$4
             AND is_active = TRUE`,
          [resolved.access.accountId, sessionId, cleanText(row.student_id), scoped.institutionId]
        );

        await recalcSessionSummary(sessionId,client);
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
    },client);

    return {
      ok: true as const,
      leaveRequestId,
      status: targetStatus
    };
  });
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

  params.push(resolved.access.allowedCampusIds);
  where.push('r.campus_id=ANY($2::uuid[])');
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

  if(['PARENT','STUDENT','VENDOR'].includes(resolved.access.roleCode))where.push('FALSE');
  else if (resolved.access.roleCode==='TEACHER'||(!resolved.access.isCompanyRole && !resolved.access.isInstitutionAdminRole && !canManage(resolved.access))) {
    const ownStaffId = await resolveOwnStaffId({
      accountId: resolved.access.accountId,
      institutionId: scoped.institutionId
    });
    if (ownStaffId) {
      params.push(resolved.access.accountId,ownStaffId);
      where.push(
        `(r.requested_by_account_id = $${params.length - 1}::uuid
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
  if(!resolved.access.allowedCampusIds.includes(sectionScope.row.campusId)||
    !await canReadRegister(resolved.access,sectionScope.row.sectionId))return {ok:false,error:'Not allowed to correct this register'};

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
     JOIN students s ON s.id = sad.student_id AND s.institution_id=sad.institution_id AND s.campus_id=sad.campus_id
     WHERE sad.institution_id = $1::uuid
       AND sad.campus_course_section_id = $2::uuid
       AND sad.student_id = $3::uuid
       AND sad.is_active AND sad.is_current AND s.is_active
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
  if (!canView(resolved.access)||!(canManage(resolved.access) || resolved.access.isInstitutionAdminRole || resolved.access.isCompanyRole)) {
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
  if(!resolved.access.allowedCampusIds.includes(cleanText(row.campus_id))||
    !await canReadRegister(resolved.access,cleanText(row.section_id)))return {ok:false,error:'Not allowed to review this register'};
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
  series?:string[];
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
      trend?:{previous:ReturnType<typeof wardTrend>['daily'];months:Array<{month:string;totals:ReturnType<typeof wardTrend>['totals']}>};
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

  const linkedStudentIds = await linkedStudentIdsForProfile(scoped.institutionId, resolved.access);

  const requestedStudentId = cleanText(input.studentId);
  let studentId = requestedStudentId;
  if (!studentId) studentId = linkedStudentIds[0] || '';
  if (!studentId) return { ok: false, error: 'No linked ward found for this account' };

  const linked=linkedStudentIds.includes(studentId);
  if(!linked&&(['PARENT','STUDENT','VENDOR'].includes(resolved.access.roleCode)||
    (!resolved.access.isCompanyRole&&!resolved.access.isInstitutionAdminRole&&!canManage(resolved.access))))
    return {ok:false,error:'Not allowed to view this ward'};

  const studentOut = await db.query(
    `SELECT
       s.id::text AS student_id,
       s.full_name,
       sad.campus_course_section_id::text AS section_id,
       cs.section_name
     FROM students s
     LEFT JOIN student_academic_details sad
       ON sad.student_id = s.id
      AND sad.institution_id = s.institution_id
      AND sad.is_current = TRUE
      AND sad.is_active = TRUE
     LEFT JOIN campus_course_sections cs ON cs.id = sad.campus_course_section_id AND cs.campus_id=sad.campus_id
     WHERE s.id = $1::uuid
       AND s.institution_id = $2::uuid
       AND ($3 OR s.campus_id=ANY($4::uuid[]))
       AND s.soft_deleted = FALSE
     LIMIT 1`,
    [studentId,scoped.institutionId,linked,resolved.access.allowedCampusIds]
  );
  if (!studentOut.rowCount) return { ok: false, error: 'Student not found' };

  const studentRow = studentOut.rows[0] as Record<string, unknown>;
  const sectionId = cleanText(studentRow.section_id);
  if(!linked&&resolved.access.roleCode==='TEACHER'&&(!sectionId||!await canReadRegister(resolved.access,sectionId)))
    return {ok:false,error:'Not allowed to view this ward'};
  const monthInfo = monthsBounds(cleanText(input.month));

  const previous=new Date(monthInfo.fromDate+'T00:00:00Z');
  previous.setUTCMonth(previous.getUTCMonth()-1);
  const prior=previous.toISOString().slice(0,7);
  const days=await wardDays(scoped.institutionId,studentId,[monthInfo.month,...(input.series?[prior,...input.series]:[])]);
  const {daily,totals}=wardTrend(days,monthInfo.month);
  const {attendancePercent}=totals;
  const trend=input.series?{previous:wardTrend(days,prior).daily,
    months:input.series.map(month=>({month,totals:wardTrend(days,month).totals}))}:undefined;

  let peer = {
    sectionStrength: 0,
    medianPercent: 0,
    myPercentile: 0,
    myPercent: attendancePercent
  };

  if (sectionId) {
    const peerRow=await wardPeers(scoped.institutionId,sectionId,monthInfo.fromDate,monthInfo.toDate,studentId);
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
    daily,totals,trend,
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

  const linkedStudentIds = await linkedStudentIdsForProfile(scoped.institutionId, resolved.access);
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
