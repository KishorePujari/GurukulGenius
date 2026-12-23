import {z} from 'zod';
import {listen} from '../repositories/notification-events.js';
import {latest} from '../repositories/transport.js';
import {transport} from './transport.js';

const uuid=z.string().uuid();
const scope=z.object({institutionId:uuid,campusId:uuid,studentId:uuid.optional()});
type Row={trip?:string|null;events?:{mark:string}[]};
type Viewer={child?:string;send:(event:object)=>void};
const groups=new Map<string,Set<Viewer>>();
let close:(()=>void)|undefined;

export function eligibleTrips(items:Row[]){
  return items.flatMap(row=>row.trip && !['Absent','Alighted'].includes(row.events?.at(-1)?.mark??'')?[row.trip]:[]);
}
export async function authorize(token:string,body:unknown){
  const s=scope.parse(body);
  const result=await transport(token,'list',s) as {rights:{family:boolean;manage:boolean;operate:boolean};items:Row[]};
  const {family,manage,operate}=result.rights;
  const trips=family||manage||operate?eligibleTrips(result.items):[];
  return {child:family?s.studentId:undefined,keys:trips.map(id=>[s.institutionId,s.campusId,id].join(':'))};
}
async function receive(raw:string){
  const [institution,campus,trip,type]=raw.split(':');
  const viewers=groups.get([institution,campus,trip].join(':'));
  if(!viewers)return;
  const row=type==='fix'?await latest(institution,campus,trip).catch(()=>undefined):undefined;
  for(const viewer of viewers){
    if(!row || (viewer.child && row.excluded.includes(viewer.child))) viewer.send({refresh:true});
    else viewer.send({trip,position:row.position,located:row.located});
  }
}
export function subscribe(grant:Awaited<ReturnType<typeof authorize>>,send:Viewer['send']){
  const viewer={child:grant.child,send};
  for(const key of grant.keys){
    const set=groups.get(key)??new Set<Viewer>();
    set.add(viewer);groups.set(key,set);
  }
  if(!close){
    let connected=false;
    close=listen('gg_transport',raw=>void receive(raw),()=>{
      if(connected) for(const set of groups.values()) for(const v of set)v.send({refresh:true});
      connected=true;
    });
  }
  return ()=>{
    for(const key of grant.keys){
      const set=groups.get(key);
      set?.delete(viewer);
      if(!set?.size)groups.delete(key);
    }
    if(!groups.size){close?.();close=undefined;}
  };
}
