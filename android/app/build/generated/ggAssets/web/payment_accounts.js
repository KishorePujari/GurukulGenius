(async function(){
  'use strict';
  const shell=window.GGShell;
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  shell.mountPage({title:'Payment Accounts',activeNav:'payment_accounts',contentHtml:`
    <section class="schedule registry" id="routeRoot">
      <article class="dash-card">
        <div class="line"><h2>Payment Accounts</h2><button class="pill" id="routeReload">Refresh</button></div>
        <div class="fields">
          <label hidden>Institution<select id="routeSchool"></select></label>
          <label hidden>Campus<select id="routeCampus"></select></label>
        </div>
        <p id="routeStatus" role="status" class="status"></p>
        <div class="records" id="routeAccounts"></div>
        <div id="merchantSetup" hidden>
          <p id="merchantHint"></p>
          <details id="merchantAdd">
            <summary class="pill">Add Razorpay account</summary>
            <form id="merchantForm" autocomplete="off">
              <p>Verify the API key without charging anyone. A different administrator must approve this account before routing fees.</p>
              <div class="fields">
                <label>Account alias<input name="name" autocapitalize="none" data-no-autocase data-no-normalize required placeholder="transport" maxlength="40" pattern="[a-z]([a-z0-9_]|-){0,39}" title="Lowercase letters, digits, underscores or hyphens. Start with a letter."></label>
                <label>Razorpay Key ID<input name="key" required placeholder="rzp_test_..." spellcheck="false" autocapitalize="none"></label>
                <label>Key secret<input name="secret" required type="password" minlength="8" maxlength="256" autocomplete="new-password"></label>
                <label>Separate webhook secret<input name="webhook" required type="password" minlength="16" maxlength="256" autocomplete="new-password"></label>
              </div>
              <div class="line"><output id="merchantMode"></output>
                <button class="pill" type="reset">Cancel</button>
                <button class="pill primary">Verify and submit</button></div>
            </form>
          </details>
        </div>
      </article>
      <article class="dash-card" id="routeEditor" hidden>
        <h3>Propose a routing change</h3>
        <p>Use the exact fee component name, or leave it blank for a default. A second administrator must approve each change.</p>
        <form id="routeForm">
          <div class="fields">
            <label>Applies to<select id="routeScope"></select></label>
            <label>Fee category<input maxlength="80" id="routeCategory" list="routeNames" placeholder="All categories"></label>
            <datalist id="routeNames"></datalist>
            <label>Destination<select id="routeDestination" required></select></label>
          </div>
          <div class="line"><output id="routePreview"></output><button class="pill primary">Send for approval</button></div>
        </form>
      </article>
      <article class="dash-card" id="routeBoard" hidden>
        <h3>Routing rules</h3>
        <p>Campus category takes priority, followed by campus default, institution category and institution default.
          An invoice requiring different accounts cannot be paid online.</p>
        <div class="records" id="routeRules"></div>
      </article>
    </section>`});
  await shell.boot();
  const school=$('routeSchool'),campus=$('routeCampus'),scope=$('routeScope'),category=$('routeCategory'),
    dest=$('routeDestination'),status=$('routeStatus'),rules=$('routeRules'),root=$('routeRoot');
  let data;
  const form=$('merchantForm'),key=form.elements.namedItem('key');
  key.oninput=()=>{$('merchantMode').textContent=key.value.startsWith('rzp_live_')?'Live payments':key.value.startsWith('rzp_test_')?'Test only':'';};
  form.onreset=()=>{$('merchantAdd').open=false;$('merchantMode').textContent='';};
  form.onsubmit=e=>{
    e.preventDefault();
    const values=Object.fromEntries(new FormData(form));
    const live=values.key.startsWith('rzp_live_');
    if(live&&!confirm('Submit a LIVE Razorpay account for '+label(school)+'? Verify the settlement account before approval.')) return;
    form.reset();
    load(2,()=>request('register',{...values,allowLive:live}));
  };
  $('routeAccounts').onclick=e=>{
    const {action,id}=e.target.dataset;
    if(!action) return;
    const prompt=action==='retire'?'Permanently remove these credentials? The alias cannot be reused.':
      action==='activate'?'Have you verified this merchant and settlement account for '+label(school)+'?':'Reject and delete these credentials?';
    if(confirm(prompt)) load(2,()=>request(action,{id}));
  };
  const label=el=>el.selectedOptions[0]?.text||'';
  const names={blocked:'Block online payment',inherit:'Remove override'};
  function fill(el,rows,value){
    el.replaceChildren(...rows.map(r=>new Option(r.name,r.id)));
    el.parentElement.hidden=rows.length<2;
    if(!rows.length) throw Error('No accessible institution or campus.');
    if(rows.some(x=>x.id===value)) el.value=value;
  }
  async function request(action,extra={}){
    const res=await fetch(shell.api('/fees/accounts/'+action),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'
    },body:JSON.stringify({institutionId:school.value||undefined,campusId:campus.value||undefined,...extra})});
    const out=await res.json();
    if(!out.ok) throw Error(out.error||'Unable to update payment accounts.');
    return out;
  }
  function preview(){
    const name=category.value.trim().replace(/\s+/g,' ').toLowerCase();
    const find=(local,key)=>data.rules.find(r=>r.state==='Active'&&r.merchant!=='inherit'&&!!r.campus===local&&r.category===key);
    const rule=find(true,name)||find(true,'')||find(false,name)||find(false,'');
    const current=rule?(rule.available&&rule.merchant!=='blocked'?rule.merchant:'Blocked'):
      data.accounts.some(x=>x.name==='legacy')?'legacy':'Not configured';
    $('routePreview').textContent='Current destination at '+label(campus)+': '+current;
  }
  function render(){
    $('merchantSetup').hidden=!data.global;
    $('merchantAdd').hidden=!data.vaultReady;
    $('merchantHint').textContent=data.vaultReady?
      'Use the public gateway URL with this webhook path: /v1/fees/payment-callback/'+school.value:
      'The deployment administrator must configure FEE_CREDENTIAL_KEY once to enable credential storage.';
    $('routeAccounts').innerHTML=data.accounts.map(a=>`<div class="record">
      <div class="identity"><strong>${esc(a.name)}</strong><small>Razorpay / ${a.suffix?'Key ending '+esc(a.suffix):'Server configuration'}</small></div>
      <strong>${a.mode==='live'?'Live':'Test only'}</strong>
      ${a.id?'<button class="pill" data-action="retire" data-id="'+esc(a.id)+'">Retire</button>':''}</div>`).join('')||
      '<p>No active accounts for this institution.</p>';
    for(const a of data.pending||[]) $('routeAccounts').insertAdjacentHTML('beforeend',`<div class="record">
      <div class="identity"><strong>${esc(a.name)} / ${esc(a.mode)}</strong><small>Key ending ${esc(a.suffix)} / Pending approval</small></div>
      ${a.reviewable?`<button class="pill" data-action="decline" data-id="${esc(a.id)}">Reject</button>
        <button class="pill primary" data-action="activate" data-id="${esc(a.id)}">Activate</button>`:'Awaiting another administrator'}</div>`);
    scope.replaceChildren(new Option(label(campus)+' (campus)','campus'));
    if(data.global) scope.add(new Option(label(school)+' (institution)','institution'));
    category.value='';
    const categories=new Set(['Giving',...data.categories.map(x=>x.name)]);
    $('routeNames').replaceChildren(...Array.from(categories,name=>new Option(name,name)));
    dest.replaceChildren(new Option('Choose an account',''),...data.accounts.map(a=>new Option(a.name+' / '+a.mode,a.name)),
      ...Object.entries(names).map(([id,text])=>new Option(text,id)));
    rules.innerHTML=data.rules.map(r=>`<div class="record">
      <div class="identity"><strong>${esc(r.category||'All categories')}</strong>
        <small>${esc(r.campus?label(campus):label(school)+' (institution)')}</small></div>
      <div class="identity"><strong>${esc(Object.hasOwn(names,r.merchant)?names[r.merchant]:r.merchant)}</strong>
        <small>${esc(r.state)}${r.available?'':' / Account unavailable or changed'}</small></div>
      ${r.state==='Pending'?(r.reviewable?`<div class="line">
        <button class="pill" data-action="reject" data-id="${esc(r.id)}">Reject</button>
        <button class="pill primary" data-action="approve" data-id="${esc(r.id)}" ${r.available?'':'disabled'}>Approve</button></div>`:
        '<small>Awaiting another administrator</small>'):''}</div>`).join('')||'<p>No custom rules yet.</p>';
    preview();
    $('routeEditor').hidden=$('routeBoard').hidden=false;
  }
  async function load(level,change){
    if(root.inert) return;
    root.inert=true;
    status.textContent='Loading payment accounts...';
    try{
      if(change) await change();
      form.reset();
      $('merchantSetup').hidden=true;
      $('routeEditor').hidden=$('routeBoard').hidden=true;
      $('routeAccounts').replaceChildren();
      if(level===0) fill(school,(await request('schools')).schools,school.value||shell.getActiveProfile()?.tenantId);
      if(level<=1) fill(campus,(await request('campuses')).campuses,campus.value||shell.getActiveProfile()?.campusId);
      data=await request('list');
      render();
      status.textContent=change?'Change recorded.':label(school)+' / '+label(campus);
    }catch(e){status.textContent=e.message;}
    finally{root.inert=false;}
  }
  school.onchange=()=>load(1);
  campus.onchange=()=>load(2);
  $('routeReload').onclick=()=>load(0);
  category.oninput=preview;
  $('routeForm').onsubmit=e=>{
    e.preventDefault();
    load(2,()=>request('propose',{category:category.value,institution:scope.value==='institution',merchant:dest.value}));
  };
  rules.onclick=e=>{
    const {action,id}=e.target.dataset;
    if(action&&confirm(e.target.textContent+' this routing change? Existing checkouts will keep their original account.'))
      load(2,()=>request(action,{id}));
  };
  await load(0);
})();
