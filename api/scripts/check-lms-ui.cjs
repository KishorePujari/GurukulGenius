const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const roleCode of ['PARENT','TEACHER','STUDENT'])for(const width of [390,1366]) {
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
        if (!file.startsWith('v1/')||(file.endsWith('/events')&&file!=='v1/lms/events')) return route.abort();
        const op=file.split('/').pop();
        if(file.includes('/lms/'))actions[op]=route.request().postDataJSON();
        const family=roleCode!=='TEACHER';
        const slot={starts:'2026-12-20T09:00:00Z',ends:'2026-12-20T09:15:00Z',venue:'Library',teacher:'Teacher',revision:0};
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['lms.view'],effectiveFeatureFlags:[]},schools:[{id:'school',name:'School'}],
          campuses:[{id:'main',name:'Main'}],family,wards:[{studentId:'a',fullName:'Child',campusId:'main'}],
          groupAccess:{manage:!family},groups:[{id:'red',name:'Red',kind:'House',points:12},
            {id:'blue',name:'Blue',kind:'House',points:12},{id:'union',kind:'Council',name:'Student council'}],
          members:[{student:'a',id:'red',kind:'House',leadership:'Captain',version:'original'}],ledger:[],
          contests:[{id:'quiz',title:'Quiz',day:'2026-11-01',revision:0,houses:['red','blue']}],
          eventAccess:{manage:!family,register:family,parent:roleCode==='PARENT'},
          eventYear:{start:'2026-04-01',end:'2027-03-31',today:'2026-12-01'},today:'2026-12-01',
          events:[{id:'race',kind:'Sports',subject:'m',day:'2026-12-12',time:'10:00',deadline:'2026-12-10',
            venue:'Track',title:'Relay',description:'Team race',capacity:10,booked:2,consent:true,revision:0,state:'Published',started:!family}],
          ptm:roleCode==='STUDENT'?null:family?'Parent':'Teacher',
          requests:[{id:'plan',name:'Child',reason:'Review overdue',topic:'Reading'}],
          meetings:[{...slot,id:'free',state:'Open'},{...slot,id:'past',learner:'Child',state:'Booked',started:true},
            {...slot,id:'ended',state:'Booked',started:true,ended:true},
            {...slot,id:'retry',state:'Open',replacement:true},
            {...slot,id:'done',private:family,topic:'Reading',state:'Completed',started:true,summary:{notes:'Read daily',feedback:'Good effort',
              goals:[{task:'Read',owner:'Student',due:'2027-01-01',baseline:'5 minutes',target:'10 minutes'}],history:[[]]}}],
          portfolio:true,managePortfolio:!family,roster:op==='eventRoster'?[{student:'a',name:'Child',revision:2,status:'Registered'}]:[{id:'a',name:'Child'}],person:{name:'Child',code:'001'},
          start:'2026-04-01',end:'2027-03-31',entries:[
            {id:'one',subject:'m',category:'Achievement',state:'Published',details:{title:'Art fair',description:'Watercolour'}},
            ...family?[]:[{id:'two',subject:'m',own:true,category:'Behaviour',state:'Draft',details:{title:'Private draft'}}]],
          development:[{subject:'m',assigned:2,completed:1,readings:1,mastered:4,skills:[]}],
          skills:!family,students:[{id:'a',name:'Child'}],scenario:'Take turns',choices:['Ask','Wait','Leave'],
          task:'Write a response',criteria:['Listen','Respond'],correct:0,explanation:'Invite others.',
          response:op==='review'?{choice:0,reflection:'I would invite them.'}:undefined,
          tutor:roleCode==='STUDENT',ai:true,steps:['Count sides'],hint:'Count',solution:'Three',
          source:'Shapes',question:'How many?',difficulty:'Standard',access:{family,content:!family,quiz:!family,report:!family,attempt:roleCode==='STUDENT'},
          years:[{id:'y',name:'Year',current:true}],sections:[{id:'s',name:'Class A'}],section:'s',
          subjects:[{id:'m',name:'Math'}],subject:'m',items:[
            {id:'skill1',title:'Teamwork',kind:'LifeSkill',topic:'Communication',pending:1,state:'Published',attempts:0},
            {id:'reading',title:'Angles',topic:'Geometry',kind:'Reading',state:'Published',attempts:0},
            {id:'quiz',title:'Triangles',topic:'Geometry',kind:'Adaptive',count:1,state:'Published',attempts:0}],
          bank:family?[]:[{id:'q',question:{prompt:'Sides?',topic:'Geometry',choices:['2','3'],correct:1,kind:'Practice'}}],
          path:[{topic:'Geometry',level:'Review',difficulty:'Foundation',baseline:0,correct:0,total:1,percent:0,resource:'reading',practice:'quiz'}],
          revision:0,language:'en-IN',order:[0],words:[{word:'chapter',example:'Read the chapter.'}],
          checks:[{prompt:'Sides?',choices:['2','3']}],state:{percent:0,cards:[{streak:0,tries:0}],words:1,mastered:0},
          results:[{answer:'chapter',correct:true}],round:[4],progress:[],text:'Read the chapter.',questions:[{prompt:'Sides?',choices:['2','3']}],
          score:1,total:1,feedback:[{prompt:'Sides?',correct:true,answer:'3',explanation:'Three sides'}]}});
      });
      await page.goto('https://localhost/lms.html');
      const click=k=>page.click('[data-op="'+k+'"]');
      await click('tab:Clubs & Houses');
      await page.getByText('Rank 1',{exact:true}).first().waitFor();
      assert.equal(await page.getByText('Rank 1',{exact:true}).count(),2);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(roleCode==='TEACHER'){
        await click('groupView:Memberships');
        await click('groupStudent:a');
        await page.selectOption('[name=group]','blue');
        await page.getByText(/transfers the student from Red/).waitFor();
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.equal(actions.groupMember.version,'original');
        assert.equal(actions.groupMember.id,'blue');
        await click('groupView:Competitions');
        await click('contestScore:quiz');
        await page.fill('[name=score0]','11');
        await page.fill('[name=score1]','8');
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.deepEqual(actions.contestScore.scores,[11,8]);
      }else{
        await page.getByText(/Captain.*Your house/).waitFor();
        assert.equal(await page.locator('[data-op="groupView:Memberships"]').count(),0);
      }
      await click('tab:Events');
      await click('eventDay:2026-12-12');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(roleCode==='TEACHER'){
        await click('eventRoster:race');
        await click('result:0');
        await page.fill('[name=award]','Gold');
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.equal(actions.eventResult.award,'Gold');
        assert.equal(actions.eventResult.student,'a');
      }else{
        await click('eventRegister:race');
        if(roleCode==='PARENT'){
          await page.click('#save');
          assert.ok(!actions.eventRegister);
          await page.check('[name=agree]');
        }
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.equal(actions.eventRegister.consent,roleCode==='PARENT');
      }
      if(roleCode==='STUDENT')assert.equal(await page.locator('[data-op="tab:Parent meetings"]').count(),0);
      else{
        await click('tab:Parent meetings');
        if(roleCode==='TEACHER'){
          await click('scheduleMeeting');
          await page.fill('[name=starts]','2027-01-12T12:00');
          await page.fill('[name=venue]','Room 1');
          await page.click('#save');
          await page.waitForSelector('#enrollDialog',{state:'hidden'});
          assert.equal(actions.scheduleMeeting.minutes,15);
          await click('scheduleMeeting:plan');
          await page.fill('[name=starts]','2027-01-12T13:00');
          await page.fill('[name=venue]','Office');
          await page.click('#save');
          await page.waitForSelector('#enrollDialog',{state:'hidden'});
          assert.equal(actions.scheduleMeeting.plan,'plan');
          await click('missMeeting:ended');
          await page.click('#save');
          await page.waitForSelector('#enrollDialog',{state:'hidden'});
          assert.equal(actions.missMeeting.id,'ended');
          await click('finishMeeting:past');
          for(const [key,value] of Object.entries({feedback:'Nice work',notes:'Keep practising',task0:'Read',baseline0:'5',target0:'10',due0:'2027-01-15'}))
            await page.fill('[name='+key+']',value);
          await page.click('#save');
          await page.waitForSelector('#enrollDialog',{state:'hidden'});
          assert.equal(actions.finishMeeting.goals[0].target,'10');
        }else{
          await click('bookMeeting:free');
          await page.click('#save');
          await page.waitForSelector('#enrollDialog',{state:'hidden'});
          assert.equal(actions.bookMeeting.studentId,'a');
          await click('bookMeeting:retry');
          await page.click('#save');
          await page.waitForSelector('#enrollDialog',{state:'hidden'});
          assert.equal(actions.bookMeeting.id,'retry');
        }
        await click('follow:done');
        if(roleCode==='PARENT'){
          await click('agreeMeeting:done');
          await page.click('#save');
          await page.waitForSelector('#enrollDialog',{state:'hidden'});
          assert.equal(actions.agreeMeeting.id,'done');
          await click('follow:done');
        }
        await click('updateGoal:done:0');
        await page.fill('[name=note]','Ten minutes');
        if(roleCode==='TEACHER')await page.selectOption('[name=status]','Achieved');
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.equal(actions.updateGoal.achieved,roleCode==='TEACHER');
      }
      await click('tab:Portfolio');
      await click('portfolio:a');
      await page.locator('.development').getByText('Art fair').waitFor();
      assert.doesNotMatch(await page.locator('.development').innerText(),/Private draft/);
      if(roleCode==='TEACHER'){
        await click('newEntry');
        await page.selectOption('[name=category]','Certificate');
        await page.fill('[name=title]','Art fair');
        await page.fill('[name=issuer]','School');
        await page.fill('[name=occurred]','2026-10-15');
        await page.fill('[name=description]','Watercolour');
        await page.click('#save');
        await click('shareEntry:two');
        await page.click('#save');
        await page.locator('.development').waitFor();
        assert.equal(actions.entry.issuer,'School');
        assert.equal(actions.shareEntry.subject,'m');
      }else assert.equal(await page.locator('[data-op="newEntry"]').count(),0);
      await click('dismiss');
      await click('tab:Life skills');
      if(roleCode==='TEACHER'){
        await click('skill');
        await page.selectOption('[name=template]','2');
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.equal(actions.skill.topic,'Financial literacy');
        assert.equal(actions.skill.correct,2);
        await click('pending:skill1');
        await click('scenario:skill1:a');
        await page.selectOption('[name=rating0]','2');
        await page.selectOption('[name=rating1]','1');
        await page.fill('[name=feedback]','Well done');
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.deepEqual(actions.assess.ratings,[2,1]);
      }else{
        await click('scenario:skill1');
        if(roleCode==='STUDENT'){
          await page.check('[name=choice][value="1"]');
          await page.fill('[name=reflection]','I would listen.');
          await page.click('#save');
          await page.getByText('Activity submitted').waitFor();
          assert.equal(actions.reflect.choice,1);
        }else assert.equal(await page.locator('[name=reflection]').count(),0);
        await click('dismiss');
      }
      await click('tab:Library');
      if(roleCode==='STUDENT'){
        await click('tutor:reading');
        await page.fill('[name=doubt]','Explain triangles');
        await page.click('#save');
        await page.getByText('Count sides').waitFor();
        await page.getByText('Show hint').click();
        await page.getByText('Check solution').click();
        await page.getByText('Three',{exact:true}).waitFor();
        await page.selectOption('[name=mode]','Practice');
        await page.click('#save');
        await page.waitForSelector('#save:enabled');
        assert.match(actions.tutor.followUp,/Count sides/);
        await click('dismiss');
      }else assert.equal(await page.locator('[data-op="tutor:reading"]').count(),0);
      await click('open:reading');
      await page.getByText('Read the chapter.').waitFor();
      if(roleCode==='STUDENT'){
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.equal(actions.complete.studentId,'a');
      }else await click('dismiss');
      if(roleCode!=='TEACHER'){
        await click('tab:Reading');
        await click('words:reading');
        await page.evaluate(()=>Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],cancel:()=>{}}}));
        await page.getByText('Listen',{exact:true}).click();
        await page.getByText(/No local voice/).waitFor();
        if(roleCode==='STUDENT'){
          await click('spell:reading');
          await page.fill('[name=s0]','chapter');
          await page.click('#save');
          await page.getByText('Correct: chapter').waitFor();
          assert.deepEqual(actions.practise.spellings,['chapter']);
          await click('check:reading');
          await page.check('[name=q0][value="1"]');
          await page.click('#save');
          await page.getByText('Correct: chapter').waitFor();
          assert.deepEqual(actions.practise.answers,[1]);
          await page.click('#bookFields [data-op="read:reading"]');
          await page.click('#save');
          await page.getByText('End of passage.').waitFor();
          assert.equal(actions.practise.percent,100);
        }else assert.equal(await page.locator('[data-op="spell:reading"]').count(),0);
        await click('dismiss');
      }
      await click('tab:Tests');
      if(roleCode==='PARENT'){
        await click('tab:My path');
        await page.getByText('Review: Angles').waitFor();
        assert.equal(actions.list.studentId,'a');
        assert.equal(await page.locator('[data-op="open:quiz"]').count(),0);
        await click('tab:Progress');
      }else if(roleCode==='STUDENT'){
        await click('tab:My path');
        await page.getByText('Practise: Triangles').waitFor();
        await click('open:quiz');
        await page.check('[name=q0][value="1"]');
        await page.click('#save');
        await page.getByText('Result: 1 / 1').waitFor();
        assert.deepEqual(actions.submit.round,[4]);
        assert.deepEqual(actions.submit.answers,[1]);
        await click('dismiss');
      }else{
        await click('test');
        await page.fill('[name=title]','Test');
        await page.fill('[name=topic]','Geometry');
        await page.selectOption('[name=kind]','Adaptive');
        await page.check('[name=question]');
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.deepEqual(actions.test.ids,['q']);
        await click('tab:Library');
        await click('material');
        await page.fill('[name=title]','Reading');
        await page.fill('[name=topic]','Geometry');
        await page.fill('[name=text]','Chapter one');
        await page.click('#save');
        await page.waitForSelector('#enrollDialog',{state:'hidden'});
        assert.equal(actions.material.kind,'Reading');
        assert.equal(actions.material.url,undefined);
      }
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.close();
    }
    console.log('LMS UI passed');
  }finally{await browser.close();}
})();
