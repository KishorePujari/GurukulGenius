(function(){
  'use strict';
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  async function hash(value){
    const bytes=new TextEncoder().encode(JSON.stringify(value));
    const result=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(result),n=>n.toString(16).padStart(2,'0')).join('');
  }
  function check(ok){
    if(!ok)throw Error('Could not verify dashboard changes.');
  }
  function validate(model,scope){
    const {available,current,campuses,campusId,studentId,periods,data}=model;
    check((studentId||'')===scope[3] && (!scope[2]||scope[2]===campusId));
    check(Array.isArray(campuses)&&campuses.every(c=>typeof c.id==='string'&&typeof c.name==='string'));
    check(!campuses.length||campuses.some(c=>c.id===campusId));
    for(const key of ['widgets','actions']){
      for(const layout of [available,current]){
        const rows=layout?.[key];
        check(Array.isArray(rows)&&rows.length<=128&&new Set(rows).size===rows.length&&
          rows.every(x=>typeof x==='string'&&/^[a-z][a-z0-9_]{0,79}$/.test(x)));
      }
      check(current[key].every(value=>available[key].includes(value)));
    }
    check(current.actions.length<=8&&current.widgets.length<=9);
    check(Array.isArray(periods)&&periods.every(p=>p.campusId===campusId&&
      typeof p.sectionId==='string'&&typeof p.subjectId==='string'&&Number.isInteger(p.period)&&
      typeof p.day==='string'&&typeof p.start==='string'&&typeof p.end==='string'));
    check(data&&typeof data==='object'&&!Array.isArray(data));
    for(const [key,value] of Object.entries(data)){
      check((current.widgets.includes(key)||key==='approvals')&&Number.isInteger(value?.count)&&value.count>=0);
      if(value.next)check(Number.isFinite(Date.parse(value.next)));
    }
  }
  // The native gateway authenticates the response. Check the digest again after
  // reconstructing omitted parts and whenever reading the encrypted database.
  async function verify(packet,scope,baseline){
    check(packet?.dashboardVersion===1&&equal(packet.scope,scope)&&Number.isFinite(Date.parse(packet.serverTime)));
    check(Array.isArray(packet.parts)&&packet.parts.length===3);
    const parts=packet.parts.map((part,i)=>part===null?baseline?.packet.parts[i]:part);
    check(parts.every(Boolean));
    const hashes=await Promise.all(parts.map(hash));
    check(packet.digest===await hash([1,scope,packet.serverTime,hashes]));
    const [layout,data,periods]=parts;
    const model={...layout,data,periods,serverTime:packet.serverTime};
    validate(model,scope);
    return {packet:{dashboardVersion:1,scope,parts,serverTime:packet.serverTime,digest:packet.digest},model,hashes};
  }

  window.GGDashboardSync=async function(campus,active){
    const shell=window.GGShell,sync=window.GGSync;
    if(!sync?.nativeRecords||!crypto.subtle||!sync.identity())return null;
    const owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    const [,session,tenant,profile,role,site,ward]=JSON.parse(owner);
    const p=shell.getActiveProfile();
    const lifetime=sync.academicLifetime?.(p)??8*3600000;
    check(session&&tenant===p.tenantId&&profile===p.profileId&&role===p.roleCode&&(site||'')===(p.campusId||''));
    const scope=[tenant,profile,campus||'',ward||''];
    const valid=()=>active()&&owner===sync.identity()&&epoch===localStorage.getItem('gg_read_epoch')&&shell.canOpen('dashboard');
    const store=await sync.vault('feed:dashboard:v1:'+(campus||'default'));
    const revision={};
    const saved=await store.read(revision).catch(()=>null);
    let baseline;
    if(saved?.owner===owner&&Array.isArray(saved.copies)){
      for(const copy of saved.copies.slice(0,2)){
        if(!(copy?.time<=Date.now()&&copy.time+lifetime>Date.now()))continue;
        try{
          baseline={...await verify(copy.packet,scope),time:copy.time};
          break;
        }catch{ /* Never use an invalid copy as a delta baseline. */ }
      }
    }
    check(valid());
    const header=()=>shell.runtimeEnabled('rowSync')&&baseline?['d1',...baseline.hashes].join(','):'d1';
    const live=()=>valid()&&baseline&&Date.now()<baseline.time+lifetime;
    return {
      valid,header,live,
      get saved(){return live()?baseline.model:null;},
      get savedAt(){return baseline?.time;},
      get lifetime(){return lifetime;},
      async deny(){
        baseline=null;
        if(valid())await store.remove().catch(()=>{});
      },
      async accept(packet,render){
        const candidate=await verify(packet,scope,baseline);
        check(valid()&&(!baseline||Date.parse(packet.serverTime)>=Date.parse(baseline.packet.serverTime)));
        const time=Date.now(),copies=[{time,packet:candidate.packet}];
        if(live()&&candidate.model.campusId===baseline.model.campusId){
          const previous=equal(candidate.hashes,baseline.hashes)?saved?.copies?.[1]:baseline;
          if(previous?.packet?.parts?.[0]?.campusId===candidate.model.campusId&&previous?.time+lifetime>time)
            copies.push({time:previous.time,packet:previous.packet});
        }
        // Activate only after the renderer accepts the complete model. One
        // native transaction commits the active and rollback versions together.
        render(candidate.model);
        baseline={...candidate,time};
        await store.save({owner,syncedAt:time,copies},lifetime,revision).catch(()=>{});
      }
    };
  };
})();
