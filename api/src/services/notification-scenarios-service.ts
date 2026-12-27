import { db } from '../db.js';
import { getAuthContext } from './auth-service.js';
import { hasAnyPermission, resolveTenantAccessFromToken } from './tenant-access-service.js';
import { queueSystemNotifications } from './notification-center-service.js';

type ScenarioCode =
  | 'LEAVE_PENDING_REMINDER'
  | 'STAFF_DOC_EXPIRY'
  | 'ATTENDANCE_TEACHER_REMINDER'
  | 'ATTENDANCE_PARENT_ABSENT_ALERT'
  | 'ATTENDANCE_NON_COMPLIANCE_ESCALATION';

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function normalizeScenarioCode(value: unknown): ScenarioCode | null {
  const v = cleanText(value).toUpperCase();
  if (v === 'LEAVE_PENDING_REMINDER') return 'LEAVE_PENDING_REMINDER';
  if (v === 'STAFF_DOC_EXPIRY') return 'STAFF_DOC_EXPIRY';
  if (v === 'ATTENDANCE_TEACHER_REMINDER') return 'ATTENDANCE_TEACHER_REMINDER';
  if (v === 'ATTENDANCE_PARENT_ABSENT_ALERT') return 'ATTENDANCE_PARENT_ABSENT_ALERT';
  if (v === 'ATTENDANCE_NON_COMPLIANCE_ESCALATION') return 'ATTENDANCE_NON_COMPLIANCE_ESCALATION';
  return null;
}

async function resolveRunAccess(input: {
  token: string;
  institutionId?: string;
}): Promise<
  | {
      ok: true;
      institutionId: string;
      canManage: boolean;
    }
  | { ok: false; error: string }
