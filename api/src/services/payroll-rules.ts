import {z} from 'zod';
import type {TenantAccessProfile} from './tenant-access-service.js';
import {AccessDenied} from './timetable.js';

export const modes=z.enum(['attendance','salary','run','self']);
export type Mode=z.infer<typeof modes>;
const money=z.number().int().min(0).max(10000000000);
export const terms=z.object({basic:money.min(1),allowances:money,pf:money,tax:money,other:money}).strict();
export type Terms=z.infer<typeof terms>;
export type MonthRow={id:string;name:string;code:string;terms:Terms|null;days:number;missing:number;
  absent:number;half:number;leave:number;pending:number;denominator:number;revision:string|null};
export const mark=z.enum(['Present','Absent','Late','Half day','Off']);

export function rights(a:TenantAccessProfile,mode:Mode) {
  const has=(p:string)=>a.permissions.includes(p);
  const feature=mode==='attendance'?'STAFF_MANAGEMENT':'PAYROLL_MANAGEMENT';
  const process=has('payroll.process'),publish=has('payroll.publish');
  if (['PARENT','STUDENT'].includes(a.roleCode)||a.disabledFeatures.has(feature)||
    !(mode==='attendance'?has('staff.attendance.manage'):mode==='salary'?has('payroll.settings.manage'):
      mode==='self'?has('payslip.self.view'):process||publish))
    throw new AccessDenied('This staff operation is not available to your profile.');
  return {process,publish,feature};
}

// Monthly calendar-day basis. Half days use half units to round only once.
export function calculate(row:MonthRow) {
  const {terms:t,denominator,days,absent,half,missing,pending}=row;
  const units=2*(days-absent)-half;
  const gross=t?t.basic+t.allowances:0;
  const earned=Math.round(gross*units/(2*denominator));
  const deductions=t?t.pf+t.tax+t.other:0;
  const issue=!t?'Set salary':pending?'Pending leave':missing?'Incomplete attendance':
    deductions>earned?'Deductions exceed earnings':'';
  return {...row,gross,earned,deductions,net:earned-deductions,paidDays:units/2,issue};
}
