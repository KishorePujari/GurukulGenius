(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(n)/100);
  const btn=(op,text)=>'<button type="button" class="pill" data-act="'+op+'">'+text+'</button>';
  const titles={orders:'Work orders',plans:'Preventive maintenance',contracts:'AMC contracts'};
  const states=['Reported','Assigned','In progress','Completed','Closed','Cancelled'];
  shell.mountPage({activeNav:'facilities',title:'Facilities',contentHtml:`
    <section id="books" class="schedule registry">
      <article class="dash-card">
        <div class="line"><h2>Facilities</h2><div class="line" id="facActions"></div></div>
        <div class="fields">
          <label>Institution<select id="facSchool"></select></label>
          <label>Campus<select id="facCampus"></select></label>
          <label>Status<select id="facState"><option value="">All statuses</option>${states.map(x=>'<option>'+x+'</option>').join('')}</select></label>
          <label>Search<input type="search" id="facQuery" maxlength="80"></label>
          ${btn('load','Search')}
        </div>
        <div class="line" id="bookTabs"></div><p id="facMessage" role="status"></p>
      </article>
      <article class="dash-card"><div id="facCards" class="bookGrid"></div><div class="line" id="facPages"></div></article>
      <dialog id="enrollDialog" aria-labelledby="facTitle"><form id="facForm">
        <h3 id="facTitle"></h3><p id="facScope"></p><div id="bookFields"></div>
        <p role="alert" id="facError"></p><div class="line">${btn('cancel','Cancel')}<button id="facSave" class="pill primary">Save</button></div>
      </form></dialog>
    </section>`});
  const input=(key,label,attrs='required minlength="3"')=>'<label>'+label+'<input name="'+key+'" maxlength="100" '+attrs+'></label>';
  const area=(key,label)=>'<label>'+label+'<textarea required name="'+key+'" minlength="3" maxlength="500"></textarea></label>';
  const choice=(key,label,items,optional=false)=>'<label>'+label+'<select name="'+key+'" '+(optional?'':'required')+'>'+
    '<option value="">'+(optional?'No contract':'Choose')+'</option>'+items.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('')+'</select></label>';
  const note=area('note','Work notes (visible to reporter)');
  const amount=input('amount','Amount (INR)','type="number" min="0" step=".01" required');
  const basic=input('title','Title')+input('location','Building / room');
  const date=(key,label,attrs='')=>input(key,label,'type="date" required '+attrs);
  const problemFields=basic+choice('priority','Priority',['Normal','Urgent'].map(id=>({id,name:id})))+
        area('details','Describe the problem without personal details');
  const assignmentFields=(people,day)=>choice('technician','Campus technician',people)+date('due','Due date','min="'+esc(day)+'"');
  if(window.GGFlows)window.GGFlows.editOrder=(form,r)=>{
    form.innerHTML=r.op==='repair'?problemFields:r.op==='dispatch'?assignmentFields(r.technicians,r.day):note;
    if(r.op==='repair')form.insertAdjacentHTML('beforeend','<p>For urgent safety issues, contact campus staff directly.</p>');
    return ()=>({op:r.op,...Object.fromEntries(new FormData(form)),...(r.op==='repair'?{}:{id:r.id,version:r.version}),
      ...(r.op==='progress'?{state:r.state}:{})});
  };
  await shell.boot();
  const school=$('facSchool'),campus=$('facCampus'),state=$('facState'),query=$('facQuery'),dialog=$('enrollDialog'),form=$('facForm');
  let data,tab='orders',page=0,q='',busy=false,submit;
  function fill(el,rows){
    el.replaceChildren(...rows.map(r=>new Option(r.name,r.id)));
    el.parentElement.hidden=rows.length<=1;
  }
  async function api(op,values={}){
    const response=await fetch(shell.api('/facilities/'+op),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},body:JSON.stringify({
      institutionId:school.value||undefined,campusId:campus.value||undefined,...values})});
    const out=await response.json();
    if(!out.ok)throw Error(out.error||'Request failed.');
    return out;
  }
  async function run(fn){
    if(busy)return;
    busy=true;
    const controls=[school,campus,state,query,$('facSave')];
    controls.forEach(x=>x.disabled=true);
    $('facError').textContent='';
    try{await fn();}catch(e){$(dialog.open?'facError':'facMessage').textContent=e.message;}
    finally{busy=false;controls.forEach(x=>x.disabled=false);}
  }
  function clear(){
    for(const id of ['facActions','facCards','facPages','facMessage','bookTabs'])$(id).replaceChildren();
  }
  function reset(next='orders'){
    tab=next;q=query.value=state.value='';page=0;
  }
  const line=(...values)=>'<p>'+esc(values.filter(Boolean).join(' / '))+'</p>';
  function card(r,i){
    const {day,access:a}=data;
    let title,badge,body,actions='';
    if(tab==='contracts'){
      title=r.vendor;badge=day>r.expires?'Expired':day<r.starts?'Upcoming':
        Date.parse(r.expires)-Date.parse(day)<=30*86400000?'Expires within 30 days':'Active';
      body=line(r.reference,money(r.amount))+line(r.starts+' to '+r.expires)+line(r.coverage);
    }else if(tab==='plans'){
      title=r.title;badge=!r.active?'Stopped':r.due<day?'Overdue':'Scheduled';
      body=line(r.location,r.tag)+line(r.assigned)+line('Every '+r.frequency+' months',r.active?'Next: '+r.due:'')+
        (r.reference?line(r.reference,r.expires<r.due?'Coverage ends before next visit':'Covered until '+r.expires):'');
      if(r.active)actions=btn('stop:'+i,'Stop schedule');
    }else{
      title='WO '+r.number+' / '+r.title;badge=r.state;
      body=line(r.location,r.priority,r.plan?'Preventive':'Complaint')+line(r.details)+
        line(r.assigned||'Unassigned',r.due?(r.due<day&&['Assigned','In progress'].includes(r.state)?'Overdue: ':'Due: ')+r.due:'')+
        line(r.reference,r.bill?'Bill: '+r.bill:'');
      actions=btn('history:'+i,'History');
      if(a.manage&&['Reported','Assigned','In progress'].includes(r.state)){
        actions+=btn('assign:'+i,r.assigned?'Reassign':'Assign');
        if(!r.plan)actions+=btn('Cancelled:'+i,'Cancel order');
      }
      if(a.manage||r.mine){
        if(r.state==='Assigned')actions+=btn('In progress:'+i,'Start work');
        if(r.state==='In progress')actions+=btn('Completed:'+i,'Complete');
      }
      if(a.manage&&r.state==='Completed')actions+=btn('Closed:'+i,'Verify & close')+btn('In progress:'+i,'Reopen');
      if(a.expense&&r.state==='Closed'&&(!r.bill||r.bill==='Rejected'))actions+=btn('expense:'+i,'Submit expense');
    }
    return '<section><div class="line"><strong>'+esc(title)+'</strong><span class="badge">'+esc(badge)+'</span></div>'+
      body+'<div class="line">'+actions+'</div></section>';
  }
  async function load(message=''){
    clear();
    if(!campus.value)throw Error('No accessible campus.');
    data=await api('read',{tab,page,q,state:state.value});
    if(tab==='orders'&&window.GGSync?.nativeRecords){
      const rows=[{op:'repair',label:'Report a problem'}];
      const technicians=(data.technicians||[]).map(({id,name})=>({id,name}));
      for(const {id,version,state,mine,number,title} of data.rows.slice(0,25)){
        const label='WO '+number+' / '+title;
        if(state==='Reported'&&data.access.manage&&technicians.length)
          rows.push({op:'dispatch',id,version,label:'Assign '+label,day:data.day});
        if((mine||data.access.manage)&&['Assigned','In progress'].includes(state))
          rows.push({op:'progress',id,version,label,state:state==='Assigned'?'In progress':'Completed'});
      }
      window.GGFlows?.capture('facilities',school.value,campus.value,campus.selectedOptions[0].text,rows,
        rows.some(r=>r.op==='dispatch')?technicians:[]);
    }
    state.parentElement.hidden=tab!=='orders';
    query.placeholder=tab==='orders'?'Title, location or WO number':tab==='plans'?'Title, location or asset tag':'Contract or vendor';
    $('facActions').innerHTML=tab==='orders'?btn('report','Report problem'):tab==='plans'?btn('plan','New schedule'):btn('contract','Add AMC');
    if(data.access.manage){
      $('bookTabs').innerHTML=Object.entries(titles).map(([k,t])=>btn(k,t)).join('');
      for(const b of $('bookTabs').children)b.setAttribute('aria-pressed',b.dataset.act===tab);
    }
    $('facMessage').textContent=message||(tab==='plans'?'Work orders are generated up to seven days before service.':
      tab==='contracts'?'Annual maintenance contracts track coverage. Recording a contract does not create a bill.':
      data.access.manage?'Campus complaints and maintenance work':'Your reports and assigned work');
    $('facCards').innerHTML=data.rows.slice(0,25).map(card).join('')||'<p>No matching records.</p>';
    $('facPages').innerHTML=(page?btn('prev','Previous'):'')+' Page '+(page+1)+' '+(data.rows.length>25?btn('next','Next'):'');
  }
  async function change(){
    reset();clear();campus.replaceChildren();
    if(!school.value)throw Error('No accessible institution.');
    fill(campus,(await api('campuses')).campuses);await load();
  }
  async function open(op,r){
    let title,html;
    if(op==='report'){
      title='Report problem';
      html=problemFields;
    }else if(op==='contract'){
      title='Add AMC';
      html=input('reference','Contract reference')+input('vendor','Service provider')+date('starts','Starts')+
        date('expires','Expires')+amount+area('coverage','Coverage and exclusions');
    }else if(op==='plan'||op==='assign'){
      title=op==='plan'?'New preventive schedule':'Assign work';
      html=(op==='plan'?basic+(data.access.assets?input('tag','Asset tag (optional)','')+
        '<p>Linking a tag replaces its service schedule in Fixed Assets. Manage it here until stopped.</p>':'')+
        input('frequency','Repeat every (months)','type="number" min="1" max="120" required'):'')+
        assignmentFields(data.technicians,data.day)+
        choice('contract','AMC coverage',data.contracts,true);
      if(!data.technicians.length)throw Error('No active campus technician or store manager login is available.');
    }else if(op==='expense'){
      title='Submit maintenance bill';
      html='<p>Check AMC coverage first. This creates a pending expense, not a payment.</p>'+
        input('vendor','Supplier')+input('bill','Invoice number','required minlength="2"')+
        date('day','Invoice date','max="'+data.day+'"')+amount;
    }else if(op==='stop'){
      title='Stop schedule';
      html='<p>Future work will stop. Existing orders still need completion.</p>';
    }else if(op==='history'){
      title='Order history';
      const out=await api('history',{id:r.id});
      html=out.events.map(x=>'<section><strong>'+esc(x.action)+'</strong>'+
        line(new Date(x.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}),x.note)+'</section>').join('');
    }else{
      title=op==='Closed'?'Verify and close':op==='Cancelled'?'Cancel order':'Set status: '+op;
      html=note;
    }
    $('facTitle').textContent=title;
    $('facScope').textContent=[school.selectedOptions[0].text,campus.selectedOptions[0].text,r?.title].filter(Boolean).join(' / ');
    $('bookFields').innerHTML=html;
    $('facSave').textContent=op==='history'?'Close':title;
    submit=async v=>{
      if(op==='history'){dialog.close();return;}
      if('amount' in v)v.amount=Math.round(Number(v.amount)*100);
      if('frequency' in v)v.frequency=Number(v.frequency);
      if(!v.contract)delete v.contract;
      if(!v.tag)delete v.tag;
      if(states.includes(op))v.state=op;
      await api(states.includes(op)?'progress':op,{...v,id:r?.id,version:r?.version});
      dialog.close();reset(tab);
      try{await load(op==='expense'?'Submitted for approval in Expenses & Ledgers.':'Saved.');}
      catch{throw Error('Saved. Refresh to see updated records.');}
    };
    dialog.showModal();
  }
  form.onsubmit=e=>{e.preventDefault();run(()=>submit(Object.fromEntries(new FormData(form))));};
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  $('books').onclick=e=>{
    if(busy||!e.target.dataset.act)return;
    const [op,i]=e.target.dataset.act.split(':');
    if(op==='cancel')return dialog.close();
    run(async()=>{
      if(Object.hasOwn(titles,op))reset(op);
      else if(op==='prev')page--;
      else if(op==='next')page++;
      else if(op==='load'){q=query.value;page=0;}
      else return open(op,data.rows[i]);
      await load();
    });
  };
  school.onchange=()=>run(change);
  campus.onchange=()=>{reset();run(()=>load());};
  state.onchange=()=>{page=0;run(()=>load());};
  query.onkeydown=e=>{if(e.key==='Enter'){q=query.value;page=0;run(()=>load());}};
  await run(async()=>{
    fill(school,(await api('schools')).schools);
    if([...school.options].some(o=>o.value===shell.getActiveProfile()?.tenantId))school.value=shell.getActiveProfile().tenantId;
    await change();
  });
})();
