import { Router } from 'express';
import {readFileSync,existsSync} from 'node:fs';
import { probe } from '../repositories/monitoring.js';
import { dashboard } from '../services/monitoring.js';
import { canRoute } from '../services/routing.js';
import { resolveTenantAccessFromToken } from '../services/tenant-access-service.js';

export const healthRouter = Router();
const marker=new URL('../../../RELEASE',import.meta.url);
const release=existsSync(marker)?readFileSync(marker,'utf8').trim():undefined;
const buildMarker=new URL('../../../BUILD',import.meta.url);
const build=existsSync(buildMarker)?readFileSync(buildMarker,'utf8').trim():undefined;

healthRouter.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'gurukul-genius-api', at: new Date().toISOString() });
});

healthRouter.get('/ready', async (_req, res) => {
  try {
    await probe();
    res.json({ ok: true, db: 'up',release,build });
  } catch (_error) {
    res.status(503).json({ ok: false, db: 'down' });
  }
});

healthRouter.get('/monitoring',async(req,res)=>{
  res.set('Cache-Control','no-store');
  try{
    const token=req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if(!token)return res.sendStatus(401);
    const auth=await resolveTenantAccessFromToken({token});
    if(!auth.ok)return res.sendStatus(401);
    if(!canRoute(auth.access))return res.sendStatus(403);
    return res.json({ok:true,...await dashboard()});
  }catch{return res.status(503).json({ok:false,error:'Monitoring unavailable'});}
});
