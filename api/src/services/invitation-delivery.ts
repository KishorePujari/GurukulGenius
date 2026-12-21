import { deliveryRequest } from './invite-provider.js';
import { finishDelivery,takeDelivery } from '../repositories/invitation-delivery.js';
import { transaction } from '../repositories/onboarding.js';
import { channels } from './invitations.js';

export async function deliverInvitations() {
  const allowed = channels();
  if (allowed.length===1) return;
  for (let i=0;i<10;i++) {
    const more = await transaction(async client=>{
      const job = await takeDelivery(client);
      if (job===undefined) return false;
      if (!job) return true;
      let success = false;
      try {
        if (allowed.includes(job.channel)) {
          const link = new URL('activate_user.html',process.env.INVITE_WEB_ROOT!.replace(/\/?$/,'/'));
          link.hash = job.token;
          const {endpoint,headers,body} = deliveryRequest(job,link.href,process.env);
          const response = await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),headers,body});
          success = response.ok;
          await response.body?.cancel();
        }
      } catch { /* Retry without logging the activation URL or contact. */ }
      await finishDelivery(client,job.id,job.school,success);
      if (!success) console.warn('invitation_delivery_failed',{channel:job.channel});
      return true;
    });
    if (!more) break;
  }
}
