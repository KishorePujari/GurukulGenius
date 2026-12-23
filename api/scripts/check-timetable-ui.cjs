const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:800}});
      page.setDefaultTimeout(5000);
      const profile={tenantId:'school',profileId:'admin',roleCode:'PRINCIPAL',campusId:'main'};
      const errors=[],calls=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if(/^[a-z_.-]+\.(js|html|css)$/.test(file))return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(file.endsWith('/bootstrap'))return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,
          snapshot:{...profile,effectivePermissions:['timetable.manage'],effectiveFeatureFlags:[]}}});

        if(!file.startsWith('v1/timetable/'))return route.abort();
        const action=file.split('/').pop(),body=route.request().postDataJSON();
        calls.push({action,body});
        const saved=calls.find(call=>call.action==='save')?.body;
        const lesson={id:'1',kind:'Lesson',teacher:'t',section:'s',subject:'m',start:'09:00',end:'09:45',day:1,period:1,room:'Lab'};
        return route.fulfill({json:{ok:true,schools:[{id:'school',name:'Test'}],campuses:[{id:'main',name:'Campus'}],
          years:[{id:'year',name:'Test',start:'2027-04-01',end:'2028-03-31',current:true}],
          plan:saved?.plan??{days:[1,2],slots:[],cover:[],events:[],unavailable:[]},settings:saved?.settings,version:saved?1:0,
          history:[],issues:[],publishedVersion:null,refs:{sections:[{id:'s',course:'c',name:'Class A'}],subjects:[{id:'m',course:'c',name:'Math'}],
          teachers:[{id:'t',name:'Teacher'}],assignments:[]},additions:[lesson],loads:[{teacher:'t',weekly:1,peak:1}],
          unplaced:[{section:'s',subject:'m',remaining:2,reason:'No free classroom'}]}});
      });
      try{
        await page.goto('https://localhost/manage_timetable.html');
        await page.click('#generator > summary');
        await page.fill('#roomPool','Lab');
        await page.click('#generateForm .primary');
        await page.waitForSelector('#proposal button');
        assert.match(await page.textContent('#proposal'),/No free classroom/);
        await page.fill('#dayLimit','5');
        assert.equal(await page.locator('#proposal button').count(),0);
        await page.click('#generateForm .primary');
        await page.click('#proposal button');
        assert.equal(calls.some(x=>x.action==='save'),false);
        await page.click('#savePlan');
        await page.waitForFunction(()=>document.getElementById('ttStatus').textContent.includes('Draft saved'));
        assert.equal(calls.find(x=>x.action==='save').body.plan.slots.length,1);
        assert.equal(calls.some(x=>x.action==='publish'),false);
        assert.deepEqual(errors,[]);
        console.log(width,'preview, invalidation, apply and draft passed');
      }catch(e){console.log(errors,(await page.innerText('body')).slice(-420));throw e;}
      await page.close();
    }
  }finally{await browser.close();}
})();
