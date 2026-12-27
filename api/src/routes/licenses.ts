import { Router } from 'express';
import { z } from 'zod';
import { billing } from '../services/billing.js';
import {usage} from '../repositories/storage-admin.js';
import { contracts } from '../repositories/licenses.js';
import { SetupConflict } from '../repositories/onboarding.js';
import { canLicense,licenseSchema,updateLicense } from '../services/licenses.js';
import { resolveTenantAccessFromToken } from '../services/tenant-access-service.js';

export const licenses = Router();
licenses.post('/:action',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const fail = (status:number,error:string)=>res.status(status).json({ok:false,error});
  try {
    const auth = await resolveTenantAccessFromToken({token:req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||''});
    if (!auth.ok || !canLicense(auth.access)) return fail(403,'Company license permission required.');
    if(req.params.action==='storage')return res.json({ok:true,...await usage(auth.access,req.body)});
    if (req.params.action==='list') {
      const {search,page} = z.object({search:z.string().trim().max(120),page:z.number().int().positive().max(100000)}).parse(req.body);
      const rows = await contracts(search,page);
      return res.json({ok:true,rows:rows.slice(0,20),more:rows.length>20});
    }
    if (['billing','rates','generate','checkout'].includes(req.params.action)) {
      return res.json({ok:true,...await billing(auth.access,req.params.action,req.body)});
    }
    if (req.params.action!=='save') return fail(404,'Unknown action.');
    await updateLicense(auth.access,licenseSchema.parse(req.body));
    return res.json({ok:true});
  } catch(error) {
    if (error instanceof SetupConflict) return fail(409,error.message);
    if (error instanceof z.ZodError) return fail(400,'Invalid plan details.');
    console.error('license_failed',{code:(error as {code?:string}).code});
    return fail(503,'Licensing unavailable.');
  }
});
