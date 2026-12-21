import { test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { headers,readWorkbook,template,ImportError } from '../src/services/import-workbook.js';
import { mayImport,validate } from '../src/services/people-import.js';
import type { TenantAccessProfile } from '../src/services/tenant-access-service.js';

const example = ['001','First','Last','9876543210','TEACHING','CONTRACT'];
const context = {restricted:false as const,policies:[],codes:[],phones:[],rolls:[],school:'School',campus:'Main',
  sections:[{section:'s',name:'Class 1',label:'A',offering:'o',year:'y',course:'c'}]};

test('staff and student imports require their own grant and capability',()=>{
  const actor = {permissions:['hr.manage'],disabledFeatures:new Set<string>()} as TenantAccessProfile;
  assert.equal(mayImport(actor,'staff'),true);
  assert.equal(mayImport(actor,'students'),false);
  actor.disabledFeatures.add('STAFF_MANAGEMENT');
  assert.equal(mayImport(actor,'staff'),false);
  actor.permissions.push('students.manage');
  assert.equal(mayImport(actor,'students'),true);
  actor.disabledFeatures.add('STUDENT_MANAGEMENT');
  assert.equal(mayImport(actor,'students'),false);
});

test('generated Excel templates round trip, reject wrong headers, formulas and hidden records',async()=>{
  for (const kind of ['staff','students'] as const) {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Buffer.from(await template(kind),'base64'));
    const sheet = book.worksheets[0];
    assert.equal(sheet.getCell('A1').value,headers[kind][0]);
    sheet.getRow(3).values = example;
    const parse = async()=>readWorkbook(kind,Buffer.from(await book.xlsx.writeBuffer()).toString('base64'));
    assert.equal((await parse())[0].line,3);
    sheet.getRow(3).hidden = true;
    await assert.rejects(parse,ImportError);
    sheet.getRow(3).hidden = false;
    sheet.getCell('A3').value = {formula:'1+1',result:2};
    await assert.rejects(parse,ImportError);
    sheet.getCell('A3').value = '001';
    sheet.getCell('A1').value = 'Changed';
    await assert.rejects(parse,ImportError);
  }
  await assert.rejects(readWorkbook('students','not-a-workbook'),ImportError);
});

test('staff duplicates mark both lines, mask contacts and reject invalid category',()=>{
  const rows = validate('staff',[{line:2,values:example},{line:8,values:example}],context);
  assert.ok(rows.every(row=>row.errors.length===2));
  assert.ok(!JSON.stringify(rows).includes(example[3]));
  assert.equal(validate('staff',[{line:2,values:[...example.slice(0,4),'ADMIN','PERMANENT']}],context)[0].errors.length,1);
});

test('siblings may share a parent but not a section roll; current section must match',()=>{
  const student = ['A1','First','','Class 1','A','001','Parent','9876543210','',''];
  const sibling = ['A2','Second','','Class 1','A','002','Parent','9876543210','',''];
  const first = {line:2,values:student}, second = {line:3,values:sibling};
  assert.ok(validate('students',[first,second],context).every(r=>!r.errors.length));
  sibling[5]='001';
  assert.ok(validate('students',[first,second],context).every(r=>r.errors.length));
  assert.ok(validate('students',[first],{...context,sections:[]})[0].errors.length);
});
