import { db } from '../db.js';
import {notificationDecisions} from './notifications-service.js';
import { hasAnyPermission, resolveTenantAccessFromToken } from './tenant-access-service.js';
import { sendViaProvider } from './notification-providers-service.js';

type ChannelType = 'IN_APP' | 'PUSH' | 'SMS' | 'EMAIL' | 'WHATSAPP' | 'IVR';
type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

const DEFAULT_CHANNELS: ChannelType[] = ['PUSH', 'IN_APP'];

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function normalizeRoleCode(value: unknown): string {
  return cleanText(value).toUpperCase();
}

function normalizeChannel(value: unknown): ChannelType | null {
  const v = cleanText(value).toUpperCase();
  if (v === 'IN_APP' || v === 'PUSH' || v === 'SMS' || v === 'EMAIL' || v === 'WHATSAPP' || v === 'IVR') return v;
  return null;
}

function normalizeChannels(values: unknown): ChannelType[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<ChannelType>();
  for (const value of values) {
    const ch = normalizeChannel(value);
    if (ch) seen.add(ch);
  }
  return Array.from(seen);
}

function normalizePriority(value: unknown): Priority {
  const v = cleanText(value).toUpperCase();
  if (v === 'LOW' || v === 'HIGH' || v === 'URGENT') return v;
  return 'NORMAL';
}

function toUtcDateTime(input?: string | null): string | null {
  const raw = cleanText(input);
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function safeJsonParseObject(input: unknown, fallback: Record<string, unknown> = {}): Record<string, unknown> {
  if (input && typeof input === 'object' && !Array.isArray(input)) return input as Record<string, unknown>;
  return fallback;
}

function sanitizeMessage(input: string): string {
  const text = String(input || '');
  const aadhaarMasked = text.replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, 'XXXX-XXXX-XXXX');
  const panMasked = aadhaarMasked.replace(/\b[A-Z]{5}\d{4}[A-Z]{1}\b/g, 'XXXXX0000X');
  return panMasked;
}

function applyTemplate(template: string, vars: Record<string, unknown>): string {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, token) => {
    const value = vars[token as keyof typeof vars];
    return value == null ? '' : String(value);
  });
}

async function resolveActor(input: {
  token: string;
  institutionId?: string;
}): Promise<
  | {
      ok: true;
      accountId: string;
      profileId: string;
      institutionId: string;
      campusId: string | null;
      roleCode: string;
      permissions: string[];
      isCompanyRole: boolean;
      campuses:string[];
      wholeSchool:boolean;
    }
  | { ok: false; error: string }
> {
  const token = cleanText(input.token);
  if (!token) return { ok: false, error: 'Token is required' };

  const access=await resolveTenantAccessFromToken({ token, targetInstitutionId: input.institutionId });
  if (!access.ok) return access;
  const institutionId=cleanText(input.institutionId)||access.access.tenantId;

  if (!institutionId) return { ok: false, error: 'Institution context is required' };

  return {
    ok: true,
    accountId: String(access.access.accountId),
    profileId: String(access.access.profileId),
    institutionId,
    campusId: access.access.campusId || null,
    roleCode: normalizeRoleCode(access.access.roleCode || 'USER'),
    permissions: access.access.permissions || [],
    campuses:access.access.allowedCampusIds,
    wholeSchool:access.access.isCompanyRole||['CHAIRMAN_FOUNDER','SUPER_ADMIN'].includes(access.access.roleCode),
    isCompanyRole: access.access.isCompanyRole
  };
}

async function writeAudit(input: {
  institutionId: string;
  campusId?: string | null;
  notificationId?: string | null;
  broadcastJobId?: string | null;
  actorAccountId: string;
  actorProfileId: string;
  actionCode: string;
  actionStatus?: 'SUCCESS' | 'FAILURE' | 'DENIED' | 'SKIPPED';
  reason?: string;
  payload?: Record<string, unknown>;
}): Promise<void> {
  await db.query(
    `INSERT INTO notification_audit
      (institution_id, campus_id, notification_id, broadcast_job_id, actor_account_id, actor_profile_id, action_code, action_status, reason, payload_json, created_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7, $8, $9, $10::jsonb, NOW())`,
    [
      input.institutionId,
      input.campusId || null,
      input.notificationId || null,
      input.broadcastJobId || null,
      input.actorAccountId,
      input.actorProfileId,
      input.actionCode,
      input.actionStatus || 'SUCCESS',
      input.reason || null,
      JSON.stringify(input.payload || {})
    ]
  );
}

type RecipientRow = {
  profileId: string;
  accountId: string;
  roleCode: string;
  profileType: string;
  displayName: string;
  campusId: string | null;
  mobile: string | null;
  email: string | null;
};

// Only use a unique contact within the active profile scope; never fan out a push by contact.
const recipientContact = `LEFT JOIN LATERAL (
  SELECT CASE WHEN count(*)=1 THEN min(email) END AS email FROM (
    SELECT sc.email_official AS email FROM staff_contacts sc JOIN staff st ON st.id=sc.staff_id
    WHERE st.institution_id=p.institution_id AND st.is_active AND NOT st.soft_deleted
      AND (p.campus_id IS NULL OR st.primary_campus_id=p.campus_id)
      AND p.profile_type NOT IN ('PARENT','STUDENT') AND sc.mobile_primary=aa.mobile
    UNION ALL
    SELECT s.student_email FROM students s WHERE s.institution_id=p.institution_id AND s.is_active AND NOT s.soft_deleted
      AND (p.campus_id IS NULL OR s.campus_id=p.campus_id)
      AND p.profile_type='STUDENT' AND s.student_mobile=aa.mobile
  ) contacts
) contact ON TRUE`;

async function resolveRecipients(input: {
  institutionId: string;
  profileIds?: string[];
  roleCodes?: string[];
  campusIds?: string[];
}): Promise<RecipientRow[]> {
  const profileIds = Array.from(new Set((input.profileIds || []).map(cleanText).filter(Boolean)));
  const roleCodes = Array.from(new Set((input.roleCodes || []).map(normalizeRoleCode).filter(Boolean)));
  const campusIds = Array.from(new Set((input.campusIds || []).map(cleanText).filter(Boolean)));

  if (!profileIds.length && !roleCodes.length) return [];

  const out = await db.query(
    `SELECT
       p.id::text AS profile_id,
       p.account_id::text AS account_id,
       p.profile_type,
       p.display_name,
       p.campus_id::text AS campus_id,
       aa.mobile,
       COALESCE(contact.email, '') AS email,
       COALESCE(
         MAX(CASE WHEN pr.is_primary THEN r.role_code END),
         MIN(r.role_code),
         'USER'
       ) AS role_code
     FROM auth_profiles p
     JOIN auth_accounts aa
       ON aa.id = p.account_id
     LEFT JOIN auth_profile_roles pr
       ON pr.profile_id = p.id
      AND pr.is_active = TRUE
     LEFT JOIN roles r
       ON r.id = pr.role_id
      AND r.is_active = TRUE
     ${recipientContact}
     WHERE p.institution_id = $1::uuid
       AND p.is_active = TRUE
       AND (
         (cardinality($2::uuid[]) > 0 AND p.id = ANY($2::uuid[]))
         OR
         (cardinality($3::text[]) > 0 AND EXISTS (
           SELECT 1
           FROM auth_profile_roles pr2
           JOIN roles r2
             ON r2.id = pr2.role_id
            AND r2.is_active = TRUE
           WHERE pr2.profile_id = p.id
             AND pr2.is_active = TRUE
             AND r2.role_code = ANY($3::text[])
         ))
       )
       AND (cardinality($4::uuid[]) = 0 OR p.campus_id = ANY($4::uuid[]))
     GROUP BY p.id, p.account_id, p.profile_type, p.display_name, p.campus_id, aa.mobile, contact.email
     ORDER BY p.display_name ASC
     LIMIT 5000`,
    [input.institutionId, profileIds, roleCodes, campusIds]
  );

  return out.rows.map((row: any) => ({
    profileId: String(row.profile_id),
    accountId: String(row.account_id),
    roleCode: normalizeRoleCode(row.role_code),
    profileType: cleanText(row.profile_type),
    displayName: cleanText(row.display_name),
    campusId: row.campus_id ? String(row.campus_id) : null,
    mobile: cleanText(row.mobile) || null,
    email: cleanText(row.email) || null
  }));
}

