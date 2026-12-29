(async function () {
  'use strict';
  const shell=window.GGShell;
  shell.mountPage({title:'Subscriptions',activeNav:'licenses',contentHtml:`
    <article class="dash-card setup contracts">
      <h3>Subscriptions</h3>
      <p>Earliest expiry first. Schools without a plan retain unrestricted capacity.</p>
      <form id="planSearch" class="fields">
        <label>Institution name or code<input id="planQuery" type="search" maxlength="120"></label>
        <div class="row"><button class="pill">Search</button><button type="button" class="pill" id="planPrev">Prev</button><span id="planPage"></span><button type="button" class="pill" id="planNext">Next</button></div>
      </form>
      <p role="status" id="planStatus"></p>
      <div id="contracts"></div>
      <dialog id="billingPanel" aria-labelledby="billingSchool">
        <div class="row"><h3 id="billingSchool"></h3><button class="pill" id="closeBilling">Close</button></div>
        <p id="paymentMode"></p>
        <form id="rateForm">
          <fieldset id="billingFields">
            <div class="fields">
              <label>Setup, once (INR)<input name="setup" type="number" min="0" step=".01" max="10000000" required></label>
              <label>Per student / month (INR)<input name="student" type="number" min="0" step=".01" max="10000000" required></label>
              <label>Annual maintenance (INR)<input name="annual" type="number" min="0" step=".01" max="10000000" required></label>
              <label class="check"><input type="checkbox" name="enabled">Enable monthly billing</label>
            </div>
            <p id="estimate"></p>
            <p>Full monthly rates apply without proration. Saving affects future bills only. No automatic debit.</p>
            <div class="row"><button class="pill">Save rates</button><button class="pill" type="button" id="generateBill">Bill this month</button></div>
          </fieldset>
        </form>
        <p role="status" id="billingStatus"></p>
        <section id="bills"></section>
      </dialog>
      <dialog id="storageDialog" aria-labelledby="storageSchool">
        <h3 id="storageSchool"></h3>
        <p id="storageSummary" role="status"></p>
        <progress id="storageMeter" aria-label="Storage used" hidden></progress>
        <ul id="storageGroups"></ul>
        <form id="storageForm" hidden>
          <div class="fields">
            <label>School limit (MiB)<input name="quota" type="number" min="1" max="10000000" placeholder="No limit"></label>
            <label>Warn at (%)<input name="warning" type="number" required min="1" max="100"></label>
            <label>Single upload (MiB)<input name="upload" type="number" required min="1" max="12"></label>
            <label>Keep unused copies (days)<input name="retention" type="number" required min="1" max="3650"></label>
            <label>Video uploads<select name="video"><option value="yes">Allowed</option><option value="no">Disabled</option></select></label>
          </div>
          <p>Only managed files are counted. Earlier uploads and database documents are excluded. School records are never deleted by this setting.</p>
          <button class="pill">Save storage settings</button>
        </form>
        <button type="button" class="pill" id="storageClose">Close</button>
      </dialog>
      <dialog id="editContract" aria-labelledby="schoolName">
        <h3 id="schoolName"></h3>
        <form id="contractForm">
          <div class="fields">
            <label>Plan name<input name="plan" required minlength="2" maxlength="64"></label>
            <label>Type<select name="type"><option>Subscription</option><option>Trial</option></select></label>
            <label>Active students<input name="students" type="number" required max="10000000"></label>
            <label>Active campuses<input name="campuses" type="number" required max="100000"></label>
            <label>Valid through (India)<input name="expiry" type="date" required></label>
          </div>
          <h4>Capacity policy</h4>
          <p>Limits apply immediately. Expiry stops additions and reactivations, not existing access. Saving pauses automatic billing until you review and enable rates again.</p>
          <p role="status" id="planError"></p>
          <div class="row"><button class="pill" type="button" id="cancelPlan">Cancel</button><button class="pill" id="savePlan">Save subscription</button></div>
        </form>
      </dialog>
    </article>`});
  const el=id=>document.getElementById(id);
  const form=el('contractForm'),dialog=el('editContract'),status=el('planStatus');
  let current,page=1,search='',sequence=0;
  async function api(action,data) {
    const response=await window.GGShell.platformFetch(shell.api('/licenses/'+action),{
      method:'POST',headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify(data)
    });
    const result=await response.json();
    if (!result.ok) throw new Error(result.error || 'Unable to load subscriptions.');
    return result;
  }
  const panel=el('billingPanel'),rateForm=el('rateForm'),fields=rateForm.elements;
  const money=paise=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(paise)/100);
  let billingSchool,billingData,busy=false;
  const paise=name=>Math.round(fields[name].valueAsNumber*100);
  function estimate() {
    const amount=paise('student')*billingSchool.students;
    el('estimate').textContent=Number.isFinite(amount)?billingSchool.students+' active students: '+money(amount)+' per month before setup and maintenance.':'';
    el('generateBill').disabled=true;
  }
  rateForm.oninput=estimate;
  function showBilling() {
    const {rates,bills,mode}=billingData;
    el('paymentMode').textContent='Payments: '+mode.toUpperCase()+(billingSchool.trial?' | Trial: billing unavailable.':'');
    for (const key of ['setup','student','annual']) fields[key].value=(rates?.[key]||0)/100;
    fields.enabled.checked=Boolean(rates?.enabled);
    estimate();
    el('generateBill').disabled=!rates?.enabled;
    el('bills').replaceChildren();
    for (const bill of bills) {
      const entry=document.createElement('div');
      entry.className='entry';
      const heading=document.createElement('strong');
      heading.textContent=bill.period.slice(0,7)+' | '+bill.plan+' | '+money(bill.total)+' | '+
        (bill.paid?'Paid':Number(bill.total)===0?'No charge':bill.status?mode+' / '+bill.status:'Unpaid');
      const detail=document.createElement('p');
      detail.textContent=bill.students+' students at '+money(bill.student)+' + setup '+money(bill.setup)+' + maintenance '+money(bill.annual);
      entry.append(heading,detail);
      if (!bill.paid && Number(bill.total)>=100 && mode!=='disabled' && bill.status!=='paid') {
        const actions=document.createElement('div');
        actions.className='row';
        const check=document.createElement('button');
        check.className='pill';
        check.textContent=bill.url?'Check payment':'Create '+mode+' link';
        check.onclick=()=>requestBilling('checkout',{bill:bill.id,expectedMode:mode});
        actions.append(check);
        if (bill.url && bill.status==='created') {
          const open=document.createElement('a');
          open.href=bill.url;
          open.target='_blank';
          open.rel='noopener noreferrer';
          open.textContent='Open '+mode+' checkout';
          const copy=document.createElement('button');
          copy.className='pill';
          copy.textContent='Copy link';
          copy.onclick=async()=>{
            try { await navigator.clipboard.writeText(bill.url);copy.textContent='Copied'; }
            catch { el('billingStatus').textContent='Open checkout and copy the address.'; }
          };
          actions.append(open,copy);
        }
        entry.append(actions);
      }
      el('bills').append(entry);
    }
  }
  async function requestBilling(action,extra={}) {
    if (busy) return;
    busy=true;
    el('billingFields').disabled=el('closeBilling').disabled=true;
    el('billingStatus').textContent='Working...';
    try {
      billingData=await api(action,{institutionId:billingSchool.id,...extra});
      showBilling();
      el('billingStatus').textContent=action==='rates'?'Rates saved.':billingData.bills.length?'Latest bills':'No bills yet.';
    } catch(error) { el('billingStatus').textContent=error.message; }
    finally {
      busy=false;
      el('billingFields').disabled=!billingData || billingSchool.trial;
      el('closeBilling').disabled=false;
    }
  }
  function openBilling(row) {
    billingSchool=row;
    billingData=null;
    el('billingSchool').textContent=row.name+' | '+row.code;
    el('bills').replaceChildren();
    el('paymentMode').textContent=el('estimate').textContent='';
    rateForm.reset();
    panel.showModal();
    requestBilling('billing');
  }
  panel.oncancel=event=>{if(busy) event.preventDefault();};
  el('closeBilling').onclick=()=>panel.close();
  el('generateBill').onclick=()=>requestBilling('generate');
  rateForm.onsubmit=event=>{
    event.preventDefault();
    requestBilling('rates',{version:billingData.rates?.version||0,contractVersion:billingSchool.version,
      enabled:fields.enabled.checked,student:paise('student'),setup:paise('setup'),annual:paise('annual')});
  };
  const storage=el('storageDialog'),policy=el('storageForm');
  let selected,version;
  el('storageClose').onclick=()=>storage.close();
  const mib=n=>(n/1048576).toLocaleString('en-IN',{maximumFractionDigits:2})+' MiB';
  async function storageReport(row,settings){
    const summary=el('storageSummary'),groups=el('storageGroups'),meter=el('storageMeter');
    if(!settings){
      selected=row;
      policy.hidden=meter.hidden=true;
      groups.replaceChildren();
      el('storageSchool').textContent='Storage: '+row.name;
      storage.showModal();
    }
    policy.inert=true;
    summary.textContent=settings?'Saving...':'Loading...';
    try{
      const result=await api('storage',{institutionId:row.id,settings});
      if(selected!==row||!storage.open)return;
      const {used,estimate,settings:d}=result;
      version=d.version;
      const percent=d.quota?100*used/(1048576*d.quota):0;
      meter.hidden=!d.quota;
      meter.max=100;meter.value=percent;
      const originals=result.groups.reduce((n,item)=>n+item.original,0);
      summary.textContent=(settings?'Saved. ':'')+(percent>=d.warning?'Storage warning. ':'')+
        mib(used)+' stored'+(d.quota?' ('+percent.toFixed(1)+'%)':'')+' from '+mib(originals)+' uploaded.'+
        (estimate==null?'':' Estimated monthly storage: INR '+estimate.toFixed(2)+' before free allowances.');
      groups.replaceChildren();
      for(const item of result.groups){
        const li=document.createElement('li');
        li.textContent=item.kind.replaceAll('-',' ')+': '+item.files+' files, '+mib(item.original)+' before optimization'+
          (item.copies==null?'':' / '+item.copies+' unique, '+mib(item.size)+' including previews');
        groups.append(li);
      }
      for(const k of ['quota','warning','retention','upload'])policy.elements.namedItem(k).value=d[k]??'';
      policy.elements.video.value=d.video?'yes':'no';
      policy.hidden=false;
    }catch(e){if(selected===row)summary.textContent=e.message;}
    finally{if(selected===row)policy.inert=false;}
  }
  policy.onsubmit=e=>{
    e.preventDefault();
    const f=policy.elements;
    storageReport(selected,{version,quota:f.quota.value?f.quota.valueAsNumber:null,warning:f.warning.valueAsNumber,
      retention:f.retention.valueAsNumber,upload:f.upload.valueAsNumber,video:f.video.value==='yes'});
  };
  function edit(row) {
    current=row;
    el('schoolName').textContent=row.name+' | '+row.code;
    el('planError').textContent='';
    const fields=form.elements;
    fields.plan.value=row.plan||'';
    fields.type.value=row.trial?'Trial':'Subscription';
    fields.expiry.value=row.expiry||'';
    for (const [field,limit] of [['students','studentLimit'],['campuses','campusLimit']]) {
      fields[field].min=Math.max(1,row[field]);
      fields[field].value=row[limit]||'';
    }
    dialog.showModal();
  }
  function render(row) {
    const line=document.createElement('div');
    line.className='contract';
    const school=document.createElement('strong');
    school.textContent=row.name;
    const details=document.createElement('small');
    details.textContent=row.code+' | '+(row.plan?(row.trial?'Trial: ':'')+row.plan:'No plan');
    school.append(details);
    line.append(school);
    for (const [label,used,limit] of [['Students',row.students,row.studentLimit],['Campuses',row.campuses,row.campusLimit]]) {
      const meter=document.createElement('span');
      meter.textContent=label+' '+used+' / '+(limit||'Unlimited');
      if (limit) {
        const bar=document.createElement('progress');
        bar.max=limit;
        bar.value=used;
        bar.setAttribute('aria-label',label);
        meter.append(bar);
      }
      line.append(meter);
    }
    const expiry=document.createElement('span');
    expiry.textContent=row.expiry||'No expiry';
    if (row.days!==null && row.days<=30) {
      expiry.className='due';
      const note=document.createElement('small');
      note.textContent=row.days<0?'Expired':row.days===0?'Expires today':row.days+' days left';
      expiry.append(note);
    }
    const button=document.createElement('button');
    button.className='pill';
    button.textContent=row.plan?'Edit or renew':'Assign plan';
    button.onclick=()=>edit(row);
    const actions=document.createElement('div');
    actions.className='row';
    actions.append(button);
    const usage=document.createElement('button');
    usage.className='pill';usage.textContent='Storage';
    usage.onclick=()=>storageReport(row);
    actions.append(usage);
    if (row.plan) {
      const billing=document.createElement('button');
      billing.className='pill';
      billing.textContent='Billing';
      billing.onclick=()=>openBilling(row);
      actions.append(billing);
    }
    line.append(expiry,actions);
    return line;
  }
  async function load(target) {
    const ticket=++sequence;
    status.textContent='Loading...';
    try {
      const result=await api('list',{page:target,search});
      if (ticket!==sequence) return;
      page=target;
      el('contracts').replaceChildren(...result.rows.map(render));
      el('planPrev').disabled=page===1;
      el('planNext').disabled=!result.more;
      el('planPage').textContent='Page '+page;
      status.textContent=result.rows.length?'':'No institutions found.';
    } catch(error) { status.textContent=error.message; }
  }
  el('cancelPlan').onclick=()=>dialog.close();
  dialog.oncancel=event=>{if(el('savePlan').disabled) event.preventDefault();};
  form.onsubmit=async event=>{
    event.preventDefault();
    const f=form.elements;
    el('cancelPlan').disabled=el('savePlan').disabled=true;
    try {
      await api('save',{institutionId:current.id,version:current.version,plan:f.plan.value,trial:f.type.value==='Trial',
        expiry:f.expiry.value,studentLimit:f.students.valueAsNumber,campusLimit:f.campuses.valueAsNumber});
      dialog.close();
      await load(page);
      if (!status.textContent) status.textContent='Subscription saved.';
    } catch(error) { el('planError').textContent=error.message; }
    finally { el('cancelPlan').disabled=el('savePlan').disabled=false; }
  };
  el('planPrev').onclick=()=>load(page-1);
  el('planNext').onclick=()=>load(page+1);
  el('planSearch').onsubmit=event=>{event.preventDefault();search=el('planQuery').value.trim();load(1);};
  await shell.boot();
  await load(1);
})();
