import ExcelJS from 'exceljs';
import { Unzip, UnzipInflate, zipSync } from 'fflate';

export class ImportError extends Error {}
export const headers = {
  staff:['Employee code','First name','Last name','Mobile','Category','Employment type'],
  students:['Admission number','First name','Last name','Class','Section','Roll number','Father name','Father mobile','Mother name','Mother mobile']
};
export type Kind = keyof typeof headers;
export const limit = 500;
export const categories = ['TEACHING','NON_TEACHING'];
export const employment = ['PERMANENT','CONTRACT','PART_TIME','VISITING','INTERN'];

export type Layout={columns:string[];lists:Record<number,string[]>;title:string};
export async function template(kind:Kind,layout?:Layout) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(kind,{views:[{state:'frozen',ySplit:1}]});
  sheet.columns = (layout?.columns??headers[kind]).map(header=>({header,width:Math.max(23,header.length+3),style:{numFmt:'@'}}));
  if(layout){
    book.title=layout.title;
    const options=book.addWorksheet('Choices',{state:'veryHidden'});
    options.getCell('A1').value=layout.title;
    for(const [index,values] of Object.entries(layout.lists)){
      if(!values.length)continue;
      const col=Number(index)+1;
      const letter=options.getColumn(col).letter;
      const range='Options_'+col;
      values.forEach((value,i)=>options.getCell(i+2,col).value=value);
      book.definedNames.add('Choices!$'+letter+'$2:$'+letter+'$'+(values.length+1),range);
      for(let i=2;i<=limit+1;i++)sheet.getCell(i,col).dataValidation={type:'list',formulae:[range],allowBlank:true,showErrorMessage:true};
    }
  }
  sheet.getRow(1).height = 26;
  sheet.getRow(1).eachCell(cell=>{
    cell.font = {bold:true,color:{argb:'FFFFFFFF'}};
    cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF155C86'}};
  });
  if (kind==='staff') {
    for (let n=2;n<=limit+1;n++) {
      for (const [col,values] of [['E',categories],['F',employment]] as const) {
        sheet.getCell(col+n).dataValidation = {type:'list',formulae:['"'+values.join(',')+'"'],showErrorMessage:true};
      }
    }
  }
  return Buffer.from(await book.xlsx.writeBuffer()).toString('base64');
}

// Parse only bounded XML parts. Never pass the original archive to ExcelJS.
function boundedWorkbook(input:Buffer) {
  const files:Record<string,Uint8Array> = Object.create(null);
  let size = 0, count = 0;
  const unzip = new Unzip(file=>{
    if (++count>80 || /\.bin$|externalLinks|embeddings/i.test(file.name)) throw new ImportError('Use a plain .xlsx template.');
    if (!/^(?:\[Content_Types\]\.xml|(?:xl|_rels|docProps)\/[\w./-]+\.(?:xml|rels))$/.test(file.name)) return;
    if (file.name.includes('..') || files[file.name]) throw new ImportError('Invalid workbook structure.');
    const parts:Uint8Array[] = [];
    file.ondata = (error,data,final)=>{
      if (error) throw error;
      size += data.length;
      if (size>4000000) throw new ImportError('Workbook expands beyond 4 MB. Use a fresh template.');
      parts.push(data);
      if (final) {
        const xml = Buffer.concat(parts);
        if (/<(?:\w+:)?(?:mergeCell|drawing|oleObject)\b/i.test(xml.toString())) throw new ImportError('Remove merged cells and embedded objects.');
        files[file.name] = xml;
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  for (let i=0;i<input.length;i+=4096) unzip.push(input.subarray(i,i+4096),i+4096>=input.length);
  return Buffer.from(zipSync(files,{level:0}));
}

import {displayName} from './display-name.js';
export async function readWorkbook(kind:Kind,base64:string,layout?:Layout) {
  const book = new ExcelJS.Workbook();
  try {
    const bytes = boundedWorkbook(Buffer.from(base64,'base64'));
    await book.xlsx.load(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError('Cannot read workbook. Use the downloaded .xlsx template.');
  }
  const sheet = book.worksheets[0];
  const columns=layout?.columns??headers[kind];
  const choices=book.worksheets[1];
  if (!sheet || sheet.state!=='visible'||book.worksheets.length!==(layout?2:1)||
    (layout&&(choices?.name!=='Choices'||choices.state==='visible'||choices.getCell('A1').value!==layout.title)))
    throw new ImportError('Download the current template for this campus and board.');
  if (sheet.rowCount>limit+1 || sheet.columnCount>columns.length) throw new ImportError('Use the template columns and at most 500 rows.');
  const rows:{line:number;values:string[]}[] = [];
  sheet.eachRow((row,line)=>{
    const values = columns.map((_,i)=>{
      const value = row.getCell(i+1).value;
      if (value==null) return '';
      if (typeof value!=='string' && typeof value!=='number') throw new ImportError('Row '+line+': use text or numbers only, not formulas or links.');
      return String(value).trim();
    });
    if (line===1) {
      if (columns.some((label,i)=>values[i]!==label)) throw new ImportError('Headers do not match the template.');
    } else if (values.some(Boolean)) {
      if (row.hidden) throw new ImportError('Unhide or remove row '+line+'.');
      for(const col of kind==='students'?[1,2,6,8]:[1,2])values[col]=displayName(values[col]);
      rows.push({line,values});
    }
  });
  if (!sheet.getRow(1).hasValues || !rows.length) throw new ImportError('Include the original headers and at least one record.');
  return rows;
}