async function resolveTemplate(input: {
  institutionId: string;
  previewCampuses?:string[];
  campusId?: string | null;
  templateId?: string;
  templateCode?: string;
  languageCode?: string;
  channelType: ChannelType;
}): Promise<{ subjectTemplate: string | null; bodyTemplate: string } | null> {
  const templateId = cleanText(input.templateId);
  const templateCode = cleanText(input.templateCode);
  const languageCode = cleanText(input.languageCode) || 'en-IN';

  if (!templateId && !templateCode) return null;

  const out = await db.query(
    `SELECT subject_template, body_template
     FROM notification_templates
     WHERE is_active = TRUE
       AND channel_type = $1
       AND language_code = $2
       AND (institution_id=$5 OR institution_id IS NULL)
       AND (campus_id IS NULL OR campus_id=ANY($6::uuid[]))
       AND (id=NULLIF($3,'')::uuid OR ($3='' AND template_code=$4))
     ORDER BY CASE WHEN institution_id = $5::uuid THEN 0 ELSE 1 END
     LIMIT 1`,
    [input.channelType,languageCode,templateId,templateCode,input.institutionId,
      input.previewCampuses??(input.campusId?[input.campusId]:[])]
  );
  if (!out.rowCount) return null;
  return {
    subjectTemplate: out.rows[0].subject_template ? String(out.rows[0].subject_template) : null,
    bodyTemplate: String(out.rows[0].body_template || '')
  };
}

async function fetchRecipientChannelPrefs(input: {
  institutionId: string;
  profileId: string;
  notificationCode?: string;
}): Promise<Map<ChannelType, { optedIn: boolean; dndStart: string | null; dndEnd: string | null; preferredOrder: number }>> {
  const out = await db.query(
    `SELECT channel_type, is_opted_in, dnd_start::text, dnd_end::text, preferred_order
     FROM recipient_preferences
     WHERE institution_id = $1::uuid
       AND profile_id = $2::uuid
       AND (notification_code = $3 OR notification_code IS NULL)`,
    [input.institutionId, input.profileId, cleanText(input.notificationCode) || null]
  );
  const map = new Map<ChannelType, { optedIn: boolean; dndStart: string | null; dndEnd: string | null; preferredOrder: number }>();
  for (const row of out.rows as any[]) {
    const ch = normalizeChannel(row.channel_type);
    if (!ch) continue;
    map.set(ch, {
      optedIn: Boolean(row.is_opted_in),
      dndStart: row.dnd_start ? String(row.dnd_start) : null,
      dndEnd: row.dnd_end ? String(row.dnd_end) : null,
      preferredOrder: Number(row.preferred_order || 50)
    });
  }
  return map;
}

function isTimeWithinDnd(now: Date, dndStart: string | null, dndEnd: string | null): boolean {
  if (!dndStart || !dndEnd) return false;
  const [sh, sm] = dndStart.split(':').map((x) => Number(x || 0));
  const [eh, em] = dndEnd.split(':').map((x) => Number(x || 0));
  const minutes = now.getHours() * 60 + now.getMinutes();
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  if (start <= end) return minutes >= start && minutes <= end;
  return minutes >= start || minutes <= end;
}

function supportsChannelContact(channel: ChannelType, recipient: RecipientRow): boolean {
  if (channel === 'IN_APP') return true;
  if (channel === 'PUSH') return true;
  if (channel === 'SMS' || channel === 'WHATSAPP' || channel === 'IVR') return Boolean(recipient.mobile);
  if (channel === 'EMAIL') return Boolean(recipient.email);
  return false;
}

