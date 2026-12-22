import {Router} from 'express';
import {ZodError} from 'zod';
import {procurement} from '../services/procurement.js';
import {distribution} from '../services/distribution.js';
import {assets} from '../services/assets.js';
import {AccessDenied} from '../services/timetable.js';
import {SetupConflict} from '../repositories/onboarding.js';

export const storeRouter=Router();
storeRouter.post(['/assets/:action','/distribution/:action','/:action'],async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
    const token=req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]||'';
    const handler=req.path.toLowerCase().startsWith('/assets/')?assets:
      req.path.toLowerCase().startsWith('/distribution/')?distribution:procurement;
    return res.json({ok:true,...await handler(token,req.params.action,req.body)});
  }catch(e){
    const fail=(status:number,error:string)=>res.status(status).json({ok:false,error});
    if(e instanceof AccessDenied)return fail(403,e.message);
    if(e instanceof SetupConflict)return fail(409,e.message);
    if(e instanceof ZodError)return fail(400,e.issues[0].path.join('.')+': '+e.issues[0].message);
    const code=(e as {code?:string}).code;
    if(code==='23505'&&req.path.includes('/assets/'))return fail(409,req.params.action==='start'?
      'An open verification round already exists at this campus.':'Asset tag or serial number already registered.');
    if(code==='23505')return fail(409,req.path.includes('distribution')?'Kit name or assignment already exists.':'Duplicate product, order, transaction reference or invoice.');
    if(code==='P6100')return fail(409,'Invoice belongs to a closed financial year.');
    console.error('procurement_failed',{code});
    return fail(503,'Procurement unavailable. Refresh before retrying.');
  }
});
