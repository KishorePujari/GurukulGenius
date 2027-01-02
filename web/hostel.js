(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const btn=(op,label,primary=false)=>'<button type="button" class="pill'+(primary?' primary':'')+'" data-op="'+op+'">'+esc(label)+'</button>';
  const when=v=>new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
  const meals=['Breakfast','Lunch','Snacks','Dinner'],roll=['Morning','Evening'];
  const choices=list=>list.map(name=>({name,id:name}));
  const options=(rows,value)=>rows.map(r=>'<option value="'+esc(r.id)+'" '+(r.id===value?'selected':'')+'>'+esc(r.name)+'</option>').join('');
  const select=(key,title,rows,value,optional=false)=>'<label>'+title+'<select name="'+key+'" '+(optional?'':'required')+'>'+
    '<option value="">'+(optional?'Not assigned':'Choose')+'</option>'+options(rows,value)+'</select></label>';
  const input=(key,title,value='',attrs='maxlength="80"')=>'<label>'+title+'<input required name="'+key+'" value="'+esc(value)+'" '+attrs+'></label>';
  shell.mountPage({activeNav:'hostel',title:'Hostel',contentHtml:`
    <section id="books" class="schedule registry">
      <article class="dash-card">
        <div class="line"><h2>Hostel</h2><div class="line" id="actions"></div>${btn('refresh','Refresh')}</div>
        <div class="fields">
          <label hidden>Institution<select id="school"></select></label>
          <label hidden>Campus<select id="campus"></select></label>
          <label hidden>Building<select id="building"></select></label>
          <label>Register date (IST)<input id="day" type="date"></label>
        </div>
        <p id="supervisor"></p><div id="bookStats"></div><div id="late" role="alert"></div>
        <div class="line" id="bookTabs"></div><div id="bookStatus" role="status"></div>
      </article>
      <article class="dash-card" id="bookContent" hidden></article>
      <dialog id="enrollDialog" aria-labelledby="heading"><form id="hostelForm" autocomplete="off">
        <h3 id="heading"></h3><div id="bookFields"></div><p role="alert" id="problem"></p>
        <div class="line">${btn('dismiss','Cancel')}<button class="pill primary" id="save">Save</button></div>
      </form></dialog>
    </section>`});
  const rollActions=(id,away,food=false,served=false)=>(food?(served&&!away?['Served']:[]):away?['Out']:['Present','Absent'])
    .map(k=>btn('mark:'+id+':'+k,k)).join('');
  if(window.GGFlows)window.GGFlows.editRoll=(form,r)=>{
    form.innerHTML=rollActions(esc(r.stay),r.away);
    return button=>({op:r.op,stay:r.stay,building:r.building,date:r.date,slot:r.slot,status:button.dataset.op.split(':').at(-1)});
  };
  await shell.boot();
  const school=$('school'),campus=$('campus'),building=$('building'),day=$('day'),content=$('bookContent');
  const dialog=$('enrollDialog'),fields=$('bookFields'),form=$('hostelForm'),status=$('bookStatus');
  let data,tab='',busy=false,generation=0,commit,family=false,student,page=0,slot='Morning';
  const ward=()=>shell.getActiveWard()?.studentId;
  const fill=(el,list,value)=>{el.innerHTML=options(list,value);el.parentElement.hidden=list.length<2;};
  async function api(action,p={}){
    const id=generation;
    const res=await fetch(shell.api('/hostel/'+action),{method:'POST',cache:'no-store',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:school.value||undefined,campusId:campus.value||undefined,
        building:building.value||undefined,date:day.value||undefined,studentId:student,...p})});
    const out=await res.json();
    if(id!==generation)throw Error('Context changed.');
    if(!out.ok)throw Error(out.error||'Hostel unavailable.');
    return out;
  }
  function clear(){
    dialog.close();data=null;content.hidden=true;
    for(const id of ['actions','supervisor','bookStats','bookTabs','bookContent','late','bookStatus','bookFields'])$(id).replaceChildren();
  }
  async function run(fn){
    if(busy)return;
    busy=true;const id=generation;
    const controls=[school,campus,building,day,$('save')];
    controls.forEach(v=>v.disabled=true);
    status.textContent=$('problem').textContent='';
    try{await fn();}catch(e){if(id===generation)$(dialog.open?'problem':'bookStatus').textContent=e.message;}
    finally{if(id===generation){controls.forEach(v=>v.disabled=false);busy=false;}}
  }
  async function campuses(){
    clear();fill(building,[]);fill(campus,[]);student=family?ward():undefined;
    if(family&&!student)throw Error('Select a linked student first.');
    fill(campus,(await api('options')).campuses,shell.getActiveProfile()?.campusId);
    await load();
  }
  async function load(id=building.value){
    clear();
    if(!campus.value)throw Error('No accessible campus.');
    data=await api('list',{building:id||undefined});
    if(!day.value)day.value=data.today;
    fill(building,data.buildings,data.building);
    const x=data.access;
    if(x.admin)$('actions').innerHTML=btn('building','Add building',true)+(data.building?btn('edit','Assign warden / edit'):'');
    if(!data.building){status.textContent=x.admin?'Add your first hostel building.':family?'No active hostel allocation.':'No building assigned.';return;}
    const current=data.buildings.find(b=>b.id===data.building);
    $('supervisor').textContent=current.name+' / Warden: '+(current.supervisor||'Not assigned');
    if(!family)window.GGFlows?.capture('hostel',school.value,campus.value,current.name+' / '+data.today,
      x.mark&&x.read&&day.value===data.today?data.residents.flatMap(r=>['Morning','Evening']
        .filter(slot=>!data.marks.some(m=>m.student===r.student&&m.slot===slot))
        .map(slot=>({op:'roll',building:data.building,stay:r.id,slot,date:data.today,label:r.name+' / '+slot,
          away:data.outings.some(o=>o.stay===r.id&&o.state==='Out')}))):[]);
    const tabs=[family?'My stay':'Rooms',...(x.read?['Attendance']:[]),...(x.supervise||family?['Outings']:[]),'Meals',...(x.supervise?['Duty log']:[])];
    if(!tabs.includes(tab))tab=tabs[0];
    $('bookTabs').innerHTML=tabs.map(t=>btn('tab:'+t,t).replace('<button','<button aria-pressed="'+(tab===t)+'"')).join('');
    if(!family){
      const capacity=data.rooms.reduce((n,r)=>n+r.beds,0);
      const closed=data.rooms.reduce((n,r)=>n+(r.maintenance?r.beds:0),0);
      const occupied=data.residents.length;
      $('bookStats').innerHTML=[['Beds',capacity],['Occupied',occupied],['Vacant',capacity-closed-occupied],['Maintenance',closed]]
        .map(([label,n])=>'<div>'+label+'<strong>'+n+'</strong></div>').join('');
    }
    const late=data.outings.filter(o=>o.overdue);
    if(late.length)$('late').textContent='Overdue returns: '+late.map(o=>o.name+' (due '+when(o.due)+' IST)').join(', ');
    render();
  }
  const line=html=>'<div class="line">'+html+'</div>';
  const card=(title,body)=>'<section><strong>'+esc(title)+'</strong>'+body+'</section>';
  const stayName=r=>(r.name||'Inactive resident')+' / '+r.number+' / Bed '+r.bed;
  function render(){
    const {access:x,rooms,residents,marks,outings,menus,logs}=data;
    const current=day.value===data.today;
    let tools='',cards=[];
    $('bookTabs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===tab)));
    if(tab==='Rooms'){
      if(x.manage)tools=btn('room','Add room',true);
      cards=rooms.map(r=>{
        const occupants=residents.filter(v=>v.room===r.id);
        let html='<p>'+(r.maintenance?'Maintenance':occupants.length+' of '+r.beds+' occupied')+'</p>';
        if(x.manage)html+=line((!occupants.length?btn('maintenance:'+r.id,r.maintenance?'Reopen':'Maintenance'):'')+
          (!r.maintenance&&occupants.length<r.beds?btn('allocate:'+r.id,'Allocate bed',true):''));
        return card('Room '+r.name,html+occupants.map(v=>'<p>'+esc(v.bed+' / '+(v.name||'Inactive')+' / '+v.code+' / '+v.plan)+'</p>'+
          (x.manage?line(btn('move:'+v.id,'Transfer / plan')+btn('vacate:'+v.id,'Vacate')):'')).join(''));
      });
    }else if(tab==='My stay'){
      cards=residents.map(r=>card(stayName(r),'<p>'+esc(r.plan)+' / Since '+when(r.started)+'</p>'));
    }else if(tab==='Attendance'||tab==='Meals'){
      const food=tab==='Meals',slots=food?meals:roll;
      if(!slots.includes(slot))slot=slots[0];
      tools=slots.map(s=>btn('slot:'+s,s,slot===s)).join('');
      const menu=menus.find(m=>m.slot===slot);
      if(food)tools+='<p>'+esc(menu?.menu||'No menu planned')+'</p>'+(x.manage&&day.value>=data.today?btn('menu','Set menu'):'');
      const entries=marks.filter(m=>m.slot===slot);
      if(x.read)tools+='<span class="badge">'+entries.length+(food?' served':' marked')+'</span>';
      if(x.read&&current)cards=residents.map(r=>{
        const marked=entries.find(m=>m.student===r.student);
        const away=outings.some(o=>o.stay===r.id&&o.state==='Out');
        const actions=rollActions(r.id,away,food,menu&&r.plan!=='No meals');
        return card(stayName(r),'<p>'+esc(food?r.plan+' / ':'')+esc(marked?marked.status+' at '+when(marked.recorded):away?'On outing':'Not recorded')+'</p>'+
          (x.mark&&!marked?line(actions):''));
      });
      else cards=entries.map(m=>card(m.name,'<p>'+esc(m.status)+' / '+when(m.recorded)+'</p>'));
    }else if(tab==='Outings'){
      if(x.request&&residents.length)tools=btn('request','Request outing',true);
      tools+='<small>All open passes and closed passes by departure date (IST)</small>';
      const labels={Approved:'Approve',Declined:'Decline',Out:'Check out',Returned:'Record return',Cancelled:'Cancel pass'};
      cards=outings.map(o=>card(o.name+' / '+(o.overdue?'Overdue':o.state),'<p>'+esc(o.purpose)+'</p><p>'+when(o.departure)+' to '+when(o.due)+'</p>'+
        (o.departed?'<p>Left: '+when(o.departed)+'</p>':'')+(o.returned?'<p>Returned: '+when(o.returned)+'</p>':'')+
        line(o.actions.map(k=>btn('change:'+o.id+':'+k,labels[k])).join(''))));
    }else{
      if(current)tools=btn('log','Record duty check',true);
      cards=logs.map(l=>card(l.kind+' / '+l.outcome,'<p>'+esc(l.author)+' / '+when(l.recorded)+'</p>'));
    }
    page=Math.min(page,Math.max(0,Math.ceil(cards.length/24)-1));
    content.hidden=false;
    content.innerHTML='<h3>'+tab+'</h3>'+line(tools)+
      (cards.length>24?line((page?btn('prev','Previous'):'')+' Page '+(page+1)+(cards.length>(page+1)*24?btn('next','Next'):'')):'')+
      '<div class="bookGrid">'+(cards.slice(page*24,page*24+24).join('')||'<p>No records to show.</p>')+'</div>';
  }
  function modal(title,html,fn){
    $('heading').textContent=title;fields.innerHTML=html;commit=fn;dialog.showModal();
  }
  async function save(action,p){
    const out=await api(action,p);
    await load(action==='building'?out.id:building.value);
    status.textContent='Saved.';
  }
  function allocation(room,resident){
    let target=data;
    const available=()=>target.rooms.filter(r=>!r.maintenance);
    modal(resident?'Transfer or change plan':'Allocate bed',resident?'<p>'+esc(stayName(resident))+'</p>':
      '<label>Name or admission number<input name="q" maxlength="80"></label>'+btn('search','Find student')+
      select('student','Student',[]),null);
    fields.insertAdjacentHTML('beforeend',(resident&&data.buildings.length>1?select('destination','Destination building',data.buildings,data.building):'')+
      select('room','Room',available(),room)+select('bed','Bed',[])+
      select('plan','Meal plan',choices(['Standard','Vegetarian','No meals']),resident?.plan||'Standard'));
    const el=form.elements;
    function beds(){
      const selected=available().find(r=>r.id===el.room.value);
      const free=Array.from({length:selected?.beds||0},(_,i)=>i+1).filter(n=>
        !target.residents.some(v=>v.id!==resident?.id&&v.room===el.room.value&&v.bed===n));
      el.bed.innerHTML=options(choices(free),resident?.bed);
    }
    el.room.onchange=beds;beds();
    if(el.destination)el.destination.onchange=()=>run(async()=>{
      const id=el.destination.value;
      el.room.replaceChildren();el.bed.replaceChildren();
      if(!id)return;
      target=id===data.building?data:await api('list',{building:id});
      el.room.innerHTML=options(available());beds();
    });
    if(!resident)el.q.oninput=()=>el.student.replaceChildren();
    commit=v=>save('allocate',{room:v.room,destination:v.destination,bed:Number(v.bed),plan:v.plan,student:resident?.student||v.student,stay:resident?.id});
  }
  async function act(op,id,k){
    if(op==='refresh')return campus.value?load():campuses();
    if(op==='dismiss')return dialog.close();
    const r=data.residents?.find(v=>v.id===id),room=data.rooms?.find(v=>v.id===id);
    switch(op){
      case 'tab':tab=id;page=0;return render();
      case 'slot':slot=id;page=0;return render();
      case 'prev':case 'next':page+=op==='prev'?-1:1;return render();
      case 'building':case 'edit':{
        const b=op==='edit'?data.buildings.find(v=>v.id===data.building):null;
        return modal(b?'Edit building':'Add building',input('name','Building name',b?.name)+
          select('warden','Warden',data.wardens,b?.warden,true),v=>save('building',{id:b?.id,name:v.name,warden:v.warden||undefined}));
      }
      case 'room':return modal('Add room',input('name','Room number')+input('beds','Number of beds',2,'type="number" min="1" max="100"'),
        v=>save('room',{name:v.name,beds:Number(v.beds)}));
      case 'maintenance':return modal(room.maintenance?'Reopen room?':'Close room for maintenance?',esc(room.name),
        ()=>save('maintenance',{room:id,maintenance:!room.maintenance}));
      case 'allocate':return allocation(id);
      case 'move':return allocation(r.room,r);
      case 'search':{
        const q=form.elements.q.value;
        const result=await api('search',{q});
        if(q!==form.elements.q.value)return;
        form.elements.student.innerHTML='<option value="">Choose</option>'+options(result.items);
        if(!result.items.length)$('problem').textContent='No unallocated student found.';
        return;
      }
      case 'vacate':return modal('Vacate bed?',esc(stayName(r)),()=>save('vacate',{stay:id}));
      case 'menu':return modal(slot+' / '+day.value,input('menu','Menu',data.menus.find(m=>m.slot===slot)?.menu,'maxlength="400"'),
        v=>save('menu',{slot,menu:v.menu}));
      case 'mark':return modal(slot+' / '+k,esc(stayName(r)),()=>save('mark',{stay:id,slot,status:k}));
      case 'request':return modal('Request outing',select('purpose','Purpose',choices(['Home visit','Appointment','Family event','Other']))+
        input('departure','Departure (device time)','','type="datetime-local"')+input('due','Expected return (device time)','','type="datetime-local"'),
        v=>save('request',{stay:data.residents[0].id,purpose:v.purpose,departure:new Date(v.departure).toISOString(),due:new Date(v.due).toISOString()}));
      case 'change':{
        const pass=data.outings.find(v=>v.id===id);
        return modal('Confirm: '+k,esc(pass.name+' / '+pass.purpose)+'<p>'+when(pass.departure)+' to '+when(pass.due)+' IST</p>',
          ()=>save('change',{id,state:k}));
      }
      case 'log':return modal('Duty check',select('kind','Check',choices(['Round','Curfew','Handover','Inspection']))+
        select('outcome','Outcome',choices(['Clear','Follow-up required','Escalated','Resolved'])),v=>save('log',v));
    }
  }
  form.onsubmit=e=>{e.preventDefault();if(commit)run(()=>commit(Object.fromEntries(new FormData(form))));};
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{if(!dialog.open){fields.replaceChildren();commit=null;}};
  $('books').onclick=e=>{const op=e.target.closest('[data-op]')?.dataset.op;if(op)run(()=>act(...op.split(':')));};
  school.onchange=()=>run(campuses);
  campus.onchange=()=>run(()=>load(''));
  const timer=setInterval(()=>{
    if(!$('books').isConnected){clearInterval(timer);return;}
    if(!data?.building||document.hidden||dialog.open||busy||!data.access.supervise)return;
    if(content.contains(document.activeElement)||$('bookTabs').contains(document.activeElement))return;
    run(()=>load());
  },60000);
  building.onchange=day.onchange=()=>{page=0;run(()=>load());};
  window.addEventListener('gg:ward-changed',()=>{
    if(!family||student===ward())return;
    generation++;busy=false;run(campuses);
  });
  await run(async()=>{
    const out=await api('schools');family=out.family;
    fill(school,out.schools,shell.getActiveProfile()?.tenantId);
    await campuses();
  });
})();
