(async function(){
  'use strict';
  const shell=window.GGShell;
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const when=t=>new Date(t).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
  const btn=(action,label,main=false)=>`<button type="button" class="pill${main?' primary':''}" data-bus="${action}">${label}</button>`;
  const input=(key,label,v='',attrs='maxlength="80"')=>`<label>${label}<input name="${key}" required value="${esc(v)}" ${attrs}></label>`;
  const opts=(rows,value)=>rows.map(r=>`<option value="${esc(r.id)}" ${r.id===value?'selected':''}>${esc(r.name)}</option>`).join('');
  const select=(key,label,rows,v,optional=false)=>`<label>${label}<select name="${key}" ${optional?'':'required'}>
    <option value="">${optional?'None':'Choose'}</option>${opts(rows,v)}</select></label>`;
  const choices=arr=>arr.map(name=>({id:name,name}));
  shell.mountPage({title:'Transport',activeNav:'transport',contentHtml:`
    <section class="schedule registry transport" id="busRoot">
      <article class="dash-card">
        <div class="line"><h2>Transport</h2>${btn('refresh','Refresh')}</div>
        <div class="fields">
          <label hidden>Institution<select id="busSchool"></select></label>
          <label hidden>Campus<select id="busCampus"></select></label>
          <label hidden>View<select id="busView"></select></label>
        </div>
        <div id="busTools" class="line"></div>
        <div id="busSharing" class="watch" role="status"></div>
        <div id="busMessage" role="status" class="status"></div>
      </article>
      <div id="busRows" class="fleet"></div>
      <dialog id="enrollDialog" aria-labelledby="busHeading">
        <form id="busForm">
          <h3 id="busHeading"></h3><div id="busFields"></div>
          <div id="busError" class="status error" role="alert"></div>
          <div class="line">${btn('close','Close')}<button id="busCommit" class="pill primary"></button></div>
        </form>
      </dialog>
    </section>`});
  const school=$('busSchool'),campus=$('busCampus'),view=$('busView'),tools=$('busTools'),rows=$('busRows');
  const dialog=$('enrollDialog'),form=$('busForm'),fields=$('busFields'),message=$('busMessage'),sharing=$('busSharing');
  let data,items=[],page=1,commit,busy=false,pending=false,session=null;
  const scope=()=>({institutionId:school.value||undefined,campusId:campus.value||undefined,studentId:shell.getActiveWard()?.studentId||undefined});
  async function api(op,extra={}) {
    const res=await fetch(shell.api('/transport/'+op),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'
    },body:JSON.stringify({...scope(),...extra})});
    const out=await res.json();
    if (!out.ok) throw new Error(out.error||'Unable to load transport.');
    return out;
  }
  async function run(fn) {
    if (busy) return;
    busy=true;
    const nodes=[school,campus,view,rows,tools,form];
    nodes.forEach(n=>n.inert=true);
    message.textContent=$('busError').textContent='';
    try {await fn();}
    catch(e){(dialog.open?$('busError'):message).textContent=e.message;}
    finally {
      nodes.forEach(n=>n.inert=false);busy=false;
      if (pending) {pending=false;await run(options);}
    }
  }
  function modal(title,html,label,fn) {
    $('busHeading').textContent=title;
    fields.innerHTML=html;
    $('busCommit').hidden=!fn;$('busCommit').textContent=label||'';
    commit=fn;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
  }
  form.onsubmit=e=>{
    e.preventDefault();
    if (commit) run(()=>commit(Object.fromEntries(new FormData(form))));
  };
  dialog.oncancel=e=>{if (busy)e.preventDefault();};
  dialog.onclose=()=>{fields.replaceChildren();commit=null;};
  const key=r=>({route:r.id,trip:r.trip});
  async function save(op,v) {
    await api(op,v);
    dialog.close();
    await load();
    message.textContent='Saved.';
  }
  const docs={registration:'Registration',insurance:'Insurance',pollution:'Pollution certificate',fitness:'Fitness certificate',permit:'Permit',licence:'Driving licence'};
  const warnings=x=>(x.warnings||[]).map(w=>`<div class="flag ${w.days<0?'expired':''}">
    ${esc(docs[w.document])} ${w.days<0?'expired':'expires'} ${esc(w.date)} (${w.days<0?-w.days+' days ago':w.days+' days left'})</div>`).join('');
  function vehicle(x={}) {
    modal(x.id?'Edit vehicle':'Add vehicle','<div class="fields">'+input('registration','Vehicle registration',x.registration)+
      input('seats','Student seats',x.seats,'type="number" min="1" max="150"')+
      select('active','Status',choices(['Active','Inactive']),x.active===false?'Inactive':'Active')+
      '</div><h3>Document expiry dates</h3><div class="fields">'+Object.keys(docs).filter(k=>k!=='licence')
        .map(k=>input('doc_'+k,docs[k],x.documents?.[k],'type="date"')).join('')+'</div>','Save vehicle',
      v=>save('vehicle',{id:x.id,registration:v.registration,seats:Number(v.seats),active:v.active==='Active',
        documents:Object.fromEntries(Object.keys(v).filter(k=>k.startsWith('doc_')).map(k=>[k.slice(4),v[k]]))}));
  }
  const stop=(x={})=>'<div class="stop">'+input('stop','Stop',x.name)+input('pickup','Pickup',x.pickup,'type="time"')+
    input('drop','Drop',x.drop,'type="time"')+btn('deleteStop','Remove')+'</div>';
  function route(x={}) {
    const vehicles=data.vehicles.filter(v=>v.active).map(v=>({id:v.id,name:v.registration+' / '+v.seats+' seats'}));
    const crew=role=>data.crew.filter(p=>p.role===role);
    if (!vehicles.length||!crew('DRIVER').length) throw new Error('Add an active vehicle and assign a Driver profile to this campus first.');
    modal(x.id?'Edit route':'Add route','<div class="fields">'+input('name','Route name',x.name)+select('vehicle','Vehicle',vehicles,x.vehicle)+
      select('driver','Driver',crew('DRIVER'),x.driver)+input('licence','Driving licence expiry',x.licence,'type="date"')+
      select('attendant','Attendant',crew('ATTENDANT'),x.attendant,true)+'</div><div class="line"><h3>Stops in route order</h3>'+
      btn('addStop','Add stop')+'</div><div id="busStops">'+(x.stops||[{}]).map(stop).join('')+'</div>','Save route',v=>{
        const stops=[...$('busStops').children].map(el=>{
          const [n,p,d]=el.querySelectorAll('input');return {name:n.value,pickup:p.value,drop:d.value};
        });
        if (!stops.length) throw new Error('Add at least one stop.');
        return save('route',{id:x.id,name:v.name,vehicle:v.vehicle,licence:v.licence,driver:v.driver,attendant:v.attendant||undefined,stops});
      });
  }
  function assign(r) {
    modal('Assign student / '+r.name,'<div class="fields"><label>Name or admission number<input name="q" maxlength="80"></label>'+
      btn('find','Search')+'</div>'+select('student','Student',[])+select('stop','Stop',choices(r.stops.map(x=>x.name)))+
      select('direction','Travel',choices(['Both','Pickup','Drop']),'Both'),'Assign student',v=>save('assign',{...v,route:r.id}));
    form.elements.q.oninput=()=>form.elements.student.replaceChildren();
  }
  const riderActions=last=>!last?btn('Boarded','Board',true)+btn('Absent','Absent'):last==='Boarded'?btn('Alighted','Confirm drop-off',true):'';
  if(window.GGFlows)window.GGFlows.editRide=(form,r)=>{
    form.innerHTML=riderActions(r.boarded?'Boarded':null);
    return button=>({op:r.op,route:r.route,trip:r.trip,student:r.student,mark:button.dataset.bus});
  };
  async function roster(r,history=false) {
    const out=await api(history?'log':'roster',history?{trip:r.id}:{route:r.id});
    if (!history&&r.trip!==out.trip) throw new Error('Trip changed. Close and refresh.');
    const last=x=>x.events?.at(-1)?.mark;
    if(!history)window.GGFlows?.capture('transport',school.value,campus.value,r.name+' / '+r.direction,
      r.trip?out.rows.filter(x=>!last(x)||last(x)==='Boarded').map(x=>({op:'ride',route:r.id,trip:r.trip,
        student:x.id,label:x.name+' / '+x.stop,boarded:last(x)==='Boarded'})):[]);
    const count=out.rows.filter(x=>last(x)==='Boarded').length;
    modal(r.name+' / '+(history?'Trip log':'Passengers'),
      (history||r.trip?'<p>'+count+' aboard / '+out.rows.length+' assigned</p>':'')+
      (out.rows.map((x,i)=>{
        const actions=history?'':!r.trip?btn('remove','Remove'):riderActions(last(x));
        return `<div class="rider" data-rider="${i}"><strong>${esc(x.name||'Inactive student')}</strong>
          <small>${esc([x.code,x.stop,x.direction].filter(Boolean).join(' / '))}</small>
          ${(x.events||[]).map(e=>'<small>'+esc(e.mark)+' / '+when(e.recorded)+'</small>').join('')}
          <div class="line">${actions}</div></div>`;
      }).join('')||'No students assigned.'));
    fields.querySelectorAll('[data-rider] button').forEach(b=>b.onclick=()=>run(async()=>{
      const x=out.rows[Number(b.closest('[data-rider]').dataset.rider)];
      const mark=b.dataset.bus;
      modal(mark==='remove'?'Remove assignment?':'Confirm '+mark,esc(x.name)+' / '+esc(x.stop),'Confirm',async()=>{
        await api(mark==='remove'?'remove':'mark',{...key(r),student:x.id,mark});
        await roster(r);
      });
    }));
  }
  function stopSharing(reason='') {
    if (session?.native) void window.GGTrip('stop').catch(()=>{sharing.textContent='Check location sharing in phone settings.';});
    else if (session) navigator.geolocation.clearWatch(session.id);
    session=null;
    sharing.textContent=reason;
  }
  let native=false;
  async function tripStatus(){
    if (!window.GGTrip || document.hidden || !data?.rights.operate) return;
    const state=await window.GGTrip('status').catch(()=>null);
    if (!state?.supported)return;
    native=shell.runtimeEnabled('nativeGps');
    if (state.trip) {
      session={native:true,trip:state.trip};
      if(!native)return stopSharing('Background sharing paused. Use this page to share in the foreground.');
      if(state.state==='Sharing bus location'||state.state==='Waiting for school service')
        shell.recordOutcome?.('nativeGps',state.state==='Sharing bus location');
      sharing.innerHTML=esc(state.state)+' '+btn('stopSharing','Stop sharing');
    } else if(session?.native && !state.asking){
      session=null;
      sharing.textContent='Sharing stopped. Check precise location access, GPS and your session before restarting.';
    }
  }
  async function share(r) {
    if (native) {
      if(session)throw Error('Stop the current location session first.');
      const {credential}=await api('sharing',key(r));
      const state=await window.GGTrip('start',{...scope(),...key(r),credential,profileId:shell.getActiveProfile().profileId})
        .catch(()=>null);
      if(!state?.supported)throw Error('Enable a secure saved login and location access, then try again.');
      session={native:true,trip:r.trip};
      sharing.innerHTML='Starting trip location... '+btn('stopSharing','Stop sharing');
      dialog.close();
      return;
    }
    if (!navigator.geolocation) throw new Error('Location requires HTTPS or localhost and device permission.');
    stopSharing();
    const current={...key(r),...scope(),id:0,last:0};
    session=current;
    const show=text=>{sharing.innerHTML=esc(r.name+' / '+text)+' '+btn('stopSharing','Stop sharing');};
    show('Waiting for location');
    current.id=navigator.geolocation.watchPosition(async fix=>{
      if (session!==current||current.sending || fix.coords.accuracy>200) return;
      const stationary=fix.coords.speed!=null && fix.coords.speed<1;
      if(Date.now()-current.last<(stationary?60000:12000))return;
      current.sending=true;
      const {latitude:lat,longitude:lng,accuracy}=fix.coords;
      try {
        await api('position',{...current,lat,lng,accuracy});
        current.last=Date.now();
        if (session===current) show('Last shared '+when(current.last));
      } catch(e) {if(session===current)stopSharing(e.message);}
      finally {current.sending=false;}
    },()=>{if(session===current)stopSharing('Location unavailable. Sharing stopped.');},
    {enableHighAccuracy:true,maximumAge:0,timeout:30000});
    dialog.close();
  }
  let live,reloadTimer;
  function disconnect(){
    live?.abort();live=null;clearTimeout(reloadTimer);
  }
  function later(delay){
    clearTimeout(reloadTimer);
    reloadTimer=setTimeout(()=>{
      if(document.hidden || !navigator.onLine || view.value!=='Routes')return;
      if(busy || dialog.open)return later(3000);
      void run(load);
    },delay);
  }
  function updateLocations(){
    items.forEach((item,i)=>{
      const container=rows.querySelector('[data-index="'+i+'"] .bus-fix');
      if(container)container.innerHTML=locationLine(item);
    });
  }
  async function connect(){
    if(document.hidden || view.value!=='Routes')return;
    if(!shell.runtimeEnabled('liveTransport') || !items.some(x=>x.trip) || !window.ReadableStream)return later(60000);
    const controller=live=new AbortController();
    let received=false;
    let retry=30000,watch;
    try{
      const guard=()=>{clearTimeout(watch);watch=setTimeout(()=>controller.abort(),40000);};
      guard();
      const res=await fetch(shell.api('/transport/live'),{method:'POST',cache:'no-store',redirect:'error',
        headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
        body:JSON.stringify(scope()),signal:controller.signal});
      if(!res.ok || !res.headers.get('content-type')?.startsWith('text/event-stream'))return;
      const reader=res.body.getReader(),decoder=new TextDecoder();
      let buffer='';
      while(live===controller){
        const {value,done}=await reader.read();
        if(done){retry=1200;break;}
        if(live!==controller)return;
        if(value.length&&!received){received=true;shell.recordOutcome?.('liveTransport',true);}
        guard();
        buffer+=decoder.decode(value,{stream:true});
        const frames=buffer.split('\n\n');
        buffer=frames.pop();
        for(const frame of frames){
          if(!frame.startsWith('data: '))continue;
          const fix=JSON.parse(frame.slice(6));
          if(fix.refresh){retry=300;return;}
          const item=items.find(r=>r.trip===fix.trip);
          if(item && (!item.located || Date.parse(fix.located)>Date.parse(item.located))){
            item.position=fix.position;item.located=fix.located;
          }
        }
        updateLocations();
      }
    }catch { /* Retry with a fresh authorization and route snapshot. */ }
    finally{
      clearTimeout(watch);controller.abort();
      if(live===controller){
        if(!received&&!document.hidden&&navigator.onLine)shell.recordOutcome?.('liveTransport',false);
        live=null;later(retry+Math.random()*1500);
      }
    }
  }
  window.addEventListener('pagehide',()=>{disconnect();if(!session?.native)stopSharing();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      disconnect();
      if(session&&!session.native)stopSharing('Sharing paused. Start sharing again to resume.');
    }else later(250);
  });
  window.addEventListener('online',()=>later(500));

  function locationLine(r) {
    if (!r.position||!r.located) return r.trip&&!['Absent','Alighted'].includes(r.events?.at(-1)?.mark)?'<p>Location unavailable</p>':'';
    const {lat,lng,accuracy}=r.position;
    const old=Date.now()-Date.parse(r.located)>90000;
    return '<p>'+(old?'Last known location (stale)':'Location updated')+' / '+when(r.located)+
      ' / within '+Math.round(accuracy)+' m</p><a target="_blank" rel="noreferrer" href="https://www.google.com/maps?q='+
      Number(lat)+','+Number(lng)+'">Open in Google Maps</a>';
  }
  function card(r,i) {
    const {manage,operate}=data.rights;
    let title=r.name||r.registration,tag=r.registration,body='',actions='';
    if(view.value==='My journeys'){
      title=r.route;tag=r.direction;
      body='<p>'+esc(r.mark==='Alighted'?'Dropped off':r.mark)+' / '+when(r.recorded)+'</p>';
    }else if(view.value==='Vehicles'){
      tag=r.active?'Active':'Inactive';
      body='<p>'+r.seats+' student seats</p>'+warnings(r);
      actions=btn('vehicle','Edit vehicle');
    }else if(view.value==='History'){
      body='<p>'+esc(r.direction)+' / '+r.count+' passengers</p>'+when(r.started)+' to '+when(r.ended);
      actions=btn('log','Trip log');
    }else{
      body='<p>'+(r.trip?esc(r.direction)+' started '+when(r.started)+(r.delay?' / '+r.delay+' min late':''):'No active trip')+'</p>';
      if(r.driverName)body+='<p>'+esc([r.driverName,r.attendantName].filter(Boolean).join(' / '))+'</p>';
      if(r.trip&&r.reached){
        body+='<div class="trip-meter"><strong>'+r.aboard+' aboard / '+r.passengers+' assigned</strong><span>'+
          r.reached.length+' of '+r.stops.length+' stops reached</span><progress class="progress" aria-label="Stops reached" value="'+
          r.reached.length+'" max="'+r.stops.length+'"></progress></div>';
      }
      if(r.arrived)body+='<p class="badge">Bus reached your stop</p>';
      const next=r.trip&&r.reached?r.stops.find(s=>!r.reached.includes(s.name)):null;
      body+=warnings(r)+(r.stops||[]).map(s=>'<div class="rider"><strong>'+esc(s.name)+'</strong>'+
        (s===next?' <span class="badge">Next stop</span>':r.reached?.includes(s.name)?' <span>Reached</span>':'')+'<small>'+
        [r.usage!=='Drop'?'Pickup '+esc(s.pickup):'',r.usage!=='Pickup'?'Drop '+esc(s.drop):''].filter(Boolean).join(' / ')+'</small></div>').join('');
      body+=(r.events||[]).map(e=>'<p>'+esc(e.mark)+' / '+when(e.recorded)+'</p>').join('')+
        '<div class="bus-fix">'+locationLine(r)+'</div>';
      if(manage||operate){
        if(r.trip)actions=btn('roster','Passengers',true)+(next?btn('arrive','Confirm arrival at '+esc(next.name)):'')+btn('delay','Set delay')+
          (operate?btn('share','Share location'):'')+btn('finish','Finish trip');
        else actions=btn('start','Start trip',true)+(manage?btn('roster','Passengers')+btn('assign','Assign student')+
          btn('route','Edit route')+btn('retire','Retire route'):'');
      }
    }
    return '<article class="dash-card" data-index="'+i+'"><div class="route-head"><h3>'+esc(title)+'</h3><strong>'+
      esc(tag)+'</strong></div>'+body+'<div class="line">'+actions+'</div></article>';
  }
  async function load(){
    disconnect();
    if(!campus.value)throw new Error('No accessible campus. Check your profile or student selection.');
    const current=await api('list').catch(error=>{rows.replaceChildren();later(30000);throw error;});
    if(pending)return;
    data=current;
    if(!data.rights.family&&!data.items.some(x=>x.trip))
      window.GGFlows?.capture('transport',school.value,campus.value,'No current trip',[]);
    if(data.rights.operate)await tripStatus();
    if(session&&!data.items.some(x=>x.trip===session.trip))stopSharing();
    const manage=data.rights.manage;
    const views=manage?['Routes','Vehicles','History']:data.rights.family?['Routes','My journeys']:['Routes'];
    populate(view,choices(views),view.value);
    let buttons='';
    if(['History','My journeys'].includes(view.value)){
      const result=await api(manage?'history':'journeys',{page});
      items=result.items;
      buttons=(page>1?btn('prev','Previous'):'')+' Page '+page+(result.more?btn('next','Next'):'');
    }else{
      const vehicles=view.value==='Vehicles';
      items=vehicles?data.vehicles:data.items;
      if(manage){
        buttons=vehicles?btn('vehicle','Add vehicle',true):btn('route','Add route',true);
        if(!vehicles){
          const active=items.filter(x=>x.trip);
          buttons+='<span class="badge">'+active.length+' running</span><span class="badge">'+
            active.filter(x=>x.delay).length+' delayed</span><span class="badge">'+
            active.reduce((n,x)=>n+x.aboard,0)+' aboard</span>';
        }
      }
    }
    if(pending)return;
    tools.innerHTML=buttons;
    rows.innerHTML=items.map(card).join('')||'<p>No '+(view.value==='History'?'completed trips':view.value.toLowerCase())+' found.</p>';
    void connect();
  }
  function reset(){
    disconnect();
    rows.replaceChildren();tools.replaceChildren();page=1;
  }
  function populate(el,list,id){
    el.innerHTML=opts(list,id);
    el.parentElement.hidden=list.length<=1;
  }
  async function campuses(){
    stopSharing();reset();view.value='Routes';campus.replaceChildren();
    if(!school.value)throw new Error('No accessible institution.');
    populate(campus,(await api('options')).campuses,shell.getActiveProfile()?.campusId);
    await load();
  }
  async function options(){
    populate(school,(await api('schools')).schools,shell.getActiveProfile()?.tenantId);
    await campuses();
  }
  async function act(op,r,b){
    switch(op){
      case 'close':return dialog.close();
      case 'refresh':return campus.value?load():options();
      case 'prev':case 'next':page+=op==='prev'?-1:1;return load();
      case 'vehicle':return vehicle(r);
      case 'route':return route(r);
      case 'assign':return assign(r);
      case 'roster':case 'log':return roster(r,op==='log');
      case 'deleteStop':return b.closest('.stop').remove();
      case 'addStop':return $('busStops').insertAdjacentHTML('beforeend',stop());
      case 'find':{
        const result=await api('students',{q:form.elements.q.value});
        form.elements.student.innerHTML='<option value="">Choose</option>'+opts(result.items.map(x=>({id:x.id,name:x.name+' / '+x.code})));
        if(!result.items.length)$('busError').textContent='No students found.';
        return;
      }
      case 'start':return modal('Start '+r.name,select('direction','Trip',choices(['Pickup','Drop'])),'Start trip',
        v=>save(op,{route:r.id,direction:v.direction}));
      case 'arrive':{
        const stop=r.stops.find(s=>!r.reached.includes(s.name)).name;
        return modal('Arrived at '+stop+'?', 'Confirm only when stopped. Eligible families will be notified. Mark each passenger separately.',
          'Confirm arrival',()=>save('arrive',{...key(r),stop}));
      }
      case 'delay':return modal('Delay / '+r.name,input('minutes','Minutes late',r.delay,'type="number" min="0" max="360"'),'Update',
        v=>save(op,{...key(r),minutes:Number(v.minutes)}));
      case 'finish':case 'retire':return modal(op==='finish'?'Finish trip?':'Retire route?',esc(r.name),'Confirm',()=>save(op,key(r)));
      case 'share':return modal('Share device location?', 'Share with transport managers, assigned crew and eligible families for this trip. '+
        (native?'Allow precise location while using the app. Sharing continues with the screen locked for up to two hours. Return to Transport to stop. ':
        'Keep this page visible. ')+ 'You can stop at any time. The last position remains until the trip ends.',
        'Start sharing',()=>share(r));
    }
  }
  $('busRoot').onclick=e=>{
    const b=e.target.closest('[data-bus]');
    if(!b||b.closest('[data-rider]'))return;
    if(b.dataset.bus==='stopSharing')return stopSharing();
    run(()=>act(b.dataset.bus,items[b.closest('[data-index]')?.dataset.index],b));
  };
  school.onchange=()=>run(campuses);
  campus.onchange=()=>{stopSharing();reset();run(load);};
  view.onchange=()=>{reset();run(load);};
  await shell.boot();
  window.addEventListener('gg:compatibility',()=>{
    if(!shell.runtimeEnabled('liveTransport')){disconnect();later(60000);}
    void tripStatus();
  });
  const context=()=>JSON.stringify([shell.getActiveProfile()?.profileId,shell.getActiveWard()?.studentId]);
  let previous=context();
  window.addEventListener('gg:ward-changed',()=>{
    if(previous===context())return;
    previous=context();
    stopSharing();reset();dialog.close();campus.replaceChildren();
    if(busy)pending=true;else run(options);
  });
  await run(options);
  setInterval(()=>{if(!document.hidden && session?.native)void tripStatus();},5000);
  setInterval(()=>{if(!document.hidden && view.value==='Routes')updateLocations();},30000);
})();
