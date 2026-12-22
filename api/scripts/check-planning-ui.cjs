const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const roleCode of ['PARENT','TEACHER','SUPER_ADMIN'])for(const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(4000);
      const profile={tenantId:'school',profileId:'self',roleCode,name:'Sample User'};
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      const actions={};
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if (!file.startsWith('v1/')||file.endsWith('/events')) return route.abort();
        const op=file.split('/').pop();
        if(file.includes('/planning/'))actions[op]=route.request().postDataJSON();
        const family=roleCode==='PARENT';
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['planning.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses:[{id:'main',name:'Main'}],family,wards:[{studentId:'a',fullName:'Child',campusId:'main'}],
          access:{family,manage:roleCode==='SUPER_ADMIN',teach:roleCode==='TEACHER'},
          today:'2026-05-04',start:'2026-04-01',end:'2027-03-31',years:[{id:'y',name:'Year',current:true}],
          sections:[{id:'s',name:'Class A'}],subjects:[{id:'m',name:'Math'}],section:'s',subject:'m',
          coverage:{percent:50,target:2,covered:1},units:[{id:'u',title:'Shapes',objective:'Identify shapes',target:2,done:1,planned:0,due:'2026-05-04',published:true},
            ...(roleCode==='SUPER_ADMIN'?[{id:'draft',title:'Practice',objective:'Test',target:2,version:1,done:0,planned:0,due:'2026-05-04',published:false}]:[])],
          lessons:[],teachers:family?[]:[{id:'t',name:'Teacher'}],progress:[{name:'Teacher',total:2,completed:1,overdue:0}]}});
      });
      await page.goto('https://localhost/academic_planning.html');
      const click=k=>page.click('[data-op="'+k+'"]');
      await page.getByText('Shapes',{exact:true}).waitFor();
      if(roleCode==='PARENT'){
        assert.equal(actions.list.studentId,'a');
        assert.equal(await page.locator('[data-op="lesson:u"]').count(),0);
      }else{
        if(roleCode==='TEACHER'){
          await click('lesson:u');
          await page.fill('[name=day]','2026-05-04');
          await page.fill('[name=topic]','Circles');
          await page.fill('[name=activity]','Draw circles');
        }else{
          await click('unit');
          await page.fill('[name=title]','Fractions');
          await page.fill('[name=objective]','Identify halves');
          await page.fill('[name=due]','2026-05-04');
        }
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.equal(actions[roleCode==='TEACHER'?'lesson':'unit'].subject,'m');
        if(roleCode==='SUPER_ADMIN'){
          await click('publish:draft');
          await page.click('#save');
          await page.waitForSelector('#enrollDialog',{state:'hidden'});
          assert.equal(actions.publish.version,1);
        }
        await click('tab:Teacher progress');
        await page.getByText('50% delivered').waitFor();
      }
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.close();
    }
    console.log('Planning UI passed');
  }finally{await browser.close();}
})();
