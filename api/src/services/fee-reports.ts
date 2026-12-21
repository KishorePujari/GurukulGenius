import ExcelJS from 'exceljs';
import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import type {Scope} from '../repositories/timetable.js';
import {rows} from '../repositories/fee-reports.js';
import {SetupConflict} from '../repositories/onboarding.js';

const filters=z.object({
  kind:z.enum(['Collections','Outstanding','Concessions','Reconciliation']),
  student:z.string().trim().max(80).default(''),className:z.string().trim().max(80).default(''),
  from:z.string().date().optional(),to:z.string().date().optional()
});
export type Report=z.infer<typeof filters>;
const currency=['Outstanding','Net','Late fee','Amount'];
export async function report(c:Client,s:Scope,body:unknown,download:boolean) {
  const f=filters.parse(body);
  if (f.from&&f.to&&f.from>f.to) throw new SetupConflict('Check report dates.');
  const records=await rows(c,s,f,5001);
  if (records.length>5000) throw new SetupConflict('More than 5,000 entries. Narrow the date, class or student filters.');
  const headers=Object.keys(records[0]||{}).filter(k=>!['id','due','day'].includes(k));
  const entries=records.map((row:Record<string,string>)=>headers.map(k=>currency.includes(k)?Number(row[k])/100:row[k]??''));
  const totals=new Map<string,number>();
  const key=f.kind==='Outstanding'?'Outstanding':f.kind==='Collections'?'Net':'Amount';
  for (const row of records) {
    const group=f.kind==='Collections'?row.Date:row.Decision||row.Status;
    totals.set(group,(totals.get(group)||0)+Number(row[key]));
  }
  const groups=Array.from(totals,([label,value])=>[label,value/100]);
  if (!download) return {headers,entries:entries.slice(0,100),count:records.length,groups};
  if (!entries.length) throw new SetupConflict('No matching entries to export.');
  const book=new ExcelJS.Workbook();
  const sheet=book.addWorksheet(f.kind,{views:[{state:'frozen',ySplit:1}]});
  sheet.addRow(headers);
  sheet.addRows(entries);
  sheet.getRow(1).font={bold:true};
  headers.forEach((key,i)=>{
    const col=sheet.getColumn(i+1);
    col.width=24;
    if (currency.includes(key)) col.numFmt='#,##0.00';
  });
  const summary=book.addWorksheet('Summary');
  summary.addRow([f.kind==='Collections'?'Date':'Status',key+' (INR)']);
  summary.addRows(groups);
  summary.getColumn(1).width=20;
  summary.getColumn(2).width=26;
  summary.getColumn(2).numFmt='#,##0.00';
  return {file:Buffer.from(await book.xlsx.writeBuffer()).toString('base64')};
}