async function logDelivery(input: {
  institutionId: string;
  notificationId: string;
  profileId: string;
  channel: ChannelType;
  attemptNo: number;
  status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'SKIPPED' | 'CALLBACK_RECEIVED';
  providerCode?: string;
  providerMessageId?: string;
  errorCode?: string;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await db.query(
    `INSERT INTO channel_delivery_logs
      (institution_id, notification_id, profile_id, channel_type, provider_code, provider_message_id, attempt_no, status, error_code, error_message, metadata_json, created_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, NOW())`,
    [
      input.institutionId,
      input.notificationId,
      input.profileId,
      input.channel,
      input.providerCode || null,
      input.providerMessageId || null,
      input.attemptNo,
      input.status,
      input.errorCode || null,
      input.errorMessage || null,
      JSON.stringify(input.metadata || {})
    ]
  );
}

function nextRetryAt(retryCount: number): string {
  const exponent = Math.min(6, Math.max(1, retryCount));
  const delayMinutes = Math.pow(2, exponent);
  const dt = new Date();
  dt.setMinutes(dt.getMinutes() + delayMinutes);
  return dt.toISOString();
}

async function dispatchNotificationById(notificationId: string): Promise<{ ok: boolean; status: string }> {
  const load = await db.query(
    `SELECT
       n.id::text,
       n.institution_id::text AS institution_id,
       n.profile_id::text AS profile_id,
       n.notification_code,
       n.channels_json,
       n.priority,
       n.fallback_step,
       n.retry_count,
       n.max_fallback_steps,
       n.requires_ack,
       n.title,
       n.message_body,
       n.payload_json,
       n.status,
       n.created_by_profile_id::text AS created_by_profile_id,
       n.created_by_profile_id::text AS actor_profile_id,
       n.current_channel,
       p.account_id::text AS account_id,
       p.display_name,
       p.campus_id::text AS campus_id,
       p.profile_type,
       aa.mobile,
       COALESCE(contact.email, '') AS email,
       COALESCE(
         MAX(CASE WHEN pr.is_primary THEN r.role_code END),
         MIN(r.role_code),
         'USER'
       ) AS role_code
     FROM notifications n
     JOIN auth_profiles p ON p.id = n.profile_id AND p.institution_id=n.institution_id
     LEFT JOIN auth_accounts aa ON aa.id = p.account_id
     LEFT JOIN auth_profile_roles pr ON pr.profile_id = p.id AND pr.is_active = TRUE
     LEFT JOIN roles r ON r.id = pr.role_id AND r.is_active = TRUE
     ${recipientContact}
     WHERE n.id = $1::uuid
     GROUP BY n.id, n.institution_id, n.profile_id, n.notification_code, n.channels_json, n.priority, n.fallback_step, n.retry_count, n.max_fallback_steps, n.requires_ack, n.title, n.message_body, n.payload_json, n.status, n.created_by_profile_id, n.current_channel, p.account_id, p.display_name, p.campus_id, p.profile_type, aa.mobile, contact.email`,
    [notificationId]
  );
  if (!load.rowCount) return { ok: false, status: 'NOT_FOUND' };
  const row = load.rows[0] as any;
  const channels = normalizeChannels(Array.isArray(row.channels_json) ? row.channels_json : []);
  const fallbackStep = Math.max(0, Number(row.fallback_step || 0));
  const retryCount = Number(row.retry_count || 0);

  const recipient: RecipientRow = {
    profileId: cleanText(row.profile_id),
    accountId: cleanText(row.account_id),
    roleCode: normalizeRoleCode(row.role_code),
    profileType: cleanText(row.profile_type),
    displayName: cleanText(row.display_name),
    campusId: cleanText(row.campus_id) || null,
    mobile: cleanText(row.mobile) || null,
    email: cleanText(row.email) || null
  };

  if (!recipient.profileId) {
    await db.query(
      `UPDATE notifications
       SET status = 'FAILED', error_message = 'Missing recipient profile', updated_at = NOW()
       WHERE id = $1::uuid`,
      [notificationId]
    );
    return { ok: false, status: 'FAILED' };
  }

  const prefs = await fetchRecipientChannelPrefs({
    institutionId: cleanText(row.institution_id),
    profileId: recipient.profileId,
    notificationCode: cleanText(row.notification_code)
  });

  const decisions=await notificationDecisions(row.institution_id,row.notification_code,[recipient.profileId],recipient.campusId);
  const choice=decisions?.get(recipient.profileId);
  // Legacy transactional events have no catalog entry. Only catalog events use these preferences.
  const required=choice?.enabled && !choice.isEditable;
  if(required){
    prefs.delete('IN_APP');
    prefs.delete('PUSH');
  }
  const requested=channels.length ? channels : DEFAULT_CHANNELS;
  const sortedChannels = (decisions && !choice?.enabled ? [] : requested)
    .filter(channel=>channel!=='WHATSAPP')
    .map((channel, idx) => ({
      channel,
      idx,
      pref: prefs.get(channel)
    }))
    .filter((x) => x.pref ? x.pref.optedIn : true)
    .sort((a, b) => {
      const ao = a.pref ? a.pref.preferredOrder : 50;
      const bo = b.pref ? b.pref.preferredOrder : 50;
      if (ao === bo) return a.idx - b.idx;
      return ao - bo;
    })
    .map((x) => x.channel);

  if (!sortedChannels.length) {
    await db.query(
      `UPDATE notifications SET status = 'SKIPPED', error_message = 'Recipient opted out all channels', updated_at = NOW() WHERE id = $1::uuid`,
      [notificationId]
    );
    return { ok: true, status: 'SKIPPED' };
  }

  const now = new Date();
  let attemptNo = 1;

  for (let idx = fallbackStep; idx < sortedChannels.length; idx += 1) {
    const channel = sortedChannels[idx];
    const pref = prefs.get(channel);

    if (pref && isTimeWithinDnd(now, pref.dndStart, pref.dndEnd) && normalizePriority(row.priority) !== 'URGENT') {
      await logDelivery({
        institutionId: cleanText(row.institution_id),
        notificationId,
        profileId: recipient.profileId,
        channel,
        attemptNo,
        status: 'SKIPPED',
        errorCode: 'DND_WINDOW',
        errorMessage: 'Suppressed by DND window'
      });
      attemptNo += 1;
      continue;
    }

    if (!supportsChannelContact(channel, recipient)) {
      await logDelivery({
        institutionId: cleanText(row.institution_id),
        notificationId,
        profileId: recipient.profileId,
        channel,
        attemptNo,
        status: 'FAILED',
        errorCode: 'MISSING_CONTACT',
        errorMessage: `Missing contact for ${channel}`
      });
      attemptNo += 1;
      continue;
    }

    const payload=safeJsonParseObject(row.payload_json);
    let deliveredBody=cleanText(row.message_body);
    if(channel==='EMAIL'&&row.notification_code==='GIVING_RECEIPT'&&process.env.GIVING_WEB_BASE_URL){
      const path=String(payload.deep_link||'');
      if(/^giving\.html\?receipt=[a-f0-9-]+&school=[a-f0-9-]+&campus=[a-f0-9-]+$/.test(path)){
        const base=process.env.GIVING_WEB_BASE_URL;
        if(URL.canParse(path,base)){
          const url=new URL(path,base);
          if(url.protocol==='https:'&&!url.username&&!url.password)deliveredBody+=' Sign in: '+url.href;
        }
      }
    }
    const dispatch = await sendViaProvider({
      channel,
      notificationId,
      institutionId: cleanText(row.institution_id),
      recipient: {
        profileId: recipient.profileId,
        mobile: recipient.mobile,
        email: recipient.email,
        displayName: recipient.displayName
      },
      title: cleanText(row.title),
      body: deliveredBody,
      payloadJson: channel==='PUSH' && row.notification_code
        ? {...payload,notificationCode:cleanText(row.notification_code)} : payload,
      priority: normalizePriority(row.priority)
    });

    if (!dispatch.ok) {
      await logDelivery({
        institutionId: cleanText(row.institution_id),
        notificationId,
        profileId: recipient.profileId,
        channel,
        attemptNo,
        status: 'FAILED',
        providerCode: dispatch.providerCode,
        errorCode: dispatch.errorCode || 'PROVIDER_ERROR',
        errorMessage: dispatch.errorMessage || 'Provider send failed'
      });
      attemptNo += 1;
      continue;
    }

    await logDelivery({
      institutionId: cleanText(row.institution_id),
      notificationId,
      profileId: recipient.profileId,
      channel,
      attemptNo,
      status: dispatch.finalStatus,
      providerCode: dispatch.providerCode,
      providerMessageId: dispatch.providerMessageId
    });

    const nextStatus = Boolean(row.requires_ack) ? 'ACK_PENDING' : dispatch.finalStatus;
    await db.query(
      `UPDATE notifications
       SET status = $2,
           current_channel = $3,
           sent_at = COALESCE(sent_at, NOW()),
           delivered_at = CASE WHEN $2 = 'DELIVERED' THEN NOW() ELSE delivered_at END,
           fallback_step = $4,
           error_message = NULL,
           updated_at = NOW()
       WHERE id = $1::uuid`,
      [notificationId, nextStatus, channel, idx]
    );

    if (Boolean(row.requires_ack)) {
      await db.query(
        `INSERT INTO acknowledgements
          (institution_id, notification_id, profile_id, ack_status, created_at, updated_at)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'PENDING', NOW(), NOW())
         ON CONFLICT (notification_id, profile_id) DO UPDATE
           SET ack_status = 'PENDING',
               updated_at = NOW()`,
        [cleanText(row.institution_id), notificationId, recipient.profileId]
      );
    }

    return { ok: true, status: nextStatus };
  }

  const nextRetry = retryCount < 5 ? nextRetryAt(retryCount + 1) : null;
  await db.query(
    `UPDATE notifications
     SET status = CASE WHEN $2::timestamptz IS NULL THEN 'FAILED' ELSE 'PENDING' END,
         retry_count = retry_count + 1,
         next_retry_at = $2::timestamptz,
         error_message = 'All fallback channels exhausted',
         updated_at = NOW()
     WHERE id = $1::uuid`,
    [notificationId, nextRetry]
  );
  return { ok: false, status: nextRetry ? 'PENDING' : 'FAILED' };
}

export async function processNotificationQueue(input: {
  limit?: number;
  scope?:{institutionId:string;campuses:string[];wholeSchool:boolean};
  broadcastJobId?:string;
  only?: {institutionId:string;notificationId:string};
} = {}): Promise<{ ok: true; processed: number; delivered: number; failed: number }> {
  const limit = Math.max(1, Math.min(500, Number(input.limit || 100)));
  const out = await db.query(
    `WITH batch AS (SELECT id
     FROM notifications
     WHERE status IN ('QUEUED', 'PENDING')
       AND ($2::uuid IS NULL OR (institution_id=$2 AND id=$3::uuid))
       AND ($4::uuid IS NULL OR (institution_id=$4 AND ($5 OR campus_id=ANY($6::uuid[]))))
       AND ($7::uuid IS NULL OR broadcast_job_id=$7)
       AND (scheduled_at IS NULL OR scheduled_at <= NOW())
       AND (next_retry_at IS NULL OR next_retry_at <= NOW())
     ORDER BY CASE priority
        WHEN 'URGENT' THEN 1
        WHEN 'HIGH' THEN 2
        WHEN 'NORMAL' THEN 3
        ELSE 4
      END ASC,
      created_at ASC
     LIMIT $1 FOR UPDATE SKIP LOCKED)
     UPDATE notifications n SET next_retry_at=now()+interval '2 minutes'
     FROM batch WHERE n.id=batch.id RETURNING n.id::text`,
    [limit,input.only?.institutionId??null,input.only?.notificationId??null,input.scope?.institutionId??null,
      input.scope?.wholeSchool??false,input.scope?.campuses??[],input.broadcastJobId??null]
  );

  let processed = 0;
  let delivered = 0;
  let failed = 0;

  for (const row of out.rows as Array<{ id: string }>) {
    processed += 1;
    const dispatch = await dispatchNotificationById(String(row.id));
    if (dispatch.ok) delivered += 1;
    else failed += 1;
  }

  return { ok: true, processed, delivered, failed };
}

export async function processNotificationQueueAsActor(input: {
  token: string;
  institutionId?: string;
  limit?: number;
}): Promise<
  | { ok: true; processed: number; delivered: number; failed: number }
  | { ok: false; error: string }
> {
  const actor = await resolveActor({
    token: input.token,
    institutionId: input.institutionId
  });
  if (!actor.ok) return actor;

  if (!hasAnyPermission(actor.permissions, ['notifications.manage', 'notifications.broadcast', 'notifications.send'])) {
    await writeAudit({
      institutionId: actor.institutionId,
      campusId: actor.campusId,
      actorAccountId: actor.accountId,
      actorProfileId: actor.profileId,
      actionCode: 'NOTIFICATION_QUEUE_PROCESS',
      actionStatus: 'DENIED',
      reason: 'Not allowed to process queue',
      payload: { limit: Number(input.limit || 0) }
    });
    return { ok: false, error: 'Not allowed to process notification queue' };
  }

  const out = await processNotificationQueue({ limit: input.limit,scope:actor });
  await writeAudit({
    institutionId: actor.institutionId,
    campusId: actor.campusId,
    actorAccountId: actor.accountId,
    actorProfileId: actor.profileId,
    actionCode: 'NOTIFICATION_QUEUE_PROCESS',
    actionStatus: 'SUCCESS',
    payload: {
      processed: out.processed,
      delivered: out.delivered,
      failed: out.failed,
      limit: Number(input.limit || 0)
    }
  });
  return out;
}

export async function getNotificationHealthAsActor(input: {
  token: string;
  institutionId?: string;
}): Promise<
  | {
      ok: true;
      providerMode: string;
      institutionId: string;
      queue: {
        pending: number;
        queued: number;
        ackPending: number;
        failed: number;
        retryReady: number;
        scheduledFuture: number;
      };
      broadcast: {
        queued: number;
        running: number;
      };
      providers: Array<{ channel: string; configured: boolean }>;
      generatedAt: string;
    }
  | { ok: false; error: string }
> {
  const actor = await resolveActor({
    token: input.token,
    institutionId: input.institutionId
  });
  if (!actor.ok) return actor;

  if (!hasAnyPermission(actor.permissions, ['notifications.manage', 'notifications.broadcast', 'notifications.send', 'notifications.reports.view'])) {
    await writeAudit({
      institutionId: actor.institutionId,
      campusId: actor.campusId,
      actorAccountId: actor.accountId,
      actorProfileId: actor.profileId,
      actionCode: 'NOTIFICATION_HEALTH_VIEW',
      actionStatus: 'DENIED',
      reason: 'Not allowed to view notification health'
    });
    return { ok: false, error: 'Not allowed to view notification health' };
  }

  const queueCounts = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending_count,
       COUNT(*) FILTER (WHERE status = 'QUEUED')::int AS queued_count,
       COUNT(*) FILTER (WHERE status = 'ACK_PENDING')::int AS ack_pending_count,
       COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed_count,
       COUNT(*) FILTER (
         WHERE status IN ('QUEUED', 'PENDING')
           AND (scheduled_at IS NULL OR scheduled_at <= NOW())
           AND (next_retry_at IS NULL OR next_retry_at <= NOW())
       )::int AS retry_ready_count,
       COUNT(*) FILTER (
         WHERE status = 'QUEUED'
           AND scheduled_at > NOW()
       )::int AS scheduled_future_count
     FROM notifications
     WHERE institution_id=$1 AND ($2 OR campus_id=ANY($3::uuid[]))`,
    [actor.institutionId,actor.wholeSchool,actor.campuses]
  );

  const broadcastCounts = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'QUEUED')::int AS queued_count,
       COUNT(*) FILTER (WHERE status = 'RUNNING')::int AS running_count
     FROM broadcast_jobs
     WHERE institution_id=$1 AND ($2 OR campus_id=ANY($3::uuid[]))`,
    [actor.institutionId,actor.wholeSchool,actor.campuses]
  );

  await writeAudit({
    institutionId: actor.institutionId,
    campusId: actor.campusId,
    actorAccountId: actor.accountId,
    actorProfileId: actor.profileId,
    actionCode: 'NOTIFICATION_HEALTH_VIEW',
    actionStatus: 'SUCCESS'
  });

  const queueRow = (queueCounts.rows?.[0] || {}) as Record<string, unknown>;
  const broadcastRow = (broadcastCounts.rows?.[0] || {}) as Record<string, unknown>;

  return {
    ok: true,
    providerMode: cleanText(process.env.NOTIF_PROVIDER_MODE || 'mock').toLowerCase() || 'mock',
    institutionId: actor.institutionId,
    queue: {
      pending: Number(queueRow.pending_count || 0),
      queued: Number(queueRow.queued_count || 0),
      ackPending: Number(queueRow.ack_pending_count || 0),
      failed: Number(queueRow.failed_count || 0),
      retryReady: Number(queueRow.retry_ready_count || 0),
      scheduledFuture: Number(queueRow.scheduled_future_count || 0)
    },
    broadcast: {
      queued: Number(broadcastRow.queued_count || 0),
      running: Number(broadcastRow.running_count || 0)
    },
    providers: [
      { channel: 'PUSH', configured: cleanText(process.env.PUSH_PROVIDER_URL).length > 0 },
      { channel: 'SMS', configured: cleanText(process.env.SMS_PROVIDER_URL).length > 0 },
      { channel: 'EMAIL', configured: cleanText(process.env.EMAIL_PROVIDER_URL).length > 0 },
      { channel: 'IVR', configured: cleanText(process.env.IVR_PROVIDER_URL).length > 0 }
    ],
    generatedAt: new Date().toISOString()
  };
}

