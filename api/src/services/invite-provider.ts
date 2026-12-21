import { z } from 'zod';
type Settings = Record<string,string|undefined>;
const https = z.string().url().regex(/^https:\/\//);
export function configuredChannels(e:Settings,secret:string) {
  const result = ['MANUAL'];
  if (secret.trim().length<32 || !https.safeParse(e.INVITE_WEB_ROOT).success) return result;
  for (const channel of ['EMAIL','SMS']) {
    if (!e.INVITE_CHANNELS?.split(',').map(c=>c.trim()).includes(channel)) continue;
    if (e.INVITE_PROVIDER_URL) {
      if (https.safeParse(e.INVITE_PROVIDER_URL).success && e.INVITE_PROVIDER_TOKEN) result.push(channel);
    } else if (channel==='EMAIL') {
      if (e.SENDGRID_API_KEY && z.string().email().safeParse(e.SENDGRID_FROM).success) result.push(channel);
    } else if (/^AC[a-f0-9]{32}$/i.test(e.TWILIO_ACCOUNT_SID||'') && e.TWILIO_AUTH_TOKEN &&
      e.TWILIO_SMS_FROM) result.push(channel);
  }
  return result;
}

export function deliveryRequest(job:{channel:string;destination:string;key:string},url:string,e:Settings) {
  if (!['EMAIL','SMS'].includes(job.channel)) throw new Error('Unsupported invitation channel');
  const json = (token:string,body:object)=>({
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)
  });
  if (e.INVITE_PROVIDER_URL) {
    const data = json(e.INVITE_PROVIDER_TOKEN!,{channel:job.channel,destination:job.destination,activationUrl:url});
    return {endpoint:e.INVITE_PROVIDER_URL,...data,headers:{...data.headers,'Idempotency-Key':job.key}};
  }
  const message = 'Activate your Gurukul Genius access within 48 hours: '+url+' Do not share this link.';
  if (job.channel==='EMAIL') return {
    endpoint:'https://api.sendgrid.com/v3/mail/send',
    ...json(e.SENDGRID_API_KEY!,{personalizations:[{to:[{email:job.destination}]}],from:{email:e.SENDGRID_FROM},
      subject:'Your Gurukul Genius invitation',content:[{type:'text/plain',value:message}]})
  };
  const phone = '+'+(job.destination.length===10?'91':'')+job.destination;
  const body = new URLSearchParams({To:phone,From:e.TWILIO_SMS_FROM!,Body:message});
  return {endpoint:'https://api.twilio.com/2010-04-01/Accounts/'+e.TWILIO_ACCOUNT_SID+'/Messages.json',
    headers:{Authorization:'Basic '+Buffer.from(e.TWILIO_ACCOUNT_SID+':'+e.TWILIO_AUTH_TOKEN).toString('base64')},body};
}
