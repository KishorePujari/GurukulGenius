import { Router } from 'express';
import { z } from 'zod';
import { sendBadRequest, sendZodValidationError } from '../utils/http-errors.js';
import { requireModuleAccess, resolveToken } from './_authz.js';
import { listMasterCatalog, listMasterRoleOptions, mastersServiceHealth, upsertMasterCatalog } from '../services/masters-service.js';
export const mastersRouter = Router();
const typeSchema = z.enum(['boards', 'countries', 'states', 'courses', 'departments', 'designations', 'subjects', 'qualifications', 'roles']);
const listSchema = z.object({
    type: typeSchema,
    institutionId: z.string().uuid().optional(),
    countryCode: z.string().max(10).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(5).max(100).optional(),
    search: z.string().max(200).optional(),
    isActive: z.enum(['true', 'false']).optional()
});
const upsertSchema = z.object({
    token: z.string().min(10).optional(),
    type: typeSchema,
    id: z.string().uuid().optional(),
    institutionId: z.string().uuid().optional(),
    code: z.string().max(80).optional(),
    name: z.string().max(160).optional(),
    roleName: z.string().max(160).optional(),
    roleScope: z.string().max(30).optional(),
    countryCode: z.string().max(10).optional(),
    description: z.string().max(600).optional(),
    qualificationLevel: z.string().max(30).optional(),
    sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
    isActive: z.boolean().optional(),
    defaultRoleCodes: z.array(z.string().min(1).max(60)).max(100).optional()
});
function statusFromError(error) {
    const text = String(error || '').toLowerCase();
    if (text.includes('not allowed') || text.includes('not authorized'))
        return 403;
    if (text.includes('expired') || text.includes('token') || text.includes('unauthorized'))
        return 401;
    if (text.includes('required') || text.includes('valid'))
        return 400;
    return 400;
}
mastersRouter.get('/', async (req, res) => {
    const gate = await requireModuleAccess(req, res, {
        moduleName: 'masters',
        viewAnyOf: ['masters.view', 'masters.manage', 'access_control.manage'],
        manageAnyOf: ['masters.manage', 'access_control.manage']
    });
    if (!gate)
        return;
    const health = await mastersServiceHealth();
    res.json({
        ...health,
        canManage: gate.canManage
    });
});
mastersRouter.get('/catalog', async (req, res) => {
    const token = resolveToken(req);
    if (!token)
        return sendBadRequest(res, 'Token is required', 'token');
    const parsed = listSchema.safeParse(req.query);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'query');
    const out = await listMasterCatalog({
        token,
        type: parsed.data.type,
        institutionId: parsed.data.institutionId,
        countryCode: parsed.data.countryCode,
        page: parsed.data.page,
        pageSize: parsed.data.pageSize,
        search: parsed.data.search,
        isActive: parsed.data.isActive === undefined ? undefined : parsed.data.isActive === 'true'
    });
    if (!out.ok)
        return res.status(statusFromError(out.error)).json(out);
    return res.json(out);
});
mastersRouter.post('/catalog/upsert', async (req, res) => {
    const parsed = upsertSchema.safeParse(req.body);
    if (!parsed.success)
        return sendZodValidationError(res, parsed.error, 'body');
    const token = String(parsed.data.token || resolveToken(req) || '').trim();
    if (!token)
        return sendBadRequest(res, 'Token is required', 'token');
    const out = await upsertMasterCatalog({
        ...parsed.data,
        token
    });
    if (!out.ok)
        return res.status(statusFromError(out.error)).json(out);
    return res.json(out);
});
async function listRolesOptionsHandler(req, res) {
    const token = resolveToken(req);
    if (!token) {
        sendBadRequest(res, 'Token is required', 'token');
        return;
    }
    const out = await listMasterRoleOptions({ token });
    if (!out.ok) {
        res.status(statusFromError(out.error)).json(out);
        return;
    }
    res.json(out);
}
mastersRouter.get('/roles/options', async (req, res) => {
    await listRolesOptionsHandler(req, res);
});
mastersRouter.get('/roles', async (req, res) => {
    await listRolesOptionsHandler(req, res);
});
