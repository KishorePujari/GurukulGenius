import {createHmac} from 'node:crypto';
import {updatePeople,type Edit,type Match} from '../repositories/import-reconciliation.js';
import {previewJob,saveRows,type Client,type Scope,type Row} from '../repositories/people-import.js';
import {prepare,review,provision,type Plan} from './import-plan.js';
import {ImportError} from './import-workbook.js';

type Change={field:string;before:string;after:string};
type Preview={errors:string[];line:number;status?:'New'|'Modified'|'Unchanged'|'Conflict';changes?:Change[]};

export async function reconcile(c:Client,s:Scope,plan:Plan,rows:Row[],preview:Preview[],matches:Map<number,Match|null>,
  recipients:ReturnType<typeof prepare>,secret:string,
  job?:{fingerprint:string},jobId?:string,approved:number[]=[]){
  const edits:Edit[]=[];
  const staff=s.kind==='staff';
  for(const [index,row] of rows.entries()){
    const item=preview[index],v=row.values,old=matches.get(row.line);
    if(!old){
      if(staff&&!row.role&&plan.method!=='NONE')item.errors.push('Choose a staff role for activation.');
      continue;
    }
    if(!old.mobile)item.errors.push('Mobile differs. Verify it on the individual record.');
    if(staff){
      if(plan.employeeExtras.some(f=>(old.answers?.[f.fieldKey]||'')!==(row.registration?.answers[f.fieldKey]||'')))
        item.errors.push('Registration answers differ. Review them in Staff Management.');
      if(old.category!==v[4].toUpperCase()||old.role!==(row.role||''))item.errors.push('Review category or role in Staff Management.');
    }else{
      if(!old.placement)item.errors.push('Class, year, board or section differs. Review placement separately.');
      if(!old.guardians)item.errors.push('Parent details differ. Verify them in Students.');
      const stored:Record<string,string|null>={...old.answers,'identity.middleName':old.middle,'identity.gender':old.gender,
        'identity.dateOfBirth':old.dob,'academic.previousSchoolName':old.previous};
      if(plan.extras.some(f=>(stored[f.fieldKey]||'')!==(row.registration?.answers[f.fieldKey]||'')))
        item.errors.push('Registration answers differ. Review them in Students.');
    }
    const changes:Change[]=[];
    function compare(field:string,before:string,after:string){
      if(before!==after)changes.push({field,before,after});
    }
    compare('First name',old.first,v[1]);
    compare('Last name',old.last,v[2]);
    const detail=v[5].toUpperCase()===old.detail?.toUpperCase()?old.detail:v[5].toUpperCase();
    compare(staff?'Employment type':'Roll number',old.detail||'',detail);
    if(!item.errors.length&&changes.length){
      item.changes=changes;
      edits.push({line:row.line,id:old.id,first:v[1],last:v[2],detail,fields:changes.map(x=>x.field)});
    }
  }
  const activation=await review(c,s,plan,recipients.filter(x=>!matches.has(rows[x.line].line)),preview);
  const totals={New:0,Modified:0,Unchanged:0,Conflict:0};
  for(const item of preview){
    item.status=item.errors.length?'Conflict':item.changes?'Modified':matches.has(item.line)?'Unchanged':'New';
    totals[item.status]++;
  }
  const fresh=rows.filter((_,i)=>preview[i].status==='New');
  const hash=createHmac('sha256',secret).update(JSON.stringify([rows,plan.layout.title,plan.method,
    preview,activation,rows.map(r=>matches.get(r.line))])).digest('hex');
  if(!job||!jobId)return {preview,totals,invalid:totals.Conflict,invites:activation.send.length,skipped:activation.skip,
    jobId:fresh.length||edits.length?await previewJob(c,s,hash,rows.length):null,completed:false};
  if(hash!==job.fingerprint)throw new ImportError('Workbook or saved records changed. Preview again.');
  const selected=edits.filter(x=>approved.includes(x.line));
  if(selected.length!==approved.length||(!fresh.length&&!selected.length))throw new ImportError('Select only reviewed changes.');
  const skipped=totals.Unchanged+edits.length-selected.length;
  await updatePeople(c,s,selected);
  await saveRows(c,s,fresh,secret,jobId,selected,skipped,totals.Conflict);
  return {completed:true,count:fresh.length+selected.length,created:fresh.length,updated:selected.length,skipped,
    conflicts:totals.Conflict,jobId,...await provision(c,s,plan,jobId,activation.send)};
}
