(async function(){
  'use strict';
  const shell=window.GGShell;
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(v)/100);
  const amount=v=>{
    if (!/^\d+(\.\d{1,2})?$/.test(v)) throw new Error('Enter a positive amount with at most two decimal places.');
    const [whole,frac='']=v.split('.');
    return Number(whole)*100+Number(frac.padEnd(2,'0'));
  };
  const button=(op,label,primary=false)=>`<button type="button" class="pill${primary?' primary':''}" data-fee="${op}">${label}</button>`;
  const opts=items=>items.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  const input=(name,label,attrs='maxlength="80"')=>`<label>${label}<input name="${name}" required ${attrs}></label>`;
  const value=input('amount','Amount (INR)','type="number" min="0.01" step="0.01"');
  shell.mountPage({title:'Fees',activeNav:'fees_collections',contentHtml:`
    <section class="schedule registry" id="feeRoot">
      <article class="dash-card">
        <div class="line"><h2>Fees</h2><div class="line" id="feeTools"></div></div>
        <form id="feeFilters">
          <div class="fields">
            <label hidden>Institution<select id="feeSchool"></select></label>
            <label hidden>Campus<select id="feeCampus"></select></label>
            <label hidden>Year<select id="feeYear"></select></label>
            <label>Search<input id="feeSearch" type="search" maxlength="80" placeholder="Student, admission or plan"></label>
          </div>
          <div class="line"><button class="pill">Load</button><span id="feePage"></span>
            ${button('prev','Prev')}${button('next','Next')}</div>
        </form>
        <div role="status" id="feeStatus" class="status"></div>
      </article>
      <article class="dash-card fields" id="feeSummary" hidden></article>
      <article class="dash-card records" id="feeList"></article>
      <dialog id="enrollDialog" aria-labelledby="feeTitle"><form id="feeForm">
        <h3 id="feeTitle"></h3><div id="feeFields"></div>
        <div role="alert" class="status error" id="feeError"></div>
        <div class="line">${button('close','Close')}<button class="pill primary" id="feeSave"></button></div>
      </form></dialog>
    </section>`});
  const school=$('feeSchool'),campus=$('feeCampus'),year=$('feeYear'),dialog=$('enrollDialog'),form=$('feeForm');
  const list=$('feeList'),tools=$('feeTools'),status=$('feeStatus'),fields=$('feeFields');
  let page=1,q='',data,submit,busy=false,pending=false,students=[];
  const text=field=>field.selectedOptions[0]?.text||'';
  function fill(field,items,preferred) {
    field.innerHTML=opts(items);
    if (items.some(x=>x.id===preferred)) field.value=preferred;
    field.parentElement.hidden=items.length<2;
  }
  async function api(action,extra={}) {
    const res=await fetch(shell.api('/fees/'+action),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'
    },body:JSON.stringify({institutionId:school.value||undefined,campusId:campus.value||undefined,
      yearId:year.value||undefined,studentId:shell.getActiveWard()?.studentId||undefined,...extra})});
    const out=await res.json();
    if (!out.ok) throw new Error(out.error||'Could not complete the request.');
    return out;
  }
  async function run(fn) {
    if (busy) return;
    busy=true;
    $('feeError').textContent=status.textContent='';
    const controls=[form,list,tools,$('feeFilters')];
    controls.forEach(el=>el.inert=true);
    try {await fn();}
    catch(e){(dialog.open?$('feeError'):status).textContent=e.message;}
    finally {
      busy=false;
      controls.forEach(el=>el.inert=false);
      if (pending) {pending=false;await run(options);}
    }
  }
  function modal(title,html,label,fn) {
    $('feeTitle').textContent=title;fields.innerHTML=html;
    $('feeSave').hidden=!label;$('feeSave').textContent=label||'';
    submit=fn;
    if (!dialog.open) dialog.showModal();
  }
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{fields.replaceChildren();submit=null;};
  form.onsubmit=e=>{
    e.preventDefault();
    if (submit) run(()=>submit(Object.fromEntries(new FormData(form))));
  };
  async function save(action,values) {
    const result=await api(action,values);
    dialog.close();page=1;
    await load();
    status.textContent=(result.outcome||{plan:'Plan saved',issue:'Invoice issued',collect:'Payment recorded. Receipt',
      request:'Concession requested',review:'Decision saved'}[action])+': '+result.id;
  }
  const component=()=>'<div class="fields">'+input('component','Component')+value+button('remove','Remove')+'</div>';
  function planEditor() {
    const schedule=`<div class="fields">
      <label>Schedule<select name="cycle"><option>Once</option><option>Monthly</option><option>Quarterly</option><option>Term</option><option>Custom</option></select></label>
      <label hidden>Instalments<input name="count" type="number" min="2" max="12" value="3"></label>
      <label>Late charge<select name="penalty"><option>None</option><option>Fixed</option><option>Daily</option></select></label>
      ${data.access.remind?'<label>Reminder days before and after<input name="remind" type="number" min="1" max="30" placeholder="Blank for none"></label>':''}
      </div>
      <section id="feeDates" hidden><p>Enter remaining dates in order. To split unevenly, enter amounts for every date including the first.</p>
      <label>First instalment (INR)<input name="split" type="number" min="0.01" step="0.01"></label>
      <div id="feeLater"></div>${button('date','Add date')}</section>
      <section id="feeLate" hidden><p>Per instalment, after the grace period. The cap includes all late charges.</p>
      <div class="fields"><label>Rate (INR)<input type="number" name="rate" min="0.01" step="0.01"></label>
      <label>Grace days<input type="number" name="grace" min="0" max="365" value="0"></label>
      <label>Cap (INR)<input type="number" name="cap" min="0.01" step="0.01"></label></div></section>
      ${data.access.remind?'<p>Setting reminder days also enables a reminder on the due date.</p>':''}`;
    modal('New fee plan','<p>'+esc(text(campus))+' / '+esc(text(year))+'</p><div class="fields">'+input('name','Plan reference')+
      input('due','First due date','type="date"')+'</div><div class="line">'+button('add','Add component')+
      '</div><div id="feeComponents">'+component()+'</div><h3>Payment terms</h3>'+schedule,'Create plan',v=>{
        const components=[...$('feeComponents').children].map(x=>({name:x.querySelector('[name=component]').value,
          amount:amount(x.querySelector('[name=amount]').value)}));
        if (!components.length) throw new Error('Add a component.');
        const values=new FormData(form);
        const splits=values.getAll('split');
        const late=v.penalty==='None'?undefined:{kind:v.penalty,rate:amount(v.rate),cap:amount(v.cap),grace:Number(v.grace)};
        return save('plan',{name:v.name,due:v.due,components,cycle:v.cycle,count:Number(v.count||1),
          dates:values.getAll('later'),amounts:splits.some(Boolean)?splits.map(amount):[],late,remind:Number(v.remind)||undefined});
      });
    const f=form.elements;
    const toggle=(id,on)=>{
      $(id).hidden=!on;
      $(id).querySelectorAll('input').forEach(node=>node.disabled=!on);
    };
    f.cycle.onchange=()=>{
      f.count.parentElement.hidden=f.count.disabled=!['Monthly','Quarterly'].includes(f.cycle.value);
      const custom=['Custom','Term'].includes(f.cycle.value);
      if (custom&&!$('feeLater').children.length) addDate();
      toggle('feeDates',custom);
    };
    f.penalty.onchange=()=>{
      toggle('feeLate',f.penalty.value!=='None');
      for (const name of ['rate','grace','cap']) f[name].required=!f[name].disabled;
    };
    f.cycle.onchange();f.penalty.onchange();
  }
  function addDate() {
    if ($('feeLater').children.length>=11) throw new Error('Maximum 12 instalments.');
    $('feeLater').insertAdjacentHTML('beforeend','<div class="fields">'+input('later','Next due date','type="date"')+
      '<label>Amount (INR)<input name="split" type="number" min="0.01" step="0.01"></label>'+button('remove','Remove')+'</div>');
  }
  async function financialReport(download) {
    const filters=Object.fromEntries([...new FormData(form)].filter(([,v])=>v));
    const out=await api(download?'export':'report',filters);
    if (download) {
      const bytes=Uint8Array.from(atob(out.file),c=>c.charCodeAt(0));
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      link.download='Fees-'+filters.kind+'.xlsx';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      return;
    }
    const cell=v=>typeof v==='number'?money(v*100):esc(v);
    $('feePreview').innerHTML='<p>'+out.count+' rows'+(out.count>100?' (first 100 shown)':'')+'</p>'+
      out.groups.map(([k,v])=>'<div class="line"><span>'+esc(k)+'</span><strong>'+cell(v)+'</strong></div>').join('')+
      (out.count?'<div class="fee-table" tabindex="0"><table><thead><tr>'+out.headers.map(h=>'<th>'+esc(h)+'</th>').join('')+
        '</tr></thead><tbody>'+out.entries.map(row=>'<tr>'+row.map(v=>'<td>'+cell(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'');
  }
  async function lookup(){
    const query=form.elements.query.value;
    students=(await api('students',{q:query})).students;
    const f=form.elements;
    f.student.innerHTML='<option value="">Choose student</option>'+opts(students.map(x=>({...x,name:x.name+' / '+x.admission})));
    $('feeHint').textContent=students.length?'Showing up to 25 matches.':'No current enrolment found.';
    f.student.onchange=()=>{
      const ref=students.find(x=>x.id===f.student.value)?.plan;
      $('feeHint').textContent=ref?'Admission plan reference: '+ref:'';
      f.plan.value=data.plans.find(p=>p.name.toLowerCase()===ref?.toLowerCase())?.id||'';
    };
  }
  const who=r=>esc(r.name)+' / '+esc(r.admission)+' / '+esc(r.plan);
  async function payment(r,create) {
    if (!navigator.onLine) throw new Error('Connect to the internet to check or pay fees.');
    const out=await api(create?'checkout':'check',{invoice:r.id,balance:Number(r.balance),mode:data.mode});
    if (pending) return;
    if (create && out.url) {
      modal('Complete payment','<p>'+who(r)+'</p><strong>'+money(r.balance)+'</strong>'+
        '<p>'+(data.mode==='test'?'Test checkout only. No dues will be cleared. ':'')+
        'Complete payment on Razorpay, then return here to check the result. Do not pay again if money was debited.</p>'+
        '<a class="pill primary" id="feeCheckout" target="_blank" rel="noopener noreferrer">Open Razorpay</a>',
        'Check payment status',()=>payment(r,false));
      $('feeCheckout').href=out.url;
      return;
    }
    const message={
      Paid:'Payment verified. Open Invoice & receipts for your receipt.',
      'Test paid':'Test completed. No real payment or receipt was recorded.',
      Pending:'Awaiting verification. If already debited, do not pay again. Check status later.',
      Review:'Payment needs review. Contact the fee office before paying again.',
      Cancelled:'The payment link was cancelled. No payment recorded.',
      Expired:'The payment link expired. No payment recorded.'
    }[out.status]||'Status refreshed. Check Invoice & receipts for payment history.';
    dialog.close();
    await load();
    status.textContent=message;
    status.scrollIntoView({block:'nearest'});
  }
  function adjustments(r,out) {
    const access=data.access;
    const reason=input('note','Reason (no sensitive details)','minlength="3" maxlength="200"');
    const ref=input('reference','Transaction reference','minlength="3" maxlength="64"');
    const control=(label,callback)=>{
      const b=document.createElement('button');
      b.type='button';b.className='pill';b.textContent=label;b.onclick=callback;
      fields.append(b);
    };
    const line=text=>{
      const p=document.createElement('p');
      p.className='history';p.textContent=text;fields.append(p);
    };
    if (access.request&&Number(r.balance)>0&&!r.pending) control('Request concession',()=>{
      modal('Request concession','<p>'+who(r)+' / Due '+money(r.balance)+'</p>'+value+reason,
        'Submit request',v=>save('request',{invoice:r.id,amount:amount(v.amount),note:v.note}));
      form.elements.amount.max=Number(r.balance)/100;
    });
    for (const d of out.concessions||[]) {
      line(['Concession',money(d.amount),d.status,d.reason,d.note].filter(Boolean).join(' / '));
      if (access.review&&d.actionable) control('Review concession',()=>modal('Review concession',
        '<p>'+who(r)+' / '+money(d.amount)+'</p><p>'+esc(d.reason)+'</p>'+
        '<label>Decision<select name="decision" required><option value="">Choose</option><option>Approved</option><option>Rejected</option></select></label>'+reason,
        'Confirm decision',v=>save('review',{...v,invoice:r.id,request:d.id})));
    }
    for (const x of out.receipts) {
      const events=(out.events||[]).filter(e=>e.receipt===x.id);
      if (!events.length&&!access.reconcile&&!access.refund) continue;
      const remaining=Number(x.amount)-events.reduce((sum,e)=>sum+(e.kind==='Refund'?Number(e.amount):0),0);
      const heading=money(x.amount)+' / '+x.method+' / '+x.reference;
      line('Receipt: '+heading);
      for (const e of events) line([e.kind,money(e.amount),new Date(e.date).toLocaleDateString('en-IN'),e.reference,e.note].filter(Boolean).join(' / '));
      if (access.refund&&r.enrolled&&remaining>0) control('Record refund',()=>{
        modal('Record refund','<p>'+esc(heading)+'</p><p>Up to '+money(remaining)+'. This reopens dues and does not send money.</p>'+
          value+ref+reason+'<label class="tick"><input type="checkbox" required> Refund already paid and verified.</label>',
          'Record refund',v=>save('refund',{...v,invoice:r.id,receipt:x.id,amount:amount(v.amount)}));
        form.elements.amount.max=remaining/100;
      });
      if (access.reconcile&&!events.some(e=>e.kind==='Matched')) control('Check statement',()=>modal('Check statement entry',
        '<p>'+esc(heading)+'</p><p>Enter the original payment amount and reference from the statement, before refunds.</p>'+
        value+ref+input('note','Statement note','minlength="3" maxlength="200"'),
        'Compare and log',v=>save('reconcile',{...v,invoice:r.id,receipt:x.id,amount:amount(v.amount)})));
    }
  }
  async function act(op,r,b) {
    if (op==='close') return dialog.close();
    if (op==='prev'||op==='next') {page+=op==='prev'?-1:1;return load();}
    if (op==='remove') return b.parentElement.remove();
    if (op==='add') return $('feeComponents').insertAdjacentHTML('beforeend',component());
    if (op==='find') return lookup();
    if (op==='date') return addDate();
    if (op==='xlsx') return financialReport(true);
    if (op==='reports') {
      modal('Financial reports','<p>'+esc([text(school),text(campus),text(year)].join(' / '))+'</p>'+
        '<div class="fields"><label>Report<select name="kind"><option>Collections</option><option>Outstanding</option><option>Concessions</option><option>Reconciliation</option></select></label>'+
        '<label>Class or section<input name="className" maxlength="80"></label><label>Student or admission<input name="student" maxlength="80"></label>'+
        '<label>From<input type="date" name="from"></label><label>To<input type="date" name="to"></label></div>'+
        '<p>Dates filter dues by due date and all other entries by transaction or request date. Collections include negative refunds.</p>'+
        (data.access.export?button('xlsx','Download Excel'):'')+'<div id="feePreview" aria-live="polite"></div>',
        'Run report',()=>financialReport(false));
      fields.querySelectorAll('input,select').forEach(el=>el.oninput=()=>$('feePreview').replaceChildren());
      return;
    }
    if (op==='check') return payment(r,false);
    if (op==='pay') {
      modal(data.mode==='test'?'Test payment':'Pay school fees',
        '<p>'+esc(text(school))+' / '+esc(text(campus))+'</p><p>'+who(r)+'</p>'+
        '<p>Outstanding balance: <strong>'+money(r.balance)+'</strong></p>'+
        (data.mode==='test'?'<p>Test only. This will not settle the invoice.</p>':'')+
        '<p>One payment covers the full remaining balance. The link is valid for up to 30 minutes.</p>',
        r.checkout?'Resume checkout':'Create payment link',()=>payment(r,true));
    } else if (op==='plan') {
      planEditor();
    } else if (op==='issue') {
      modal('Issue invoice','<div class="fields"><label>Student search<input name="query" maxlength="80"></label>'+button('find','Find')+
        '</div><label>Student<select name="student" required></select></label><p id="feeHint"></p>'+
        '<label>Plan<select required name="plan"><option value="">Choose plan</option>'+
        opts(data.plans.map(p=>({...p,name:p.name+' / '+money(p.total)+' / '+p.schedule+' from '+p.due})))+'</select></label>'+
        '<p>Scheduled plans issue all instalments together.</p>'+
        '<label class="tick"><input type="checkbox" required> I checked the student and plan.</label>',
        'Issue invoice',v=>save('issue',{student:v.student,plan:v.plan}));
      await lookup();
    } else if (op==='collect') {
      modal('Record payment','<p>'+who(r)+'</p><p>Outstanding: '+money(r.balance)+'</p><div class="fields">'+value+
        '<label>Method<select name="method"><option>Cash</option><option>Bank</option><option>UPI</option></select></label>'+
        input('reference','Unique payment reference','minlength="3" maxlength="64"')+'</div>'+
        '<label class="tick"><input required type="checkbox"> Payment already received and verified.</label>',
        'Record payment',v=>save('collect',{...v,invoice:r.id,balance:Number(r.balance),amount:amount(v.amount)}));
      form.elements.amount.max=Number(r.balance)/100;
    } else if (op==='details') {
      const out=await api('receipts',{invoice:r.id});
      if (pending) return;
      r=out.item||r;
      modal('Invoice details','<p>'+who(r)+'</p><small>'+esc(r.id)+'</small>'+
        r.components.map(x=>'<div class="line"><span>'+esc(x.name)+'</span>'+money(x.amount)+'</div>').join('')+
        (Number(r.late)?'<p>Included late charges: '+money(r.late)+'</p>':'')+
        '<p>Total '+money(r.total)+' / Concession '+money(r.discount||0)+' / Refunded '+money(r.refunded||0)+'</p>'+
        '<p>Net paid '+money(r.paid)+' / Due '+money(r.balance)+'</p><h3>Receipts</h3>'+
        (out.receipts.map((x,i)=>'<div class="line"><span>'+money(x.amount)+' / '+esc(x.method)+'</span>'+button('receipt'+i,'Open receipt')+'</div>').join('')||'No payments recorded.'));
      if (out.attempts?.length) fields.insertAdjacentHTML('beforeend','<h3>Online payment history</h3>'+
        out.attempts.map(x=>'<div class="history"><strong>'+esc(x.status)+' / '+money(x.amount)+'</strong>'+
          '<small>'+esc(new Date(x.date).toLocaleString('en-IN'))+' / '+esc(x.mode)+' / '+esc(x.provider||'Awaiting gateway')+'</small></div>').join(''));
      adjustments(r,out);
      fields.querySelectorAll('[data-fee^=receipt]').forEach(btn=>btn.onclick=()=>{
        const x=out.receipts[Number(btn.dataset.fee.slice(7))];
        modal('Receipt preview',`<section class="certificate"><h2>${esc(text(school))}</h2>
          <p>${esc(text(campus))} / ${esc(text(year))}</p><h3>Fee receipt</h3><p>${who(r)}</p>
          <strong>${money(x.amount)}</strong><p>${esc(x.method)} / ${esc(x.reference)}</p>
          <p>${new Date(x.date).toLocaleString('en-IN')}</p><p>Receipt: ${esc(x.id)}</p><p>Invoice: ${esc(r.id)}</p></section>`,
          'Print / Save PDF',()=>window.print());
      });
    }
  }
  $('feeRoot').onclick=e=>{
    const b=e.target.closest('[data-fee]');
    if (!b||busy||b.dataset.fee.startsWith('receipt')) return;
    run(()=>act(b.dataset.fee,data?.items[b.closest('[data-row]')?.dataset.row],b));
  };
  async function load(){
    $('feeSummary').hidden=true;
    list.replaceChildren();tools.replaceChildren();$('feePage').textContent='';
    if (!campus.value||!year.value) throw new Error('Select an accessible campus and year.');
    data=await api('list',{page,q});
    if (pending) return;
    if (data.access.manage) tools.innerHTML=button('plan','New plan')+(data.plans.length?button('issue','Issue invoice',true):'');
    if (data.access.report) tools.insertAdjacentHTML('beforeend',button('reports','Reports'));
    if (data.summary) {
      const s=data.summary;
      $('feeSummary').innerHTML=[['Net fees',money(s.total)],['Paid',money(s.paid)],['Outstanding',money(s.outstanding)],
        ['Overdue',money(s.overdue)],['Next instalment',s.upcoming?(s.upcoming_amount?money(s.upcoming_amount)+' / ':'')+s.upcoming:'None']].map(([label,v])=>
          '<div class="day"><small>'+label+'</small><strong>'+esc(v)+'</strong></div>').join('');
      $('feeSummary').hidden=false;
    }
    $('feePage').textContent='Page '+page+' | '+data.items.length+' invoices';
    document.querySelector('[data-fee=prev]').disabled=page===1;
    document.querySelector('[data-fee=next]').disabled=!data.more;
    list.innerHTML=data.items.map((r,i)=>{
      const due=Number(r.balance)>0;
      const pay=due&&r.enrolled&&Number(r.balance)>=100&&data.access.pay&&data.mode&&r.checkout!=='Review';
      return `<section class="record" data-row="${i}"><div class="identity"><strong>${who(r)}</strong>
        <small>Due ${esc(r.due)} / Net paid ${money(r.paid)} of ${money(Number(r.total)-Number(r.discount||0))}${r.pending?' / Concession pending':''}</small></div>
        <strong>${due?(r.overdue?'Overdue ':'Due ')+money(r.balance):'Settled'}</strong>
        <div class="line">${r.checkout?'<span class="badge">Online: '+esc(r.checkout)+'</span>':''}
          ${button('details','Invoice & receipts')}
          ${r.checkout&&(data.access.pay||data.access.reconcile)?button('check','Check status'):''}
          ${pay?button('pay',(data.mode==='test'?'Test: ':'')+(r.checkout?'Resume payment':'Pay now'),true):''}
          ${due&&data.access.collect&&!r.checkout?button('collect','Record payment',true):''}</div></section>`;
    }).join('')||'No invoices for this selection.';
  }
  async function options() {
    $('feeSummary').hidden=true;
    list.replaceChildren();tools.replaceChildren();fill(campus,[]);fill(year,[]);
    const out=await api('options');
    fill(campus,out.campuses,shell.getActiveProfile()?.campusId);
    fill(year,out.years,out.years.find(y=>y.current)?.id);
    page=1;await load();
  }
  school.onchange=()=>run(options);
  campus.onchange=year.onchange=()=>{page=1;run(load);};
  $('feeFilters').onsubmit=e=>{e.preventDefault();page=1;q=$('feeSearch').value;run(load);};
  await shell.boot();
  window.addEventListener('gg:ward-changed',()=>{
    $('feeSummary').hidden=true;
    dialog.close();list.replaceChildren();tools.replaceChildren();q=$('feeSearch').value='';
    if (busy) pending=true;else run(options);
  });
  await run(async()=>{
    fill(school,(await api('schools')).schools,shell.getActiveProfile()?.tenantId);
    if (!school.value) throw new Error('No accessible institution.');
    await options();
  });
})();
