import { Router } from 'express';
import { z } from 'zod';
import { sendZodValidationError } from '../utils/http-errors.js';
import { getRecipientPreferences, upsertRecipientPreferences } from '../services/notification-center-service.js';
export const recipientPreferencesRouter = Router();
const upsertSchema = z.object({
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
recipientPreferencesRouter.post('/', async (req, res) => {
    const parsed = upsertSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const out = await upsertRecipientPreferences(parsed.data);
    if (!out.ok) {
        const status = out.error.includes('Not allowed') ? 403 : 400;
        return res.status(status).json(out);
    }
    return res.json(out);
});
const listSchema = z.object({
    token: z.string().min(10),
    institutionId: z.string().uuid().optional()
});
recipientPreferencesRouter.get('/:userId', async (req, res) => {
    const parsed = listSchema.safeParse(req.query);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'query');
    const out = await getRecipientPreferences({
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
