import {SetupConflict,transaction} from '../repositories/onboarding.js';
import {recipient} from '../repositories/executive-reporting.js';
import * as family from '../repositories/family-communication.js';
import {resolveProfileAccess} from './tenant-access-service.js';
import {sendCommunicationMessageInternal} from './notifications-service.js';

export async function processCirculars(limit=20){
  for(let n=0;n<limit;n++){
    const more=await transaction(async c=>{
      const job=(await c.query(`SELECT x.*,d.actor,d.attempts FROM circulars x LEFT JOIN circular_dispatch d
        ON d.institution_id=x.institution_id AND d.circular_id=x.id
        WHERE d.available_at<=now() OR (x.status='DRAFT' AND (x.approved_by IS NOT NULL OR x.circular_code LIKE 'NTC-%') AND NOT x.awaiting_approval AND x.send_at<=now())
          OR (x.status='PUBLISHED' AND x.reminder_at<=now() AND d.actor IS NULL)
        ORDER BY coalesce(d.available_at,x.send_at,x.reminder_at) LIMIT 1 FOR UPDATE OF x SKIP LOCKED`)).rows[0];
      if(!job)return false;
      const {id,institution_id:school,campus_id:campus}=job;
      const notice=job.circular_code.startsWith('NTC-');
      const scheduled=notice&&job.status==='DRAFT'&&job.send_at&&job.send_at<=new Date();
      const reminder=!job.actor&&job.status==='PUBLISHED';
      await c.query('SAVEPOINT before_dispatch');
      try{
        const sender=notice?(job.updated_by||job.created_by):job.actor||job.approved_by;
        const profile=await recipient(c,{institutionId:school,profileId:sender},notice?'NOTICE_PUBLISHED':'CIRCULAR_POSTED');
        const auth=profile&&await resolveProfileAccess({targetInstitutionId:school,targetCampusId:campus},
          {accountId:profile.accountId,activeProfile:profile});
        const a=auth?.ok?auth.access:null;
        if(notice){
          const valid=a&&!a.disabledFeatures.has('DIGITAL_NOTICE_BOARD')&&a.permissions.includes('noticeboard.manage')
            &&job.is_active&&!job.soft_deleted&&(campus?a.allowedCampusIds.includes(campus):family.institutionAdmin(a))
            &&(!job.due_at||job.due_at>new Date());
          if(scheduled){
            if(valid&&a){
              await family.validate(c,school,a,campus,job.section_ids,[],['PARENT'],[]);
              await c.query("UPDATE circulars SET status='PUBLISHED',updated_at=now() WHERE institution_id=$1 AND id=$2",[school,id]);
            }else await c.query("UPDATE circulars SET send_at=NULL WHERE institution_id=$1 AND id=$2",[school,id]);
            return true;
          }
          if(valid&&a&&job.status==='PUBLISHED'&&job.notice_revision!==job.notice_dispatched){
            const ids=(await c.query('SELECT DISTINCT ON(account_id) profile_id FROM notice_targets($1,$2) ORDER BY account_id,profile_id',[school,id])).rows.map((r:{profile_id:string})=>r.profile_id);
            let delivered=0;
            if(ids.length){
              const result=await sendCommunicationMessageInternal({actor:{accountId:a.accountId,profileId:a.profileId,institutionId:school,
                roleCode:a.roleCode,actorName:'Notice Board'},title:'New notice',body:'Open Notice Board to read the announcement.',
                threadType:'ANNOUNCEMENT',messageType:'TEXT',priority:job.priority_level,targetRoles:[],targetProfileIds:ids,
                notificationCode:'NOTICE_PUBLISHED',metaJson:{noticeId:id,page:'./notice_board.html',deepLink:'notice_board.html'}},c);
              if(result.ok)delivered=result.recipientCount;
              else if(!/No matching recipients|filtered by notification/.test(result.error))throw Error('Notice delivery failed');
            }
            await c.query("UPDATE circulars SET notice_dispatched=notice_revision WHERE institution_id=$1 AND id=$2",[school,id]);
            await c.query(`INSERT INTO circular_audit_logs(institution_id,circular_id,action,actor_profile_id,meta_json)
              VALUES($1,$2,'NOTICE_DISPATCH',$3,$4)`,[school,id,a.profileId,{delivered}]);
          }
          await c.query('DELETE FROM circular_dispatch WHERE institution_id=$1 AND circular_id=$2',[school,id]);
          return true;
        }
        const valid=a&&family.enabled(a)&&a.permissions.includes('circular.manage')&&job.is_active&&!job.soft_deleted&&
          (campus?a.allowedCampusIds.includes(campus):family.institutionAdmin(a))&&(!job.expires_at||job.expires_at>new Date());
        if(job.status==='DRAFT'&&!job.actor){
          if(valid&&a){
            await family.validate(c,school,a,campus,job.section_ids,job.learner_ids,['PARENT'],[]);
            await family.release(c,school,id,a.profileId);
          }else await c.query('UPDATE circulars SET approved_by=NULL,send_at=NULL WHERE institution_id=$1 AND id=$2',[school,id]);
          return true;
        }
        if(valid&&a&&job.status==='PUBLISHED'&&(!reminder||job.due_at>new Date()&&(await family.policy(c,school)).reminders)){
          const ids=await family.targets(c,school,id,reminder);
          if(ids.length){
            const result=await sendCommunicationMessageInternal({actor:{accountId:a.accountId,profileId:a.profileId,institutionId:school,
              roleCode:a.roleCode,actorName:'Circulars'},title:reminder?'Circular reminder':'New circular',
              body:reminder?'Open Circulars to complete your pending action.':'Open Circulars to read the message.',
              threadType:'CIRCULAR',messageType:'CIRCULAR',priority:job.priority_level,targetRoles:[],targetProfileIds:ids,
              metaJson:{circularId:id,deepLink:'circular_detail.html?id='+id,page:'./circulars_feed.html'}},c);
            if(!result.ok&&!result.error.includes('No matching recipients'))throw Error('Circular delivery failed');
          }
          await c.query(`INSERT INTO circular_audit_logs(institution_id,circular_id,action,actor_profile_id,meta_json)
            VALUES($1,$2,$3,$4,$5)`,[school,id,reminder?'AUTO_REMINDER':'DISPATCH',a.profileId,{targets:ids.length}]);
        }
        if(reminder)await c.query('UPDATE circulars SET reminder_at=NULL WHERE institution_id=$1 AND id=$2',[school,id]);
        else await c.query('DELETE FROM circular_dispatch WHERE institution_id=$1 AND circular_id=$2',[school,id]);
        return true;
      }catch(error){
        await c.query('ROLLBACK TO SAVEPOINT before_dispatch');
        if(scheduled&&error instanceof SetupConflict){
          await c.query("UPDATE circulars SET send_at=NULL,updated_at=now() WHERE institution_id=$1 AND id=$2",[school,id]);
          await c.query(`INSERT INTO circular_audit_logs(institution_id,circular_id,action,actor_profile_id)
            VALUES($1,$2,'NOTICE_SCHEDULE_CANCELLED',$3)`,[school,id,job.updated_by||job.created_by]);
          return true;
        }
        if(job.actor){
          await c.query(`UPDATE circular_dispatch SET attempts=attempts+1,
            available_at=now()+interval '1 minute'*least(60,1+attempts*attempts)
            WHERE institution_id=$1 AND circular_id=$2`,[school,id]);
        }else if(reminder){
          await c.query("UPDATE circulars SET reminder_at=now()+interval '5 minutes' WHERE institution_id=$1 AND id=$2",[school,id]);
        }else{
          await c.query("UPDATE circulars SET send_at=now()+interval '5 minutes' WHERE institution_id=$1 AND id=$2",[school,id]);
        }
        console.error('circular_dispatch_deferred',{code:(error as {code?:string}).code});
        return true;
      }
    });
    if(!more)break;
  }
}