async function insertNotification(input: {
  institutionId: string;
  campusId?: string | null;
  broadcastJobId?: string | null;
  templateId?: string | null;
  recipient: RecipientRow;
  notificationCode?: string;
  title: string;
  body: string;
  payloadJson?: Record<string, unknown>;
  deepLink?: string;
  channels: ChannelType[];
  priority: Priority;
  scheduledAt?: string | null;
  requiresAck: boolean;
  isSensitive: boolean;
  actorProfileId: string;
}): Promise<string> {
  const out = await db.query(
    `INSERT INTO notifications
      (institution_id, campus_id, broadcast_job_id, template_id, profile_id, account_id, notification_code, title, message_body, payload_json, deep_link, channels_json, priority, status, scheduled_at, requires_ack, is_sensitive, created_by_profile_id, updated_by_profile_id, created_at, updated_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7, $8, $9, $10::jsonb, $11, $12::jsonb, $13, CASE WHEN $14::timestamptz IS NULL OR $14::timestamptz <= NOW() THEN 'PENDING' ELSE 'QUEUED' END, $14::timestamptz, $15, $16, $17::uuid, $17::uuid, NOW(), NOW())
     RETURNING id::text`,
    [
      input.institutionId,
      input.campusId || input.recipient.campusId || null,
      input.broadcastJobId || null,
      input.templateId || null,
      input.recipient.profileId,
      input.recipient.accountId,
      cleanText(input.notificationCode) || null,
      sanitizeMessage(input.title),
      sanitizeMessage(input.body),
      JSON.stringify(input.payloadJson || {}),
      cleanText(input.deepLink) || null,
      JSON.stringify(input.channels.length ? input.channels : DEFAULT_CHANNELS),
      input.priority,
      input.scheduledAt || null,
      input.requiresAck,
      input.isSensitive,
      input.actorProfileId
    ]
  );
  return String(out.rows[0].id);
}

export async function queueSystemNotifications(input: {
  institutionId: string;
  campusId?: string | null;
  profileIds?: string[];
  roleCodes?: string[];
  notificationCode?: string;
  title: string;
  body: string;
  payloadJson?: Record<string, unknown>;
  deepLink?: string;
  channels?: ChannelType[];
  priority?: Priority;
  scheduledAt?: string | null;
  requiresAck?: boolean;
  isSensitive?: boolean;
  processNow?: boolean;
}): Promise<{ ok: true; created: number; notificationIds: string[] } | { ok: false; error: string }> {
  const institutionId = cleanText(input.institutionId);
  if (!institutionId) return { ok: false, error: 'institutionId is required' };

  const recipients = await resolveRecipients({
    institutionId,
    profileIds: input.profileIds || [],
    roleCodes: input.roleCodes || [],
    campusIds: input.campusId ? [input.campusId] : []
  });
  if (!recipients.length) return { ok: true, created: 0, notificationIds: [] };

  const channels = normalizeChannels(input.channels || []);
  const priority = normalizePriority(input.priority);
  const scheduledAt = toUtcDateTime(input.scheduledAt || null);
  const ids: string[] = [];

  for (const recipient of recipients) {
    const id = await insertNotification({
      institutionId,
      campusId: input.campusId || recipient.campusId,
      recipient,
      notificationCode: cleanText(input.notificationCode) || 'SYSTEM_ALERT',
      title: cleanText(input.title),
      body: cleanText(input.body),
      payloadJson: safeJsonParseObject(input.payloadJson),
      deepLink: cleanText(input.deepLink) || undefined,
      channels,
      priority,
      scheduledAt,
      requiresAck: Boolean(input.requiresAck),
      isSensitive: Boolean(input.isSensitive),
      actorProfileId: recipient.profileId
    });
    ids.push(id);
  }

  if (Boolean(input.processNow) && ids.length) {
    await processNotificationQueue({ limit: Math.min(500, ids.length + 20),
      scope:{institutionId:input.institutionId,campuses:input.campusId?[input.campusId]:[],wholeSchool:!input.campusId} });
  }

  return { ok: true, created: ids.length, notificationIds: ids };
}

