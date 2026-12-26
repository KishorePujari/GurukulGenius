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
          snapshot:{...profile,effectivePermissions:['timetable.manage','hr.view'],effectiveFeatureFlags:[]}}});

        if(file.startsWith('v1/hr-staff/'))return route.fulfill({json:{ok:true,isEnabled:true,
          institutions:[{id:'school',name:'Test'}],campuses:[{id:'main',name:'Campus',institutionId:'school'}],rows:[]}});
        if(!file.startsWith('v1/timetable/'))return route.abort();
        const action=file.split('/').pop(),body=route.request().postDataJSON();
        calls.push({action,body});
        if(action==='teacherHours')return route.fulfill({json:{ok:true,teacher:{name:'Teacher',version:0,visiting:true},restrictions:[{yearId:'year',name:'Test',version:1,start:'2027-04-01',end:'2028-03-31',windows:[{from:'2027-04-01',to:'2028-03-31',days:[1],start:'08:00',end:'12:00'}]}]}});
        const saved=calls.filter(call=>call.action==='save').at(-1)?.body;
        const lesson={id:'1',kind:'Lesson',teacher:'t',section:'s',subject:'m',start:'09:00',end:'09:45',day:1,period:1,room:'Lab'};
        return route.fulfill({json:{ok:true,schools:[{id:'school',name:'Test'}],campuses:[{id:'main',name:'Campus'}],
          years:[{id:'year',name:'Test',start:'2027-04-01',end:'2028-03-31',current:true}],
          plan:saved?.plan??{days:[1,2],slots:[],teachingHours:[{teacher:'t',days:[1],start:'08:00',end:'12:00'}],cover:[],events:[],unavailable:[]},settings:saved?.settings,version:saved?1:0,
          history:[],issues:[],publishedVersion:null,refs:{sections:[{id:'s',course:'c',name:'Class A'}],subjects:[{id:'m',course:'c',name:'Math'}],
          teachers:[{id:'t',name:'Teacher'},{id:'sub',name:'Replacement'}],assignments:[{teacher:'t',section:'s',subject:'m'}]},
          teacherLimits:{sub:{needsHours:true}},publishedSlots:[lesson],additions:[lesson],loads:[{teacher:'t',weekly:1,peak:1}],
          changes:[{slot:'1',date:'2027-04-05',previous:'t',teacher:'sub',reason:'Same subject',daily:2,weekly:10}],
          limits:{daily:6,weekly:25},gaps:[],
          unplaced:[{section:'s',subject:'m',remaining:2,reason:'No free classroom'}]}});
      });
      try{
        await page.goto('https://localhost/manage_timetable.html?institutionId=school&campusId=main');
        await page.click('#workload > summary');
        assert(await page.isHidden('#workEdit'));
        await page.selectOption('#workTeacher','sub');
        assert.match(await page.innerText('#workRows'),/Visiting hours missing/);
        await page.selectOption('#workTeacher','t');
        assert.match(await page.innerText('#workRows'),/Published: 1.*Math 0/s);
        assert.equal(await page.locator('#hoursPanel,#teachingHours,#profileHours').count(),0);
        assert.match(await page.innerText('#workRows'),/Year restriction: Monday 08:00 - 12:00/);
        await page.click('#workRows a');
        await page.waitForSelector('.hours-editor [data-add="08:00"]');
        assert.equal(calls.find(x=>x.action==='teacherHours').body.teacher,'t');
        assert.equal(await page.locator('.year-limits fieldset').count(),1);
        await page.click('[data-add="08:00"]');
        await page.check('.hours-editor .windows fieldset label:nth-child(2) input[type=checkbox]');
        await page.click('.hours-editor .primary');
        await page.waitForSelector('.hours-editor',{state:'detached'});
        assert.deepEqual(calls.find(c=>c.body.change).body.change.policy.windows,[{start:'08:00',end:'12:00',days:[1]}]);
        assert.deepEqual(calls.find(c=>c.body.change).body.change.restrictions,[]);
        await page.goto('https://localhost/manage_timetable.html?institutionId=school&campusId=main');
        await page.click('#generator > summary');
        await page.locator('#targetList > details > summary').first().click();
        await page.fill('#targetList input[placeholder*="08:30"]','09:00-09:45, 09:45-10:30');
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
        assert.equal(calls.find(x=>x.action==='save').body.settings.custom.s[1].end,'10:30');
        await page.click('#draftEntries button:text-is("Lock")');
        await page.selectOption('#regenerate','s');
        await page.click('#generateForm .primary');
        await page.waitForSelector('#proposal button');
        assert.equal(calls.filter(x=>x.action==='generate').at(-1).body.plan.slots[0].locked,true);
        await page.click('#discardPlan');
        await page.click('#discardDialog [value="discard"]');
        await page.waitForSelector('#discardPlan',{state:'hidden'});
        assert.deepEqual(calls.find(x=>x.action==='save').body.plan.teachingHours[0].days,[1]);
        assert(await page.isDisabled('#ttSchool')&&await page.isDisabled('#ttCampus'));
        await page.goto('https://localhost/teacher_substitutions.html');
        await page.waitForSelector('#recommend button');
        assert.equal(await page.locator('#teachingHours,#hoursPanel').count(),0);
        await page.click('#recommend button');
        await page.waitForSelector('#coverPreview button');
        assert.match(await page.textContent('#coverPreview'),/Same subject/);
        await page.click('#coverPreview button');
        assert.match(await page.textContent('#draftEntries'),/Replacement/);
        await page.click('#savePlan');
        await page.waitForFunction(()=>document.getElementById('ttStatus').textContent.includes('Draft saved'));
        assert.deepEqual(calls.filter(x=>x.action==='save').at(-1).body.plan.cover,[{date:'2027-04-05',slot:'1',teacher:'sub'}]);
        assert.equal(calls.some(x=>x.action==='publish'),false);
        assert.deepEqual(errors,[]);
        console.log(width,'preview, invalidation, apply and draft passed');
      }catch(e){console.log(errors,(await page.innerText('body')).slice(-420));throw e;}
      await page.close();
    }
  }finally{await browser.close();}
})();
