(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const options=items=>items.map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
  const date=v=>new Date(v+'T00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  shell.mountPage({activeNav:'governance',title:'Governance',contentHtml:`
    <section class="schedule" id="gov">
      <article class="dash-card">
        <div class="line"><h2>Governance &amp; Compliance</h2>
          <button class="pill" id="govAdd" hidden>Add record</button></div>
        <div class="gov-controls">
          <label hidden>Institution<select id="govSchool"></select></label>
          <label hidden>Scope<select id="govScope"></select></label>
          <label>View<select id="govView"><option value="all">Deadline register</option><option value="month">Calendar by month</option></select></label>
          <label hidden>Month<input type="month" id="govMonth"></label>
          <button class="pill" id="govRefresh">Refresh</button>
        </div>
        <p id="govContext"></p><div id="govStats"></div>
      </article>
      <article class="dash-card">
        <div class="line"><span role="status" id="govStatus"></span>
          <button class="pill" id="govPrev" disabled>Prev</button><button class="pill" id="govNext" disabled>Next</button></div>
        <div id="govRows"></div>
      </article>
      <dialog id="govDialog" aria-labelledby="govHeading"><form id="govForm"></form></dialog>
    </section>`});
  const select=(label,name,items)=>`<label>${label}<select required name="${name}">${items.map(v=>'<option>'+esc(v)+'</option>').join('')}</select></label>`;
  const recordFields=(r,actions,owners)=>`${r?select('Action','action',actions):`${select('Record type','kind',['Requirement','Affiliation','Statutory document','Inspection'])}
        <label>Title<input name="title" required minlength="2" maxlength="140"></label>
        <label>Issuing authority<input name="authority" required minlength="2" maxlength="140"></label>`}
        <label>Responsible profile<select name="owner" required><option value="">Choose a profile</option>${options(owners)}</select></label>
        ${owners.length?'':'<small>No active leadership profile available. Assign one in this scope first.</small>'}
        <label><span id="govDueLabel">Deadline or expiry date</span><input name="due" type="date" required min="1900-01-01" value="${esc(r?.due)}"></label>
        <label>Notes or inspection findings<textarea name="notes" maxlength="2000" placeholder="Do not enter personal identifiers."></textarea></label>
`;
  if(window.GGFlows)window.GGFlows.editCompliance=(form,r)=>{
    const existing=r.op==='amend';
    form.innerHTML=recordFields(existing?r:null,r.kind==='Inspection'?['Update','Findings']:['Update'],r.technicians);
    form.elements.owner.value=r.owner||'';
    form.elements.notes.required=true;
    return ()=>({op:r.op,...Object.fromEntries(new FormData(form)),...(existing?{id:r.id,revision:r.revision}:{})});
  };
  await shell.boot();
  const school=$('govSchool'),scope=$('govScope'),month=$('govMonth'),view=$('govView'),status=$('govStatus');
  const dialog=$('govDialog'),form=$('govForm'),add=$('govAdd');
  month.value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date()).slice(0,7);
  let data,page=1,busy=false,active;
  async function api(op,extra={}){
    const response=await fetch(shell.api('/governance/'+op),{method:'POST',cache:'no-store',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:school.value||undefined,campusId:scope.value||null,...extra})});
    const result=await response.json();
    if(!response.ok||!result.ok)throw Error(result.error||'Governance unavailable.');
    return result;
  }
  function choose(el,items,preferred){
    el.innerHTML=options(items);
    el.parentElement.hidden=items.length<2;
    if(items.some(r=>r.id===preferred))el.value=preferred??'';
    if(!items.length)throw Error('No accessible scope for this institution.');
  }
  function render(){
    const {stats,rows,manage}=data;
    add.hidden=!manage;
    $('govContext').textContent=school.selectedOptions[0].text+' / '+scope.selectedOptions[0].text;
    $('govStats').innerHTML=[['Open',stats.open],['Due in 30 days',stats.soon],['Overdue',stats.overdue]]
      .map(([name,count])=>`<div>${name}<strong>${count}</strong></div>`).join('');
    status.textContent='Page '+page+' of '+Math.max(1,Math.ceil(stats.total/25))+' / '+stats.total+' records';
    $('govPrev').disabled=page<=1;
    $('govNext').disabled=page*25>=stats.total;
    $('govRows').innerHTML=rows.map((r,i)=>{
      const header=view.value==='month'&&r.due!==rows[i-1]?.due?`<h3 class="gov-date">${date(r.due)}</h3>`:'';
      const timing=r.state==='Closed'?'Closed':r.days<0?'Overdue':r.days===0?'Due today':'In '+r.days+' days';
      return header+`<section class="gov-row">
        <time datetime="${esc(r.due)}">${date(r.due)}<small>${esc(timing)}</small></time>
        <div><b>${esc(r.title)}</b><small>${esc(r.kind)} / ${esc(r.authority)}</small></div>
        <span>${esc(r.state)}<small>${esc(r.responsible||'Reassign owner')}</small></span>
        <button class="pill" data-id="${esc(r.id)}">Details</button></section>`;
    }).join('')||'<p>No records for this selection.</p>';
  }
  async function load(reset=false,next=1){
    if(busy)return;
    busy=true;
    const controls=[school,scope,month,view,$('govRefresh')];
    controls.forEach(el=>el.disabled=true);
    $('govPrev').disabled=$('govNext').disabled=add.hidden=true;
    $('govRows').replaceChildren();
    $('govStats').replaceChildren();
    $('govContext').textContent='';
    status.textContent='Loading deadlines...';
    try{
      if(!school.value)choose(school,(await api('schools')).schools,shell.getActiveProfile()?.tenantId);
      if(reset||!scope.options.length){
        scope.replaceChildren();
        choose(scope,(await api('options')).scopes,shell.getActiveProfile()?.campusId);
      }
      month.parentElement.hidden=view.value!=='month';
      if(view.value==='month'&&!month.value)throw Error('Choose a month.');
      page=next;
      data=await api('list',{page,month:view.value==='month'?month.value:undefined});
      if(window.GGSync?.nativeRecords&&scope.value){
        const work=data.manage&&data.owners.length?[{op:'compliance',label:'New requirement or inspection'},
          ...data.rows.filter(r=>r.state!=='Closed').map(({id,revision,title,owner,due,kind})=>
            ({op:'amend',id,revision,owner,due,kind,label:title}))]:[];
        window.GGFlows?.capture('governance',school.value,scope.value,scope.selectedOptions[0].text,work,
          work.length?data.owners.map(({id,name})=>({id,name})):[]);
      }
      render();
    }catch(e){status.textContent=e.message;}
    finally{busy=false;controls.forEach(el=>el.disabled=false);}
  }
  function open(detail){
    const r=detail?.item,editable=data.manage&&r?.state!=='Closed';
    active=r;
    const actions=['Update',...(r?.kind==='Inspection'?['Findings']:[...(r?.state==='Submitted'?[]:['Submit']),'Renew']),'Close'];
    form.innerHTML=`<div class="line"><h3 id="govHeading">${esc(r?.title||'Add compliance record')}</h3>
      <button type="button" class="pill" id="govDismiss">Cancel</button></div>
      <small>${esc($('govContext').textContent)}</small>
      ${r?`<p>${esc(r.kind)} / ${esc(r.authority)} / ${esc(r.state)}<br>Reminder: ${esc(r.delivery||'Not checked')}</p>`:''}
      ${editable?`${recordFields(r,actions,data.owners)}
        <label>Evidence (PDF, PNG or JPEG up to 3 MiB)<input type="file" name="evidence" accept="application/pdf,image/png,image/jpeg"></label>
        <button class="pill" type="submit" ${data.owners.length?'':'disabled'}>Save record</button>`:''}
      <div role="alert" id="govError"></div>
      ${r?'<h3>Revision history</h3>'+detail.history.map(h=>`<div class="entry"><b>${esc(h.action)} / ${date(h.due)}</b>
        <small>Recorded ${esc(new Date(h.created_at).toLocaleString())}</small>
        ${esc(h.notes)} ${h.mime&&data.manage?`<button type="button" class="pill" data-file="${esc(h.id)}">Download evidence</button>`:''}</div>`).join(''):''}`;
    $('govDismiss').onclick=()=>dialog.close();
    if(editable&&r){
      const field=k=>form.elements.namedItem(k);
      field('owner').value=r.owner||'';
      field('action').onchange=()=>{
        const a=field('action').value;
        field('notes').required=a!=='Update';
        field('due').readOnly=!['Findings','Renew'].includes(a);
        field('due').value=field('due').readOnly?r.due:'';
        $('govDueLabel').textContent=a==='Findings'?'Corrective action deadline':a==='Renew'?'New expiry date':'Current deadline';
      };
      field('action').onchange();
    }
    dialog.showModal();
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    if(busy)return;
    const v=Object.fromEntries(new FormData(form));
    const file=v.evidence;
    delete v.evidence;
    busy=true;
    e.submitter?.setAttribute('disabled','');
    $('govDismiss').disabled=true;
    try{
      if(file?.size){
        if(file.size>3145728)throw Error('Choose a file up to 3 MiB.');
        const content=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result.split(',')[1]);
          reader.onerror=()=>reject(Error('Could not read file.'));
          reader.readAsDataURL(file);
        });
        v.file={mime:file.type,content};
      }
      if(active)Object.assign(v,{id:active.id,revision:active.revision});
      await api(active?'update':'create',v);
      dialog.close();
    }catch(err){$('govError').textContent=err.message;return;}
    finally{busy=false;e.submitter?.removeAttribute('disabled');$('govDismiss').disabled=false;}
    await load();
  };
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  form.onclick=async e=>{
    const id=e.target.dataset.file;
    if(!id||busy)return;
    try{
      const file=await api('file',{id});
      const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(file.content),c=>c.charCodeAt(0))],{type:file.mime}));
      const link=document.createElement('a');
      link.href=url;
      link.download='evidence.'+file.mime.split('/')[1];
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch(err){$('govError').textContent=err.message;}
  };
  $('govRows').onclick=async e=>{
    const id=e.target.dataset.id;
    if(!id||busy)return;
    const current=data;
    try{
      const detail=await api('detail',{id});
      if(!busy&&current===data&&!dialog.open)open(detail);
    }catch(err){status.textContent=err.message;}
  };
  add.onclick=()=>open();
  school.onchange=()=>load(true);
  scope.onchange=view.onchange=month.onchange=()=>load();
  $('govRefresh').onclick=()=>load(false,page);
  $('govPrev').onclick=()=>load(false,page-1);
  $('govNext').onclick=()=>load(false,page+1);
  await load(true);
})();
