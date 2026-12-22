(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const btn=(op,label)=>'<button type="button" class="pill" data-op="'+op+'">'+label+'</button>';
  const date=v=>new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
  shell.mountPage({activeNav:'school_health',title:'School Health',contentHtml:`
    <section class="schedule registry" id="books">
      <article class="dash-card">
        <div class="line"><h2>School Health</h2>${btn('refresh','Refresh')}</div>
        <div class="fields">
          <label>Institution<select id="school"></select></label><label>Campus<select id="campus"></select></label>
          <label hidden>Student<input id="query" type="search" placeholder="Name or admission number" maxlength="80"></label>
          <div id="find" hidden>${btn('search','Find student')}</div>
        </div>
        <div id="matches" class="line"></div><p id="status" role="status"></p>
      </article>
      <div id="chart"></div>
      <dialog id="enrollDialog" aria-labelledby="heading"><form id="care" autocomplete="off">
        <h3 id="heading"></h3><p id="patient"></p><div id="bookFields"></div>
        <p role="alert" id="error"></p><div class="line">${btn('dismiss','Back')}<button id="save" class="pill primary">Confirm</button></div>
      </form></dialog>
    </section>`});
  await shell.boot();
  const school=$('school'),campus=$('campus'),query=$('query'),dialog=$('enrollDialog'),chart=$('chart'),form=$('care');
  let family=false,student,data,page=0,epoch=0,busy=false,pending,timer;
  const ward=()=>shell.getActiveWard()?.studentId;
  const titles={profile:'Medical profile',visit:'Infirmary visit',close:'Close visit',order:'Medication request',
    consent:'Authorize dose',revoke:'Decline or withdraw',dose:'Log medication',cancel:'Cancel order'};
  const labels={allergies:'Allergies and reactions',history:'Medical history and care plan',bloodGroup:'Blood group',
    summary:'Summary for family',privateNote:'Clinical notes (staff only)',outcome:'Disposition',medicine:'Medication',
    dose:'Prescribed dose and units',route:'Route',prescriber:'Prescriber and order reference',scheduled:'Scheduled time (local)',
    result:'Administration status',details:'Actual dose and time, or reason not given',checked:'Identity, order, consent and allergies checked',
    confirmed:'I authorize this single scheduled dose',chronicIllness:'Chronic illness',specialNeeds:'Special needs',
    regularMedication:'Regular medication',doctorName:'Doctor',emergencyContact:'Emergency contact'};
  function fill(el,rows){
    el.replaceChildren(...rows.map(r=>new Option(r.name,r.id)));
    el.parentElement.hidden=rows.length<=1;
  }
  async function api(action,p={}){
    const id=epoch;
    const response=await fetch(shell.api('/school-health/'+action),{method:'POST',cache:'no-store',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},body:JSON.stringify({
      institutionId:school.value||undefined,campusId:campus.value||undefined,studentId:student,...p})});
    const out=await response.json();
    if(id!==epoch)throw Error('Selection changed.');
    if(!out.ok)throw Error(out.error||'Health service unavailable.');
    return out;
  }
  function clear(){
    clearTimeout(timer);dialog.close();$('bookFields').replaceChildren();chart.replaceChildren();
    pending=data=null;$('status').textContent='';
  }
  async function run(fn){
    if(busy)return;
    const id=epoch;busy=true;
    const controls=[school,campus,query,$('save')];
    controls.forEach(v=>v.disabled=true);
    $('error').textContent='';
    try{await fn();}catch(e){if(id===epoch)$(dialog.open?'error':'status').textContent=e.message;}
    finally{if(id===epoch){busy=false;controls.forEach(v=>v.disabled=false);}}
  }
  async function options(){
    clear();$('matches').replaceChildren();query.value='';student=family?ward():undefined;
    if(family&&!student)throw Error('Select a linked child first.');
    fill(campus,(await api('options')).campuses);
    if(!campus.value)throw Error('No accessible campus.');
    if(family)await openChart();
    else{query.parentElement.hidden=$('find').hidden=false;}
  }
  async function search(n){
    clear();student=undefined;page=n;$('matches').replaceChildren();
    if(query.value.trim().length<2)throw Error('Enter at least two characters.');
    const {matches}=await api('search',{q:query.value,page});
    $('matches').innerHTML=(page?btn('prev','Previous'):'')+matches.slice(0,20).map(r=>
      btn('open:'+r.id,esc(r.name+' / '+r.admission))).join('')+(matches.length>20?btn('next','Next'):'');
    if(!matches.length)$('status').textContent='No matching students.';
  }
  const details=obj=>Object.entries(obj).filter(([k,v])=>labels[k]&&typeof v==='string'&&v).map(([k,v])=>
    '<p><strong>'+labels[k]+': </strong>'+esc(k==='scheduled'?date(v)+' IST':v)+'</p>').join('');
  function card(e){
    const x=data.access,related=data.events.filter(r=>r.ref===e.id),active=!related.some(r=>r.kind!=='consent');
    let actions='';
    if(active&&e.kind==='visit'&&x.manage)actions=btn('close:'+e.id,'Close visit');
    if(active&&e.kind==='order'){
      const approved=related.length>0;
      actions='<span class="badge">'+(approved?'Authorized':Date.parse(e.data.scheduled)<=Date.now()?'Expired':'Awaiting consent')+'</span>';
      if(x.manage)actions+=(approved?btn('dose:'+e.id,'Log medication'):'')+btn('cancel:'+e.id,'Cancel order');
      if(x.consent)actions+=(!approved&&Date.parse(e.data.scheduled)>Date.now()?btn('consent:'+e.id,'Authorize'):'')+
        btn('revoke:'+e.id,approved?'Withdraw':'Decline');
    }
    return '<section><h3>'+titles[e.kind]+'</h3><small>'+date(e.at)+' IST</small>'+details(e.data)+
      related.reverse().map(r=>'<hr><strong>'+({consent:'Authorized',revoke:'Declined or withdrawn',dose:'Medication log',
      cancel:'Cancelled',close:'Visit closed'})[r.kind]+'</strong> / '+date(r.at)+' IST'+details(r.data)).join('')+
      '<div class="line">'+actions+'</div></section>';
  }
  async function openChart(reveal=false){
    clear();
    data=await api(reveal?'reveal':'chart');
    const x=data.access,p=data.events.find(e=>e.kind==='profile')?.data;
    chart.innerHTML='<article class="dash-card"><div class="line"><h2>'+esc(data.name)+' / '+esc(data.admission)+'</h2>'+
      (x.update?btn('profile','Update profile')+btn(reveal?'refresh':'reveal',reveal?'Hide contacts':'Reveal contacts'):'')+
      (x.manage?btn('visit','New visit')+btn('order','Request dose'):'')+'</div><div class="bookGrid"><section>'+
      '<h3>Medical profile</h3>'+(p?details(p):'<p>Allergy status unknown. No clinical profile recorded.</p>')+
      '</section><section><h3>Emergency contacts</h3>'+(p?p.contacts.map(c=>'<p>'+esc(c.name+' / '+c.relationship+' / '+c.phone)+'</p>').join(''):'None recorded')+
      '</section>'+(!family&&details(data.intake)?'<section><h3>Admission intake (unverified)</h3>'+details(data.intake)+'</section>':'')+
      '</div></article><article class="dash-card"><h2>Visits and medication</h2><div class="bookGrid">'+
      (data.events.filter(e=>['visit','order'].includes(e.kind)).map(card).join('')||'No visits or medication requests.')+'</div></article>';
    if(reveal)timer=setTimeout(()=>{if(data){clear();$('status').textContent='Contacts hidden. Refresh to reopen.';}},60000);
  }
  const fields={profile:['allergies','history','bloodGroup'],visit:['summary','privateNote'],close:['outcome','summary'],
    order:['medicine','dose','route','prescriber','scheduled'],dose:['result','details','checked'],consent:['confirmed']};
  const choices={outcome:['Returned to class','Sent home','Referred','Emergency transfer'],result:['Given','Held','Refused']};
  function edit(op,ref){
    const target=data.events.find(e=>e.id===ref),p=data.events.find(e=>e.kind==='profile')?.data;
    pending={op,ref,version:data.version};
    $('heading').textContent=titles[op];
    $('patient').textContent=data.name+' / '+data.admission;
    $('bookFields').innerHTML=(target?'<section>'+details(target.data)+'</section>':'')+
      (op==='dose'?'<p>Allergies: '+esc(p?.allergies||'Unknown')+'. Admission: '+esc(data.intake?.allergies||'Not recorded')+
        '. Log during the scheduled hour. Details are shared with family.</p>':'')+
      (fields[op]||[]).map(k=>{
        const value=esc(p?.[k]),attrs=' name="'+k+'" required';
        const control=choices[k]?'<select'+attrs+'><option value="">Select</option>'+choices[k].map(v=>'<option>'+v+'</option>').join('')+'</select>':
          ['checked','confirmed'].includes(k)?'<input type="checkbox"'+attrs+'>':
          ['allergies','history','privateNote','summary','details'].includes(k)?'<textarea maxlength="1500"'+attrs+'>'+value+'</textarea>':
          '<input type="'+(k==='scheduled'?'datetime-local':'text')+'" maxlength="120" value="'+value+'"'+attrs+'>';
        return '<label>'+labels[k]+control+'</label>';
      }).join('')+(op==='profile'?'<p>Replace the emergency contact list. Re-enter phone numbers for all contacts.</p>'+
        [0,1,2].map(i=>'<fieldset><legend>Contact '+(i+1)+(i?' (optional)':'')+'</legend>'+
        ['name','relationship','phone'].map(k=>'<label>'+k+'<input name="'+k+i+'" maxlength="120" '+
        (i?'':'required ')+(k==='phone'?'type="tel" placeholder="7 to 15 digits"':'value="'+esc(p?.contacts[i]?.[k])+'"')+'></label>').join('')+'</fieldset>').join(''):'');
    dialog.showModal();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const {op,ref,version}=pending;
      const payload={...Object.fromEntries(new FormData(form)),ref,version};
      if(payload.scheduled)payload.scheduled=new Date(payload.scheduled).toISOString();
      for(const k of ['checked','confirmed'])if(payload[k])payload[k]=true;
      if(op==='profile')payload.contacts=[0,1,2].map(i=>({name:payload['name'+i],relationship:payload['relationship'+i],
        phone:payload['phone'+i]})).filter(v=>v.name||v.relationship||v.phone);
      const result=await api(op,payload);
      await openChart();
      $('status').textContent=family?'Response saved.':'Saved. Parent notifications queued: '+result.queued;
    });
  };
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{if(!dialog.open)$('bookFields').replaceChildren();};
  $('books').onclick=e=>{
    if(!e.target.dataset.op)return;
    const [op,id]=e.target.dataset.op.split(':');
    run(async()=>{
      if(op==='dismiss')return dialog.close();
      if(op==='search'||op==='next'||op==='prev')return search(op==='search'?0:page+(op==='next'?1:-1));
      if(op==='open')student=id;
      if(['open','refresh','reveal'].includes(op))return student?openChart(op==='reveal'):options();
      edit(op,id);
    });
  };
  school.onchange=()=>run(options);
  campus.onchange=()=>{clear();student=undefined;$('matches').replaceChildren();};
  query.onkeydown=e=>{if(e.key==='Enter')run(()=>search(0));};
  window.addEventListener('gg:ward-changed',()=>{
    if(!family||student===ward())return;
    epoch++;busy=false;run(options);
  });
  await run(async()=>{
    const out=await api('schools');family=out.family;
    fill(school,out.schools);
    await options();
  });
})();
