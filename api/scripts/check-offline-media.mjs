import {chromium} from 'playwright-core';
import PDFDocument from 'pdfkit';
import assert from 'node:assert/strict';
import {productionAsset} from '../../shared/release-web.mjs';
const doc=new PDFDocument(),chunks=[];
doc.on('data',b=>chunks.push(b));
const end=new Promise(resolve=>doc.on('end',resolve));
doc.text('First').addPage().text('Last').end();
await end;
const browser=await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.route('https://school.test/',r=>r.fulfill({contentType:'text/html',body:'<main></main>'}));
  await page.goto('https://school.test/');
  await page.context().setOffline(true);
  await page.addScriptTag({content:productionAsset('offline-pdf.js').toString()});
  await page.evaluate(url=>{
    window.GGSession={};
    window.GGShell={savedScreen:()=>({valid:()=>!window.changed})};
    window.GGSync={mobile:true,nativeRecords:true,read:async key=>key==='feed:media:hash:0'?{data:url}:null};
  },'data:application/pdf;base64,'+Buffer.concat(chunks).toString('base64'));
  await page.addScriptTag({content:productionAsset('offline-data.js').toString()});
  for(const mode of ['missing','expired','changed','valid']){
    await page.evaluate(mode=>{
      const host=document.querySelector('main');
      host.replaceChildren();
      window.changed=mode==='changed';
      GGData.attachment(host,{revision:'receipt',file:{revision:'hash',parts:mode==='missing'?2:1,
        expires:Date.now()+(mode==='expired'?-1:60000)}},()=>window.reviewed=true);
    },mode);
    await page.getByText('Open saved attachment').click();
    if(mode!=='valid')await page.getByText(/Reconnect/).waitFor();
    else{
      await page.getByText('Page 1 of 2').waitFor();
      assert(!await page.evaluate(()=>window.reviewed));
      await page.getByText('Next').click();
      await page.getByText('Page 2 of 2').waitFor();
      assert(await page.evaluate(()=>window.reviewed));
    }
  }
  await page.evaluate(()=>{
    window.reviewed=false;
    const host=document.querySelector('main');
    host.replaceChildren();
    const file={parts:1,revision:'hash',expires:Date.now()+60000};
    GGData.attachment(host,{file:{files:[file,file]}},()=>window.reviewed=true);
  });
  for(const n of [1,2]){
    await page.getByText('Open attachment '+n+' of 2').click();
    await page.getByText('Next').last().click();
    await page.getByText('Page 2 of 2').nth(n-1).waitFor();
    assert.equal(await page.evaluate(()=>window.reviewed),n===2);
  }
  console.log('Multiple PDFs, missing chunks, expiry and changed context passed');
  await page.context().setOffline(false);
  await page.evaluate(()=>{
    const host=document.querySelector('main');
    host.replaceChildren();
    const row={id:'assignment',file:{revision:'hash',parts:1,expires:Date.now()-1000}};
    const saved={valid:()=>true,record:{rows:[row]},transport:{recover:async(name,id)=>{
      if(name!=='homework'||id!==row.id)throw Error();
      row.file={...row.file,expires:Date.now()+60000};
    }}};
    GGSync.identity=()=>'owner';
    GGShell.savedScreen=()=>saved;
    GGShell.collection=()=>({name:'homework'});
    GGData.attachment(host,row);
  });
  await page.getByText('Open saved attachment').click();
  await page.getByText('Download attachments').click();
  await page.getByText('Attachments saved').waitFor();
  await page.context().setOffline(true);
  await page.getByText('Open saved attachment').click();
  await page.getByText('Page 1 of 2').waitFor();
  console.log('Switched workspace expired PDF recovery and offline reopen passed');
}finally{await browser.close();}
