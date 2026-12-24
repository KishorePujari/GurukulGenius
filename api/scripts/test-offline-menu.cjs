const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const saved of [false,true]){
      const page=await browser.newPage({viewport:{width:360,height:740}});
      await page.route('http://localhost/**',route=>route.fulfill({body:'<body></body>',contentType:'text/html'}));
      await page.goto('http://localhost/');
      await page.evaluate(saved=>{
        window.GGSession={};
        window.GGRegister={openOffline:async()=>false};
        window.GGSync={mobile:true,identity:()=> 'teacher',read:async key=>{
          if(saved && key==='feed:work:timetable')return {title:'Week',syncedAt:Date.now(),
            expires:Date.now()+60000,rows:[{label:'Monday',periods:['Math']}]};
        }};
      },saved);
      for(const file of ['offline-work','offline-workflows','offline-data'])
        await page.addScriptTag({path:path.resolve(__dirname,'../../web',file+'.js')});
      assert(await page.evaluate(()=>GGData.open({token:'test',activeProfile:{roleCode:'TEACHER'}},()=>{})));
      const menu=page.getByRole('navigation');
      if(saved){
        assert.equal(await menu.getByRole('button').count(),1);
        await menu.getByText('Timetable').click({timeout:2000});
        assert(await page.getByText('Math').isVisible());
        await page.evaluate(()=>{GGSync.identity=()=> 'other';window.dispatchEvent(new Event('gg:unlocked'));});
        assert.equal(await page.getByText('Math').count(),0);
      }else{
        assert.equal(await menu.count(),0);
        assert(await page.getByText(/No current offline copies/).isVisible());
      }
      assert(await page.getByRole('button',{name:'Reconnect'}).isVisible());
      await page.close();
    }
    console.log('Offline menu: empty, saved timetable and profile switch passed');
    const login=require('node:fs').readFileSync(path.resolve(__dirname,'../../web/index.html'),'utf8')
      .replace(/<script[^>]*><\/script>/g,'');
    for(const mode of ['first','missing','saved','manual']){
      const page=await browser.newPage();
      page.setDefaultTimeout(3000);
      await page.route('**/*',route=>route.fulfill({contentType:'text/html',
        body:route.request().url().includes('index.html')?login:'<body></body>'}));
      await page.goto('http://localhost/index.html'+(mode==='manual'?'?reason=retry':''));
      await page.evaluate(mode=>{
        Object.defineProperty(navigator,'onLine',{value:false});
        window.GGSync={mobile:true,identity:()=>mode==='first'?null:'test'};
        window.GGSession={read:async()=>mode==='missing'?null:{token:'test'}};
        window.fetch=async()=>{throw new TypeError('Offline');};
      },mode);
      await page.addScriptTag({path:path.resolve(__dirname,'../../web/app.js')});
      if(mode==='manual')await page.locator('#resumeSessionBtn').click();
      if(mode==='manual'||mode==='saved')await page.waitForURL('**/dashboard.html');
      else {
        assert(await page.locator('#resumeSessionBtn').isHidden());
        assert.match(await page.locator('#message').textContent(),/Connect/);
        assert.match(page.url(),/index.html$/);
      }
      await page.close();
    }
    console.log('Offline login: first use, missing session, automatic and manual resume passed');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
