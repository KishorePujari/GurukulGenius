(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const options=items=>items.map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
  const button=(op,label,id='')=>`<button type="button" class="pill" data-op="${op}" data-id="${esc(id)}">${esc(label)}</button>`;
  shell.mountPage({activeNav:'accreditation',title:'Accreditation',contentHtml:`
    <section class="schedule" id="quality">
      <article class="dash-card">
        <div class="line"><h2>Accreditation &amp; Quality</h2><button class="pill" id="qaNew" hidden>New cycle</button></div>
        <div class="qa-controls">
          <label hidden>Institution<select id="qaSchool"></select></label>
          <label hidden>Scope<select id="qaScope"></select></label>
          <label hidden>Review cycle<select id="qaCycle"></select></label>
          <button class="pill" id="qaReload">Refresh</button>
        </div><p id="qaContext"></p><div role="status" id="qaStatus"></div>
      </article>
      <div id="qaReport"></div>
      <dialog id="qaDialog" aria-labelledby="qaHeading"><form id="qaForm"></form></dialog>
    </section>`});
  const input=(name,label,attrs='minlength="2" maxlength="140"')=>`<label>${label}<input required name="${name}" ${attrs}></label>`;
  const notes=label=>`<label>${label}<textarea name="notes" required minlength="2" maxlength="2000"></textarea></label>`;
  const cycleFields=()=>input('framework','Framework or accrediting body')+input('name','Cycle name')+input('deadline','Review deadline','type="date"');
  const indicatorFields=owners=>input('domain','Quality area')+input('name','Indicator and scoring definition')+
        input('target','Minimum score (%)','type="number" min="1" max="100"')+input('weight','Weight','type="number" min="1" max="100" value="1"')+
        `<label>Responsible profile<select required name="owner"><option value="">Select owner</option>${options(owners)}</select></label>
          ${owners.length?'':'<small>Assign an active leadership profile to this scope first.</small>'}`;
  const assessmentFields=indicator=>input('score','Score (%) / target '+esc(indicator.target)+'%','type="number" min="0" max="100"')+
        notes('Self-assessment rationale and progress')+`
        <fieldset hidden disabled id="qaGap"><legend>Improvement plan</legend>
          <label>Corrective action<textarea name="improvement" required minlength="2" maxlength="2000"></textarea></label>
          ${input('due','Action due','type="date"')}</fieldset>
`;
  if(window.GGFlows)window.GGFlows.editQuality=(form,r)=>{
    if(r.op==='cycle'){
      form.innerHTML=cycleFields();
      return ()=>({op:r.op,...Object.fromEntries(new FormData(form))});
    }
    const select=document.createElement('select'),fields=document.createElement('div');
    select.setAttribute('aria-label','Action');
    r.indicators.forEach((i,index)=>select.add(new Option('Assess: '+i.name,index)));
    if(r.owners.length)select.add(new Option('Add indicator','add'));
    form.append(select,fields);
    select.onchange=()=>{
      const item=r.indicators[Number(select.value)];
      fields.innerHTML=item?assessmentFields(item):indicatorFields(r.owners);
      if(!item)return;
      const gap=fields.querySelector('fieldset');
      gap.removeAttribute('id');
      form.elements.score.oninput=()=>{gap.disabled=gap.hidden=!(form.elements.score.valueAsNumber<item.target);};
    };
    select.onchange();
    return ()=>{
      const v={...Object.fromEntries(new FormData(form)),id:r.id,revision:r.revision};
      return select.value==='add'?{...v,op:'indicator',target:Number(v.target),weight:Number(v.weight)}:
        {...v,op:'assessment',indicator:r.indicators[Number(select.value)].id,score:Number(v.score)};
    };
  };
  await shell.boot();
  const school=$('qaSchool'),scope=$('qaScope'),cycle=$('qaCycle'),out=$('qaReport'),status=$('qaStatus');
  const dialog=$('qaDialog'),form=$('qaForm'),field=k=>form.elements.namedItem(k);
  let busy=false,data,op,indicator,decision;
  async function api(action,extra={}){
    const response=await fetch(shell.api('/accreditation/'+action),{method:'POST',cache:'no-store',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:school.value||undefined,campusId:scope.value||null,...extra})});
    const result=await response.json();
    if(!response.ok||!result.ok)throw Error(result.error||'Quality review unavailable.');
    return result;
  }
  function choose(el,rows,preferred){
    el.innerHTML=options(rows);
    el.parentElement.hidden=rows.length<2;
    if(rows.some(r=>r.id===preferred))el.value=preferred??'';
  }
  async function load(reset=false,id=cycle.value){
    if(busy)return;
    busy=true;
    const controls=[school,scope,cycle,$('qaReload')];
    controls.forEach(el=>el.disabled=true);
    $('qaNew').hidden=true;
    $('qaContext').textContent='';
    status.textContent='Loading reviews...';
    out.replaceChildren();
    data=null;
    try{
      if(!school.value)choose(school,(await api('schools')).schools,shell.getActiveProfile()?.tenantId);
      if(!school.value)throw Error('No institution available.');
      if(reset||!scope.options.length){
        scope.replaceChildren();
        choose(scope,(await api('options')).scopes,shell.getActiveProfile()?.campusId);
      }
      if(!scope.options.length)throw Error('No accessible scope.');
      $('qaContext').textContent=school.selectedOptions[0].text+' / '+scope.selectedOptions[0].text;
      const list=await api('list');
      choose(cycle,list.cycles.map(r=>({...r,name:r.framework+' / '+r.name})),id);
      $('qaNew').hidden=!list.manage;
      if(!cycle.value){prepare(list.manage);status.textContent='No review cycles in this scope.';return;}
      data=await api('detail',{id:cycle.value});
      prepare(data.manage,data);
      status.textContent='';
      render();
    }catch(e){status.textContent=e.message;}
    finally{busy=false;controls.forEach(el=>el.disabled=false);}
  }
  function prepare(manage,detail){
    if(!scope.value||!window.GGSync?.nativeRecords)return;
    const rows=manage?[{op:'cycle',label:'New review cycle'}]:[];
    const current=detail?.cycle;
    if(manage&&current?.stage==='Draft'){
      const indicators=detail.indicators.map(({id,name,target})=>({id,name,target}));
      if(indicators.length||detail.owners.length)rows.push({op:'quality',id:current.id,revision:current.revision,
        label:current.name,indicators,owners:detail.owners.map(({id,name})=>({id,name}))});
    }
    window.GGFlows?.capture('accreditation',school.value,scope.value,scope.selectedOptions[0].text,rows);
  }
  function render(){
    const {cycle:c,stats:s,indicators,manage}=data;
    const draft=manage&&c.stage==='Draft',review=manage&&c.stage==='Review';
    const cards=[['Weighted score',s.score==null?'Not scored':s.score+'%'],['Assessed',s.assessed+' / '+s.total],
      ['With evidence',s.attached+' / '+s.total],['At target',s.met+' / '+s.total],['Open actions',s.open],['Overdue',s.overdue]];
    const record=r=>`<p>${esc(r.notes)}</p>
      ${r.improvement?`<p><b>Action by ${esc(r.due)}:</b> ${esc(r.improvement)}</p>`:''}
      ${r.attached?(manage&&(!r.linked||data.link)?button('file','Download evidence',r.id):'<small>Evidence attached</small>'):'<small>Missing evidence</small>'}`;
    out.innerHTML=`<article class="dash-card">
      <div class="line"><h3>${esc(c.framework)} / ${esc(c.name)}</h3><b>${esc(c.stage)} · Review by ${esc(c.deadline)}</b></div>
      <div class="qa-grid">${cards.map(([k,v])=>`<div>${k}<strong>${v}</strong></div>`).join('')}</div>
      <p>Internal readiness only. The weighted score excludes unassessed indicators.</p>
      ${!s.ready?'<p>Assess every indicator and attach evidence to the latest assessment before submitting.</p>':
        s.open?'<p>Return the review to draft if needed. Reassess open actions before finalizing.</p>':'<p>All indicators meet their targets with evidence.</p>'}
      <div class="line">${button('print','Print full report')}${draft?button('indicator','Add indicator'):''}
        ${draft&&s.ready?button('decide','Submit for review','Submit'):''}
        ${review?button('decide','Return for improvement','Return'):''}
        ${review&&s.ready&&!s.open?button('decide','Finalize review','Finalize'):''}</div>
      ${data.decisions.length?'<h3>Review decisions</h3>'+data.decisions.map(d=>`<p>${esc(new Date(d.created_at).toLocaleDateString())} / <b>${esc(d.stage)}</b> · ${esc(d.notes)}</p>`).join(''):''}
    </article><article class="dash-card"><h3>Quality indicators</h3>
      <div class="qa-controls"><label>Show<select id="qaFilter"><option value="all">All indicators</option>
        <option value="gap">Open actions</option><option value="late">Overdue actions</option>
        <option value="missing">Missing assessment or evidence</option></select></label></div>
      ${indicators.map(i=>{
        const [r,...older]=i.history;
        const state=!r?'pending':r.score<i.target?'gap':'met';
        return `<section class="qa-item" data-state="${state}" data-late="${!!r?.overdue}" data-missing="${!r?.attached}">
          <div class="line"><h3>${esc(i.name)}</h3><b>${r?r.score+'%':'Unassessed'} / target ${i.target}%</b></div>
          <p>${esc(i.domain)} · Weight ${i.weight} · ${esc(i.responsible||'Owner unavailable')}</p>
          ${r?`<p>${esc(new Date(r.created_at).toLocaleDateString())} · ${state==='met'?'Target met':r.overdue?'Action overdue':'Improvement in progress'}
          ${older.length?' · Previous score '+older[0].score+'%':''}</p>${record(r)}`:''}
          ${draft?button('assess',r?'Reassess':'Assess',i.id):''}
          ${older.length?`<details><summary>Previous assessments (${older.length})</summary>${older.map(h=>`<div class="entry"><b>${h.score}% / ${esc(new Date(h.created_at).toLocaleDateString())}</b>${record(h)}</div>`).join('')}</details>`:''}
        </section>`;
      }).join('')}
      <p id="qaNone" ${indicators.length?'hidden':''}>No matching indicators.</p></article>`;
    $('qaFilter').onchange=e=>{
      const value=e.target.value;
      const items=[...out.querySelectorAll('.qa-item')];
      items.forEach(el=>el.hidden=value!=='all'&&el.dataset.state!==value&&el.dataset[value]!=='true');
      $('qaNone').hidden=items.some(el=>!el.hidden);
    };
  }
  function open(action,id){
    op=action;
    let heading,fields;
    if(op==='create'){
      heading='New review cycle';
      fields=cycleFields();
    }else if(op==='indicator'){
      heading='Add indicator';
      fields=indicatorFields(data.owners);
    }else if(op==='decide'){
      decision=id;
      heading=id+' review';
      fields=notes('Decision notes');
    }else{
      indicator=data.indicators.find(i=>i.id===id);
      heading='Assess: '+indicator.name;
      fields=assessmentFields(indicator)+`
        <label>New evidence (PDF, JPEG or PNG up to 3 MiB)<input type="file" name="upload" accept="application/pdf,image/jpeg,image/png"></label>
        ${data.link?`<details><summary>Or link a Governance revision</summary>
          <label>Title contains<input name="query" maxlength="140"></label>${button('search','Search evidence')}
          <label>Matching revisions (up to 50)<select name="evidenceId"><option value="">No link</option></select></label></details>`:''}
        <small>Only evidence on this assessment counts toward readiness. Earlier files remain in history.</small>`;
    }
    form.innerHTML=`<h3 id="qaHeading">${esc(heading)}</h3>${fields}<small>Keep personal identifiers out of notes.</small>
      <div role="alert" id="qaError"></div><div class="line"><button type="submit" class="pill">Save</button>${button('cancel','Cancel')}</div>`;
    if(op==='assess')field('score').oninput=()=>{
      const gap=$('qaGap');
      gap.hidden=gap.disabled=!(field('score').valueAsNumber<indicator.target);
    };
    dialog.showModal();
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    if(busy)return;
    busy=true;
    const v=Object.fromEntries(new FormData(form));
    const upload=v.upload;
    delete v.upload;
    delete v.query;
    if(!v.evidenceId)delete v.evidenceId;
    if(op!=='create')Object.assign(v,{id:data.cycle.id,revision:data.cycle.revision});
    if(op==='decide')v.decision=decision;
    if(op==='indicator'){v.target=Number(v.target);v.weight=Number(v.weight);}
    if(op==='assess'){v.indicator=indicator.id;v.score=Number(v.score);}
    let saved;
    try{
      if(upload?.size){
        if(v.evidenceId)throw Error('Choose a file or a Governance revision, not both.');
        if(upload.size>3145728)throw Error('Choose a file up to 3 MiB.');
        const content=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result.split(',')[1]);
          reader.onerror=()=>reject(Error('File unreadable.'));
          reader.readAsDataURL(upload);
        });
        v.file={mime:upload.type,content};
      }
      saved=await api(op,v);
      dialog.close();
    }catch(err){$('qaError').textContent=err.message;return;}
    finally{busy=false;}
    await load(false,saved.id);
  };
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  $('quality').onclick=async e=>{
    const {op:action,id}=e.target.dataset;
    if(!action||busy)return;
    try{
      if(action==='print')return window.print();
      if(action==='cancel')return dialog.close();
      if(action==='search'){
        const select=field('evidenceId');
        const {files}=await api('evidence',{query:field('query').value});
        select.innerHTML='<option value="">No link</option>'+options(files);
        $('qaError').textContent=files.length?'':'No matching documents.';
      }else if(action==='file'){
        const file=await api('file',{id});
        const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(file.content),c=>c.charCodeAt(0))],{type:file.mime}));
        const link=document.createElement('a');
        link.href=url;
        link.download='assessment.'+file.mime.split('/')[1];
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
      }else open(action,id);
    }catch(err){(dialog.open?$('qaError'):status).textContent=err.message;}
  };
  school.onchange=()=>load(true,'');
  scope.onchange=()=>load(false,'');
  cycle.onchange=$('qaReload').onclick=()=>load();
  $('qaNew').onclick=()=>open('create');
  await load(true);
})();
