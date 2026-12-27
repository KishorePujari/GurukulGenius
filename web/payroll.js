(async function(){
  'use strict';
  const shell=window.GGShell;
  const {mode,title,nav}=document.body.dataset;
  const daily=mode==='attendance',self=mode==='self';
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(v/100);
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  const labels={basic:'Basic',allowances:'Allowances',pf:'PF',tax:'Tax',other:'Other deductions'};
  const btn=(op,name,primary=false)=>`<button type="button" class="pill${primary?' primary':''}" data-op="${op}">${name}</button>`;
  shell.mountPage({title,activeNav:nav,contentHtml:`
    <section class="schedule registry" id="payRoot">
      <article class="dash-card">
        <h2>${title}</h2>
        <div class="fields">
          <label hidden>Institution<select id="paySchool"></select></label>
          <label hidden>Campus<select id="payCampus"></select></label>
          <label>${daily?'Work date':'Month'}<input id="payDate" type="${daily?'date':'month'}"
            value="${daily?today:today.slice(0,7)}" ${daily?'max="'+today+'"':''}></label>
          ${self?'':'<label>Find employee<input id="paySearch" type="search" placeholder="Name or code"></label>'}
        </div>
        <div class="line">${btn('reload','Reload')}<div class="line" id="payTools"></div></div>
        <div id="payInfo"></div><div role="status" class="status" id="payStatus"></div>
      </article>
      <details class="dash-card" id="payDefaults" hidden>
        <summary>Institution salary defaults</summary>
        <p>Applies across campuses when basic pay changes. Existing salaries stay unchanged. PF uses basic pay plus DA.</p>
        <form id="payRules" class="fields">
          <label>Calculation<select name="mode"><option value="MANUAL_COMPONENTS">Manual</option><option value="AUTO_FROM_BASIC">Calculate from basic pay</option></select></label>
          ${['da','ta','hra','pf'].map(k=>`<label>${k.toUpperCase()} (%)<input required type="number" min="0" max="1000" step="0.01" name="${k}"></label>`).join('')}
          <button class="pill">Save defaults</button>
        </form>
      </details>
      <article class="dash-card records" id="payList"></article>
    </section>`});
  await shell.boot();
  const school=$('paySchool'),campus=$('payCampus'),date=$('payDate'),list=$('payList'),
    status=$('payStatus'),tools=$('payTools'),info=$('payInfo'),root=$('payRoot');
  let data,dirty=false,busy=false,previous=[];
  function fill(el,rows,preferred){
    el.replaceChildren(...rows.map(x=>new Option(x.name,x.id)));
    if(rows.some(x=>x.id===preferred)) el.value=preferred;
    el.parentElement.hidden=rows.length<2;
    if(!rows.length) throw Error('No accessible school or campus.');
  }
  async function api(action,values={}){
    const res=await fetch(shell.api('/payroll/'+action),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'
    },body:JSON.stringify({mode,institutionId:school.value||undefined,campusId:campus.value||undefined,
      date:date.value+(daily?'':'-01'),...values})});
    const out=await res.json();
    if(!out.ok) throw Error(out.error||'Could not complete this action.');
    return out;
  }
  async function perform(fn){
    if(busy) return;
    root.inert=busy=true;
    status.textContent='Loading...';
    try{await fn();}
    catch(e){status.textContent=e.message;}
    finally{root.inert=busy=false;}
  }
  function details(r){
    const fields={...labels,earned:'Earned pay',deductions:'Total deductions',net:'Net pay'};
    return `<div class="fields">${Object.entries(fields).map(([k,label])=>
      `<div>${label}<br><strong>${money(r.terms?.[k]??r[k]??0)}</strong></div>`).join('')}</div>`;
  }
  function render(r,i){
    let body;
    if(daily){
      body=r.status==='Leave'||data.frozen?`<strong>${esc(r.status)}</strong>`:
        `<label>Status<select data-mark="${i}" aria-label="Attendance for ${esc(r.name)}">
        <option value="" disabled ${!r.status?'selected':''}>Unmarked</option>
        ${['Present','Late','Half day','Absent','Off'].map(x=>`<option ${r.status===x?'selected':''}>${x}</option>`).join('')}</select></label>`;
    }else if(mode==='salary'){
      body=`<details><summary>${r.terms?'Review salary from '+esc(r.effective):'Set monthly salary'}</summary>
        <form data-row="${i}" autocomplete="off"><div class="fields">${Object.entries(labels).map(([k,label])=>
        `<label>${label} (INR)<input type="number" required step="0.01" min="${k==='basic'?'0.01':'0'}"
          name="${k}" value="${(r.terms?.[k]||0)/100}" ${data.frozen?'disabled':''}></label>`).join('')}</div>
        ${data.frozen?'':'<button class="pill primary">Save for '+esc(date.value)+' onward</button>'}</form></details>`;
    }else{
      body=`<div class="identity"><span>${r.paidDays} paid days &middot; ${r.leave} leave &middot; ${r.absent} absent &middot; ${r.half} half days</span>
        ${r.issue?`<strong>${esc(r.issue)} (${r.missing} unmarked)</strong>`:self?details(r):'<details><summary>Pay breakdown</summary>'+details(r)+'</details>'}</div>`;
    }
    return `<section class="record"><div class="identity"><strong>${esc(r.name)}</strong><small>${esc(r.code)}</small></div>${body}</section>`;
  }
  function search(){
    const q=$('paySearch')?.value.toLowerCase().trim()||'';
    [...list.children].forEach((node,i)=>{
      const row=data.rows[i];
      node.style.display=(row.name+' '+row.code).toLowerCase().includes(q)?'':'none';
    });
  }
  async function load(message=''){
    $('payDefaults').hidden=true;
    list.replaceChildren();
    tools.replaceChildren();
    info.textContent='';
    if(!date.value) throw Error('Choose a valid date.');
    data=await api('load');
    if(data.canSetDefaults){
      $('payDefaults').hidden=false;
      for(const k of ['mode','da','ta','hra','pf'])$('payRules').elements.namedItem(k).value=data.defaults[k];
    }
    previous=[school.value,campus.value,date.value];
    dirty=false;
    if(!self) $('paySearch').value='';
    list.innerHTML=data.rows.map(render).join('');
    if(!data.rows.length){status.textContent=self?'No published payslip for this account and month.':'No eligible employees.';return;}
    if(daily&&!data.frozen){
      tools.innerHTML=btn('Present','Fill unmarked: Present')+btn('Off','Fill unmarked: Off')+btn('mark','Save changes',true);
      info.textContent='Bulk actions apply to visible employees only. Approved leave is read-only.';
    }
    if(mode==='salary') info.textContent='Amounts are monthly. Revisions apply until the next effective salary.';
    if(mode==='run'){
      const issues=data.rows.filter(x=>x.issue).length;
      info.textContent=data.status+' | '+issues+' blockers. Calendar days: off days, late arrivals and approved leave are paid. Prepare only after month end.';
      if(!issues) info.innerHTML+='<details><summary>Total net pay</summary>'+money(data.rows.reduce((n,r)=>n+r.net,0))+'</details>';
      tools.innerHTML=(data.ready?btn('prepare','Send for review',true):'')+
        (data.cancel?btn('cancel','Cancel run'):'')+(data.publish?btn('publish','Approve and publish',true):'');
    }
    if(self){
      const h=document.createElement('h3');
      h.textContent=[school.selectedOptions[0].text,campus.selectedOptions[0].text,'Payslip',date.value].join(' | ');
      list.prepend(h);
      tools.innerHTML=btn('print','Print payslip');
    }
    status.textContent=message||(data.frozen?'Locked by payroll.':self?'Published':data.rows.length+' employees');
  }
  async function options(){
    tools.replaceChildren();list.replaceChildren();info.textContent='';
    campus.replaceChildren();
    fill(campus,(await api('options')).campuses,shell.getActiveProfile()?.campusId);
    await load();
  }
  function discard(){return !dirty||confirm('Discard unsaved changes?');}
  for(const field of [school,campus,date]) field.onchange=()=>{
    if(!discard()){[school.value,campus.value,date.value]=previous;return;}
    perform(field===school?options:()=>load());
  };
  $('payRules').onsubmit=e=>{
    e.preventDefault();
    const defaults={version:data.defaults.version};
    for(const [k,v] of new FormData(e.target))defaults[k]=k==='mode'?v:Number(v);
    perform(async()=>{
      data.defaults=(await api('defaults',{defaults})).defaults;
      status.textContent='Salary defaults saved. Existing salaries were not changed.';
    });
  };
  list.oninput=e=>{
    dirty=true;
    const d=data.defaults;
    if(e.target.name!=='basic'||d?.mode!=='AUTO_FROM_BASIC')return;
    const fields=e.target.form.elements,basic=Math.round(e.target.value*100);
    const amount=k=>Math.round(basic*d[k]/100);
    fields.allowances.value=((amount('da')+amount('ta')+amount('hra'))/100).toFixed(2);
    fields.pf.value=(Math.round((basic+amount('da'))*d.pf/100)/100).toFixed(2);
  };
  if(!self) $('paySearch').oninput=search;
  list.onsubmit=e=>{
    e.preventDefault();
    const form=e.target,r=data.rows[form.dataset.row];
    if(!form.closest('details').open) return;
    if([...list.querySelectorAll('form')].some(other=>other!==form&&
      [...other.querySelectorAll('input')].some(input=>input.value!==input.defaultValue))){
      status.textContent='Save one employee at a time. Revert the other edits before saving.';
      return;
    }
    perform(async()=>{
      const terms=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,Math.round(Number(v)*100)]));
      await api('save',{id:r.id,revision:r.revision,terms});
      await load('Salary saved for '+r.name+'.');
    });
  };
  tools.parentElement.onclick=e=>{
    const op=e.target.dataset.op;
    if(!op) return;
    if(op==='reload') return discard()&&perform(()=>load());
    if(op==='print') return window.print();
    const marks=[...list.querySelectorAll('[data-mark]')];
    if(['Present','Off'].includes(op)){
      for(const el of marks) if(!el.value&&el.closest('.record').style.display!=='none'){el.value=op;dirty=true;}
      status.textContent='Review and save your changes.';
      return;
    }
    if(op==='mark') return perform(async()=>{
      const changes=marks.flatMap(el=>{
        const r=data.rows[el.dataset.mark];
        return el.value&&el.value!==r.status?[{id:r.id,status:el.value,version:r.version}]:[];
      });
      if(!changes.length) throw Error('No changes to save.');
      await api('mark',{changes});
      await load('Attendance saved.');
    });
    if(confirm(e.target.textContent+' for all '+data.rows.length+' employees in '+date.value+'?'+(op==='publish'?' This cannot be undone.':'')))
      perform(async()=>{await api(op,{version:data.version,id:data.id});await load();});
  };
  await perform(async()=>{
    fill(school,(await api('schools')).schools,shell.getActiveProfile()?.tenantId);
    await options();
  });
})();
