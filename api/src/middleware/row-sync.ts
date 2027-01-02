import {createHash} from 'node:crypto';
import type {RequestHandler} from 'express';

// The order is part of the dashboard wire format. Only compare an authorized landing response.
export function dashboardPatch(body:Record<string,unknown>,header:string,scope:string[]){
  if(!/^d1(?:,[a-f0-9]{64}){0,3}$/.test(header))return {ok:true,...body};
  const {serverTime,data,periods,...layout}=body;
  const parts=[layout,data,periods];
  const previous=header.split(',').slice(1);
  const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const hashes=parts.map(hash);
  return {ok:true,dashboardVersion:1,serverTime,scope,
    digest:hash([1,scope,serverTime,hashes]),
    parts:parts.map((part,i)=>previous[i]===hashes[i]?null:part)};
}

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
  'family/rooms':'rooms','family/history':'messages',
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
     req.method===(path==='timetable/read'||path.startsWith('family/')?'POST':'GET')){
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
