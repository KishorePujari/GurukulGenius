import {test} from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {pins} from '../src/repositories/pin-index.js';
import {headers,readWorkbook} from '../src/services/import-workbook.js';
import {displayName} from '../src/services/display-name.js';

test('PIN suggestions include district and state',()=>{
  assert.deepEqual(pins['560001'],[['Bengaluru','Bengaluru Urban','Karnataka']]);
  assert.equal(pins['500001'][0][2],'Telangana');
  assert.equal(pins['520001'][0][2],'Andhra Pradesh');
});
test('names preserve intentional case, scripts, punctuation and initials',()=>{
  const name="r.k.  mallika-rao o'neil McDonald DPS ಸಿರಿ";
  const result="R.K. Mallika-Rao O'Neil McDonald DPS ಸಿರಿ";
  assert.equal(displayName(name),result);
  assert.equal(displayName(result),result);
});
for(const kind of ['staff','students'] as const)test(kind+' workbook name defaults',async()=>{
  const book=new ExcelJS.Workbook();
  const sheet=book.addWorksheet(kind);
  sheet.addRow(headers[kind]);
  const other=kind==='staff'?['9100000000','TEACHING','VISITING']:['class 1','a','001','k. kumar','9100000001','sri devi','9100000002'];
  sheet.addRow(['a01','anil','McGill',...other]);
  const [row]=await readWorkbook(kind,Buffer.from(await book.xlsx.writeBuffer()).toString('base64'));
  if(kind==='students'){other[3]='K. Kumar';other[5]='Sri Devi';}
  assert.deepEqual(row.values,['a01','Anil','McGill',...other]);
});
