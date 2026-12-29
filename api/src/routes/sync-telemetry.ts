import { Router } from 'express';
import { z } from 'zod';
import { syncDraft } from '../services/private-drafts.js';
import {download,downloadSchema} from '../services/offline-data.js';
import {schoolRequest,schoolWorkspace,schoolSubmission,submitSchoolWork} from '../services/school-workspace.js';
import {upload,workflowBatch} from '../services/offline-workflows.js';
import {syncHealth} from '../services/sync-telemetry-service.js';
import {resolveTenantAccessFromToken} from '../services/tenant-access-service.js';
import {reportSchema,submitDevice} from '../services/device-intelligence.js';

export const sync_telemetryRouter = Router();

sync_telemetryRouter.post('/workflows',async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const input=z.union([workflowBatch,schoolSubmission]).safeParse(req.body);
  if(!input.success)return res.status(400).json({ok:false,error:'Invalid offline records'});
  try{
    const {status,...result}='workspace' in input.data?await submitSchoolWork(input.data):await upload(input.data);
    return res.status(status).json(result);
  }catch{
    return res.status(503).json({ok:false,error:'Retry later'});
  }
});

sync_telemetryRouter.post('/school',async(req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  const token=req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return res.status(401).json({ok:false});
  const input=schoolRequest.safeParse(req.body);
  if(!input.success)return res.status(400).json({ok:false});
  try{
    const workspace=await schoolWorkspace(token,input.data);
    if(!workspace)return res.status(403).json({ok:false});
    return res.json({ok:true,...workspace});
  }catch(error){next(error);}
});

sync_telemetryRouter.post('/download',async(req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  const token=req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return res.status(401).json({ok:false});
  const input=downloadSchema.safeParse(req.body);
  if(!input.success)return res.status(400).json({ok:false});
  try{
    const feeds=await download(token,input.data);
    if(!feeds)return res.status(403).json({ok:false});
    return res.json({ok:true,feeds});
  }catch(error){next(error);}
});

sync_telemetryRouter.post('/device',async(req,res,next)=>{
  res.set('Cache-Control','no-store');
  const token=req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return res.status(401).json({ok:false});
  const parsed=reportSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({ok:false});
  try{
    const auth=await resolveTenantAccessFromToken({token});
    if(!auth.ok)return res.status(401).json({ok:false});
    if(!await submitDevice(auth.access,parsed.data))return res.status(403).json({ok:false});
    return res.status(204).end();
  }catch(error){next(error);}
});

const draft=z.object({
  token:z.string().min(1),institutionId:z.string().uuid(),profileId:z.string().uuid(),campusId:z.string().uuid().optional(),
  kind:z.enum(['homework','message']),action:z.enum(['save','read','clear']),
  revision:z.string().uuid().optional(),expected:z.string().uuid().nullable().optional(),
  fields:z.record(z.string(),z.string().max(24000)).optional()
}).refine(d=>d.action==='read'||(d.action==='clear'?!!d.expected:
  !!d.revision && !!d.fields && JSON.stringify(d.fields).length<=50000));

sync_telemetryRouter.post('/draft',async(req,res,next)=>{
  const parsed=draft.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ok:false,error:'Invalid draft'});
  try {
    const out=await syncDraft(parsed.data);
    res.set('Cache-Control','no-store').status(out.ok?200:'error' in out?403:409).json(out);
  } catch(error) {next(error);}
});

sync_telemetryRouter.get('/', async (req, res) => {
  res.set('Cache-Control','private, no-store');
  const token=req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return res.status(401).json({ok:false});
  try{
    const auth=await resolveTenantAccessFromToken({token});
    if(!auth.ok)return res.status(401).json({ok:false});
    const queue=await syncHealth(auth.access);
    if(!queue)return res.status(403).json({ok:false});
    return res.json({ok:true,queue});
  }catch{
    return res.status(503).json({ok:false,error:'Sync monitoring unavailable'});
  }
});
