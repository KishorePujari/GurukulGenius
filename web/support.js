(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const button=(key,label,primary=false)=>'<button type="button" class="pill'+(primary?' primary':'')+'" data-op="'+key+'">'+esc(label)+'</button>';
  const options=values=>values.map(v=>'<option>'+esc(v)+'</option>').join('');
  const when=date=>new Date(date).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
  const labels={create:'New ticket',claim:'Take ownership',reply:'Reply',route:'Transfer',resolve:'Resolve',
    escalate:'Escalate',reopen:'Reopen',rate:'Rate and close'};
  const events={create:'Submitted',claim:'Assigned',reply:'Replied',route:'Transferred',resolve:'Resolved',
    escalate:'Escalated',reopen:'Reopened',rate:'Rated and closed'};
  shell.mountPage({activeNav:'support',title:'Support Tickets',contentHtml:`
    <section class="schedule registry" id="support">
      <article class="dash-card">
        <div class="tools"><h2>Support Tickets</h2>${button('refresh','Refresh')}<span id="addTicket"></span></div>
        <div class="tools">
          <label hidden>Institution<select id="school"></select></label>
          <label hidden>Campus<select id="campus"></select></label>
          <label hidden>View<select id="view"><option value="Mine">My tickets</option><option value="Queue">Department queue</option><option>Escalated</option></select></label>
          <label>Status<select id="status">${options(['All','Open','In progress','Resolved','Closed'])}</select></label>
        </div>
        <p id="supportError" role="alert"></p><div id="metrics" class="metrics"></div>
        <div class="tools"><small id="count" role="status"></small>${button('prev','Previous')}${button('next','Next')}</div>
      </article>
      <div id="tickets" class="tickets"></div>
      <dialog id="enrollDialog" aria-labelledby="heading"><form id="ticketForm">
        <h3 id="heading"></h3><div id="bodyFields"></div><p role="alert" id="issue"></p>
        <div class="tools">${button('dismiss','Back')}<button class="pill primary" id="save">Save</button></div>
      </form></dialog>
    </section>`});
  const select=(key,label,values)=>'<label>'+label+'<select name="'+key+'" required><option value="">Choose</option>'+options(values)+'</select></label>';
  function ticketFields(op,t,departments){
    const messageLabel={create:'Describe the issue',resolve:'Resolution shared with requester',rate:'Comments (optional)',reply:'Message'}[op]||'Reason';
    let html=t?'<p>#'+esc(t.number)+' / '+esc(t.title)+'</p>':'<label>Subject<input name="title" required maxlength="140"></label>';
    if(op==='create'||op==='route')html+=select('department','Department',departments.filter(d=>d!==t?.department));
    if(op==='create')html+='<label>Priority<select name="priority">'+options(['Normal','Urgent'])+'</select></label><small>Normal: 72 hours. Urgent: 24 hours. Do not use for emergencies.</small>';
    if(op==='rate')html+=select('rating','Satisfaction (1 = very dissatisfied, 5 = very satisfied)',[1,2,3,4,5]);
    if(op!=='claim')html+='<label>'+messageLabel+'<textarea maxlength="2500" name="message" '+(op==='rate'?'':'required')+'></textarea></label>'+
      '<small>Shared with the requester and authorized staff. Do not include passwords or payment details.</small>';
    return html;
  }
  const standardDepartments=['Academics','Finance','Transport','Facilities','General'];
  if(window.GGFlows)window.GGFlows.editTicket=(form,row)=>{
    if(row.op==='respond'){
      const action=document.createElement('select');
      action.setAttribute('aria-label','Action');
      for(const id of row.actions)action.add(new Option(labels[id],id));
      const fields=document.createElement('div');
      form.append(action,fields);
      action.onchange=()=>{
        const message=form.elements.message?.value||'';
        fields.innerHTML=ticketFields(action.value,{number:row.label,title:''},[]);
        form.elements.message.value=message;
      };
      action.onchange();
      return ()=>({op:row.op,studentId:row.studentId,id:row.id,revision:row.revision,action:action.value,message:form.elements.message.value.trim()});
    }
    form.innerHTML=ticketFields('create',null,row.departments||standardDepartments);
    return ()=>{
      const values=Object.fromEntries(new FormData(form));
      if(!values.message.trim()||!values.title.trim())throw Error('Enter a subject and describe the issue.');
      return {...values,op:'ticket',studentId:row.studentId};
    };
  };
  await shell.boot();
  const dialog=$('enrollDialog'),form=$('ticketForm');
  let generation=0,page=0,family=false,studentId,data,submit,busy=false;
  async function api(op,extra={}){
    const current=generation;
    const response=await fetch(shell.api('/support/'+op),{method:'POST',cache:'no-store',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:$('school').value||undefined,campusId:$('campus').value||undefined,studentId,...extra})});
    const result=await response.json();
    if(current!==generation)throw Error('Context changed.');
    if(!result.ok)throw Error(result.error||'Support unavailable.');
    return result;
  }
  async function run(task){
    if(busy)return;
    busy=true;
    const current=generation;
    const fields=[$('school'),$('campus'),$('view'),$('status'),$('save')];
    fields.forEach(f=>f.disabled=true);
    $('issue').textContent=$('supportError').textContent='';
    try{await task();}
    catch(e){if(current===generation)$(dialog.open?'issue':'supportError').textContent=e.message;}
    finally{if(current===generation){busy=false;fields.forEach(f=>f.disabled=false);}}
  }
  function fill(id,rows,chosen){
    $(id).replaceChildren(...rows.map(r=>new Option(r.name,r.id,false,r.id===chosen)));
    $(id).parentElement.hidden=rows.length<2;
    if(!rows.length)throw Error('No accessible '+(id==='school'?'institution':'campus')+'.');
  }
  function reset(){
    dialog.close();submit=null;data=null;
    for(const key of ['bodyFields','tickets','metrics','count','addTicket'])$(key).replaceChildren();
  }
  async function load(scope=false){
    reset();
    if(scope){
      page=0;$('campus').replaceChildren();
      studentId=family?shell.getActiveWard()?.studentId:undefined;
      if(family&&!studentId)throw Error('Select a linked student first.');
      fill('campus',(await api('options')).campuses,shell.getActiveProfile()?.campusId);
    }
    data=await api('list',{page,view:$('view').value,status:$('status').value});
    const {tickets,stats,access,demo}=data;
    prepare();
    if(!tickets.length&&page){page=0;return load();}
    $('view').parentElement.hidden=!access.queues.length;
    $('addTicket').innerHTML=access.create&&!demo?button('create','New ticket',true):'';
    $('metrics').innerHTML=[['Active',stats.active],['Escalated',stats.escalations],['Resolved incl. closed',stats.resolved],
      ['Satisfaction',stats.satisfaction?stats.satisfaction+' / 5':'Not rated']].map(([name,value])=>'<div>'+name+'<strong>'+esc(value)+'</strong></div>').join('');
    $('count').textContent=(demo?'Read-only demo. ':'')+stats.total+' tickets / Page '+(page+1)+' of '+Math.max(1,Math.ceil(stats.total/20));
    $('support').querySelector('[data-op=prev]').disabled=!page;
    $('support').querySelector('[data-op=next]').disabled=(page+1)*20>=stats.total;
    $('tickets').innerHTML=tickets.map(t=>'<article class="dash-card'+(t.elevated?' flag':'')+'"><small>#'+esc(t.number)+' / '+
      esc(t.department)+' / '+esc(t.priority)+'</small><h3>'+esc(t.title)+'</h3><p>'+esc(t.state)+(t.elevated?' / Escalated':'')+
      (t.claimed?' / Assigned to you':'')+'<br>'+(t.resolved_at?'Resolved '+when(t.resolved_at):'Due '+when(t.due))+'</p>'+
      button('detail:'+t.id,'View ticket')+'</article>').join('')||'<article class="dash-card">No tickets in this view.</article>';
  }
  function modal(title,html,caption,fn){
    $('heading').textContent=title;$('bodyFields').innerHTML=html;
    $('save').hidden=!fn;$('save').textContent=caption||'';submit=fn;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  function editor(op,t){
    const html=ticketFields(op,t,data.departments);
    modal(labels[op],html,op==='create'?'Submit ticket':labels[op],async v=>{
      if(shell.savedScreen()?.transport){
        if(op!=='create')throw Error('Connect to update a ticket.');
        $('count').textContent=await shell.savedScreen().transport.queue('ticket',v);
        dialog.close();
        return;
      }
      await api(op,{...v,id:t?.id,revision:t?.revision,rating:v.rating?Number(v.rating):undefined});
      page=0;$('status').value='All';
      if(op==='create')$('view').value='Mine';
      await load();
    });
  }
  function prepare(ticket,controls=[]){
    if(!window.GGSync?.nativeRecords||!data)return;
    const rows=[];
    if(!data.demo&&data.access.create)rows.push({op:'ticket',studentId,departments:data.departments,label:'New support ticket'});
    const actions=controls.filter(x=>['reply','escalate','reopen'].includes(x));
    if(!data.demo&&actions.length)rows.push({op:'respond',studentId,id:ticket.id,revision:ticket.revision,
      actions,label:'#'+ticket.number+' / '+ticket.department});
    window.GGFlows?.capture('support',$('school').value,$('campus').value,$('campus').selectedOptions[0].text,rows);
  }
  async function detail(id){
    const {ticket:t,history,controls}=await api('detail',{id});
    prepare(t,controls);
    modal('#'+t.number+' / '+t.title,'<p>'+esc(t.department)+' / '+esc(t.state)+(t.elevated?' / Escalated':'')+
      '</p>'+(t.learner?'<p>Student: '+esc(t.learner)+'</p>':'')+'<section class="timeline">'+history.map(h=>'<strong>'+esc(events[h.action])+'</strong> / '+(h.requester?'Requester':'Support')+
      '<br><small>'+when(h.created_at)+'</small><p>'+esc(h.message)+'</p>').join('')+'</section><div class="tools">'+
      controls.map(op=>button('action:'+op,labels[op],op==='reply')).join('')+'</div>');
    for(const b of $('bodyFields').querySelectorAll('[data-op]'))b.onclick=e=>{
      e.stopPropagation();editor(b.dataset.op.split(':')[1],t);
    };
  }
  $('support').onclick=e=>{
    const key=e.target.closest('[data-op]')?.dataset.op;
    if(!key)return;
    const [op,id]=key.split(':');
    run(()=>{
      if(op==='dismiss')return dialog.close();
      if(op==='detail')return detail(id);
      if(op==='create')return editor(op);
      if(op==='next')page++;
      if(op==='prev')page--;
      return load();
    });
  };
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{if(!dialog.open){submit=null;$('bodyFields').replaceChildren();}};
  form.onsubmit=e=>{e.preventDefault();if(submit)run(()=>submit(Object.fromEntries(new FormData(form))));};
  for(const key of ['school','campus','status','view'])$(key).onchange=()=>run(()=>{page=0;return load(key==='school');});
  window.addEventListener('gg:ward-changed',()=>{
    if(!family||studentId===shell.getActiveWard()?.studentId)return;
    generation++;busy=false;run(()=>load(true));
  });
  if(shell.savedScreen()?.transport){
    data={departments:standardDepartments};
    $('addTicket').innerHTML=button('create','New ticket',true);
    $('status').closest('.tools').hidden=true;
    for(const el of document.querySelectorAll('#support [data-op]'))if(['prev','next','refresh'].includes(el.dataset.op))el.remove();
    return;
  }
  await run(async()=>{
    const out=await api('schools');family=out.family;
    fill('school',out.schools,shell.getActiveProfile()?.tenantId);
    await load(true);
  });
})();
