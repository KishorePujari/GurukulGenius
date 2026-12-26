const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright-core');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366])for(const kind of ['students','staff']){
      const page=await browser.newPage({viewport:{width,height:820}});
      page.setDefaultTimeout(4500);
      await page.setContent('<button id="add">Add</button>');
      const asset=file=>path.resolve(__dirname,'../../web',file);
      await page.addStyleTag({path:asset('people_import.css')});
      await page.addScriptTag({path:asset('people_import.js')});
      await page.evaluate(kind=>{
        window.GGShell={api:path=>path,getSessionToken:()=>''};
        window.fetch=async(path,init)=>{
          const preview=['New','Modified','Conflict','Unchanged'].map((status,i)=>({
            line:i+2,status,name:'Sample',code:'A'+i,detail:'Test',contacts:[],
            errors:i===2?['Review mobile']:[],changes:i===1?[{field:'First name',before:'Old',after:'New'}]:[]
          }));
          if(path.endsWith('confirm'))window.sent=JSON.parse(init.body);
          return {json:async()=>({ok:true,campuses:[{name:'Campus',id:'1'}],rows:[],preview,
            jobId:'job',totals:{New:1,Modified:1,Conflict:1,Unchanged:1},invites:0,invalid:1,
            created:1,updated:1,skipped:1,conflicts:1})};
        };
        window.attachPeopleImport(kind,document.querySelector('#add'),{value:'school'},{},{click(){}})(true);
      },kind);
      await page.getByText('Import Excel').click();
      await page.setInputFiles('#batchFile',{name:'data.xlsx',mimeType:'application/octet-stream',buffer:Buffer.from('sample')});
      await page.click('#batchPreview');
      await page.waitForSelector('#batchConfirm');
      assert.match(await page.textContent('#batchConfirm'),/1 new record only/);
      await page.selectOption('#batchFilter','Modified');
      assert.equal(await page.locator('#batchRows tr:visible').count(),1);
      assert.match(await page.innerText('#batchRows'),/Old → New/);
      await page.check('.batch-approve input');
      await page.selectOption('#batchFilter','Conflict');
      assert(await page.isVisible('#batchErrors'));
      await page.click('#batchConfirm');
      assert.deepEqual(await page.evaluate(()=>window.sent.approved),[3]);
      assert.match(await page.textContent('#batchStatus'),/1 updated/);
      await page.close();
      console.log(width,kind,'reconciliation passed');
    }
  }finally{await browser.close();}
})();