> {
  const token = cleanText(input.token);
  if (!token) return { ok: false, error: 'Token is required' };

  const [access, ctx] = await Promise.all([
    resolveTenantAccessFromToken({ token, targetInstitutionId: input.institutionId }),
    getAuthContext({ token })
  ]);

  if (!access.ok) return access;
  if (!ctx.ok || !ctx.activeProfile) return { ok: false, error: ctx.ok ? 'No active profile found' : ctx.error };
  const canManage = hasAnyPermission(access.access.permissions || [], [
    'notifications.manage',
    'communication.reminder.manage'
  ]);
  if (!canManage || (!access.access.isCompanyRole&&!['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(access.access.roleCode)))
    return { ok: false, error: 'Not allowed to run institution-wide communication scenarios' };

  const institutionId = access.access.isCompanyRole
    ? cleanText(input.institutionId) || cleanText(ctx.activeProfile.tenantId)
    : cleanText(ctx.activeProfile.tenantId);
  if (!institutionId) return { ok: false, error: 'Institution context is required' };
  return { ok: true, institutionId, canManage };
}

async function runLeavePendingReminderScenario(input: { institutionId: string; dryRun: boolean }): Promise<number> {
  const pending = await db.query(
    `SELECT
       lr.id::text AS leave_request_id,
       lr.staff_id::text AS staff_id,
       COALESCE(s.full_name, 'Staff Member') AS staff_name,
       lr.leave_type,
       lr.from_date::text AS from_date,
       lr.to_date::text AS to_date,
       lr.total_days,
       COALESCE(s.primary_campus_id::text, '') AS campus_id
     FROM staff_leave_requests lr
     JOIN staff s
       ON s.id = lr.staff_id
      AND s.institution_id=lr.institution_id
      AND s.soft_deleted = FALSE
     WHERE lr.institution_id = $1::uuid
       AND lr.status = 'PENDING'
       AND lr.created_at <= NOW() - INTERVAL '6 hours'
       AND NOT EXISTS (
         SELECT 1
         FROM notifications n
         WHERE n.institution_id = lr.institution_id
           AND n.notification_code = 'LEAVE_PENDING_REMINDER'
           AND n.payload_json->>'leaveRequestId' = lr.id::text
           AND n.created_at >= NOW() - INTERVAL '24 hours'
       )
     ORDER BY lr.created_at ASC
     LIMIT 200`,
    [input.institutionId]
  );

  let created = 0;
  for (const row of pending.rows as Array<Record<string, unknown>>) {
    const payload = {
      scenarioCode: 'LEAVE_PENDING_REMINDER',
      leaveRequestId: String(row.leave_request_id || ''),
      staffId: String(row.staff_id || ''),
      leaveType: String(row.leave_type || ''),
      fromDate: String(row.from_date || ''),
      toDate: String(row.to_date || ''),
      totalDays: Number(row.total_days || 0)
    };
    if (input.dryRun) {
      created += 1;
      continue;
    }
    const queued = await queueSystemNotifications({
      institutionId: input.institutionId,
      campusId: cleanText(row.campus_id) || null,
      roleCodes: ['PRINCIPAL', 'CAMPUS_ADMIN', 'SUPER_ADMIN', 'CHAIRMAN_FOUNDER', 'HR_ADMIN'],
      notificationCode: 'LEAVE_PENDING_REMINDER',
      title: 'Leave Approval Pending',
      body: `${String(row.staff_name || 'Staff')} has a pending ${String(row.leave_type || '')} leave request.`,
      payloadJson: payload,
      deepLink: '/hr_leave_requests',
      channels: ['PUSH', 'IN_APP', 'EMAIL'],
      priority: 'HIGH',
      processNow: true
    });
    if (queued.ok) created += queued.created;
  }
  return created;
}

async function runStaffDocumentExpiryScenario(input: { institutionId: string; dryRun: boolean }): Promise<number> {
  const expiring = await db.query(
    `SELECT
       sd.id::text AS document_id,
       sd.document_type,
       sd.expiry_date::text AS expiry_date,
       s.id::text AS staff_id,
       COALESCE(s.full_name, 'Staff Member') AS staff_name,
       COALESCE(s.primary_campus_id::text, '') AS campus_id
     FROM staff_documents sd
     JOIN staff s
       ON s.id = sd.staff_id
      AND s.soft_deleted = FALSE
     WHERE s.institution_id = $1::uuid
       AND sd.expiry_date IS NOT NULL
       AND sd.expiry_date BETWEEN CURRENT_DATE AND (CURRENT_DATE + INTERVAL '15 days')
       AND COALESCE(sd.status, 'PENDING') <> 'REJECTED'
       AND NOT EXISTS (
         SELECT 1
         FROM notifications n
         WHERE n.institution_id = s.institution_id
           AND n.notification_code = 'STAFF_DOCUMENT_EXPIRY'
           AND n.payload_json->>'documentId' = sd.id::text
           AND n.created_at::date = CURRENT_DATE
       )
     ORDER BY sd.expiry_date ASC
     LIMIT 300`,
    [input.institutionId]
  );

  let created = 0;
  for (const row of expiring.rows as Array<Record<string, unknown>>) {
    const payload = {
      scenarioCode: 'STAFF_DOC_EXPIRY',
      documentId: String(row.document_id || ''),
      staffId: String(row.staff_id || ''),
      documentType: String(row.document_type || ''),
      expiryDate: String(row.expiry_date || '')
    };
    if (input.dryRun) {
      created += 1;
      continue;
    }
    const queued = await queueSystemNotifications({
      institutionId: input.institutionId,
      campusId: cleanText(row.campus_id) || null,
      roleCodes: ['HR_ADMIN', 'PRINCIPAL', 'CAMPUS_ADMIN', 'SUPER_ADMIN'],
      notificationCode: 'STAFF_DOCUMENT_EXPIRY',
      title: 'Staff Document Expiry',
      body: `${String(row.staff_name || 'Staff')} - ${String(row.document_type || 'Document')} expires on ${String(row.expiry_date || '')}.`,
      payloadJson: payload,
      deepLink: '/staff_settings',
      channels: ['PUSH', 'IN_APP', 'EMAIL'],
      priority: 'NORMAL',
      processNow: true
    });
    if (queued.ok) created += queued.created;
  }
  return created;
}

async function runAttendanceTeacherReminderScenario(input: { institutionId: string; dryRun: boolean }): Promise<number> {
  const candidates = await db.query(
    `WITH section_policy AS (
       SELECT
         cs.id AS section_id,
         cco.campus_id,
         cs.section_name,
         ic.course_name,
         COALESCE(
           (
             SELECT p.cutoff_time
             FROM section_attendance_policy_mappings spm
             JOIN attendance_policies p ON p.id = spm.policy_id
             WHERE spm.institution_id = cco.institution_id
               AND spm.campus_course_section_id = cs.id
               AND spm.is_active = TRUE
               AND p.is_active = TRUE
               AND p.institution_id = cco.institution_id
             ORDER BY spm.effective_from DESC NULLS LAST, spm.updated_at DESC
             LIMIT 1
           ),
           (
             SELECT p.cutoff_time
             FROM institution_courses ic2
             JOIN attendance_policies p ON p.id = ic2.attendance_policy_id
             WHERE ic2.id = cco.course_id
               AND ic2.institution_id = cco.institution_id
               AND p.is_active = TRUE
               AND p.institution_id = cco.institution_id
             LIMIT 1
           ),
           (
             SELECT p.cutoff_time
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
           TIME '10:30:00'
         ) AS cutoff_time,
         COALESCE(
           (
             SELECT p.notify_teacher_reminder
             FROM section_attendance_policy_mappings spm
             JOIN attendance_policies p ON p.id = spm.policy_id
             WHERE spm.institution_id = cco.institution_id
               AND spm.campus_course_section_id = cs.id
               AND spm.is_active = TRUE
               AND p.is_active = TRUE
               AND p.institution_id = cco.institution_id
             ORDER BY spm.effective_from DESC NULLS LAST, spm.updated_at DESC
             LIMIT 1
           ),
           (
             SELECT p.notify_teacher_reminder
             FROM institution_courses ic2
             JOIN attendance_policies p ON p.id = ic2.attendance_policy_id
             WHERE ic2.id = cco.course_id
               AND ic2.institution_id = cco.institution_id
               AND p.is_active = TRUE
               AND p.institution_id = cco.institution_id
             LIMIT 1
           ),
           (
             SELECT p.notify_teacher_reminder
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
           FALSE
         ) AS notify_teacher_reminder
       FROM campus_course_sections cs
       JOIN campus_course_offerings cco ON cco.id = cs.campus_course_offering_id
       JOIN institution_courses ic ON ic.id = cco.course_id
       WHERE cco.institution_id = $1::uuid
         AND cs.is_active = TRUE
         AND cco.is_active = TRUE
         AND cco.is_enabled = TRUE
     ),
     pending_sections AS (
       SELECT sp.*
       FROM section_policy sp
       WHERE sp.notify_teacher_reminder = TRUE
         AND CURRENT_TIME < sp.cutoff_time
         AND NOT EXISTS (
           SELECT 1
           FROM attendance_sessions ses
           WHERE ses.institution_id = $1::uuid
             AND ses.campus_course_section_id = sp.section_id
             AND ses.attendance_date = CURRENT_DATE
             AND ses.is_active = TRUE
         )
     )
     SELECT DISTINCT
       p.section_id::text AS section_id,
       p.campus_id::text AS campus_id,
       p.course_name,
       p.section_name,
       st.id::text AS staff_id,
       COALESCE(st.full_name, 'Teacher') AS staff_name,
       ap.id::text AS profile_id
     FROM pending_sections p
     JOIN class_section_staff_assignments a
       ON a.institution_id = $1::uuid
      AND a.campus_course_section_id = p.section_id
      AND a.is_active = TRUE
     JOIN software_class_assignment_roles sr
       ON sr.id = a.software_role_id
      AND sr.is_active = TRUE
     JOIN staff st
       ON st.id = a.staff_id
      AND st.soft_deleted = FALSE
      AND st.is_active = TRUE
     LEFT JOIN staff_contacts sc
       ON sc.staff_id = st.id
     LEFT JOIN auth_accounts aa
       ON (aa.mobile = sc.mobile_primary OR sc.mobile_lookup = contact_index(aa.mobile))
     LEFT JOIN auth_profiles ap
       ON ap.account_id = aa.id
      AND ap.institution_id = $1::uuid
      AND ap.is_active = TRUE
     WHERE sr.role_type IN ('GENERAL', 'SUBJECT')
       AND ap.id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
         FROM notifications n
         WHERE n.institution_id = $1::uuid
           AND n.profile_id = ap.id
           AND n.notification_code = 'ATTENDANCE_REMINDER'
           AND n.created_at::date = CURRENT_DATE
           AND n.payload_json->>'sectionId' = p.section_id::text
       )
     ORDER BY p.course_name, p.section_name, st.full_name`,
    [input.institutionId]
  );

  let created = 0;
  for (const row of candidates.rows as Array<Record<string, unknown>>) {
    const payload = {
      scenarioCode: 'ATTENDANCE_TEACHER_REMINDER',
      sectionId: String(row.section_id || ''),
      campusId: String(row.campus_id || ''),
      courseName: String(row.course_name || ''),
      sectionName: String(row.section_name || '')
    };
    if (input.dryRun) {
      created += 1;
      continue;
    }
    const queued = await queueSystemNotifications({
      institutionId: input.institutionId,
      campusId: cleanText(row.campus_id) || null,
      profileIds: [String(row.profile_id || '')],
      notificationCode: 'ATTENDANCE_REMINDER',
      title: 'Attendance Reminder',
      body: `Please mark attendance for ${String(row.course_name || 'course')} - ${String(row.section_name || 'section')} before cutoff time.`,
      payloadJson: payload,
      deepLink: '/attendance_take',
      channels: ['PUSH', 'IN_APP'],
      priority: 'NORMAL',
      processNow: true
    });
    if (queued.ok) created += queued.created;
  }
  return created;
}

async function runAttendanceParentAbsentAlertScenario(input: { institutionId: string; dryRun: boolean }): Promise<number> {
  const absentees = await db.query(
    `SELECT DISTINCT
       e.student_id::text AS student_id,
       ap.id::text AS profile_id,
       s.full_name AS student_name,
       COALESCE(ic.course_name, '') AS course_name,
       COALESCE(cs.section_name, '') AS section_name,
       ses.campus_id::text AS campus_id
     FROM attendance_entries e
     JOIN attendance_sessions ses
       ON ses.id = e.session_id
      AND ses.is_active = TRUE
     JOIN students s
       ON s.id = e.student_id
      AND s.soft_deleted = FALSE
      AND s.is_active = TRUE
     LEFT JOIN campus_course_sections cs
       ON cs.id = ses.campus_course_section_id
     LEFT JOIN campus_course_offerings cco
       ON cco.id = cs.campus_course_offering_id
     LEFT JOIN institution_courses ic
       ON ic.id = cco.course_id
     JOIN student_parents sp
       ON sp.student_id = s.id
      AND COALESCE(sp.mobile_number, '') <> ''
     JOIN auth_accounts aa
       ON (aa.mobile = sp.mobile_number OR sp.mobile_lookup = contact_index(aa.mobile))
     JOIN auth_profiles ap
       ON ap.account_id = aa.id
      AND ap.institution_id = ses.institution_id
      AND ap.profile_type = 'PARENT'
      AND (ap.campus_id IS NULL OR ap.campus_id=s.campus_id)
      AND s.institution_id=ses.institution_id AND aa.is_active AND NOT aa.is_locked
      AND EXISTS (SELECT FROM auth_profile_roles pr JOIN roles r ON r.id=pr.role_id
        WHERE pr.profile_id=ap.id AND pr.is_active AND r.is_active AND r.role_code='PARENT')
      AND ap.is_active = TRUE
     WHERE ses.institution_id = $1::uuid
       AND ses.attendance_date = CURRENT_DATE
       AND e.is_active = TRUE
       AND e.status = 'ABSENT' AND NOT ses.alerts_managed
       AND NOT EXISTS (SELECT FROM attendance_parent_alerts a WHERE a.institution_id=ses.institution_id
         AND a.campus_id=ses.campus_id AND a.attendance_date=ses.attendance_date AND a.student_id=e.student_id AND a.status=e.status)
       AND NOT EXISTS (
         SELECT 1
         FROM notifications n
         WHERE n.institution_id = ses.institution_id
           AND n.profile_id = ap.id
           AND n.notification_code = 'STUDENT_ABSENT_ALERT'
           AND n.created_at::date = CURRENT_DATE
           AND n.payload_json->>'studentId' = e.student_id::text
       )`,
    [input.institutionId]
  );

  let created = 0;
  for (const row of absentees.rows as Array<Record<string, unknown>>) {
    const payload = {
      scenarioCode: 'ATTENDANCE_PARENT_ABSENT_ALERT',
      studentId: String(row.student_id || ''),
      studentName: String(row.student_name || ''),
      attendanceDate: new Date().toISOString().slice(0, 10)
    };
    if (input.dryRun) {
      created += 1;
      continue;
    }
    const queued = await queueSystemNotifications({
      institutionId: input.institutionId,
      campusId: cleanText(row.campus_id) || null,
      profileIds: [String(row.profile_id || '')],
      notificationCode: 'STUDENT_ABSENT_ALERT',
      title: 'Student Marked Absent',
      body: `${String(row.student_name || 'Student')} is marked absent today${cleanText(row.course_name) ? ` (${String(row.course_name)} ${String(row.section_name || '')})` : ''}.`,
      payloadJson: payload,
      deepLink: '/attendance_parent',
      channels: ['PUSH', 'IN_APP', 'SMS'],
      priority: 'HIGH',
      processNow: true
    });
    if (queued.ok) created += queued.created;
  }
  return created;
}

async function runAttendanceNonComplianceEscalationScenario(input: { institutionId: string; dryRun: boolean }): Promise<number> {
  const overdueByCampus = await db.query(
    `WITH section_policy AS (
       SELECT
         cs.id AS section_id,
         cco.campus_id,
         cs.section_name,
         ic.course_name,
         COALESCE(
           (
             SELECT p.cutoff_time
             FROM section_attendance_policy_mappings spm
             JOIN attendance_policies p ON p.id = spm.policy_id
             WHERE spm.institution_id = cco.institution_id
               AND spm.campus_course_section_id = cs.id
               AND spm.is_active = TRUE
               AND p.is_active = TRUE
               AND p.institution_id = cco.institution_id
             ORDER BY spm.effective_from DESC NULLS LAST, spm.updated_at DESC
             LIMIT 1
           ),
           (
             SELECT p.cutoff_time
             FROM institution_courses ic2
             JOIN attendance_policies p ON p.id = ic2.attendance_policy_id
             WHERE ic2.id = cco.course_id
               AND ic2.institution_id = cco.institution_id
               AND p.is_active = TRUE
               AND p.institution_id = cco.institution_id
             LIMIT 1
           ),
           TIME '10:30:00'
         ) AS cutoff_time
       FROM campus_course_sections cs
       JOIN campus_course_offerings cco ON cco.id = cs.campus_course_offering_id
       JOIN institution_courses ic ON ic.id = cco.course_id
       WHERE cco.institution_id = $1::uuid
         AND cs.is_active = TRUE
         AND cco.is_active = TRUE
         AND cco.is_enabled = TRUE
     ),
     overdue AS (
       SELECT
         sp.section_id,
         sp.campus_id,
         (sp.course_name || ' ' || sp.section_name) AS section_label
       FROM section_policy sp
       WHERE CURRENT_TIME >= sp.cutoff_time
         AND NOT EXISTS (
           SELECT 1
           FROM attendance_sessions ses
           WHERE ses.institution_id = $1::uuid
             AND ses.campus_course_section_id = sp.section_id
             AND ses.attendance_date = CURRENT_DATE
             AND ses.is_active = TRUE
         )
     )
     SELECT
       o.campus_id::text AS campus_id,
       c.campus_name,
       COUNT(*)::int AS missing_sections,
       STRING_AGG(o.section_label, ', ' ORDER BY o.section_label) AS section_labels
     FROM overdue o
     JOIN campuses c ON c.id = o.campus_id
     WHERE NOT EXISTS (
       SELECT 1
       FROM notifications n
       WHERE n.institution_id = $1::uuid
         AND n.notification_code = 'ATTENDANCE_OVERDUE'
         AND n.created_at::date = CURRENT_DATE
         AND n.payload_json->>'campusId' = o.campus_id::text
     )
     GROUP BY o.campus_id, c.campus_name`,
    [input.institutionId]
  );

  let created = 0;
  for (const row of overdueByCampus.rows as Array<Record<string, unknown>>) {
    const payload = {
      scenarioCode: 'ATTENDANCE_NON_COMPLIANCE_ESCALATION',
      campusId: String(row.campus_id || ''),
      missingSections: Number(row.missing_sections || 0),
      date: new Date().toISOString().slice(0, 10),
      sections: String(row.section_labels || '')
    };
    if (input.dryRun) {
      created += Number(row.missing_sections || 0);
      continue;
    }
    const queued = await queueSystemNotifications({
      institutionId: input.institutionId,
      campusId: cleanText(row.campus_id) || null,
      roleCodes: ['PRINCIPAL', 'CAMPUS_ADMIN', 'SUPER_ADMIN', 'CHAIRMAN_FOUNDER'],
      notificationCode: 'ATTENDANCE_OVERDUE',
      title: 'Attendance Non-Compliance Alert',
      body: `${Number(row.missing_sections || 0)} section(s) in ${String(row.campus_name || 'campus')} still have pending attendance after cutoff.`,
      payloadJson: payload,
      deepLink: '/attendance_compliance',
      channels: ['PUSH', 'IN_APP', 'EMAIL'],
      priority: 'HIGH',
      processNow: true
    });
    if (queued.ok) created += queued.created;
  }
  return created;
}

async function runForInstitution(input: {
  institutionId: string;
  scenarioCodes: ScenarioCode[];
  dryRun: boolean;
}): Promise<{ institutionId: string; counts: Record<ScenarioCode, number> }> {
  const counts: Record<ScenarioCode, number> = {
    LEAVE_PENDING_REMINDER: 0,
    STAFF_DOC_EXPIRY: 0,
    ATTENDANCE_TEACHER_REMINDER: 0,
    ATTENDANCE_PARENT_ABSENT_ALERT: 0,
    ATTENDANCE_NON_COMPLIANCE_ESCALATION: 0
  };
  for (const code of input.scenarioCodes) {
    if (code === 'LEAVE_PENDING_REMINDER') {
      counts.LEAVE_PENDING_REMINDER = await runLeavePendingReminderScenario({
        institutionId: input.institutionId,
        dryRun: input.dryRun
      });
    } else if (code === 'STAFF_DOC_EXPIRY') {
      counts.STAFF_DOC_EXPIRY = await runStaffDocumentExpiryScenario({
        institutionId: input.institutionId,
        dryRun: input.dryRun
      });
    } else if (code === 'ATTENDANCE_TEACHER_REMINDER') {
      counts.ATTENDANCE_TEACHER_REMINDER = await runAttendanceTeacherReminderScenario({
        institutionId: input.institutionId,
        dryRun: input.dryRun
      });
    } else if (code === 'ATTENDANCE_PARENT_ABSENT_ALERT') {
      counts.ATTENDANCE_PARENT_ABSENT_ALERT = await runAttendanceParentAbsentAlertScenario({
        institutionId: input.institutionId,
        dryRun: input.dryRun
      });
    } else if (code === 'ATTENDANCE_NON_COMPLIANCE_ESCALATION') {
      counts.ATTENDANCE_NON_COMPLIANCE_ESCALATION = await runAttendanceNonComplianceEscalationScenario({
        institutionId: input.institutionId,
        dryRun: input.dryRun
      });
    }
  }
  return { institutionId: input.institutionId, counts };
}

export async function runCommunicationScenarios(input: {
  token: string;
  institutionId?: string;
  scenarioCodes?: string[];
  dryRun?: boolean;
}): Promise<
  | { ok: true; institutionId: string; dryRun: boolean; counts: Record<ScenarioCode, number> }
  | { ok: false; error: string }
> {
  const access = await resolveRunAccess({ token: input.token, institutionId: input.institutionId });
  if (!access.ok) return access;

  const requested = Array.isArray(input.scenarioCodes) ? input.scenarioCodes.map(normalizeScenarioCode).filter(Boolean) as ScenarioCode[] : [];
  const scenarioCodes = requested.length
    ? requested
    : ([
        'LEAVE_PENDING_REMINDER',
        'STAFF_DOC_EXPIRY',
        'ATTENDANCE_TEACHER_REMINDER',
        'ATTENDANCE_PARENT_ABSENT_ALERT',
        'ATTENDANCE_NON_COMPLIANCE_ESCALATION'
      ] as ScenarioCode[]);
  const run = await runForInstitution({
    institutionId: access.institutionId,
    scenarioCodes,
    dryRun: Boolean(input.dryRun)
  });
  return { ok: true, institutionId: run.institutionId, dryRun: Boolean(input.dryRun), counts: run.counts };
}

export async function runCommunicationScenariosSystem(input: {
  institutionIds?: string[];
  scenarioCodes?: string[];
  dryRun?: boolean;
} = {}): Promise<{
  ok: true;
  dryRun: boolean;
  results: Array<{ institutionId: string; counts: Record<ScenarioCode, number> }>;
}> {
  const scenarioCodesRaw = Array.isArray(input.scenarioCodes) ? input.scenarioCodes.map(normalizeScenarioCode).filter(Boolean) as ScenarioCode[] : [];
  const scenarioCodes = scenarioCodesRaw.length
    ? scenarioCodesRaw
    : ([
        'LEAVE_PENDING_REMINDER',
        'STAFF_DOC_EXPIRY',
        'ATTENDANCE_TEACHER_REMINDER',
        'ATTENDANCE_PARENT_ABSENT_ALERT',
        'ATTENDANCE_NON_COMPLIANCE_ESCALATION'
      ] as ScenarioCode[]);
  const institutionIds = Array.isArray(input.institutionIds) && input.institutionIds.length
    ? input.institutionIds.map(cleanText).filter(Boolean)
    : (
      await db.query(`SELECT id::text FROM institutions WHERE is_active = TRUE ORDER BY created_at ASC LIMIT 1000`)
    ).rows.map((row: any) => String(row.id));

  const results: Array<{ institutionId: string; counts: Record<ScenarioCode, number> }> = [];
  for (const institutionId of institutionIds) {
    const run = await runForInstitution({
      institutionId,
      scenarioCodes,
      dryRun: Boolean(input.dryRun)
    });
    results.push(run);
  }
  return { ok: true, dryRun: Boolean(input.dryRun), results };
}