export async function upsertTemplate(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  templateId?: string;
  templateCode: string;
  templateName: string;
  moduleCode?: string;
  eventCode?: string;
  languageCode?: string;
  channelType: ChannelType;
  subjectTemplate?: string;
  bodyTemplate: string;
  variablesJson?: unknown[];
  renderConfigJson?: Record<string, unknown>;
  isActive?: boolean;
}): Promise<{ ok: true; templateId: string } | { ok: false; error: string }> {
  const actor = await resolveActor({ token: input.token, institutionId: input.institutionId });
  if (!actor.ok) return actor;
  if (!hasAnyPermission(actor.permissions, ['notifications.templates.manage', 'notifications.manage'])) {
    return { ok: false, error: 'Not allowed to manage templates' };
  }

  const templateId = cleanText(input.templateId);
  const templateCode = cleanText(input.templateCode).toUpperCase();
  if (!templateCode) return { ok: false, error: 'templateCode is required' };
  const templateName = cleanText(input.templateName);
  if (!templateName) return { ok: false, error: 'templateName is required' };
  if(input.campusId?!actor.campuses.includes(input.campusId):!actor.wholeSchool)
    return {ok:false,error:'Not allowed to manage this campus template'};

  if (templateId) {
    const changed=await db.query(
      `UPDATE notification_templates
       SET campus_id = $1::uuid,
           template_code = $2,
           template_name = $3,
           module_code = $4,
           event_code = $5,
           language_code = $6,
           channel_type = $7,
           subject_template = $8,
           body_template = $9,
           variables_json = $10::jsonb,
           render_config_json = $11::jsonb,
           is_active = $12,
           updated_by_profile_id = $13::uuid,
           updated_at = NOW()
       WHERE id = $14::uuid
         AND institution_id=$15 AND NOT is_system
         AND ((campus_id IS NULL AND $16) OR campus_id=ANY($17::uuid[]))`,
      [
        cleanText(input.campusId) || null,
        templateCode,
        templateName,
        cleanText(input.moduleCode) || 'GENERAL',
        cleanText(input.eventCode) || null,
        cleanText(input.languageCode) || 'en-IN',
        input.channelType,
        cleanText(input.subjectTemplate) || null,
        String(input.bodyTemplate || ''),
        JSON.stringify(Array.isArray(input.variablesJson) ? input.variablesJson : []),
        JSON.stringify(safeJsonParseObject(input.renderConfigJson)),
        input.isActive === undefined ? true : Boolean(input.isActive),
        actor.profileId,
        templateId,
        actor.institutionId,actor.wholeSchool,actor.campuses
      ]
    );
    if(!changed.rowCount)return {ok:false,error:'Not allowed to modify this template'};
    await writeAudit({
      institutionId: actor.institutionId,
      actorAccountId: actor.accountId,
      actorProfileId: actor.profileId,
      actionCode: 'TEMPLATE_UPSERT',
      payload: { templateId, templateCode }
    });
    return { ok: true, templateId };
  }

  const created = await db.query(
    `INSERT INTO notification_templates
      (institution_id, campus_id, template_code, template_name, module_code, event_code, language_code, channel_type, subject_template, body_template, variables_json, render_config_json, is_system, is_active, created_by_profile_id, updated_by_profile_id, created_at, updated_at)
     VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, FALSE, $13, $14::uuid, $14::uuid, NOW(), NOW())
     RETURNING id::text`,
    [
      actor.institutionId,
      cleanText(input.campusId) || null,
      templateCode,
      templateName,
      cleanText(input.moduleCode) || 'GENERAL',
      cleanText(input.eventCode) || null,
      cleanText(input.languageCode) || 'en-IN',
      input.channelType,
      cleanText(input.subjectTemplate) || null,
      String(input.bodyTemplate || ''),
      JSON.stringify(Array.isArray(input.variablesJson) ? input.variablesJson : []),
      JSON.stringify(safeJsonParseObject(input.renderConfigJson)),
      input.isActive === undefined ? true : Boolean(input.isActive),
      actor.profileId
    ]
  );

  const newId = String(created.rows[0].id);
  await writeAudit({
    institutionId: actor.institutionId,
    actorAccountId: actor.accountId,
    actorProfileId: actor.profileId,
    actionCode: 'TEMPLATE_CREATE',
    payload: { templateId: newId, templateCode }
  });
  return { ok: true, templateId: newId };
}

export async function listTemplates(input: {
  token: string;
  institutionId?: string;
  channelType?: string;
  languageCode?: string;
  includeInactive?: boolean;
}): Promise<
  | {
      ok: true;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const actor = await resolveActor({ token: input.token, institutionId: input.institutionId });
  if (!actor.ok) return actor;
  if (!hasAnyPermission(actor.permissions, ['notifications.templates.manage', 'notifications.send', 'notifications.broadcast', 'notifications.manage'])) {
    return { ok: false, error: 'Not allowed to view templates' };
  }

  const out = await db.query(
    `SELECT
       id::text,
       institution_id::text,
       campus_id::text,
       template_code,
       template_name,
       module_code,
       event_code,
       language_code,
       channel_type,
       subject_template,
       body_template,
       variables_json,
       render_config_json,
       is_system,
       is_active,
       created_at::text,
       updated_at::text
     FROM notification_templates
     WHERE (institution_id = $1::uuid OR institution_id IS NULL)
       AND ($2 = '' OR channel_type = $2)
       AND ($3 = '' OR language_code = $3)
       AND ($4::boolean OR is_active = TRUE)
       AND (campus_id IS NULL OR campus_id=ANY($5::uuid[]))
     ORDER BY template_code ASC, language_code ASC, channel_type ASC
     LIMIT 2000`,
    [
      actor.institutionId,
      cleanText(input.channelType),
      cleanText(input.languageCode),
      Boolean(input.includeInactive),actor.campuses
    ]
  );

  return { ok: true, rows: out.rows as Array<Record<string, unknown>> };
}

export async function upsertRecipientPreferences(input: {
  token: string;
  institutionId?: string;
  profileId: string;
  preferences: Array<{
    channelType: ChannelType;
    notificationCode?: string;
    isOptedIn: boolean;
    preferredOrder?: number;
    dndStart?: string;
    dndEnd?: string;
    configJson?: Record<string, unknown>;
  }>;
}): Promise<{ ok: true; updated: number } | { ok: false; error: string }> {
  const actor = await resolveActor({ token: input.token, institutionId: input.institutionId });
  if (!actor.ok) return actor;

  const selfUpdate = cleanText(input.profileId) === actor.profileId;
  if (!selfUpdate && !hasAnyPermission(actor.permissions, ['notifications.preferences.manage', 'notifications.manage'])) {
    return { ok: false, error: 'Not allowed to manage recipient preferences' };
  }

  const prefs = Array.isArray(input.preferences) ? input.preferences : [];
  if (!prefs.length) return { ok: false, error: 'preferences are required' };

  if(!await accessibleRecipient(actor,input.profileId))return {ok:false,error:'Not allowed to access this profile'};
  for(const code of new Set(prefs.map(p=>cleanText(p.notificationCode).toUpperCase()).filter(c=>c && c!=='*'))){
    const choices=await notificationDecisions(actor.institutionId,code,[input.profileId],null);
    if(!choices?.get(input.profileId)?.isEditable)return {ok:false,error:'This preference is not editable'};
  }

  let updated = 0;
  for (const pref of prefs) {
    const channel = normalizeChannel(pref.channelType);
    if (!channel) continue;
    const updateExisting = await db.query(
      `UPDATE recipient_preferences
       SET is_opted_in = $1,
           preferred_order = $2,
           dnd_start = $3::time,
           dnd_end = $4::time,
           config_json = $5::jsonb,
           updated_by_profile_id = $6::uuid,
           updated_at = NOW()
       WHERE institution_id = $7::uuid
         AND profile_id = $8::uuid
         AND channel_type = $9
         AND COALESCE(notification_code, '') = COALESCE($10, '')`,
      [
        Boolean(pref.isOptedIn),
        Math.max(1, Math.min(200, Number(pref.preferredOrder || 50))),
        cleanText(pref.dndStart) || null,
        cleanText(pref.dndEnd) || null,
        JSON.stringify(safeJsonParseObject(pref.configJson)),
        actor.profileId,
        actor.institutionId,
        cleanText(input.profileId),
        channel,
        cleanText(pref.notificationCode) || null
      ]
    );
    if (!updateExisting.rowCount) {
      await db.query(
        `INSERT INTO recipient_preferences
          (institution_id, profile_id, channel_type, notification_code, is_opted_in, preferred_order, dnd_start, dnd_end, config_json, created_by_profile_id, updated_by_profile_id, created_at, updated_at)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7::time, $8::time, $9::jsonb, $10::uuid, $10::uuid, NOW(), NOW())`,
        [
          actor.institutionId,
          cleanText(input.profileId),
          channel,
          cleanText(pref.notificationCode) || null,
          Boolean(pref.isOptedIn),
          Math.max(1, Math.min(200, Number(pref.preferredOrder || 50))),
          cleanText(pref.dndStart) || null,
          cleanText(pref.dndEnd) || null,
          JSON.stringify(safeJsonParseObject(pref.configJson)),
          actor.profileId
        ]
      );
    }
    updated += 1;
  }

  await writeAudit({
    institutionId: actor.institutionId,
    actorAccountId: actor.accountId,
    actorProfileId: actor.profileId,
    actionCode: 'RECIPIENT_PREFERENCES_UPSERT',
    payload: { profileId: input.profileId, count: updated }
  });

  return { ok: true, updated };
}

