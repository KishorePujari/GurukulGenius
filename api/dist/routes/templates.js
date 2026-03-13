import { Router } from 'express';
import { z } from 'zod';
import { sendZodValidationError } from '../utils/http-errors.js';
import { listTemplates, previewTemplate, upsertTemplate } from '../services/notification-center-service.js';
export const templatesRouter = Router();
const upsertSchema = z.object({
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
templatesRouter.post('/', async (req, res) => {
    const parsed = upsertSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await upsertTemplate(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const listSchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional(),
    channelType: z.string().optional(),
    languageCode: z.string().optional(),
    includeInactive: z.union([z.literal('true'), z.literal('false')]).optional()
});
templatesRouter.get('/', async (req, res) => {
    const parsed = listSchema.safeParse(req.query);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'query');
    const out = await listTemplates({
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
const previewSchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional(),
    templateId: z.string().uuid().optional(),
    templateCode: z.string().min(2).max(100).optional(),
    languageCode: z.string().max(12).optional(),
    channelType: z.enum(['IN_APP', 'PUSH', 'SMS', 'EMAIL', 'WHATSAPP', 'IVR']),
    variablesJson: z.record(z.any()).optional()
});
templatesRouter.post('/preview', async (req, res) => {
    const parsed = previewSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await previewTemplate(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
