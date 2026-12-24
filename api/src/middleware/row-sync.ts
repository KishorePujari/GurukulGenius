import {createHash} from 'node:crypto';
import type {RequestHandler} from 'express';

const paths=new Set(['homework','homework/calendar','circulars','notices','students/list',
  'notifications/inbox','attendance/sessions','attendance/sessions/entries','attendance/compliance',
  'attendance/reports','attendance/leaves','attendance/corrections','hr-staff/tasks']);

// Match only the freshly authorized rows, never a server-side copy of a previous page.
export function packRows(body:Record<string,unknown>,header:string){
  const {rows,...meta}=body;
  if(body.ok!==true || !Array.isArray(rows) || !rows.length || rows.length>150 ||
    !/^v1(?:,[a-f0-9]{32}){0,150}$/.test(header))return body;
  const previous=new Map(header.split(',').slice(1).map((hash,i)=>[hash,i]));
  const json=JSON.stringify(rows);
  if(json.length<1024 || json.length>512*1024)return body;
  const versions:string[]=[];
  const patch=[];
  let reused=0;
  for(const row of rows){
    if(!row || typeof row!=='object' || Array.isArray(row))return body;
    const hash=createHash('sha256').update(JSON.stringify(row)).digest('hex').slice(0,32);
    versions.push(hash);
    const index=previous.get(hash);
    if(index!==undefined)reused++;
    patch.push(index??[hash,row]);
  }
  if(reused && JSON.stringify(patch).length+header.length+32<json.length)
    return {...meta,ggDelta:patch};
  return {...body,ggVersions:versions};
}

const mobileFields:Record<string,string>={
  'homework':'rows','homework/lookups':'sections','timetable/read':'days'
};

// Only the already authorized response is compared. A client revision is not an access grant.
export function mobilePatch(body:Record<string,unknown>,field:string,header:string){
  const rows=body[field];
  if(body.ok!==true || !Array.isArray(rows) || rows.length>150 ||
    !/^v2(?:,[a-f0-9]{32}){0,150}$/.test(header))return body;
  const previous=new Map(header.split(',').slice(1).map((hash,i)=>[hash,i]));
  const parts=rows.map(row=>{
    const hash=createHash('sha256').update(JSON.stringify(row)).digest('hex').slice(0,32);
    return previous.get(hash)??[hash,row];
  });
  if(parts.some(Number.isInteger) && JSON.stringify(parts).length+4>=JSON.stringify(rows).length)return body;
  const {[field]:_,...meta}=body;
  return {...meta,ggParts:parts};
}

export const rowSync:RequestHandler=(req,res,next)=>{
  const header=req.get('X-GG-Rows');
  const path=req.path.slice(1).replace(/\/$/,'');
  if(header?.startsWith('v2') && Object.hasOwn(mobileFields,path) &&
     req.method===(path==='timetable/read'?'POST':'GET')){
    const send=res.json.bind(res);
    res.json=body=>send(res.statusCode===200 && body?mobilePatch(body,mobileFields[path],header):body);
    return next();
  }
  if(req.method==='GET' && header && paths.has(req.path.slice(1).replace(/\/$/,''))){
    const send=res.json.bind(res);
    res.json=body=>send(res.statusCode===200 && body && !body.ggDelta && !body.ggVersions?
      packRows(body,header):body);
  }
  next();
};