async function accessibleRecipient(actor:{institutionId:string;profileId:string;campuses:string[];wholeSchool:boolean},id:string){
  const result=await db.query(`SELECT FROM auth_profiles WHERE institution_id=$1 AND id::text=$2 AND is_active
    AND ($3 OR id=$4 OR campus_id=ANY($5::uuid[]))`,[actor.institutionId,id,actor.wholeSchool,actor.profileId,actor.campuses]);
  return Boolean(result.rowCount);
}

export async function getRecipientPreferences(input: {
  token: string;
  institutionId?: string;
  userId: string;
}): Promise<
  | { ok: true; rows: Array<Record<string, unknown>> }
  | { ok: false; error: string }
> {
  const actor = await resolveActor({ token: input.token, institutionId: input.institutionId });
  if (!actor.ok) return actor;
  const selfView = cleanText(input.userId) === actor.profileId;
  if (!selfView && !hasAnyPermission(actor.permissions, ['notifications.preferences.manage', 'notifications.manage'])) {
    return { ok: false, error: 'Not allowed to view recipient preferences' };
  }
  if(!await accessibleRecipient(actor,input.userId))return {ok:false,error:'Not allowed to access this profile'};

  const out = await db.query(
    `SELECT id::text, institution_id::text, profile_id::text, channel_type, notification_code, is_opted_in,
            preferred_order, dnd_start::text, dnd_end::text, config_json, created_at::text, updated_at::text
     FROM recipient_preferences
     WHERE institution_id = $1::uuid
       AND profile_id = $2::uuid
     ORDER BY notification_code NULLS FIRST, preferred_order ASC, channel_type ASC`,
    [actor.institutionId, cleanText(input.userId)]
  );

  return { ok: true, rows: out.rows as Array<Record<string, unknown>> };
}

function ensureSendPermission(permissions: string[]): boolean {
  return hasAnyPermission(permissions, ['notifications.send', 'notifications.manage']);
}

function ensureBroadcastPermission(permissions: string[]): boolean {
  return hasAnyPermission(permissions, ['notifications.broadcast', 'notifications.send', 'notifications.manage']);
}

export async function sendNotification(input: {
  token: string;
  institutionId?: string;
  campusId?: string;
  templateId?: string;
  templateCode?: string;
  languageCode?: string;
  notificationCode?: string;
  title?: string;
  messageBody?: string;
  payloadJson?: Record<string, unknown>;
  variablesJson?: Record<string, unknown>;
  deepLink?: string;
  priority?: string;
  channels?: string[];
  recipientProfileIds?: string[];
  recipientRoleCodes?: string[];
  scheduledAt?: string;
  requiresAck?: boolean;
  isSensitive?: boolean;
}): Promise<
  | {
      ok: true;
      notificationIds: string[];
      queued: number;
      processedNow: number;
    }
  | { ok: false; error: string }
> {
  const actor = await resolveActor({ token: input.token, institutionId: input.institutionId });
  if (!actor.ok) return actor;
  if (!ensureSendPermission(actor.permissions)) {
    return { ok: false, error: 'Not allowed to send notifications' };
  }
  if(input.campusId?!actor.campuses.includes(input.campusId):!actor.wholeSchool)
    return {ok:false,error:'Not allowed to send to this campus'};

  const recipients = await resolveRecipients({
    institutionId: actor.institutionId,
    profileIds: (input.recipientProfileIds || []).map(cleanText),
    roleCodes: (input.recipientRoleCodes || []).map(normalizeRoleCode),
    campusIds: cleanText(input.campusId) ? [cleanText(input.campusId)] : []
  });

  if (!recipients.length) return { ok: false, error: 'No recipients found for selected filters' };

  const channels = normalizeChannels(input.channels).length ? normalizeChannels(input.channels) : DEFAULT_CHANNELS;
  const variables = safeJsonParseObject(input.variablesJson);
  const notificationIds: string[] = [];
  const scheduledAt = toUtcDateTime(input.scheduledAt);

  const channelTemplate = await resolveTemplate({
      institutionId: actor.institutionId,
      campusId: cleanText(input.campusId) || null,
      templateId: cleanText(input.templateId) || undefined,
      templateCode: cleanText(input.templateCode) || undefined,
      languageCode: cleanText(input.languageCode) || 'en-IN',
      channelType: channels[0]
    });

  if(input.templateId&&!channelTemplate)return {ok:false,error:'Not allowed to use this template'};
  for (const recipient of recipients) {
    const titleRaw = cleanText(input.title) || (channelTemplate?.subjectTemplate ? applyTemplate(channelTemplate.subjectTemplate, variables) : 'Notification');
    const bodyRaw = cleanText(input.messageBody) || (channelTemplate ? applyTemplate(channelTemplate.bodyTemplate, variables) : '');
    if (!titleRaw || !bodyRaw) continue;

    const id = await insertNotification({
      institutionId: actor.institutionId,
      campusId: cleanText(input.campusId) || null,
      templateId: cleanText(input.templateId) || null,
      recipient,
      notificationCode: cleanText(input.notificationCode) || undefined,
      title: titleRaw,
      body: bodyRaw,
      payloadJson: safeJsonParseObject(input.payloadJson),
      deepLink: cleanText(input.deepLink),
      channels,
      priority: normalizePriority(input.priority),
      scheduledAt,
      requiresAck: Boolean(input.requiresAck),
      isSensitive: Boolean(input.isSensitive),
      actorProfileId: actor.profileId
    });
    notificationIds.push(id);

    await writeAudit({
      institutionId: actor.institutionId,
      campusId: cleanText(input.campusId) || null,
      notificationId: id,
      actorAccountId: actor.accountId,
      actorProfileId: actor.profileId,
      actionCode: 'NOTIFICATION_CREATE',
      payload: { recipientProfileId: recipient.profileId, channels }
    });
  }

  // Only the queue claimant may send; direct dispatch races the commit listener.
  return {
    ok: true,
    notificationIds,
    queued: notificationIds.length,
    processedNow: 0
  };
}

export async function broadcastNotification(input: {
  token: string;
  institutionId?: string;
  campusIds?: string[];
  roleCodes?: string[];
  profileIds?: string[];
  templateId?: string;
  templateCode?: string;
  languageCode?: string;
  title?: string;
  messageBody?: string;
  payloadJson?: Record<string, unknown>;
  variablesJson?: Record<string, unknown>;
  deepLink?: string;
  priority?: string;
  channels?: string[];
  scheduleAt?: string;
  recurrenceRule?: string;
  requiresAck?: boolean;
  isSensitive?: boolean;
  notificationCode?: string;
}): Promise<
  | { ok: true; broadcastJobId: string; recipientCount: number; notificationCount: number }
  | { ok: false; error: string }
