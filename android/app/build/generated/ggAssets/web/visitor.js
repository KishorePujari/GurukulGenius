(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const btn=(op,label)=>'<button type="button" class="pill" data-op="'+op+'">'+label+'</button>';
  const date=v=>new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
  const names={Approved:'Approve',Rejected:'Reject',Released:'Release to pickup area',Inside:'Check in',Exited:'Check out',
    Collected:'Verify student exit',Cancelled:'Cancel request'};
  shell.mountPage({activeNav:'visitor',title:'Campus Security',contentHtml:`
    <section id="books" class="schedule registry">
      <article class="dash-card">
        <div class="line"><h2>Campus Security</h2><div class="line" id="gateActions"></div></div>
        <div class="fields">
          <label>Institution<select id="gateSchool"></select></label><label>Campus<select id="gateCampus"></select></label>
          <label>Appointment date (IST)<input type="date" id="gateDay"></label>
          <label>Status<select id="gateState"><option value="">All statuses</option>${['Pending',...Object.keys(names)].map(v=>'<option>'+v+'</option>').join('')}</select></label>
          <label>Search<input id="gateQuery" type="search" maxlength="80" placeholder="Name, gate or host"></label>
          ${btn('load','Refresh')}
        </div>
        <div id="bookStats"></div><div id="incidents" role="alert"></div><p role="status" id="gateMessage"></p>
      </article>
      <article class="dash-card"><div class="bookGrid" id="gateCards"></div><div class="line" id="gatePages"></div></article>
      <dialog id="enrollDialog" aria-labelledby="gateTitle"><form id="gateForm">
        <h3 id="gateTitle"></h3><p id="gateScope"></p><div id="bookFields"></div><p role="alert" id="gateError"></p>
        <div class="line">${btn('cancel','Cancel')}<button class="pill primary" id="gateSave">Confirm</button></div>
      </form></dialog>
    </section>`});
  await shell.boot();
  const school=$('gateSchool'),campus=$('gateCampus'),day=$('gateDay'),state=$('gateState'),query=$('gateQuery'),
    dialog=$('enrollDialog'),form=$('gateForm'),fields=$('bookFields');
  let family=false,student,busy=false,changed=false,page=0,data,submit;
  const ward=()=>shell.getActiveWard()?.studentId;
  function fill(el,rows){
    el.replaceChildren(...rows.map(r=>new Option(r.name,r.id)));
    el.parentElement.hidden=rows.length<=1;
  }
  async function api(action,p={}){
    const response=await fetch(shell.api('/visitor/'+action),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},body:JSON.stringify({
      institutionId:school.value||undefined,campusId:campus.value||undefined,studentId:family?student:undefined,...p})});
    const out=await response.json();
    if(!out.ok)throw Error(out.error||'Gate service unavailable.');
    return out;
  }
  function clear(){
    for(const id of ['gateActions','bookStats','incidents','gateCards','gatePages','gateMessage'])$(id).replaceChildren();
  }
  async function run(fn){
    if(busy)return;
    busy=true;
    const controls=[school,campus,day,state,query,$('gateSave')];
    controls.forEach(x=>x.disabled=true);$('gateError').textContent='';
    try{await fn();}catch(e){$(dialog.open?'gateError':'gateMessage').textContent=e.message;}
    finally{
      controls.forEach(x=>x.disabled=false);busy=false;
      if(changed){changed=false;dialog.close();run(options);}
    }
  }
  const info=r=>'<p>'+esc([r.kind,r.person,r.child,r.gate].filter(Boolean).join(' / '))+'</p><p>'+
    esc(r.host+' / '+r.purpose)+'</p><p>'+esc(date(r.starts)+' to '+date(r.expires))+' IST</p>';
  function card(r,i){
    const pass=r.own&&(r.state==='Inside'||!r.expired&&['Approved','Released'].includes(r.state));
    return '<section><div class="line"><strong>'+esc(r.child||r.person)+'</strong><span class="badge">'+
      esc(r.state+(r.expired&&['Pending','Approved','Released'].includes(r.state)?' / expired':''))+'</span></div>'+
      info(r)+(r.entered_at?'<p>Entered: '+esc(date(r.entered_at))+'</p>':'')+(r.exited_at?'<p>Exit: '+esc(date(r.exited_at))+'</p>':'')+
      '<div class="line">'+(pass?btn('pass:'+i,'Show QR pass'):'')+
      r.actions.map(a=>btn(a+':'+i,names[a])).join('')+btn('history:'+i,'History')+'</div></section>';
  }
  async function load(message='',background=false){
    if(!background)clear();
    if(!campus.value)throw Error('No accessible campus.');
    const result=await api('list',{page,day:day.value||undefined,state:state.value,q:query.value});
    if(family&&student!==ward())return;
    if(background&&(!$('books').isConnected||document.querySelector('dialog[open]')))return;
    if(background)clear();
    data=result;
    const a=data.access,n=data.summary;
    $('gateActions').innerHTML=(a.manage?btn('gate','Add gate')+(data.gates.length?btn('sign','Gate QR'):''):'')+
      (a.register?btn('request','New appointment'):'')+(a.pickup?btn('pickup','Request pickup')+btn('gateScan','Scan gate'):'')+
      (a.gate?btn('scan','Verify pass'):'')+(a.alert?btn('alert','Emergency alert'):'');
    $('bookStats').hidden=!n;
    if(n)$('bookStats').innerHTML=[['Inside now',n.inside],['Pending approval',n.pending],['At pickup area',n.awaiting],
      ['Collected today',n.pickups]].map(([k,v])=>'<div>'+k+'<strong>'+esc(v)+'</strong></div>').join('');
    $('incidents').innerHTML=(data.incidents||[]).map((r,i)=>'<div class="line"><strong>Active alert: '+
      esc(r.kind+' / '+r.location+' / '+date(r.created_at))+'</strong>'+(a.alert?btn('resolve:'+i,'Resolve'):'')+'</div>').join('');
    $('gateMessage').textContent=message||(!data.gates.length?'A campus administrator needs to add a gate first.':
      family?'Pickup requests for '+(shell.getActiveWard()?.fullName||'the selected student'):'Gate checks require a live connection. Times shown in IST.');
    $('gateCards').innerHTML=data.rows.slice(0,25).map(card).join('')||'<p>No matching passes.</p>';
    $('gatePages').innerHTML=(page?btn('prev','Previous'):'')+' Page '+(page+1)+' '+(data.rows.length>25?btn('next','Next'):'');
  }
  function reset(){page=0;day.value=state.value=query.value='';}
  async function options(){
    reset();clear();campus.replaceChildren();student=ward();
    if(family&&!student)throw Error('Choose a linked student in the top bar.');
    if(!school.value)throw Error('No accessible institution.');
    fill(campus,(await api('options')).campuses);
    await load();
  }
  const input=(name,label,attrs='required minlength="2"')=>'<label>'+label+'<input name="'+name+'" maxlength="80" '+attrs+'></label>';
  const choice=(name,label,items)=>'<label>'+label+'<select required name="'+name+'"><option value="">Choose</option>'+
    items.map(x=>'<option value="'+esc(x.id||x)+'">'+esc(x.name||x)+'</option>').join('')+'</select></label>';
  const gates=()=>choice('gate','Gate',data.gates.map(g=>({id:g.id,name:g.name+' / pickup from '+g.earliest})));
  const confirm=label=>'<label><input type="checkbox" required> '+label+'</label>';
  function modal(title,html,save,fn){
    if(changed)return;
    $('gateTitle').textContent=title;$('gateScope').textContent=school.selectedOptions[0].text+' / '+campus.selectedOptions[0].text;
    fields.innerHTML=html;$('gateSave').textContent=save;submit=fn;
    if(!dialog.open)dialog.showModal();
  }
  const close=()=>{dialog.close();return false;};
  function showQR(label,r){
    modal(label,'<div style="text-align:center"><img style="max-width:100%" alt="QR code" src="'+esc(r.image)+'"><p style="overflow-wrap:anywhere">'+
      esc(r.code||'Scan from Campus Security')+'</p></div>'+btn('print','Print'),'Close',close);
  }
  function change(r,next,code){
    const check=['Inside','Exited','Collected'].includes(next);
    modal(names[next],info(r)+(check?gates():'')+confirm(check?
      'I checked the original ID, matched the person and confirmed the correct gate'+(r.child?' and student.':'.'):
      next==='Released'?'I verified the authorization and am sending the student to the supervised pickup area.':
      'I checked the details and confirm this action.'),names[next],async v=>{
      await api('change',{id:r.id,version:r.version,state:next,code,gate:v.gate,confirmed:true});
    });
  }
  function appointment(pickup,gate){
    if(!data.gates.length)throw Error('Ask a campus administrator to configure the gate.');
    const now=Date.now()+19800000;
    const local=n=>new Date(now+n*60000).toISOString().slice(0,16);
    modal(pickup?'Request pickup':'New appointment',
      (pickup?'<p>One-time authorization for '+esc(shell.getActiveWard()?.fullName||'your selected child')+'</p>':
       choice('kind','Visitor type',['Meeting','Guest','Vendor','Delivery','Interview','Government','Maintenance','Emergency']))+
      input('person',pickup?'Collector name as on ID':'Visitor name as on ID')+
      input('host',pickup?'Relationship to student':'Person to meet')+(pickup?'':input('purpose','Purpose'))+gates()+
      input('starts','From (IST)','type="datetime-local" required value="'+local(0)+'"')+
      input('expires','Until (IST)','type="datetime-local" required value="'+local(60)+'"')+
      '<p>Do not enter ID numbers, phone numbers or addresses.</p>'+
      (pickup?confirm('I authorize this person to collect the selected child for this request only.'):''),
      'Request approval',async v=>{
        await api('request',{...v,kind:pickup?'Pickup':v.kind,purpose:pickup?'Student collection':v.purpose,
          starts:new Date(v.starts+':00+05:30').toISOString(),expires:new Date(v.expires+':00+05:30').toISOString()});
        reset();return 'Request submitted for approval.';
      });
    if(gate||data.gates.length===1)form.elements.gate.value=gate||data.gates[0].id;
  }
  async function open(op,i){
    const r=data.rows[i];
    if(op in names)return change(r,op);
    if(op==='request'||op==='pickup')return appointment(op==='pickup');
    if(op==='gate')return modal('Add campus gate',input('name','Gate name')+input('earliest','Earliest pickup (IST)','type="time" required'),
      'Add gate',async v=>{await api('gate',v);});
    if(op==='sign')return modal('Gate sign',gates(),'Generate QR',async v=>{
      const out=await api('sign',v);showQR(data.gates.find(x=>x.id===v.gate).name,out);return false;
    });
    if(op==='pass')return showQR(r.person+' / '+r.gate,await api('pass',{id:r.id}));
    if(op==='history'){
      const out=await api('history',{id:r.id});
      return modal('Pass history',out.events.map(x=>'<p>'+esc([date(x.created_at),x.action,x.actor].filter(Boolean).join(' / '))+'</p>').join(''),'Close',close);
    }
    if(op==='alert')return modal('Emergency alert',choice('kind','Incident',['Medical','Fire','Security','Other'])+
      input('location','Location (no personal information)')+'<p>Alerts campus security and administrators only. This does not contact emergency services.</p>'+
      confirm('I confirm this incident is active at the selected campus.'),'Raise alert',async v=>{
        const out=await api('alert',{...v,confirmed:true});
        return 'Incident recorded. '+out.queued+' notifications queued, delivery not confirmed.';
      });
    if(op==='resolve'){
      const event=data.incidents[i];
      return modal('Resolve alert',confirm('I confirm the '+esc(event.kind)+' incident at '+esc(event.location)+' has ended.'),
        'Resolve',async()=>{await api('resolve',{id:event.id,confirmed:true});});
    }
    if(op==='scan'||op==='gateScan')return window.storeScan(op==='scan'?'Verify QR pass':'Scan gate sign',code=>run(async()=>{
      if(op==='gateScan'){
        const gate=data.gates.find(x=>'GATE-'+x.id===code);
        if(!gate)throw Error('Gate not recognized for this campus.');
        return appointment(true,gate.id);
      }
      const {row}=await api('scan',{code});
      if(!row.actions.length)throw Error('Do not authorize. Check pass status, time window and independent verification.');
      change(row,row.actions[0],code);
    }));
    if(op==='prev')page--;
    if(op==='next')page++;
    if(op==='load')page=0;
    await load();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const message=await submit(Object.fromEntries(new FormData(form)));
      if(message===false)return;
      dialog.close();
      try{await load(message||'Saved.');}catch{throw Error('Saved. Refresh before continuing.');}
    });
  };
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{fields.replaceChildren();submit=null;};
  $('books').onclick=e=>{
    if(busy||!e.target.dataset.op)return;
    const [op,i]=e.target.dataset.op.split(':');
    if(op==='cancel')return dialog.close();
    if(op==='print')return window.print();
    run(()=>open(op,i));
  };
  school.onchange=()=>run(options);
  campus.onchange=()=>{reset();run(()=>load());};
  state.onchange=day.onchange=()=>{page=0;run(()=>load());};
  query.onkeydown=e=>{if(e.key==='Enter'){page=0;run(()=>load());}};
  await run(async()=>{
    const out=await api('schools');family=out.family;
    fill(school,out.schools);
    if(out.schools.some(r=>r.id===shell.getActiveProfile()?.tenantId))school.value=shell.getActiveProfile().tenantId;
    await options();
  });
  window.addEventListener('gg:ward-changed',()=>{
    if(!family||student===ward())return;
    dialog.close();clear();
    if(busy)changed=true;else run(options);
  });
  const timer=setInterval(()=>{
    if(!$('books').isConnected){clearInterval(timer);return;}
    if(busy||document.hidden||document.querySelector('dialog[open]')||!data||document.activeElement===query)return;
    if(!family&&!data.access.gate&&!data.access.manage&&!data.access.release)return;
    run(()=>load('',true));
  },30000);
})();
