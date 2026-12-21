import {transaction} from '../repositories/onboarding.js';
import * as jobs from '../repositories/fee-automation.js';
import {resolveFeatureFlag} from './tenant-access-service.js';
import {lateCharge} from './fee-schedule.js';

export function reminderStage(days:number,offset:number|null) {
  if (!offset) return;
  if (days===-offset) return 'due soon';
  if (days===0) return 'due today';
  if (days===offset) return 'overdue';
}

export async function runFeeAutomation() {
  let more=false;
  for (const s of await jobs.dueCampuses()) {
    try {
      const enabled=async(featureCode:string)=>(await resolveFeatureFlag({...s,featureCode})).isEnabled;
      if (!await enabled('FEES_MANAGEMENT')) continue;
      const notify=await enabled('NOTIFICATIONS_CENTER')&&await enabled('notifications.fee_reminder');
      const count=await transaction(async c=>{
        const rows=await jobs.batch(c,s);
        const finished:string[]=[];
        for (const row of rows) {
          if (!row.unpaid) { finished.push(row.id); continue; }
          if (row.blocked) continue;
          const amount=row.principal?lateCharge(row.rule,row.days,Number(row.late)):0;
          if (amount) await jobs.charge(c,s,row.id,amount);
          const stage=reminderStage(row.days,row.reminder);
          if (notify&&stage) await jobs.remind(c,s,row.id,stage);
          const done=!row.rule||!row.principal||Number(row.late)+amount>=row.rule.cap||
            (row.rule.kind==='Fixed'&&Number(row.late)+amount>0);
          if (done&&(!row.reminder||row.days>=row.reminder)) finished.push(row.id);
        }
        await jobs.finish(c,s,finished);
        return rows.length;
      });
      if (count===100) more=true;
    } catch { console.error('fee_automation_failed',{campus:s.campusId}); }
  }
  return more;
}
