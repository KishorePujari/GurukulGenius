import {z} from 'zod';
import {SetupConflict} from '../repositories/onboarding.js';
import {resolveLink} from './billing.js';

const paise=z.number().int().nonnegative().safe();
const id=z.string().regex(/^[A-Za-z0-9_-]{3,100}$/);
const date=z.number().int().positive().transform(t=>new Date(t*1000+19800000).toISOString().slice(0,10));
const utr=z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{4,64}$/);
const line=z.object({entity_id:id,type:z.string().min(1).max(50),currency:z.literal('INR'),amount:paise,
  credit:paise,debit:paise,fee:paise,tax:paise,created_at:date,settled_at:date.nullish(),settlement_id:id.nullish()});
const batch=z.object({id,amount:paise,created_at:date,utr:utr.nullish(),status:z.string().min(1).max(40)});
export const bankRows=z.array(z.object({day:z.string().date(),utr,amount:paise.positive()}).strict()).min(1).max(500)
  .refine(rows=>new Set(rows.map(x=>x.utr)).size===rows.length,'Duplicate UTR in statement.');
export type BankRow=z.infer<typeof bankRows>[number];
export type GatewayBatch={lines:{entity:string;kind:string;day:string;amount:number;net:number;fee:number;tax:number;settlement:string|null}[];
  settlements:{id:string;day:string;amount:number;utr:string|null;status:string}[]};
type Auth={key:string;secret:string};
export async function pull(day:string,cfg:Auth):Promise<GatewayBatch>{
  const [year,month,d]=day.split('-');
  const timeout=AbortSignal.timeout(18000);
  async function get(path:string){
    const r=await fetch('https://api.razorpay.com/v1/'+path,{method:'GET',redirect:'error',signal:timeout,
      headers:{Authorization:'Basic '+Buffer.from(cfg.key+':'+cfg.secret).toString('base64')}});
    if(!r.ok) throw Error('Provider unavailable');
    return r.json();
  }
  const lines:GatewayBatch['lines']=[];
  const settlements:GatewayBatch['settlements']=[];
  const ids=new Set<string>();
  const seen=new Set<string>();
  try{
    for(let skip=0;;){
      const result=await get('settlements/recon/combined?'+new URLSearchParams({year,month,day:d,count:'100',skip:String(skip)}));
      const items=z.array(line).parse(result.items);
      if(!items.length) break;
      for(const x of items){
        if(seen.has(x.entity_id)) throw Error('Ambiguous entity');
        seen.add(x.entity_id);
        if(x.settlement_id) ids.add(x.settlement_id);
        lines.push({entity:x.entity_id,kind:x.type,day:x.settled_at||x.created_at,amount:x.amount,net:x.credit-x.debit,
          fee:x.fee,tax:x.tax,settlement:x.settlement_id||null});
      }
      skip+=items.length;
      if(skip>10000) throw Error('Daily import too large');
      if(items.length<100) break;
    }
    for(const key of ids){
      const x=batch.parse(await get('settlements/'+key));
      if(x.id!==key) throw Error('Settlement mismatch');
      settlements.push({id:key,day:x.created_at,amount:x.amount,utr:x.utr||null,status:x.status});
    }
  }catch{throw new SetupConflict('Could not verify the complete Razorpay report. No changes saved. Check access, currency and provider availability.');}
  return {lines,settlements};
}
export async function recover(cfg:Auth,rows:{id:string;provider:string;amount:string}[]){
  const links=[];
  for(const r of rows){
    try{
      const link=await resolveLink({reference:r.id,provider:r.provider,amount:Number(r.amount)},cfg.key,cfg.secret,'School fees',0,false);
      if(link?.status==='paid'&&link.payments?.length===1&&/^pay_[a-zA-Z0-9]+$/.test(link.payments[0].payment_id))
        links.push({id:r.id,payment:link.payments[0].payment_id});
    }catch{continue;}
  }
  return links;
}
