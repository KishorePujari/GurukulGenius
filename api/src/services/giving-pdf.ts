import PDFDocument from 'pdfkit';
import {readFile} from 'node:fs/promises';
import {z} from 'zod';

export async function utilizationPdf(input:unknown){
  const money=z.string().regex(/^-?\d+$/);
  const {number,issued,snapshot:r}=z.object({number:z.string().regex(/^UC-\d+$/),issued:z.date(),
    snapshot:z.object({school:z.string(),campus:z.string(),title:z.string(),restriction:z.string().nullable(),
      received:money,paid:money,concessions:money,used:money,reserved:money,available:money,
      beneficiaries:z.number(),categories:z.array(z.object({category:z.string(),paid:money}))})}).parse(input);
  const doc=new PDFDocument({size:'A4',margin:44,info:{Title:'Fund utilization '+number}});
  const parts:Buffer[]=[];
  const result=new Promise<Buffer>((resolve,reject)=>{
    doc.on('data',part=>parts.push(part));
    doc.on('end',()=>resolve(Buffer.concat(parts)));
    doc.on('error',reject);
  });
  const inr=(v:string)=>'INR '+(BigInt(v)/100n).toLocaleString('en-IN')+'.'+v.slice(-2).padStart(2,'0');
  doc.rect(0,0,596,134).fill('#123955');
  doc.fillColor('white').font('Helvetica-Bold').fontSize(22).text('Fund utilization certificate');
  doc.font('Helvetica').fontSize(12).text(number+'   /   '+issued.toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST',44,87);
  doc.fillColor('#123955').fontSize(13).text(r.school+' / '+r.campus,44,158);
  doc.moveDown().font('Helvetica-Bold').fontSize(16).text(r.title);
  doc.font('Helvetica').fontSize(11).text('Restriction: '+(r.restriction||'Unrestricted within campaign')).moveDown();
  for(const [label,value] of [['Net receipts',r.received],['Payments recorded',r.paid],['Approved fee concessions',r.concessions],
    ['Total utilized',r.used],['Reserved, not yet utilized',r.reserved],['Available',r.available]]){
    doc.font(label==='Total utilized'?'Helvetica-Bold':'Helvetica').text(label+'     '+inr(value)).moveDown(.5);
  }
  doc.moveDown().font('Helvetica-Bold').text('Payments by purpose').moveDown(.5).font('Helvetica');
  for(const x of r.categories)doc.text(x.category+'     '+inr(x.paid));
  if(!r.categories.length)doc.text('None');
  doc.moveDown().text('Reported beneficiaries: '+r.beneficiaries);
  doc.moveDown().fontSize(10).fillColor('#426980').text('Institution statement as of issue. This is not an independent audit or tax certificate.');
  doc.end();
  return result;
}

const receipt=z.object({
  number:z.string().regex(/^GIV-\d+$/),school:z.string(),campus:z.string(),donor:z.string(),campaign:z.string(),
  day:z.string(),kind:z.string(),amount:z.string().regex(/^\d+$/),method:z.string(),reference:z.string(),
  logo:z.string().nullish(),refunded:z.string().nullish()
});
export async function receiptPdf(input:unknown){
  const r=receipt.parse(input);
  const doc=new PDFDocument({size:'A4',margin:44,info:{Title:'Contribution receipt '+r.number}});
  const buffers:Buffer[]=[];
  const done=new Promise<Buffer>((resolve,reject)=>{
    doc.on('data',chunk=>buffers.push(chunk));
    doc.on('end',()=>resolve(Buffer.concat(buffers)));
    doc.on('error',reject);
  });
  doc.rect(0,0,596,136).fill('#123955');
  doc.rect(0,136,596,5).fill('#17ad94');
  let left=44;
  if(r.logo&&/^\/uploads\/institution-logos\/[0-9a-f-]{36}\.png$/.test(r.logo)){
    try{
      const image=await readFile('.'+r.logo);
      if(image.readUInt32BE(16)*image.readUInt32BE(20)<=4000000){
        doc.image(image,44,36,{fit:[62,62]});
        left=124;
      }
    }catch{ /* The institution name remains the fallback brand. */ }
  }
  doc.fillColor('white').font('Helvetica-Bold').fontSize(17).text(r.school,left,28,{width:550-left,height:60});
  doc.font('Helvetica').fontSize(11).text(r.campus,left,94,{width:550-left,height:32});
  doc.fillColor('#123955').font('Helvetica-Bold').fontSize(21).text('Contribution receipt',44,180);
  doc.fontSize(13).text(r.number,345,185,{align:'right'});
  const rows=[['Received on',r.day],['From',r.donor],['Campaign',r.campaign],['Purpose',r.kind],
    ['Method',r.method],['Reference',r.reference]];
  rows.forEach(([label,value],i)=>{
    const y=244+54*i;
    doc.font('Helvetica').fontSize(11).fillColor('#426980').text(label,44,y,{width:128});
    doc.font('Helvetica-Bold').fillColor('#123955').text(value,175,y,{width:375,height:50});
  });
  doc.rect(44,580,507,60).fill('#e4f6f3');
  doc.fillColor('#09594b').fontSize(16).text('INR '+(Number(r.amount)/100).toLocaleString('en-IN',{minimumFractionDigits:2}),60,600);
  if(r.refunded)doc.fillColor('#962426').text('REFUNDED   /   '+r.refunded,44,674);
  doc.font('Helvetica').fontSize(10).fillColor('#426980').text('Electronic acknowledgement only. Not a tax certificate.',44,754);
  doc.end();
  return done;
}
