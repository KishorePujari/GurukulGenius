import {transaction} from '../repositories/onboarding.js';
import type {Client} from '../repositories/people-import.js';
import * as hw from '../repositories/homework.js';
import {sendCommunicationMessageInternal} from './notifications-service.js';
import {recipient} from '../repositories/executive-reporting.js';
import {resolveProfileAccess} from './tenant-access-service.js';
import {dailyWork} from './daily-work.js';

export async function announce(c:Client,id:string,work:string,stage=''){
  const profiles=await hw.recipients(c,id,work,!!stage);
  if(!profiles.length)return;
  const row=await hw.owner(c,id,work);
  if(!row?.profile)return;
  const title=stage?'Homework reminder':'New homework';
  const body=stage==='AFTER'?'Homework is overdue. Open Homework to review.':stage?'Homework is due soon.':'Open Homework to see the assignment.';
  await sendCommunicationMessageInternal({actor:{accountId:row.account,profileId:row.profile,institutionId:id,
    roleCode:row.role,actorName:'Homework'},title,body,priority:'NORMAL',threadType:'HOMEWORK',messageType:'HOMEWORK',
    campusId:row.campus,targetRoles:[],targetProfileIds:profiles,metaJson:{homeworkId:work,sectionId:row.section,
      dueAt:row.due,deepLink:'homework_detail.html?id='+work,page:'./homework_detail.html'}},c);
}
export async function processHomework(limit=20){
  for(let n=0;n<limit;n++){
    const more=await transaction(async c=>{
      const j=await hw.job(c);
      if(!j)return false;
      const {id,institution_id:school,campus_id:campus}=j;
      const policy=await hw.settings(c,school);
      const profile=await recipient(c,{institutionId:school,profileId:j.assigned_by_profile_id},'HOMEWORK_POSTED');
      const auth=profile&&await resolveProfileAccess({targetInstitutionId:school,targetCampusId:campus},
        {accountId:profile.accountId,activeProfile:profile});
      const a=auth?.ok?auth.access:null;
      const valid=a&&a.permissions.includes('homework.manage')&&!a.disabledFeatures.has('HOMEWORK')&&
        !a.disabledFeatures.has('COMMUNICATION_HOMEWORK')&&a.allowedCampusIds.includes(campus);
      if(j.status==='DRAFT'){
        const sections=valid?await hw.teaching(c,school,a,await dailyWork(c,a,school,campus)):[];
        const approved=valid&&(!sections||sections.some(s=>s.sectionId===j.section_id&&(!s.subjectId||!j.subject_id||s.subjectId===j.subject_id)));
        await hw.release(c,j,!!approved);
        if(approved){
          await hw.reminders(c,school,id,policy.reminders);
          await announce(c,school,id);
        }
      }else{
        const stage=await hw.takeReminder(c,school,id);
        if(valid&&stage&&policy.reminders&&j.status==='PUBLISHED'&&((stage==='AFTER')===j.overdue))await announce(c,school,id,stage);
      }
      return true;
    });
    if(!more)break;
  }
}
