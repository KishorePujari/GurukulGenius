const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const platform of ['android','ios']){
      const page=await browser.newPage({viewport:{width:360,height:750}});
      await page.route('https://school.test/**',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
      await page.goto('https://school.test/');
      await page.evaluate(platform=>{
        const p={tenantId:'school',profileId:'profile',roleCode:'PARENT'};
        window.auth={session:'private-session',activeProfile:p};
        localStorage.gg_auth=JSON.stringify(auth);
        localStorage.gg_active_ward_school_profile='child';
        window.GG_CONFIG={nativeApp:true,API_ROOT:location.origin,API_V1_ROOT:location.origin+'/v1'};
        window.GGSession={read:async()=>({...auth,token:'secret'})};
        if(platform==='android')window.GGNative={};
        else window.webkit={messageHandlers:{ggSession:{}}};
        window.allowed=true;
        window.GGShell={getActiveProfile:()=>p,getActiveWard:()=>({studentId:'child'}),
          canSync:()=>allowed,getSessionToken:()=>'secret',api:x=>x};
        window.requests=[];
        window.row={id:'one',date:new Date().toISOString(),title:'Math <img src=x>',body:'private worksheet',revision:'a'.repeat(64)};
        window.fetch=async(url,options)=>{
          requests.push(JSON.parse(options.body));
          return Response.json({ok:true,feeds:{homework:{order:['one'],changed:requests.length===1?[row]:[]},
            calendar:{order:['holiday'],changed:requests.length===1?[{...row,id:'holiday',title:'Holiday'}]:[]},
            circulars:{order:['letter'],changed:requests.length===1?[{...row,id:'letter',title:'Circular'}]:[]},
            leaves:{order:['student'],changed:requests.length===1?[{...row,id:'student',title:'Child',campusId:'campus'}]:[]},
            attendance:{order:['student'],changed:requests.length===1?[{...row,id:'student',title:'Linked student'}]:[]},
            workspace:{order:['actions'],changed:requests.length===1?[{...row,id:'actions',title:'My work'}]:[]},
            timetable:{order:['subjects'],changed:requests.length===1?[{...row,id:'subjects',body:'Science'}]:[]},
            notices:{order:requests.length===1?['one']:[],changed:requests.length===1?[row]:[]}}});
        };
      },platform);
      for(const name of ['session-sync','offline-work','offline-register','offline-data'])
        await page.addScriptTag({path:path.resolve(__dirname,'../../web/'+name+'.js')});
      const result=await page.evaluate(async()=>{
        GGData.start();
        await GGData.refresh();
        await GGData.refresh();
        await GGData.refresh(true);
        const notices=await GGSync.read('feed:notices');
        const copy=await GGSync.read('feed:homework');
        const encrypted=await new Promise(resolve=>{
          const req=indexedDB.open('gg-session-sync');
          req.onsuccess=()=>{
            const all=req.result.transaction('snapshots').objectStore('snapshots').getAll();
            all.onsuccess=()=>resolve(all.result.filter(v=>v.feed).every(v=>v.data instanceof ArrayBuffer && !new TextDecoder().decode(v.data).includes(row.body)));
          };
        });
        localStorage.gg_active_ward_school_profile='other';
        const other=await GGSync.read('feed:homework');
        localStorage.gg_active_ward_school_profile='child';
        await GGSync.write('attendance-pending',{id:'pending'});
        await GGSync.write('feed:test',{value:'x'.repeat(2200000)});
        await GGSync.prune();
        return {encrypted,other,requests,body:copy.rows[0].body,removed:notices.rows.length,
          subjects:(await GGSync.read('feed:timetable')).rows[0].body,
          pending:(await GGSync.read('attendance-pending')).id,evicted:await GGSync.read('feed:test')};
      });
      assert.equal(result.requests.length,2);
      for(const [feed,id] of Object.entries({calendar:'holiday',workspace:'actions',attendance:'student',circulars:'letter',leaves:'student'}))
        assert.deepEqual(result.requests[1][feed],[{id,revision:'a'.repeat(64)}]);
      assert.equal(result.subjects,'Science');
      assert.deepEqual(result.requests[1].timetable,[{id:'subjects',revision:'a'.repeat(64)}]);
      assert.equal(result.requests[1].ward,'child');
      assert.deepEqual(result.requests[1].homework,[{id:'one',revision:'a'.repeat(64)}]);
      assert.equal(result.body,'private worksheet');
      assert(result.encrypted && !result.other && !result.evicted && !result.removed && result.pending==='pending');
      const deltas=await page.evaluate(async()=>{
        const original=window.fetch;
        const trace=[];
        const update=async(order,changed)=>{
          window.fetch=async(_,options)=>{
            trace.push(JSON.parse(options.body).homework.map(r=>r.id));
            return Response.json({ok:true,feeds:{homework:{order,changed}}});
          };
          await GGData.refresh(true,['homework']);
          return (await GGSync.read('feed:homework')).rows.map(r=>r.title);
        };
        const second={...row,id:'two',title:'Science',revision:'b'.repeat(64)};
        await update(['one','two'],[second]);
        const edit=await update(['two','one'],[{...second,title:'Biology',revision:'c'.repeat(64)}]);
        const invalid=await update(['two','two'],[]).then(()=>false,()=>true);
        const removed=await update(['two'],[]);
        window.fetch=original;
        return {trace,invalid,edited:edit[0],removed};
      });
      assert.deepEqual(deltas,{trace:[['one'],['one','two'],['two','one'],['two','one']],
        invalid:true,edited:'Biology',removed:['Biology']});
      await page.evaluate(async()=>{
        window.allowed=false;
        await GGData.refresh();
      });
      assert.equal(await page.evaluate(()=>GGSync.read('feed:homework')),null);
      assert.equal(await page.evaluate(()=>GGSync.read('feed:timetable')),null);
      for(const feed of ['calendar','attendance','workspace','circulars','leaves'])
        assert.equal(await page.evaluate(name=>GGSync.read('feed:'+name),feed),null);
      await page.evaluate(async()=>{
        window.allowed=true;
        window.fetch=async()=>{
          localStorage.gg_auth=JSON.stringify({...auth,activeProfile:{...auth.activeProfile,tenantId:'another'}});
          return Response.json({ok:true,feeds:{homework:{order:['one'],changed:[row]}}});
        };
        await GGData.refresh();
      });
      assert.equal(await page.evaluate(()=>GGSync.read('feed:homework')),null);
      await page.evaluate(async()=>{
        localStorage.gg_auth=JSON.stringify(auth);
        await GGSync.write('feed:homework',{rows:[row],expires:Date.now()+60000});
      });
      assert.equal(await page.evaluate(async()=>{
        GGShell.canOpen=()=>true;
        window.source=await GGData.collection('homework');
        return source.rows()[0].title;
      }),'Math <img src=x>');
      await page.evaluate(()=>{
        localStorage.gg_read_epoch=crypto.randomUUID();
        window.dispatchEvent(new Event('gg:reads-revoked'));
      });
      assert.equal(await page.evaluate(()=>source.rows().length),0);
      assert.equal(await page.evaluate(()=>GGSync.read('feed:homework')),null);
      assert.equal(await page.evaluate(async()=>(await GGSync.read('attendance-pending')).id),'pending');
      await page.evaluate(async()=>{
        const teacher={...auth.activeProfile,roleCode:'TEACHER',profileId:'teacher'};
        localStorage.gg_auth=JSON.stringify({...auth,activeProfile:teacher});
        const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
        await GGSync.write('teacher-roster',{day,profileId:'teacher',institutionId:'school',syncedAt:Date.now(),
          expires:Date.now()+60000,classes:[{label:'Class A',students:[{name:'First learner',roll:'R01'},
            {name:'Second learner',roll:'R02'}]}]});
        if(!(await GGSync.read('teacher-roster'))?.classes?.length)throw Error('Missing directory');
        localStorage.gg_auth=JSON.stringify(auth);
        window.dispatchEvent(new Event('gg:unlocked'));
      });
      assert.equal(await page.evaluate(()=>GGSync.read('teacher-roster')),null);
      console.log(platform,'feed delta, expiry budget, isolation and revocation passed');
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