> {
  const actor = await resolveActor({ token: input.token, institutionId: input.institutionId });
  if (!actor.ok) return actor;
  if (!ensureBroadcastPermission(actor.permissions)) {
    return { ok: false, error: 'Not allowed to broadcast notifications' };
  }
  if(input.campusIds?.length?input.campusIds.some(id=>!actor.campuses.includes(id)):!actor.wholeSchool)
    return {ok:false,error:'Not allowed to broadcast to this campus'};

  const recipients = await resolveRecipients({
    institutionId: actor.institutionId,
    profileIds: (input.profileIds || []).map(cleanText),
    roleCodes: (input.roleCodes || []).map(normalizeRoleCode),
    campusIds: (input.campusIds || []).map(cleanText)
  });
  if (!recipients.length) return { ok: false, error: 'No recipients found for broadcast' };

  const channels = normalizeChannels(input.channels).length ? normalizeChannels(input.channels) : DEFAULT_CHANNELS;
  const scheduleAt = toUtcDateTime(input.scheduleAt);
  const template = await resolveTemplate({
    institutionId: actor.institutionId,
    campusId: input.campusIds?.length===1?input.campusIds[0]:null,
    templateId: input.templateId,templateCode:input.templateCode,
    languageCode:input.languageCode,channelType:channels[0]
  });
  if(input.templateId&&!template)return {ok:false,error:'Not allowed to use this template'};

  const job = await db.query(
    `INSERT INTO broadcast_jobs
      (institution_id, campus_id, title, message_body, template_id, deep_link, priority, channels_json, target_filters_json, schedule_at, recurrence_rule, status, total_recipients, created_by_profile_id, updated_by_profile_id, created_at, updated_at)
     VALUES ($1::uuid, $2::uuid, $3, $4, $5::uuid, $6, $7, $8::jsonb, $9::jsonb, $10::timestamptz, $11, 'QUEUED', $12, $13::uuid, $13::uuid, NOW(), NOW())
     RETURNING id::text`,
    [
      actor.institutionId,
      input.campusIds?.length===1?input.campusIds[0]:null,
      cleanText(input.title) || 'Broadcast',
      sanitizeMessage(cleanText(input.messageBody) || ''),
      cleanText(input.templateId) || null,
      cleanText(input.deepLink) || null,
      normalizePriority(input.priority),
      JSON.stringify(channels),
      JSON.stringify({ roleCodes: input.roleCodes || [], campusIds: input.campusIds || [], profileIds: input.profileIds || [] }),
      scheduleAt,
      cleanText(input.recurrenceRule) || null,
      recipients.length,
      actor.profileId
    ]
  );
  const broadcastJobId = String(job.rows[0].id);

  const variables = safeJsonParseObject(input.variablesJson);
  let count = 0;
  for (const recipient of recipients) {
    const title = cleanText(input.title) || (template?.subjectTemplate ? applyTemplate(template.subjectTemplate, variables) : 'Broadcast');
    const body = cleanText(input.messageBody) || (template ? applyTemplate(template.bodyTemplate, variables) : '');
    if (!title || !body) continue;

    await insertNotification({
      institutionId: actor.institutionId,
      campusId: recipient.campusId,
      broadcastJobId,
      templateId: cleanText(input.templateId) || null,
      recipient,
      notificationCode: cleanText(input.notificationCode) || undefined,
      title,
      body,
      payloadJson: safeJsonParseObject(input.payloadJson),
      deepLink: cleanText(input.deepLink),
      channels,
      priority: normalizePriority(input.priority),
      scheduledAt: scheduleAt,
      requiresAck: Boolean(input.requiresAck),
      isSensitive: Boolean(input.isSensitive),
      actorProfileId: actor.profileId
    });
    count += 1;
  }

  await db.query(
    `UPDATE broadcast_jobs
     SET total_recipients = $2,
         status = CASE WHEN $3::timestamptz IS NULL OR $3::timestamptz <= NOW() THEN 'RUNNING' ELSE 'QUEUED' END,
         started_at = CASE WHEN $3::timestamptz IS NULL OR $3::timestamptz <= NOW() THEN NOW() ELSE started_at END,
         updated_at = NOW()
     WHERE id = $1::uuid`,
    [broadcastJobId, count, scheduleAt]
  );

  await writeAudit({
    institutionId: actor.institutionId,
    broadcastJobId,
    actorAccountId: actor.accountId,
    actorProfileId: actor.profileId,
    actionCode: 'BROADCAST_CREATE',
    payload: { recipientCount: count, channels }
  });

  if (!scheduleAt || new Date(scheduleAt).getTime() <= Date.now()) {
    await processNotificationQueue({ limit: Math.min(1000, count + 20),scope:actor,broadcastJobId });
    await db.query(
      `UPDATE broadcast_jobs
       SET status = CASE WHEN failed_count > 0 THEN 'PARTIAL' ELSE 'COMPLETED' END,
           completed_at = NOW(),
           updated_at = NOW()
       WHERE id = $1::uuid`,
      [broadcastJobId]
    );
  }

  return { ok: true, broadcastJobId, recipientCount: recipients.length, notificationCount: count };
}

export async function getNotificationStatus(input: {
  token: string;
  id: string;
}): Promise<
  | { ok: true; notification: Record<string, unknown>; deliveries: Array<Record<string, unknown>>; acknowledgements: Array<Record<string, unknown>> }
  | { ok: false; error: string }
> {
  const actor = await resolveActor({ token: input.token });
  if (!actor.ok) return actor;
  if (!hasAnyPermission(actor.permissions, ['notifications.reports.view', 'notifications.manage', 'notifications.send'])) {
    return { ok: false, error: 'Not allowed to view notification status' };
  }

  const notificationId = cleanText(input.id);
  const main = await db.query(
    `SELECT
       n.id::text,
       n.institution_id::text,
       n.campus_id::text,
       n.profile_id::text,
       n.notification_code,
       n.title,
       n.message_body,
       n.deep_link,
       n.channels_json,
       n.current_channel,
       n.priority,
       n.status,
       n.scheduled_at::text,
       n.sent_at::text,
       n.delivered_at::text,
       n.acked_at::text,
       n.retry_count,
       n.error_message,
       p.display_name AS recipient_name
     FROM notifications n
     LEFT JOIN auth_profiles p ON p.id = n.profile_id
     WHERE n.id = $1::uuid
       AND n.institution_id = $2::uuid
       AND ($3 OR n.campus_id=ANY($4::uuid[]))
     LIMIT 1`,
    [notificationId,actor.institutionId,actor.wholeSchool,actor.campuses]
  );
  if (!main.rowCount) return { ok: false, error: 'Notification not found' };

  const deliveries = await db.query(
    `SELECT id::text, channel_type, provider_code, provider_message_id, attempt_no, status, error_code, error_message, metadata_json, created_at::text
     FROM channel_delivery_logs
     WHERE notification_id = $1::uuid
     ORDER BY attempt_no ASC, created_at ASC`,
    [notificationId]
  );

  const acks = await db.query(
    `SELECT id::text, profile_id::text, ack_status, acked_at::text, ack_note, created_at::text, updated_at::text
     FROM acknowledgements
     WHERE notification_id = $1::uuid
     ORDER BY created_at ASC`,
    [notificationId]
  );

  return {
    ok: true,
    notification: main.rows[0] as Record<string, unknown>,
    deliveries: deliveries.rows as Array<Record<string, unknown>>,
    acknowledgements: acks.rows as Array<Record<string, unknown>>
  };
}

export async function getNotificationReports(input: {
  token: string;
  institutionId?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: string;
  channel?: string;
  page?: number;
  pageSize?: number;
}): Promise<
  | {
      ok: true;
      summary: {
        total: number;
        delivered: number;
        sent: number;
        failed: number;
        ackPending: number;
        acked: number;
      };
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      rows: Array<Record<string, unknown>>;
    }
  | { ok: false; error: string }
