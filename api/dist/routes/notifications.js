import { Router } from 'express';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import { getCommunicationThreadMessages, getNotificationCatalog, listCommunicationInbox, listReminderRules, listInstitutionNotificationPolicies, listResolvedNotificationPreferences, listSoftwareNotificationPolicies, markCommunicationThreadRead, registerNotificationDeviceToken, runReminderRulesNow, sendCommunicationMessage, sendSosAlert, upsertInstitutionNotificationPolicy, upsertReminderRule, upsertSoftwareNotificationPolicy, updateUserNotificationPreferences } from '../services/notifications-service.js';
import { acknowledgeNotification as acknowledgeNotificationV2, broadcastNotification as broadcastNotificationV2, getNotificationHealthAsActor, getNotificationReports as getNotificationReportsV2, getNotificationStatus as getNotificationStatusV2, getRecipientPreferences as getRecipientPreferencesV2, handleDeliveryCallback as handleDeliveryCallbackV2, listTemplates as listTemplatesV2, processNotificationQueueAsActor, previewTemplate as previewTemplateV2, sendNotification as sendNotificationV2, upsertRecipientPreferences as upsertRecipientPreferencesV2, upsertTemplate as upsertTemplateV2 } from '../services/notification-center-service.js';
import { runCommunicationScenarios } from '../services/notification-scenarios-service.js';
import { verifyWebhookSignature } from '../utils/webhook-signature.js';
import { env } from '../config.js';
import { requireModuleAccess } from './_authz.js';
export const notificationsRouter = Router();
notificationsRouter.get('/', (_req, res) => {
    res.json({ ok: true, module: 'notifications', message: 'ready' });
});
notificationsRouter.get('/status', async (req, res) => {
    const gate = await requireModuleAccess(req, res, {
        moduleName: 'notifications',
        viewAnyOf: ['notifications.view', 'notifications.manage', 'access_control.manage'],
        manageAnyOf: ['notifications.manage', 'access_control.manage']
    });
    if (!gate)
        return;
    return res.json({
        ok: true,
        module: 'notifications',
        message: 'ready',
        canManage: gate.canManage
    });
});
const policyModeSchema = z.enum(['INHERIT', 'MANDATORY_ON', 'MANDATORY_OFF', 'USER_CONTROLLED']);
function cleanText(value) {
    return String(value || '').trim();
}
function resolveToken(req) {
    const authHeader = String(req.headers.authorization || '').trim();
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    return bearer || String(req.query.token || '').trim();
}
notificationsRouter.get('/catalog', async (_req, res) => {
    const out = await getNotificationCatalog();
    return res.json(out);
});
notificationsRouter.get('/preferences', async (req, res) => {
    const token = resolveToken(req);
    if (!token)
        return sendBadRequest(res, 'Token is required', 'token');
    const out = await listResolvedNotificationPreferences({ token });
    if (!out.ok)
        return res.status(401).json(out);
    return res.json(out);
});
const preferencePatchSchema = z.object({
    notificationCode: z.string().min(1),
    enabled: z.boolean()
});
const preferenceUpdateSchema = z.object({
    token: z.string().min(10),
    updates: z.array(preferencePatchSchema).min(1)
});
notificationsRouter.patch('/preferences', async (req, res) => {
    const parsed = preferenceUpdateSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await updateUserNotificationPreferences(parsed.data);
    if (!out.ok)
        return res.status(401).json(out);
    return res.json(out);
});
notificationsRouter.get('/institution/policies', async (req, res) => {
    const token = resolveToken(req);
    if (!token)
        return sendBadRequest(res, 'Token is required', 'token');
    const out = await listInstitutionNotificationPolicies({ token });
    if (!out.ok)
        return res.status(401).json(out);
    return res.json(out);
});
notificationsRouter.get('/software/policies', async (req, res) => {
    const token = resolveToken(req);
    if (!token)
        return sendBadRequest(res, 'Token is required', 'token');
    const out = await listSoftwareNotificationPolicies({ token });
    if (!out.ok)
        return res.status(401).json(out);
    return res.json(out);
});
const institutionPolicyUpsertSchema = z.object({
    token: z.string().min(10),
    notificationCode: z.string().min(1),
    roleCode: z.string().min(1).optional(),
    policyMode: policyModeSchema,
    defaultEnabledOverride: z.boolean().nullable().optional()
});
notificationsRouter.put('/institution/policies', async (req, res) => {
    const parsed = institutionPolicyUpsertSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await upsertInstitutionNotificationPolicy(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 401;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const softwarePolicyUpsertSchema = z.object({
    token: z.string().min(10),
    notificationCode: z.string().min(1),
    roleCode: z.string().min(1).optional(),
    policyMode: policyModeSchema,
    defaultEnabledOverride: z.boolean().nullable().optional()
});
notificationsRouter.put('/software/policies', async (req, res) => {
    const parsed = softwarePolicyUpsertSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await upsertSoftwareNotificationPolicy(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 401;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const inboxQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(5).max(100).optional(),
    includeArchived: z.union([z.literal('true'), z.literal('false')]).optional()
});
notificationsRouter.get('/inbox', async (req, res) => {
    const token = resolveToken(req);
    if (!token)
        return sendBadRequest(res, 'Token is required', 'token');
    const parsed = inboxQuerySchema.safeParse(req.query);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'query');
    const out = await listCommunicationInbox({
        token,
        page: parsed.data.page,
        pageSize: parsed.data.pageSize,
        includeArchived: parsed.data.includeArchived === 'true'
    });
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 401;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const threadMessagesQuerySchema = z.object({
    threadId: z.string().uuid(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(10).max(200).optional()
});
notificationsRouter.get('/thread/messages', async (req, res) => {
    const token = resolveToken(req);
    if (!token)
        return sendBadRequest(res, 'Token is required', 'token');
    const parsed = threadMessagesQuerySchema.safeParse(req.query);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'query');
    const out = await getCommunicationThreadMessages({
        token,
        threadId: parsed.data.threadId,
        page: parsed.data.page,
        pageSize: parsed.data.pageSize
    });
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const markReadSchema = z.object({
    token: z.string().min(10),
    threadId: z.string().uuid()
});
notificationsRouter.patch('/thread/read', async (req, res) => {
    const parsed = markReadSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await markCommunicationThreadRead(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const sendMessageSchema = z.object({
    token: z.string().min(10),
    title: z.string().min(2).max(180),
    body: z.string().min(2).max(4000),
    threadType: z.enum(['ANNOUNCEMENT', 'HOMEWORK', 'CIRCULAR', 'DIRECT', 'SYSTEM']).optional(),
    messageType: z.enum(['TEXT', 'HOMEWORK', 'CIRCULAR', 'SYSTEM']).optional(),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
    campusId: z.string().uuid().optional(),
    targetRoles: z.array(z.string().min(2).max(80)).max(50).optional(),
    targetProfileIds: z.array(z.string().uuid()).max(300).optional(),
    notificationCode: z.string().min(2).max(80).optional(),
    attachmentsJson: z.array(z.any()).max(40).optional(),
    metaJson: z.record(z.any()).optional()
});
notificationsRouter.post('/thread/send', async (req, res) => {
    const parsed = sendMessageSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await sendCommunicationMessage(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const deviceTokenSchema = z.object({
    token: z.string().min(10),
    platform: z.enum(['ANDROID', 'IOS', 'WEB']),
    deviceToken: z.string().min(20).max(4000),
    appVersion: z.string().max(80).optional(),
    deviceMetaJson: z.record(z.any()).optional()
});
notificationsRouter.put('/device-token', async (req, res) => {
    const parsed = deviceTokenSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await registerNotificationDeviceToken(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Token') ? 401 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const reminderQuerySchema = z.object({
    campusId: z.string().uuid().optional()
});
notificationsRouter.get('/reminder-rules', async (req, res) => {
    const token = resolveToken(req);
    if (!token)
        return sendBadRequest(res, 'Token is required', 'token');
    const parsed = reminderQuerySchema.safeParse(req.query);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'query');
    const out = await listReminderRules({
        token,
        campusId: parsed.data.campusId
    });
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 401;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const reminderUpsertSchema = z.object({
    token: z.string().min(10),
    ruleId: z.string().uuid().optional(),
    campusId: z.string().uuid().optional(),
    ruleCode: z.string().min(2).max(100),
    ruleName: z.string().min(2).max(200),
    ruleType: z.enum(['ATTENDANCE_REMINDER', 'ATTENDANCE_OVERDUE', 'PICKUP_REMINDER', 'CUSTOM']),
    triggerTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
    notifyMinutesBefore: z.coerce.number().int().min(0).max(240).optional(),
    targetRoles: z.array(z.string().min(2).max(80)).max(50).optional(),
    targetProfileIds: z.array(z.string().uuid()).max(300).optional(),
    isEnabled: z.boolean().optional(),
    configJson: z.record(z.any()).optional()
});
notificationsRouter.put('/reminder-rules', async (req, res) => {
    const parsed = reminderUpsertSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await upsertReminderRule(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const runNowSchema = z.object({
    token: z.string().min(10),
    campusId: z.string().uuid().optional()
});
notificationsRouter.post('/reminder-rules/run-now', async (req, res) => {
    const parsed = runNowSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await runReminderRulesNow(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const sosSendSchema = z.object({
    token: z.string().min(10),
    message: z.string().min(6).max(2000),
    campusId: z.string().uuid().optional(),
    studentId: z.string().uuid().optional(),
    targetRoles: z.array(z.string().min(2).max(80)).max(50).optional(),
    targetProfileIds: z.array(z.string().uuid()).max(300).optional(),
    pickupRequired: z.boolean().optional()
});
notificationsRouter.post('/sos/send', async (req, res) => {
    const parsed = sosSendSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await sendSosAlert(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const sendSchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional(),
    campusId: z.string().uuid().optional(),
    templateId: z.string().uuid().optional(),
    templateCode: z.string().min(2).max(100).optional(),
    languageCode: z.string().min(2).max(12).optional(),
    notificationCode: z.string().min(2).max(80).optional(),
    title: z.string().min(1).max(180).optional(),
    messageBody: z.string().min(1).max(4000).optional(),
    payloadJson: z.record(z.any()).optional(),
    variablesJson: z.record(z.any()).optional(),
    deepLink: z.string().max(500).optional(),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
    channels: z.array(z.enum(['IN_APP', 'PUSH', 'SMS', 'EMAIL', 'WHATSAPP', 'IVR'])).max(10).optional(),
    recipientProfileIds: z.array(z.string().uuid()).max(5000).optional(),
    recipientRoleCodes: z.array(z.string().min(2).max(80)).max(100).optional(),
    scheduledAt: z.string().optional(),
    requiresAck: z.boolean().optional(),
    isSensitive: z.boolean().optional()
});
notificationsRouter.post('/send', async (req, res) => {
    const parsed = sendSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await sendNotificationV2(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const broadcastSchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional(),
    campusIds: z.array(z.string().uuid()).max(200).optional(),
    roleCodes: z.array(z.string().min(2).max(80)).max(100).optional(),
    profileIds: z.array(z.string().uuid()).max(5000).optional(),
    templateId: z.string().uuid().optional(),
    templateCode: z.string().min(2).max(100).optional(),
    languageCode: z.string().min(2).max(12).optional(),
    title: z.string().min(1).max(180).optional(),
    messageBody: z.string().min(1).max(4000).optional(),
    payloadJson: z.record(z.any()).optional(),
    variablesJson: z.record(z.any()).optional(),
    deepLink: z.string().max(500).optional(),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
    channels: z.array(z.enum(['IN_APP', 'PUSH', 'SMS', 'EMAIL', 'WHATSAPP', 'IVR'])).max(10).optional(),
    scheduleAt: z.string().optional(),
    recurrenceRule: z.string().max(200).optional(),
    requiresAck: z.boolean().optional(),
    isSensitive: z.boolean().optional(),
    notificationCode: z.string().min(2).max(80).optional()
});
notificationsRouter.post('/broadcast', async (req, res) => {
    const parsed = broadcastSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await broadcastNotificationV2(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const reportsQuerySchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional(),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
    status: z.string().optional(),
    channel: z.string().optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(5).max(100).optional()
});
notificationsRouter.get('/reports', async (req, res) => {
    const parsed = reportsQuerySchema.safeParse(req.query);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'query');
    const out = await getNotificationReportsV2(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const templateUpsertSchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional(),
    campusId: z.string().uuid().optional(),
    templateId: z.string().uuid().optional(),
    templateCode: z.string().min(2).max(100),
    templateName: z.string().min(2).max(160),
    moduleCode: z.string().max(80).optional(),
    eventCode: z.string().max(80).optional(),
    languageCode: z.string().max(12).optional(),
    channelType: z.enum(['IN_APP', 'PUSH', 'SMS', 'EMAIL', 'WHATSAPP', 'IVR']),
    subjectTemplate: z.string().max(500).optional(),
    bodyTemplate: z.string().min(1).max(10000),
    variablesJson: z.array(z.any()).max(300).optional(),
    renderConfigJson: z.record(z.any()).optional(),
    isActive: z.boolean().optional()
});
notificationsRouter.post('/templates', async (req, res) => {
    const parsed = templateUpsertSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await upsertTemplateV2(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const templatesListQuerySchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional(),
    channelType: z.string().optional(),
    languageCode: z.string().optional(),
    includeInactive: z.union([z.literal('true'), z.literal('false')]).optional()
});
notificationsRouter.get('/templates', async (req, res) => {
    const parsed = templatesListQuerySchema.safeParse(req.query);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'query');
    const out = await listTemplatesV2({
        token: parsed.data.token,
        institutionId: parsed.data.institutionId,
        channelType: parsed.data.channelType,
        languageCode: parsed.data.languageCode,
        includeInactive: parsed.data.includeInactive === 'true'
    });
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const templatePreviewSchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional(),
    templateId: z.string().uuid().optional(),
    templateCode: z.string().min(2).max(100).optional(),
    languageCode: z.string().max(12).optional(),
    channelType: z.enum(['IN_APP', 'PUSH', 'SMS', 'EMAIL', 'WHATSAPP', 'IVR']),
    variablesJson: z.record(z.any()).optional()
});
notificationsRouter.post('/templates/preview', async (req, res) => {
    const parsed = templatePreviewSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await previewTemplateV2(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const recipientPreferencesSchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional(),
    profileId: z.string().uuid(),
    preferences: z.array(z.object({
        channelType: z.enum(['IN_APP', 'PUSH', 'SMS', 'EMAIL', 'WHATSAPP', 'IVR']),
        notificationCode: z.string().max(80).optional(),
        isOptedIn: z.boolean(),
        preferredOrder: z.coerce.number().int().min(1).max(200).optional(),
        dndStart: z.string().optional(),
        dndEnd: z.string().optional(),
        configJson: z.record(z.any()).optional()
    })).min(1).max(60)
});
notificationsRouter.post('/recipient_preferences', async (req, res) => {
    const parsed = recipientPreferencesSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await upsertRecipientPreferencesV2(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const recipientPrefQuerySchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional()
});
notificationsRouter.get('/recipient_preferences/:userId', async (req, res) => {
    const parsed = recipientPrefQuerySchema.safeParse(req.query);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'query');
    const out = await getRecipientPreferencesV2({
        token: parsed.data.token,
        institutionId: parsed.data.institutionId,
        userId: String(req.params.userId || '')
    });
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const ackSchema = z.object({
    token: z.string().min(10),
    notificationId: z.string().uuid(),
    ackStatus: z.enum(['ACKED', 'REJECTED']).optional(),
    ackNote: z.string().max(1000).optional()
});
notificationsRouter.post('/acknowledge', async (req, res) => {
    const parsed = ackSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await acknowledgeNotificationV2(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
notificationsRouter.get('/:id/status', async (req, res) => {
    const token = resolveToken(req);
    const id = String(req.params.id || '').trim();
    if (!token)
        return sendBadRequest(res, 'Token is required', 'token');
    if (!id)
        return res.status(400).json({ ok: false, error: 'Notification id is required' });
    const out = await getNotificationStatusV2({ token, id });
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 404;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const callbackSchema = z.object({
    providerCode: z.string().min(2).max(120),
    providerMessageId: z.string().min(2).max(300),
    status: z.enum(['DELIVERED', 'FAILED', 'SENT']),
    errorCode: z.string().max(120).optional(),
    errorMessage: z.string().max(2000).optional(),
    callbackPayload: z.record(z.any()).optional()
});
notificationsRouter.post('/callbacks/delivery', async (req, res) => {
    const secret = cleanText(env.WEBHOOK_SIGNATURE_SECRET);
    const signatureHeader = cleanText(req.header('x-gg-signature'));
    if (secret) {
        const verified = verifyWebhookSignature({
            signatureHeader,
            secret,
            payload: req.body,
            maxAgeSeconds: 600
        });
        if (!verified)
            return res.status(401).json({ ok: false, error: 'Invalid callback signature' });
    }
    const parsed = callbackSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await handleDeliveryCallbackV2(parsed.data);
    if (!out.ok)
        return res.status(400).json(out);
    return res.json(out);
});
const scenarioRunSchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional(),
    scenarioCodes: z.array(z.string().min(2).max(80)).optional(),
    dryRun: z.boolean().optional()
});
notificationsRouter.post('/scenarios/run-now', async (req, res) => {
    const parsed = scenarioRunSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await runCommunicationScenarios(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 401;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const queueProcessSchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(500).optional()
});
notificationsRouter.post('/queue/process', async (req, res) => {
    const parsed = queueProcessSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await processNotificationQueueAsActor(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 401;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const healthQuerySchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional()
});
notificationsRouter.get('/health', async (req, res) => {
    const parsed = healthQuerySchema.safeParse(req.query);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'query');
    const out = await getNotificationHealthAsActor(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 401;
        return res.status(status).json(out);
    }
    return res.json(out);
});
