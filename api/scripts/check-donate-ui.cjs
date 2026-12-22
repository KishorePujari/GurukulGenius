const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [375,1366]){
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(4000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      let submitted;
      await page.route('**/*',route=>{
        const req=route.request(),file=new URL(req.url()).pathname.slice(1);
        if(/^donate\.(js|html|css)$/.test(file))return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/'))return route.abort();
        if(file.endsWith('campaign'))return route.fulfill({json:{ok:true,school:'Demo School',campus:'Main',kind:'Sponsorship',monthly:true,
          mode:'test',goal:'5000000',received:'50000',deadline:'2029-12-30',title:'Science fair',purpose:'Fund new lab equipment.'}});
        if(file.endsWith('start'))submitted=req.postDataJSON();
        if(file.endsWith('impact'))return route.fulfill({json:{ok:true,report:{title:'Lab fund',received:'50000',used:'20000',available:'30000',
          reserved:'0',categories:[{category:'Supplies',paid:'20000'}],updates:[],certificates:[{id:'one',number:'UC-1'}]}}});
        return route.fulfill({json:{ok:true,mode:'test',cycles:3,state:file.endsWith('cancel')?'cancelled':'active',amount:50000,receipts:[{number:'GIV-1'}]}});
      });
      await page.goto('https://localhost/donate.html?school=a&code=b');
      await page.fill('#company','Example company');
      await page.fill('#terms','Science kits');
      await page.fill('#amount','500');
      await page.selectOption('#cycles','3');
      await page.check('#agree');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.click('#submit');
      await page.click('#impact');
      await page.getByText(/Supplies:/).waitFor();
      const download=page.waitForEvent('download');
      await page.getByText(/Utilization certificate/).click();
      assert.equal((await download).suggestedFilename(),'UC-1.pdf');
      await page.click('#cancel');
      await page.click('#stop');
      await page.getByText(/cancelled/).waitFor();
      assert.equal(submitted.amount,50000);
      assert.equal(submitted.cycles,3);
      assert.equal(submitted.organization,'Example company');
      assert.equal(new URL(page.url()).hash,'#'+submitted.key);
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