> {
  const actor = await resolveActor({ token: input.token, institutionId: input.institutionId });
  if (!actor.ok) return actor;
  if (!hasAnyPermission(actor.permissions, ['notifications.reports.view', 'notifications.manage'])) {
    return { ok: false, error: 'Not allowed to view notification reports' };
  }

  const params: unknown[] = [actor.institutionId,actor.wholeSchool,actor.campuses];
  const where: string[] = ['n.institution_id = $1::uuid','($2 OR n.campus_id=ANY($3::uuid[]))'];
  const from = cleanText(input.dateFrom);
  if (from) {
    params.push(from);
    where.push(`n.created_at::date >= $${params.length}::date`);
  }
  const to = cleanText(input.dateTo);
  if (to) {
    params.push(to);
    where.push(`n.created_at::date <= $${params.length}::date`);
  }
  const status = cleanText(input.status).toUpperCase();
  if (status) {
    params.push(status);
    where.push(`n.status = $${params.length}`);
  }
  const channel = cleanText(input.channel).toUpperCase();
  if (channel) {
    params.push(channel);
    where.push(`(n.current_channel = $${params.length} OR EXISTS (
      SELECT 1 FROM channel_delivery_logs cdl WHERE cdl.notification_id = n.id AND cdl.channel_type = $${params.length}
    ))`);
  }

  const whereSql = where.join(' AND ');
  const summary = await db.query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status = 'DELIVERED')::int AS delivered,
       COUNT(*) FILTER (WHERE status = 'SENT')::int AS sent,
       COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed,
       COUNT(*) FILTER (WHERE status = 'ACK_PENDING')::int AS ack_pending,
       COUNT(*) FILTER (WHERE status = 'ACKED')::int AS acked
     FROM notifications n
     WHERE ${whereSql}`,
    params
  );

  const page = Math.max(1, Number(input.page || 1));
  const pageSize = Math.max(5, Math.min(100, Number(input.pageSize || 20)));
  const offset = (page - 1) * pageSize;

  const count = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM notifications n
     WHERE ${whereSql}`,
    params
  );
  const total = Number(count.rows[0]?.total || 0);

  const listParams = [...params, pageSize, offset];
  const rows = await db.query(
    `SELECT
       n.id::text,
       n.profile_id::text,
       p.display_name,
       n.notification_code,
       n.title,
       n.current_channel,
       n.priority,
       n.status,
       n.scheduled_at::text,
       n.sent_at::text,
       n.delivered_at::text,
       n.acked_at::text,
       n.retry_count,
       n.created_at::text
     FROM notifications n
     LEFT JOIN auth_profiles p ON p.id = n.profile_id
     WHERE ${whereSql}
     ORDER BY n.created_at DESC
     LIMIT $${listParams.length - 1}
     OFFSET $${listParams.length}`,
    listParams
  );

  return {
    ok: true,
    summary: {
      total: Number(summary.rows[0]?.total || 0),
      delivered: Number(summary.rows[0]?.delivered || 0),
      sent: Number(summary.rows[0]?.sent || 0),
      failed: Number(summary.rows[0]?.failed || 0),
      ackPending: Number(summary.rows[0]?.ack_pending || 0),
      acked: Number(summary.rows[0]?.acked || 0)
    },
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: rows.rows as Array<Record<string, unknown>>
  };
}

export async function acknowledgeNotification(input: {
  token: string;
  notificationId: string;
  ackStatus?: 'ACKED' | 'REJECTED';
  ackNote?: string;
}): Promise<{ ok: true; notificationId: string; ackStatus: string } | { ok: false; error: string }> {
  const actor = await resolveActor({ token: input.token });
  if (!actor.ok) return actor;

  const notificationId = cleanText(input.notificationId);
  if (!notificationId) return { ok: false, error: 'notificationId is required' };

  const status = input.ackStatus === 'REJECTED' ? 'REJECTED' : 'ACKED';
  const out = await db.query(
    `WITH owned AS (UPDATE acknowledgements
     SET ack_status = $2,
         acked_at = NOW(),
         ack_note = $3,
         updated_at = NOW()
     WHERE notification_id = $1::uuid
       AND profile_id = $4::uuid
       AND institution_id=$5 AND EXISTS (SELECT FROM notifications WHERE id=$1 AND profile_id=$4
          AND institution_id=$5 AND (campus_id IS NULL OR campus_id=ANY($6::uuid[])))
     RETURNING notification_id)
     UPDATE notifications
     SET status = CASE WHEN $2 = 'ACKED' THEN 'ACKED' ELSE status END,
         acked_at = CASE WHEN $2 = 'ACKED' THEN NOW() ELSE acked_at END,
         updated_at = NOW()
     WHERE id IN (SELECT notification_id FROM owned) AND profile_id=$4 AND institution_id=$5`,
    [notificationId,status,cleanText(input.ackNote)||null,actor.profileId,actor.institutionId,actor.campuses]
  );
  if(!out.rowCount)return {ok:false,error:'Not allowed to acknowledge this notification'};

  await writeAudit({
    institutionId: actor.institutionId,
    notificationId,
    actorAccountId: actor.accountId,
    actorProfileId: actor.profileId,
    actionCode: 'NOTIFICATION_ACK',
    payload: { ackStatus: status }
  });

  return { ok: true, notificationId, ackStatus: status };
}

export async function handleDeliveryCallback(input: {
  providerCode: string;
  providerMessageId: string;
  status: 'DELIVERED' | 'FAILED' | 'SENT';
  errorCode?: string;
  errorMessage?: string;
  callbackPayload?: Record<string, unknown>;
}): Promise<{ ok: true; notificationId: string | null } | { ok: false; error: string }> {
  const providerCode = cleanText(input.providerCode);
  const providerMessageId = cleanText(input.providerMessageId);
  if (!providerCode || !providerMessageId) return { ok: false, error: 'providerCode and providerMessageId are required' };

  const lookup = await db.query(
    `SELECT id::text, institution_id::text, notification_id::text, profile_id::text, channel_type, COALESCE(attempt_no, 1) AS attempt_no
     FROM channel_delivery_logs
     WHERE provider_code = $1
       AND provider_message_id = $2
     ORDER BY created_at DESC
     LIMIT 1`,
    [providerCode, providerMessageId]
  );
  if (!lookup.rowCount) return { ok: true, notificationId: null };
  const row = lookup.rows[0] as any;

  await db.query(
    `INSERT INTO channel_delivery_logs
      (institution_id, notification_id, profile_id, channel_type, provider_code, provider_message_id, attempt_no, status, error_code, error_message, callback_payload, metadata_json, created_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, 'CALLBACK_RECEIVED', $8, $9, $10::jsonb, '{}'::jsonb, NOW())`,
    [
      row.institution_id,
      row.notification_id,
      row.profile_id || null,
      row.channel_type,
      providerCode,
      providerMessageId,
      Number(row.attempt_no || 1),
      cleanText(input.errorCode) || null,
      cleanText(input.errorMessage) || null,
      JSON.stringify(safeJsonParseObject(input.callbackPayload))
    ]
  );

  const normalized = cleanText(input.status).toUpperCase();
  if (normalized === 'DELIVERED') {
    await db.query(
      `UPDATE notifications
       SET status = CASE WHEN status = 'ACK_PENDING' THEN status ELSE 'DELIVERED' END,
           delivered_at = NOW(),
           updated_at = NOW()
       WHERE id = $1::uuid`,
      [row.notification_id]
    );
  } else if (normalized === 'FAILED') {
    await db.query(
      `UPDATE notifications
       SET status = 'FAILED',
           error_message = COALESCE($2, error_message),
           updated_at = NOW()
       WHERE id = $1::uuid`,
      [row.notification_id, cleanText(input.errorMessage) || null]
    );
  } else {
    await db.query(
      `UPDATE notifications
       SET status = CASE WHEN status IN ('DELIVERED', 'ACK_PENDING', 'ACKED') THEN status ELSE 'SENT' END,
           sent_at = COALESCE(sent_at, NOW()),
           updated_at = NOW()
       WHERE id = $1::uuid`,
      [row.notification_id]
    );
  }

  return { ok: true, notificationId: String(row.notification_id || '') || null };
}

export async function previewTemplate(input: {
  token: string;
  institutionId?: string;
  templateId?: string;
  templateCode?: string;
  languageCode?: string;
  channelType: ChannelType;
  variablesJson?: Record<string, unknown>;
}): Promise<
  | { ok: true; subject: string; body: string }
  | { ok: false; error: string }
> {
  const actor = await resolveActor({ token: input.token, institutionId: input.institutionId });
  if (!actor.ok) return actor;
  if (!hasAnyPermission(actor.permissions, ['notifications.templates.manage', 'notifications.send', 'notifications.broadcast', 'notifications.manage'])) {
    return { ok: false, error: 'Not allowed to preview template' };
  }

  const template = await resolveTemplate({
    institutionId: actor.institutionId,
    previewCampuses:actor.campuses,
    templateId: cleanText(input.templateId) || undefined,
    templateCode: cleanText(input.templateCode) || undefined,
    languageCode: cleanText(input.languageCode) || 'en-IN',
    channelType: input.channelType
  });
  if (!template) return { ok: false, error: 'Template not found' };

  const vars = safeJsonParseObject(input.variablesJson);
  return {
    ok: true,
    subject: template.subjectTemplate ? applyTemplate(template.subjectTemplate, vars) : '',
    body: applyTemplate(template.bodyTemplate, vars)
  };
}
