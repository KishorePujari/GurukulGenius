import type {RequestHandler} from 'express';
import {z} from 'zod';
import {privateFile} from '../services/private-files.js';

import {download,get} from '../services/object-store.js';
const request=z.object({institutionId:z.string().uuid(),thumbnail:z.boolean().optional(),direct:z.boolean().optional(),path:z.string().max(200),
  photoVersion:z.string().uuid().optional()}).strict();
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
    if(input.data.photoVersion&&(!input.data.thumbnail||file.ref?.photo_version!==input.data.photoVersion||
      !file.ref.thumb_bytes))return unavailable();
    if(file.ref){
      const small=!!input.data.thumbnail&&file.ref.thumb_bytes>0;
      if(input.data.direct&&file.ref.provider!=='LOCAL_FS'&&process.env.FILE_DIRECT_DOWNLOAD==='true'){
        return res.json({url:await download(file.ref,small)});
      }
      const data=await get(file.ref,small);
      return res.set({'Content-Disposition':'attachment','Content-Type':small?'image/jpeg':file.type}).send(data);
    }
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
