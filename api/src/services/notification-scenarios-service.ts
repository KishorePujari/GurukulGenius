import { db } from '../db.js';
import { getAuthContext } from './auth-service.js';
import { hasAnyPermission, resolveTenantAccessFromToken } from './tenant-access-service.js';
import { queueSystemNotifications } from './notification-center-service.js';

type ScenarioCode = 'LEAVE_PENDING_REMINDER' | 'STAFF_DOC_EXPIRY';

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function normalizeScenarioCode(value: unknown): ScenarioCode | null {
  const v = cleanText(value).toUpperCase();
  if (v === 'LEAVE_PENDING_REMINDER') return 'LEAVE_PENDING_REMINDER';
  if (v === 'STAFF_DOC_EXPIRY') return 'STAFF_DOC_EXPIRY';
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
    resolveTenantAccessFromToken({ token, targetInstitutionId: cleanText(input.institutionId) || undefined }),
    getAuthContext({ token })
  ]);

  if (!access.ok) return access;
  if (!ctx.ok || !ctx.activeProfile) return { ok: false, error: ctx.ok ? 'No active profile found' : ctx.error };
  const canManage = hasAnyPermission(access.access.permissions || [], [
    'notifications.manage',
    'communication.reminder.manage',
    'access_control.manage'
  ]);
  if (!canManage) return { ok: false, error: 'Not allowed to run communication scenarios' };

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
       COALESCE(s.campus_id::text, '') AS campus_id
     FROM staff_leave_requests lr
     JOIN staff s
       ON s.id = lr.staff_id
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
       COALESCE(s.campus_id::text, '') AS campus_id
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

async function runForInstitution(input: {
  institutionId: string;
  scenarioCodes: ScenarioCode[];
  dryRun: boolean;
}): Promise<{ institutionId: string; counts: Record<ScenarioCode, number> }> {
  const counts: Record<ScenarioCode, number> = {
    LEAVE_PENDING_REMINDER: 0,
    STAFF_DOC_EXPIRY: 0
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
  const scenarioCodes = requested.length ? requested : (['LEAVE_PENDING_REMINDER', 'STAFF_DOC_EXPIRY'] as ScenarioCode[]);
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
  const scenarioCodes = scenarioCodesRaw.length ? scenarioCodesRaw : (['LEAVE_PENDING_REMINDER', 'STAFF_DOC_EXPIRY'] as ScenarioCode[]);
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

