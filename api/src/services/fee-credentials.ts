import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID} from 'node:crypto';
import {z} from 'zod';
import {SetupConflict} from '../repositories/onboarding.js';
import {resolveLink} from './billing.js';

export const alias=z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/);
const input=z.object({
  name:alias.refine(x=>!['legacy','blocked','inherit'].includes(x),'Choose a different alias.'),
  key:z.string().regex(/^rzp_(live|test)_[A-Za-z0-9]{6,80}$/),
  secret:z.string().trim().min(8).max(256),
  webhook:z.string().trim().min(16).max(256),
  allowLive:z.boolean()
});
export function vaultReady(){
  return /^[0-9a-f]{64}$/i.test(process.env.FEE_CREDENTIAL_KEY||'');
}
function master(){
  if(!vaultReady()) throw new SetupConflict('Payment credential storage is not configured.');
  return Buffer.from(process.env.FEE_CREDENTIAL_KEY!,'hex');
}
export const fingerprint=(key:string)=>createHash('sha256').update(key).digest('hex');
export function seal(school:string,name:string,value:object){
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',master(),iv);
  cipher.setAAD(Buffer.from(school+':'+name));
  return Buffer.concat([iv,cipher.update(JSON.stringify(value)),cipher.final(),cipher.getAuthTag()]);
}
export function open(school:string,name:string,data:Buffer){
  const decipher=createDecipheriv('aes-256-gcm',master(),data.subarray(0,12));
  decipher.setAAD(Buffer.from(school+':'+name));
  decipher.setAuthTag(data.subarray(-16));
  const cfg=input.parse(JSON.parse(Buffer.concat([decipher.update(data.subarray(12,-16)),decipher.final()]).toString()));
  const mode=cfg.key.startsWith('rzp_live_')?'live':'test';
  if(cfg.name!==name||mode==='live'&&(!cfg.allowLive||process.env.DEPLOY_ENV==='staging')) throw new SetupConflict('Account unavailable.');
  return {...cfg,mode,fingerprint:fingerprint(cfg.key)};
}
export async function verifyAccount(school:string,body:unknown){
  const cfg=input.parse(body);
  const mode=cfg.key.startsWith('rzp_live_')?'live':'test';
  if(mode==='live'&&process.env.DEPLOY_ENV==='staging') throw new SetupConflict('Staging requires test credentials.');
  if(mode==='live'&&!cfg.allowLive) throw new SetupConflict('Confirm that this is a live account.');
  if(cfg.secret===cfg.webhook) throw new SetupConflict('Use a separate webhook secret.');
  const encrypted=seal(school,cfg.name,cfg);
  try{
    // Random reference, GET only. Never create a payment to test an account.
    await resolveLink({reference:randomUUID(),amount:100,provider:null},cfg.key,cfg.secret,'Account verification',0,false);
  }catch{
    throw new SetupConflict('Razorpay verification failed. Check the API key, secret and Payment Links access.');
  }
  return {name:cfg.name,mode,fingerprint:fingerprint(cfg.key),suffix:cfg.key.slice(-4),encrypted};
}
