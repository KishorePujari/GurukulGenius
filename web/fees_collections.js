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
        <div class="line" id="feeTabs" hidden>${button('regular','Invoices')}${button('events','Special Collections')}</div>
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
  const link=new URLSearchParams(location.search);
  let focus=link.get('collection'),events=!!focus;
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
    if(res.status===403||res.status===401)shell.denySavedView?.();
    const out=await res.json();
    if (!out.ok) throw new Error(out.error||'Could not complete the request.');
    return out;
  }
  async function run(fn) {
    if (busy) return;
    busy=true;
    $('feeError').textContent=status.textContent='';
    const controls=[form,list,tools,$('feeFilters'),$('feeTabs')];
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
    if(f.plan) f.student.onchange=()=>{
      const ref=students.find(x=>x.id===f.student.value)?.plan;
      $('feeHint').textContent=ref?'Admission plan reference: '+ref:'';
      f.plan.value=data.plans.find(p=>p.name.toLowerCase()===ref?.toLowerCase())?.id||'';
    };
  }
  const who=r=>esc(r.name)+' / '+esc(r.admission)+' / '+esc(r.plan);
  async function payment(r,create,event=false) {
    if (!navigator.onLine) throw new Error('Connect to the internet to check or pay fees.');
    const out=r.items&&create?await api('familyCheckout',{items:r.items,mode:r.mode}):
      event?await api(create?'consent':'registrationStatus',{collection:r.id,consent:create,amount:Number(r.amount),mode:r.mode}):
      await api(create?'checkout':'check',{invoice:r.id,balance:Number(r.balance),mode:(r.mode||data.mode),
        ...(r.items?{studentId:r.student}:{}),...(r.payNow&&r.payNow!==Number(r.balance)?{amount:r.payNow}:{})});
    if (pending) return;
    if (create && out.url) {
      modal('Complete payment','<p>'+(r.items?'Family payment / '+r.items.length+' invoices':event?esc(r.name):who(r))+'</p><strong>'+money(r.payNow||r.balance||r.amount)+'</strong>'+
        '<p>'+((r.mode||data.mode)==='test'?'Test checkout only. No dues will be cleared. ':'')+
        'Complete payment on Razorpay, then return here to check the result. Do not pay again if money was debited.</p>'+
        '<a class="pill primary" id="feeCheckout" target="_blank" rel="noopener noreferrer">Open Razorpay</a>',
        'Check payment status',()=>payment(r,false,event));
      $('feeCheckout').href=out.url;
      return;
    }
    const message={
      Paid:event?'Payment verified. Participation confirmed.':'Payment verified. Open Invoice & receipts for your receipt.',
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
  async function creditStatement(student,number=1){
    const out=await api('credit',{student,page:number});
    if(pending) return;
    const name=student?students.find(s=>s.id===student)?.name:shell.getActiveWard()?.fullName;
    modal('Student credit','<p>'+esc(name)+' / '+esc(text(campus))+'</p><h3>'+money(out.balance)+' available</h3>'+
      '<p>All academic years at this campus. Applies to this student only.</p>'+
      (out.rows.map(x=>'<div class="history"><strong>'+esc(x.kind)+' / '+money(x.amount)+'</strong><small>'+
        esc(new Date(x.date).toLocaleString('en-IN'))+' / '+esc(x.method)+' / '+esc(x.reference)+'</small>'+
        (x.note?'<small>'+esc(x.note)+'</small>':'')+'</div>').join('')||'<p>No entries yet.</p>')+
      '<div class="line"><button type="button" class="pill" id="creditPrev" '+(number===1?'disabled':'')+'>Prev</button>Page '+number+
      '<button type="button" class="pill" id="creditNext" '+(!out.more?'disabled':'')+'>Next</button></div>',
      data.access.advance?'Record advance':'',()=>{
        modal('Record advance','<p>'+esc(name)+' / '+esc(text(campus))+'</p><div class="fields">'+value+
          '<label>Received by<select name="method"><option>Cash</option><option>Bank</option><option>UPI</option></select></label>'+
          input('reference','Unique payment reference','minlength="3" maxlength="64"')+input('note','Reason','minlength="3" maxlength="200"')+
          '</div><label class="tick"><input type="checkbox" required> I verified that the money was received.</label>',
          'Add credit',v=>save('advance',{...v,student,amount:amount(v.amount)}));
      });
    $('creditPrev').onclick=()=>run(()=>creditStatement(student,number-1));
    $('creditNext').onclick=()=>run(()=>creditStatement(student,number+1));
  }
  function adjustments(r,out) {
    const access=data.access||{};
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
    const editable=!r.checkout&&!r.pending&&!r.refunding&&!r.cancelled&&!r.transferred;
    if(r.transferred) line('Outstanding balance transferred to the new campus.');
    if(r.cancelled) line('Cancelled. Any net payment was transferred to student credit.');
    if(editable&&access.cancel) control('Cancel invoice',()=>modal('Cancel invoice',
      '<p>'+who(r)+'</p><p>Remove '+money(r.balance)+' from dues and move '+money(r.paid)+
      ' to this student’s credit. This does not send money back.'+(r.special?' The seat will be released.':'')+'</p>'+
      reason+'<label class="tick"><input type="checkbox" required> I understand this cannot be undone.</label>',
      'Confirm cancellation',v=>save('cancel',{invoice:r.id,note:v.note,balance:Number(r.balance),paid:Number(r.paid)})));
    if(editable&&!r.special&&access.applyCredit&&Number(r.balance)>0&&out.credit>0) control('Apply credit ('+money(out.credit)+')',()=>{
      modal('Apply student credit','<p>'+who(r)+' / Due '+money(r.balance)+'</p><p>Available: '+money(out.credit)+'</p>'+value+reason,
        'Apply credit',v=>save('applyCredit',{invoice:r.id,note:v.note,balance:Number(r.balance),credit:out.credit,amount:amount(v.amount)}));
      form.elements.amount.max=form.elements.amount.value=Math.min(out.credit,Number(r.balance))/100;
    });
    for(const job of out.jobs||[]){
      line(['Online refund',money(job.amount),job.state,job.reason].filter(Boolean).join(' / '));
      if(job.actionable&&access.refundReview) control('Review refund',()=>modal('Review live refund',
        '<p>'+who(r)+' / '+money(job.amount)+'</p><p>'+esc(job.reason)+'</p><p>Approval sends money to the original payment method.'+
        (r.special?' Participation will be cancelled.':' The refunded amount will be due again.')+'</p>'+
        '<label>Decision<select name="decision" required><option value="">Choose</option><option>Reject</option><option>Approve</option></select></label>',
        'Confirm decision',v=>save('refundReview',{invoice:r.id,job:job.id,approve:v.decision==='Approve'})));
    }
    if (editable&&!r.special&&access.request&&Number(r.balance)>0) control('Request concession',()=>{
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
      if(editable&&access.gatewayRefund&&x.method==='Razorpay'&&remaining>=100) control('Request online refund',()=>{
        modal('Request Razorpay refund','<p>'+esc(heading)+'</p><p>Up to '+money(remaining)+
          '. Requires another approver.'+(r.special?' Full refund cancels participation.':' Refunded fees become due again.')+'</p>'+value+reason,
          'Send for approval',v=>save('gatewayRefund',{invoice:r.id,receipt:x.id,amount:amount(v.amount),note:v.note}));
        form.elements.amount.min=1;
        form.elements.amount.max=form.elements.amount.value=remaining/100;
        form.elements.amount.readOnly=!!r.special;
      });
      if (editable&&access.refund&&r.enrolled&&remaining>0&&!['Razorpay','Credit'].includes(x.method)) control('Record refund',()=>{
        modal('Record refund','<p>'+esc(heading)+'</p><p>Up to '+money(remaining)+'. This reopens dues and does not send money.</p>'+
          value+ref+reason+'<label class="tick"><input type="checkbox" required> Refund already paid and verified.</label>',
          'Record refund',v=>save('refund',{...v,invoice:r.id,receipt:x.id,amount:amount(v.amount)}));
        form.elements.amount.max=remaining/100;
      });
      if (x.method!=='Credit'&&access.reconcile&&!events.some(e=>e.kind==='Matched')) control('Check statement',()=>modal('Check statement entry',
        '<p>'+esc(heading)+'</p><p>Enter the original payment amount and reference from the statement, before refunds.</p>'+
        value+ref+input('note','Statement note','minlength="3" maxlength="200"'),
        'Compare and log',v=>save('reconcile',{...v,invoice:r.id,receipt:x.id,amount:amount(v.amount)})));
    }
  }
  async function bulkEditor(){
    const out=await api('bulkOptions');
    if(pending) return;
    modal('Bulk invoicing','<p>'+esc(text(campus))+' / '+esc(text(year))+'</p>'+
      '<label>Fee plan<select name="plan" required><option value="">Choose plan</option>'+
      opts(data.plans.map(p=>({...p,name:p.name+' / '+money(p.total)})))+'</select></label>'+
      '<label>Audience<select name="audience"><option value="sections">Selected sections</option><option value="all">Entire campus</option></select></label>'+
      '<div id="eventTargets">'+out.sections.map(x=>'<label class="tick"><input type="checkbox" name="sections" value="'+esc(x.id)+'">'+esc(x.name)+'</label>').join('')+'</div>'+
      '<p>All scheduled instalments are included. Existing invoices will be skipped.</p>','Preview invoices',async v=>{
        const entireCampus=v.audience==='all';
        const sections=entireCampus?[]:new FormData(form).getAll('sections');
        if(!entireCampus&&!sections.length) throw Error('Choose sections or the entire campus.');
        const selection={plan:v.plan,entireCampus,sections};
        const {preview:p}=await api('bulkPreview',selection);
        if(pending) return;
        const names=entireCampus?'Entire campus':out.sections.filter(x=>sections.includes(x.id)).map(x=>x.name).join(', ');
        modal('Review bulk invoices','<p>'+esc(text(school))+' / '+esc(text(campus))+' / '+esc(text(year))+'</p>'+
          '<strong>'+esc(data.plans.find(x=>x.id===v.plan).name)+'</strong><p>'+esc(names)+'</p>'+
          '<p>'+p.students+' eligible students / '+p.skipped+' existing invoices skipped</p>'+
          '<p>'+p.invoices+' new invoices / <strong>'+money(p.total)+'</strong></p>',
          p.invoices?'Issue '+p.invoices+' invoices':'',async()=>{
            const result=await api('bulkIssue',{...selection,version:p.version});
            dialog.close();page=1;await load();status.textContent=result.issued+' invoices issued.';
          });
      });
    form.elements.audience.onchange=()=>$('eventTargets').hidden=form.elements.audience.value==='all';
  }
  async function familyEditor(){
    const {rows}=await api('family');
    if(pending) return;
    const groups=[...new Set(rows.filter(x=>x.group).map(x=>x.group))];
    modal('Family payment','<p>'+esc(text(campus))+' / '+esc(text(year))+
      '</p><p>Select 2 to 25 invoices in one group. Different payment accounts require separate checkouts. Pay a single invoice from its student view.</p>'+
      groups.map(group=>{
        const items=rows.filter(x=>x.group===group);
        return '<section class="history"><h3>Group '+group+' / '+esc(items[0].mode)+(items[0].checkout?' / Resume':'')+'</h3>'+
          items.map(r=>'<div class="line"><label class="tick"><input type="checkbox" data-pick="'+rows.indexOf(r)+'">'+
            esc(r.name)+' / '+esc(r.plan)+'</label><small>Due '+esc(r.due)+' / '+money(r.balance)+'</small>'+
            '<label>Pay (INR)<input type="number" data-part="'+rows.indexOf(r)+'" min="1" step="0.01" max="'+Number(r.balance)/100+
            '" value="'+Number(r.amount||r.balance)/100+'" disabled '+(r.checkout?'readonly':'')+'></label></div>').join('')+'</section>';
      }).join('')+(groups.length?'':'<p>No invoices available for combined payment.</p>')+
      '<output id="familyTotal" aria-live="polite"></output>',groups.length?'Continue to checkout':'',async()=>{
        const chosen=picks.filter(x=>x.checked).map(x=>rows[x.dataset.pick]);
        if(chosen.length<2||chosen.length>25) throw Error('Choose 2 to 25 invoices.');
        const items=chosen.map(x=>({invoice:x.id,balance:Number(x.balance),amount:amount(part(rows.indexOf(x)).value)}));
        await payment({...chosen[0],items,payNow:items.reduce((n,x)=>n+x.amount,0)},true);
      });
    const picks=[...fields.querySelectorAll('[data-pick]')];
    const part=i=>fields.querySelector('[data-part="'+i+'"]');
    function update(e){
      if(e.target.hasAttribute('data-pick')){
        const row=rows[e.target.dataset.pick];
        if(row.checkout) for(const box of picks) if(rows[box.dataset.pick].group===row.group) box.checked=e.target.checked;
      }
      const first=picks.find(x=>x.checked);
      let total=0;
      for(const box of picks){
        const i=box.dataset.pick;
        box.disabled=!!first&&rows[i].group!==rows[first.dataset.pick].group;
        part(i).disabled=!box.checked;
        if(box.checked) total+=Math.round(Number(part(i).value)*100);
      }
      $('familyTotal').textContent='Checkout total: '+money(total);
    }
    fields.querySelectorAll('input').forEach(el=>el.oninput=update);
  }
  function publishEditor(){
    modal('Publish special collection','<p>'+esc(text(school))+' / '+esc(text(campus))+' / '+esc(text(year))+'</p>'+
      '<div class="fields">'+input('title','Collection title')+input('category','Payment category','placeholder="Trips" maxlength="80"')+
      value+input('capacity','Available seats','type="number" min="1" max="100000"')+
      input('event','Event date','type="date"')+input('deadline','Register by (end of day IST)','type="date"')+'</div>'+
      '<label>Activity details and cancellation terms<textarea required minlength="5" maxlength="2000" name="description" rows="4"></textarea></label>'+
      '<label>Audience<select name="audience"><option value="selected">Selected classes / sections</option><option value="all">Entire campus</option></select></label>'+
      '<div id="eventTargets">'+data.sections.map(x=>'<label class="tick"><input type="checkbox" name="sections" value="'+esc(x.id)+'">'+esc(x.name)+'</label>').join('')+'</div>'+
      '<p>Publishes a Circular to linked parents. Use the exact category from Payment Accounts. No charge is added without consent.</p>'+
      '<label class="tick"><input type="checkbox" required> I verified the audience, price and payment route.</label>',
      'Publish and invite',async v=>{
        const sections=v.audience==='all'?[]:new FormData(form).getAll('sections');
        if(!sections.length&&v.audience!=='all') throw Error('Select at least one section.');
        const out=await api('publishSpecial',{...v,sections,amount:amount(v.amount),capacity:Number(v.capacity)});
        dialog.close();page=1;focus=null;await load();
        status.textContent='Published to '+out.recipients+' parent profiles. Payment mode: '+out.mode+'.';
      });
    form.elements.audience.onchange=()=>$('eventTargets').hidden=form.elements.audience.value==='all';
  }
  async function participants(r,n=1){
    const out=await api('participants',{collection:r.id,page:n});
    if(pending) return;
    modal(r.name+' / Registrations','<p>Only confirmed students have completed payment.</p>'+
      (out.rows.map(x=>'<div class="history"><strong>'+esc(x.name)+' / '+esc(x.admission)+'</strong><p>'+esc(x.status)+
        ' | Consent: '+(x.consent?'Yes':'No')+' | '+esc(new Date(x.date).toLocaleString('en-IN'))+'</p></div>').join('')||'<p>No responses yet.</p>')+
      '<div class="line"><button type="button" class="pill" id="rosterPrev" '+(n===1?'disabled':'')+'>Prev</button>Page '+n+
      '<button type="button" class="pill" id="rosterNext" '+(!out.more?'disabled':'')+'>Next</button></div>');
    $('rosterPrev').onclick=()=>run(()=>participants(r,n-1));
    $('rosterNext').onclick=()=>run(()=>participants(r,n+1));
  }
  function eventCard(r,i){
    const reserved=r.status==='Reserved',full=r.taken>=r.capacity;
    const available=!r.closed&&!['Reserved','Confirmed','Review','Cancelled by office'].includes(r.status);
    const allowed=available&&!full&&data.canPay&&r.mode;
    const held=reserved?' / Hold until '+new Date(Date.parse(r.started)+1800000).toLocaleTimeString('en-IN'):'';
    return `<section class="record" data-row="${i}"><div class="identity"><strong>${esc(r.name)}</strong>
      <small>${esc(r.components[0].name)} / ${esc(r.event)} / ${r.capacity-r.taken} of ${r.capacity} seats left</small>
      <p class="event-copy">${esc(r.description)}</p>
      <strong>${esc(r.status||'')}${esc(held)} ${r.closed?'Registration closed':full&&!reserved?'Full':''}</strong>
      ${!r.mode&&available?'<small>Payment unavailable. Contact the fee office.</small>':''}</div>
      <div><strong>${money(r.amount)}</strong> ${r.mode==='test'?'<span class="badge">Test only</span>':''}
      <div class="line">${data.manager?button('roster','Participants'):
        (r.status==='Confirmed'?button('eventReceipt','Invoice & receipts'):'')+
        (reserved||r.status==='Review'?button('eventStatus','Check status'):'')+
        (available&&r.status!=='Declined'?button('decline','Decline'):'')+
        (allowed||reserved&&data.canPay?button('accept',reserved?'Resume checkout':'Consent & pay',true):'')}</div></div></section>`;
  }
  async function act(op,r,b) {
    if (op==='close') return dialog.close();
    if(op==='events'||op==='regular'){events=op==='events';focus=null;page=1;return load();}
    if(op==='publishSpecial') return publishEditor();
    if(op==='roster') return participants(r);
    if(op==='eventReceipt') return act('details',{id:r.invoice},b);
    if(op==='eventStatus') return payment(r,false,true);
    if(op==='decline') return modal('Decline invitation','<p>'+esc(r.name)+' / '+esc(data.ward)+'</p><p>No payment will be due.</p>',
      'Confirm decline',async()=>{await api('decline',{collection:r.id});dialog.close();await load();});
    if(op==='accept') return modal('Consent for '+data.ward,'<h3>'+esc(r.name)+'</h3><p class="event-copy">'+esc(r.description)+'</p>'+
      '<p>A seat is held during checkout for up to 30 minutes. Only verified live payment confirms participation.</p>'+
      (r.mode==='test'?'<strong>Test only. No seat will be confirmed.</strong>':'')+
      '<label class="tick"><input type="checkbox" required> I consent to participation for '+esc(data.ward)+' and accept the stated terms.</label>',
      (r.mode==='test'?'Test: ':'')+'Continue to pay '+money(r.amount),()=>payment(r,true,true));
    if (op==='prev'||op==='next') {page+=op==='prev'?-1:1;return load();}
    if (op==='remove') return b.parentElement.remove();
    if (op==='add') return $('feeComponents').insertAdjacentHTML('beforeend',component());
    if (op==='find') return lookup();
    if(op==='credit'){
      if(!data.access.advance) return creditStatement();
      modal('Student credit','<label>Name or admission number<input name="query" maxlength="80"></label>'+button('find','Find')+
        '<label>Student<select name="student" required></select></label><p id="feeHint"></p>',
        'View statement',v=>creditStatement(v.student));
      return lookup();
    }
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
    if(op==='bulk') return bulkEditor();
    if(op==='family') return familyEditor();
    if (op==='pay') {
      modal((r.mode||data.mode)==='test'?'Test payment':'Pay school fees',
        '<p>'+esc(text(school))+' / '+esc(text(campus))+'</p><p>'+who(r)+'</p>'+
        '<p>Outstanding balance: <strong>'+money(r.balance)+'</strong></p>'+
        ((r.mode||data.mode)==='test'?'<p>Test only. This will not settle the invoice.</p>':'')+
        '<label>Pay now (INR)<input name="partial" required type="number" min="1" step="0.01" max="'+Number(r.balance)/100+
        '" value="'+Number(r.checkoutAmount||r.balance)/100+'" '+(r.checkout?'readonly':'')+'></label>'+
        '<p id="feeRemainder"></p><p>The link is valid for up to 30 minutes.</p>',
        r.checkout?'Resume checkout':'Create payment link',v=>payment({...r,payNow:amount(v.partial)},true));
      const partial=form.elements.partial;
      partial.oninput=()=>$('feeRemainder').textContent='Remaining after payment: '+money(Number(r.balance)-Math.round(Number(partial.value)*100));
      partial.oninput();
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
      const ward=shell.getActiveWard()?.studentId;
      const schoolId=school.value,campusId=campus.value,yearId=year.value;
      const receiptStore=data.access.family&&ward&&r.student===ward&&campusId&&yearId
        ?shell.privateView?.('fees_collections','receipts:'+campusId+':'+yearId):null;
      const out=await api('receipts',{invoice:r.id});
      if (pending) return;
      r=out.item||r;
      if(receiptStore?.valid()&&ward===r.student&&ward===shell.getActiveWard()?.studentId&&schoolId===school.value&&
         campusId===campus.value&&yearId===year.value){
        const prior=await receiptStore.read().catch(()=>null);
        if(!receiptStore.valid()||pending)return;
        const previous=(prior?.value?.copies||[]).filter(x=>x.invoice!==r.id&&x.expires>Date.now());
        const copies=out.receipts.map(x=>({invoice:r.id,plan:r.plan,receipt:x.id,amount:money(x.amount),
          method:x.method,date:x.date,expires:Date.now()+8*3600000}));
        void receiptStore.save({ward,schoolId,campusId,yearId,copies:copies.concat(previous).slice(0,50)}).catch(()=>{});
      }
      modal('Invoice details','<p>'+who(r)+'</p><small>'+esc(r.id)+'</small>'+
        r.components.map(x=>'<div class="line"><span>'+esc(x.name)+'</span>'+money(x.amount)+'</div>').join('')+
        (Number(r.late)?'<p>Included late charges: '+money(r.late)+'</p>':'')+
        '<p>Total '+money(r.total)+' / Concession '+money(r.discount||0)+' / Refunded '+money(r.refunded||0)+'</p>'+
        '<p>Net paid '+money(r.paid)+' / Due '+money(r.balance)+'</p><h3>Receipts</h3>'+
        (out.receipts.map((x,i)=>'<div class="line"><span>'+money(x.amount)+' / '+esc(x.method)+'</span>'+button('receipt'+i,'Open receipt')+'</div>').join('')||'No payments recorded.'));
      if (out.attempts?.length) fields.insertAdjacentHTML('beforeend','<h3>Online payment history</h3>'+
        out.attempts.map(x=>'<div class="history"><strong>'+esc(x.status)+' / '+money(x.amount)+'</strong>'+
          '<small>'+esc(new Date(x.date).toLocaleString('en-IN'))+' / '+esc(x.mode)+' / '+(x.merchant?esc(x.merchant)+' / ':'')+esc(x.provider||'Awaiting gateway')+'</small></div>').join(''));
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
    $('feeSearch').parentElement.hidden=events;
    $('feeTabs').hidden=true;
    if(events){
      const result=await api('special',{page,collection:focus||undefined});
      if(pending) return;
      data={...result,items:result.rows,ward:shell.getActiveWard()?.fullName||shell.getActiveWard()?.studentName||'the selected student'};
      $('feeTabs').hidden=false;
      if(data.manager) tools.innerHTML=button('publishSpecial','New collection',true);
      $('feePage').textContent='Special Collections / Page '+page;
      document.querySelector('[data-fee=prev]').disabled=page===1;
      document.querySelector('[data-fee=next]').disabled=!data.more;
      list.innerHTML=data.items.map(eventCard).join('')||'No eligible collections. Check the selected student and academic year.';
      return;
    }
    data=await api('list',{page,q});
    if (pending) return;
    $('feeTabs').hidden=!data.access.special;
    if (data.access.manage) tools.innerHTML=button('plan','New plan')+(data.plans.length?button('issue','Issue invoice',true):'');
    if(data.access.manage&&data.plans.length) tools.insertAdjacentHTML('beforeend',button('bulk','Bulk invoicing'));
    if(data.access.pay) tools.insertAdjacentHTML('beforeend',button('family','Family payment'));
    if(data.access.advance||data.access.family) tools.insertAdjacentHTML('beforeend',button('credit','Student credit'));
    if (data.access.report) tools.insertAdjacentHTML('beforeend',button('reports','Reports'));
    for(const due of data.priorDues||[]){
      const link=document.createElement('button');
      link.type='button';link.className='pill';
      link.textContent=(data.access.family?'Prior dues':'Campus prior dues')+' / '+due.name+' / '+money(due.amount)+' / Open year';
      link.onclick=()=>{year.value=due.id;q=$('feeSearch').value='';year.onchange();};
      tools.append(link);
    }
    if(data.summary)renderSummary(summaryRows(data));
    $('feePage').textContent='Page '+page+' | '+data.items.length+' invoices';
    document.querySelector('[data-fee=prev]').disabled=page===1;
    document.querySelector('[data-fee=next]').disabled=!data.more;
    renderInvoices(data);
  }
  function renderInvoices(data,live=true){
    list.innerHTML=data.items.map((r,i)=>{
      const due=Number(r.balance)>0;
      const pay=due&&!r.refunding&&r.enrolled&&Number(r.balance)>=100&&data.access.pay&&(r.mode||data.mode)&&r.checkout!=='Review';
      return `<section class="record" data-row="${i}"><div class="identity"><strong>${live?who(r):esc(r.plan)}</strong>
        <small>Due ${esc(r.due)} / Net paid ${money(r.paid)} of ${money(Number(r.total)-Number(r.discount||0))}${r.pending?' / Concession pending':''}</small></div>
        <strong>${r.transferred?'Transferred':r.cancelled?'Cancelled':r.refunding?'Refund pending':due?(r.overdue?'Overdue ':'Due ')+money(r.balance):'Settled'}</strong>
        <div class="line">${r.checkout?'<span class="badge">Online: '+esc(r.checkout)+'</span>':''}
          ${due&&!r.checkout&&(data.access.pay||data.access.reconcile)&&!(r.mode||data.mode)?'<small>Online payment unavailable. Contact the fee office.</small>':''}
          ${live?button('details','Invoice & receipts'):''}
          ${r.checkout&&(data.access.pay||data.access.reconcile)?button('check','Check status'):''}
          ${pay?r.combined?button('family','Family payment'):button('pay',((r.mode||data.mode)==='test'?'Test: ':'')+(r.checkout?'Resume payment':'Pay now'),true):''}
          ${due&&data.access.collect&&!r.checkout&&!r.refunding?button('collect','Record payment',true):''}</div></section>`;
    }).join('')||'No invoices for this selection.';
  }
  async function options() {
    $('feeSummary').hidden=true;
    list.replaceChildren();tools.replaceChildren();fill(campus,[]);fill(year,[]);
    const out=await api('options');
    fill(campus,out.campuses,focus?link.get('campus'):link.get('setupSite')||shell.getActiveProfile()?.campusId);
    fill(year,out.years,focus?link.get('year'):out.years.find(y=>y.current)?.id);
    page=1;await load();
  }
  school.onchange=()=>{focus=null;run(options);};
  campus.onchange=year.onchange=()=>{focus=null;page=1;run(load);};
  $('feeFilters').onsubmit=e=>{e.preventDefault();page=1;q=$('feeSearch').value;run(load);};
  await shell.boot();
  function summaryRows({summary:s,credit}){
    return [['Net fees',money(s.total)],['Paid',money(s.paid)],['Outstanding',money(s.outstanding)],['Available credit',money(credit||0)],
      ['Overdue',money(s.overdue)],['Next instalment',s.upcoming?(s.upcoming_amount?money(s.upcoming_amount)+' / ':'')+s.upcoming:'None']]
      .map(([title,body])=>({title,body}));
  }
  function renderSummary(rows){
    $('feeSummary').innerHTML=rows.map(({title,body})=>'<div class="day"><small>'+esc(title)+'</small><strong>'+esc(body)+'</strong></div>').join('');
    $('feeSummary').hidden=false;
  }
  if(shell.savedScreen?.()){
    $('feeFilters').hidden=true;
    shell.bindFamily($('feeRoot'),'Payments and invoice details',async(r,current)=>{
    list.replaceChildren();
    status.textContent=r.title+' · '+new Date(r.syncedAt).toLocaleString()+'. Connect to make payments.';
    const head=r.rows.find(x=>x.summary);
    const items=r.rows.filter(x=>x.invoice).map(x=>x.invoice);
    renderSummary(head?summaryRows(head):r.rows);
    list.hidden=!items.length;
    if(items.length)renderInvoices({items,access:{}},false);
    if(!current()||!r.yearId||shell.savedScreen().transport)return;
    const store=shell.privateView?.('fees_collections','receipts:'+r.campus+':'+r.yearId);
    const copy=await store?.read().catch(()=>null),value=copy?.value;
    if(!current()||value?.ward!==r.studentId||value.schoolId!==r.school||value.campusId!==r.campus||value.yearId!==r.yearId)return;
    const host=list;
    for(const item of value.copies){
      if(!(item.expires>Date.now()))continue;
      const receipt=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('p');
      receipt.className='dash-card';
      summary.textContent='Receipt: '+item.plan+' / '+item.amount;
      body.textContent=[item.method,new Date(item.date).toLocaleString('en-IN'),'Receipt: '+item.receipt,'Invoice: '+item.invoice].join(' / ');
      receipt.append(summary,body);
      host.hidden=false;
      host.append(receipt);
      setTimeout(()=>receipt.remove(),Math.max(0,item.expires-Date.now()));
    }
    },()=>{list.hidden=false;$('feeFilters').hidden=false;return start();});
    return;
  }
  function start(){
  window.addEventListener('gg:ward-changed',()=>{
    $('feeSummary').hidden=true;
    dialog.close();list.replaceChildren();tools.replaceChildren();q=$('feeSearch').value='';
    if (busy) pending=true;else run(options);
  });
  return run(async()=>{
    fill(school,(await api('schools')).schools,link.has('setupSite')?link.get('institutionId'):shell.getActiveProfile()?.tenantId);
    if (!school.value) throw new Error('No accessible institution.');
    await options();
  });
  }
  await start();
})();
