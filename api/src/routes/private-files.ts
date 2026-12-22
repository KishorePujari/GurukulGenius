import type {RequestHandler} from 'express';
import {z} from 'zod';
import {privateFile} from '../services/private-files.js';

const request=z.object({institutionId:z.string().uuid(),path:z.string().max(200)}).strict();
export const readFile:RequestHandler=async(req,res)=>{
  res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"});
  const token=/^Bearer (\S+)$/i.exec(req.get('authorization')||'')?.[1];
  const input=request.safeParse(req.body);
  const unavailable=()=>res.status(404).json({error:'File unavailable'});
  if (!token) return res.status(401).json({error:'Authentication required'});
  if (!input.success) return unavailable();
  try {
    const file=await privateFile(token,input.data.institutionId,input.data.path);
    if (!file) return unavailable();
    res.set({'Content-Disposition':'attachment','Content-Type':file.type});
    res.sendFile(file.filename,{cacheControl:false,acceptRanges:false},err=>{
      if (err && !res.headersSent) unavailable();
      else if (err) res.destroy();
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code!=='ENOENT') console.error('Private file read failed',(error as NodeJS.ErrnoException).code);
    return unavailable();
  }
};
