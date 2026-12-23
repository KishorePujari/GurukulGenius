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
          snapshot:{...profile,effectivePermissions:['planning.view','planning.manage'],effectiveFeatureFlags:[]}}});

        if(!file.startsWith('v1/planning/'))return route.abort();
        const op=file.split('/').pop(),body=route.request().postDataJSON();
        calls.push({op,body});
        const details={topic:'Attendance',baseline:60,target:90,goal:'Discuss barriers'};
        const assigned=calls.some(c=>c.op==='coordinate');
        if(op==='balance')return route.fulfill({json:{ok:true,assigned:1,fingerprint:'preview',
          assignments:[{name:'Student',counsellor:'Test counsellor'}]}});
        if(op==='supportBoard')return route.fulfill({json:{ok:true,workload:[{name:'Test counsellor',total:0,overdue:0}],board:{open:1,unassigned:assigned?0:1,overdue:0,
          escalated:0,reviewed:1,improved:1,reached:0,achieved:0,total:1,matches:1,items:[{id:'case1',name:'Test learner',details,
            section:'Grade 1',subject:'Math',owner:assigned?'Test counsellor':null,due:'2026-12-26',latest:75}]}}});
        if(op==='supportCase')return route.fulfill({json:{ok:true,plan:{details,lessons:[],reviews:[],version:1,due:'2026-12-26'},
          name:'Test learner',history:[],counsellors:[{id:'advisor',name:'Test counsellor'}]}});
        if(op==='risk')return route.fulfill({json:{ok:true,from:'2026-10-29',split:'2026-11-26',end:'2026-12-23',
          reviews:[{id:'child',name:'Test learner',open:0,count:1,signals:[{source:'Attendance',score:60,total:10,
            previous:90,previousTotal:10,reason:'Below 85%',target:90,goal:'Discuss barriers'}]}]}});
        if(op==='interventions'){
          const created=calls.find(c=>c.op==='intervene')?.body,session=calls.find(c=>c.op==='remedial')?.body;
          const reviewed=calls.some(c=>c.op==='review');
          return route.fulfill({json:{ok:true,roster:[{id:'child',name:'Test learner'}],
            monitoring:created?[{student:'child',plan:'plan',expected:1,received:0,due:2,timely:1,late:0,overdue:1,
              pending:!calls.some(c=>c.op==='contacted')}]:[],
            gaps:[{topic:'Halves',percent:40,total:5,level:'Review'}],plans:created?[{id:'plan',details:created,
              due:created.due,closed:calls.some(c=>c.op==='resolve'),version:reviewed?3:session?2:1,
              lessons:session?[{...session,id:'class',name:'Teacher',state:reviewed?'Completed':'Planned'}]:[],
              reviews:reviewed?[{recorded:'2026-12-23',feedback:'Ready',score:85}]:[]}]:[]}});
        }
        const missed=calls.some(c=>c.op==='miss'),checked=calls.some(c=>c.op==='checkpoint');
        const lesson={id:'original',unit:'unit',teacher:'staff',name:'Teacher',topic:'Fractions',activity:'Halves',
          state:missed?'Cancelled':'Planned',reason:missed?'Closure':null,day:'2026-12-22',period:1,version:missed?2:1};
        return route.fulfill({json:{ok:true,schools:[{id:'school',name:'School'}],campuses:[{id:'main',name:'Main'}],
          years:[{id:'year',name:'Year',current:true}],section:'s',subject:'m',sections:[{id:'s',name:'A'}],subjects:[{id:'m',name:'Math'}],
          access:{manage:true,canSupport:true,canCoordinate:true},today:'2026-12-23',start:'2026-06-01',end:'2027-05-31',periods:[],progress:[],
          teachers:[{id:'staff',name:'Teacher'}],coverage:{covered:1,target:3,percent:33},
          units:[{id:'unit',title:'Math',published:true,target:3,done:1,planned:0,due:'2026-12-21'}],
          lessons:[lesson,{...lesson,id:'done',state:'Completed',checks:checked?[{at:'2026-12-23',support:2,assessed:12,note:'Review'}]:[]}]}});
      });
      try{
        await page.goto('https://localhost/academic_planning.html');
        const click=op=>page.click('[data-op="'+op+'"]');
        const fill=(name,value)=>page.fill('#planForm [name='+name+']',value);
        await click('tab:Student Support');
        await click('balance');
        await fill('due','2026-12-25');
        await page.click('#save');
        await page.waitForSelector('text=Student to Test counsellor');
        await page.click('#save');
        await page.waitForSelector('text=1 cases assigned.');
        assert.equal(calls.filter(c=>c.op==='balance')[1].body.confirm,'preview');
        await click('queue:All');
        assert.match(await page.innerText('#bookContent'),/\+15 points/);
        await click('case:case1');
        await fill('due','2026-12-25');await fill('note','Private note');await page.click('#save');
        await page.waitForSelector('text=Counsellor: Test counsellor');
        const assignedCase=calls.find(c=>c.op==='coordinate').body;
        assert.equal(assignedCase.owner,'advisor');
        assert.equal(assignedCase.operation,'assign');
        console.log(width,'dashboard, progress and counsellor assignment passed');
        await click('tab:Continuity');
        await click('continuity:Syllabus gaps');
        assert.match(await page.innerText('#bookContent'),/2 still to schedule/);
        await click('continuity:Learning checks');
        await click('checkpoint:done');
        await fill('assessed','12');await fill('support','2');await fill('note','Review');
        await page.click('#save');
        await page.waitForSelector('text=2 of 12 need support');
        await click('continuity:Missed lessons');
        await click('miss:original');
        await fill('reason','Closure');await page.click('#save');
        await click('recover:original');
        await fill('day','2026-12-24');await fill('period','3');await page.click('#save');
        await page.waitForSelector('#bookContent h3:text("Lessons")');
        const recovery=calls.find(c=>c.op==='recover').body;
        assert.equal(recovery.period,3);assert.equal(recovery.version,2);
        await click('tab:Early support');
        await click('suggest:child:0');
        assert.equal(await page.inputValue('[name=goal]'),'Discuss barriers');
        assert.equal(await page.inputValue('[name=baseline]'),'60');
        assert.equal(await page.inputValue('[name=target]'),'90');
        assert.equal(calls.some(c=>c.op==='intervene'),false);
        await click('dismiss');
        await click('tab:Interventions');
        await page.click('#bookContent summary');
        await click('intervene:0');
        await fill('goal','Compare fractions');await fill('due','2026-12-26');await page.click('#save');
        await page.click('summary:has-text("Parent engagement")');
        await page.waitForSelector('text=1 of 2 on time');
        await click('engagement:child');
        await click('contacted:plan');await page.click('#save');
        await page.waitForSelector('[data-op="contacted:plan"]',{state:'detached'});
        assert.equal(calls.find(c=>c.op==='contacted').body.student,'child');
        await click('remedial:plan');
        await fill('day','2026-12-23');await fill('period','2');await fill('activity','Fold paper');
        await page.click('#save');
        await click('review:plan:class');
        await fill('score','85');await fill('feedback','Ready');await page.click('#save');
        await click('resolve:plan');await page.click('#save');
        await page.waitForSelector('text=Achieved');
        assert.equal(calls.find(x=>x.op==='review').body.student,'child');
        assert.equal(calls.find(x=>x.op==='review').body.lesson,'class');
        console.log(width,'intervention, lesson, progress and closure passed');
        assert.deepEqual(errors,[]);
        console.log(width,'syllabus gaps, learning checks, miss and recovery passed');
      }catch(e){console.log(errors,(await page.innerText('body')).slice(-420));throw e;}
      await page.close();
      const family=await browser.newPage({viewport:{width,height:800}});
      family.setDefaultTimeout(4000);
      await family.evaluate(()=>{
        window.GGShell={mountPage:({contentHtml})=>document.body.innerHTML=contentHtml,boot:async()=>{},
          getActiveWard:()=>({studentId:'child'}),getActiveProfile:()=>({}),getSessionToken:()=>'',api:v=>v};
        window.responses=[];
        window.fetch=async(url,{body})=>{
          const op=url.split('/').pop();
          const plan={id:'one',version:1,details:{topic:'Math',goal:'Practice',baseline:40,target:80},
            lessons:[],reviews:[],practice:[{id:'work',note:'Count',due:'2026-12-23'}]};
          if(['acknowledge','practiceDone','parentFeedback'].includes(op))responses.push(JSON.parse(body));
          return {json:async()=>({ok:true,family:true,parent:true,schools:[{id:'s'}],campuses:[{id:'c'}],
            years:[{id:'y'}],subject:'m',sections:[{id:'a'}],subjects:[{id:'m'}],units:[],lessons:[],
            coverage:{},progress:[],access:{canSupport:true},plans:[plan],today:'2026-12-23'})};
        };
      });
      await family.addScriptTag({path:path.resolve(__dirname,'../../web/academic_planning.js')});
      await family.click('[data-op="tab:Interventions"]');
      for(const action of ['acknowledge:one','practiceDone:one:work','parentFeedback:one']){
        await family.click('[data-op="'+action+'"]');
        if(action.startsWith('parentFeedback'))await family.fill('[name=feedback]','All done');
        await family.click('#save');
        await family.waitForSelector('text=Saved.');
      }
      const responses=await family.evaluate(()=>window.responses);
      assert.equal(responses.length,3);
      assert.ok(responses.every(r=>r.studentId==='child'&&r.id==='one'));
      assert.equal(responses[1].task,'work');
      assert.equal(responses[2].feedback,'All done');
      assert.equal(await family.locator('[data-op^="homePractice"]').count(),0);
      await family.close();
      console.log(width,'parent actions and ward context passed');
    }
  }finally{await browser.close();}
})();
