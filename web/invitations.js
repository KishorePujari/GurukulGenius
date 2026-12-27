(async function () {
  'use strict';
  const shell = window.GGShell;
  shell.mountPage({title:'User Invitations',activeNav:'invitations',contentHtml:`
    <article class="dash-card setup invites">
      <h3>User Invitations</h3>
      <p>Invite staff and families from active school records. Links expire after 48 hours.</p>
      <fieldset id="controls">
        <div class="fields">
          <label hidden>Institution<select id="school"></select></label>
          <label hidden>Campus<select id="campus"></select></label>
          <label>Find a contact<input id="search" type="search" placeholder="Name or role" maxlength="100"></label>
          <label>Invitation status<select id="inviteStatus">
            <option value="">All statuses</option><option>Not invited</option><option>Pending</option>
            <option>Activated</option><option>Linked</option><option>Expired</option><option>Revoked</option>
          </select></label>
        </div>
        <div class="row">
          <button class="pill" id="load">Load</button><button class="pill" id="refresh">Refresh</button>
          <button class="pill" id="prev">Prev</button><span id="page"></span><button class="pill" id="next">Next</button>
        </div>
        <p id="scope"></p>
        <aside hidden id="manage">
          <div class="fields">
            <label class="check"><input type="checkbox" id="all">Select eligible on page</label>
            <label>Delivery<select id="channel"></select></label>
          </div>
          <div class="row">
            <span id="count"></span>
            <button class="pill" id="issue">Invite or replace</button>
            <button class="pill" id="revoke">Revoke pending</button>
          </div>
        </aside>
        <div id="contacts"></div>
      </fieldset>
      <p role="status" id="inviteMessage"></p>
      <dialog id="confirmInvite" aria-labelledby="reviewTitle">
        <h3 id="reviewTitle"></h3><p id="warning"></p>
        <form method="dialog" class="row"><button class="pill" value="cancel" autofocus>Cancel</button><button class="pill" value="yes">Confirm</button></form>
      </dialog>
      <dialog id="manual" aria-labelledby="manualTitle">
        <h3 id="manualTitle">Activation links</h3>
        <p>Share each link privately with its intended recipient. These links cannot be retrieved after closing.</p>
        <p id="local" hidden>Local preview only. Open the hosted HTTPS site to share with other devices.</p>
        <div id="links"></div>
        <form method="dialog"><button class="pill">Close</button></form>
      </dialog>
    </article>`});
  const el = id=>document.getElementById(id);
  const school = el('school'), campus = el('campus'), status = el('inviteMessage');
  let page=1, query='', rows=[], busy=false;
  const choices = new Map();
  const target=new URLSearchParams(location.search);
  const studentId=target.get('studentId');
  if(studentId){
    el('search').closest('label').hidden=true;
    el('controls').before(Object.assign(document.createElement('p'),{
      textContent:'Parent access for the selected student. Siblings sharing a mobile number use the same account.'
    }));
  }
  async function api(action,body) {
    const response = await fetch(shell.api('/invitations/'+action),{
      method:'POST',headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify(body)
    });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Request failed.');
    return result;
  }
  const scope = ()=>({institutionId:school.value,campusId:campus.value});
  function fill(select,items,preferred) {
    select.replaceChildren(...items.map(item=>new Option(item.name,item.id)));
    if (items.some(item=>item.id===preferred)) select.value=preferred;
    select.parentElement.hidden=items.length<=1;
  }
  function sync() {
    const selected = [...choices.values()].filter(input=>input.checked);
    el('count').textContent=selected.length+' selected';
    el('all').checked=selected.length>0 && selected.length===choices.size;
    el('all').indeterminate=selected.length>0 && selected.length<choices.size;
    el('issue').disabled=!selected.length;
    el('issue').textContent=selected.length && rows.filter(r=>choices.get(r.id)?.checked).every(r=>['Pending','Expired'].includes(r.status))
      ? 'Resend with new link' : 'Invite or replace';
    el('revoke').disabled=!selected.length || rows.some(r=>choices.get(r.id)?.checked && r.status!=='Pending');
  }
  el('all').onchange=()=>{
    choices.forEach(input=>input.checked=el('all').checked);
    sync();
  };
  async function run(fn) {
    if (busy) return;
    busy=el('controls').disabled=true;
    status.textContent='Working...';
    try { await fn(); }
    catch(error) {
      el('manage').hidden=true;
      el('contacts').replaceChildren();
      status.textContent=error.message;
    } finally { busy=el('controls').disabled=false; }
  }
  async function load(target) {
    if (!campus.value) throw new Error('No eligible campuses.');
    const result = await api('list',{...scope(),page:target,search:query,status:el('inviteStatus').value,studentId:studentId||undefined});
    rows=result.rows;
    choices.clear();
    page=target;
    el('page').textContent='Page '+page;
    el('prev').disabled=page===1;
    el('next').disabled=!result.more;
    el('scope').textContent=school.selectedOptions[0].text+' | '+campus.selectedOptions[0].text;
    el('manage').hidden=!result.canManage;
    const method=el('channel').value;
    el('channel').replaceChildren(...result.channels.map(code=>new Option(code==='MANUAL'?'Copy private links':code,code)));
    if (result.channels.includes(method)) el('channel').value=method;
    el('contacts').replaceChildren();
    for (const row of rows) {
      const line=document.createElement('label');
      line.className='contact';
      const select=document.createElement('input');
      select.type='checkbox';
      select.disabled=!result.canManage || ['Linked','Activated'].includes(row.status);
      select.onchange=sync;
      if (!select.disabled) choices.set(row.id,select);
      line.append(select);
      for (const value of [row.name,row.role.replaceAll('_',' '),row.masked,row.status+(row.status==='Pending' && row.dispatch?' / '+row.dispatch:'')]) {
        const node=document.createElement(value===row.name?'strong':'small');
        node.textContent=value;
        line.append(node);
      }
      el('contacts').append(line);
    }
    sync();
    status.textContent=rows.length?'':studentId?'No matching parents. Check the selected status and the parent name and mobile in Students.':'No matching contacts. Check mobile numbers and staff role assignments.';
  }
  async function campuses() {
    campus.replaceChildren();
    const result=await api('options',{institutionId:school.value});
    fill(campus,result.campuses,studentId?target.get('campusId'):shell.getActiveProfile()?.campusId);
    if(studentId){
      campus.disabled=true;
      if(campus.value!==target.get('campusId'))throw Error('Campus unavailable.');
    }
    await load(1);
  }
  function showLinks(links) {
    el('links').replaceChildren();
    el('local').hidden=location.protocol==='https:';
    for (const link of links) {
      const line=document.createElement('div');
      line.className='row';
      line.textContent=[link.name,link.role,link.masked].join(' | ');
      const copy=document.createElement('button');
      copy.className='pill';
      copy.textContent='Copy link';
      copy.onclick=async()=>{
        const url=new URL('./activate_user.html',location.href);
        url.hash=link.token;
        try { await navigator.clipboard.writeText(url.href); copy.textContent='Copied'; }
        catch {
          const field=document.createElement('input');
          field.readOnly=true;
          field.value=url.href;
          field.setAttribute('aria-label','Activation link');
          copy.replaceWith(field);
          field.select();
        }
      };
      line.append(copy);
      el('links').append(line);
    }
    el('manual').onclose=()=>el('links').replaceChildren();
    el('manual').showModal();
  }
  function review(action) {
    const items=rows.filter(r=>choices.get(r.id)?.checked).map(({id,version})=>({id,version}));
    if (!items.length) return;
    const dialog=el('confirmInvite');
    el('reviewTitle').textContent=(action==='issue'?'Invite or replace: ':'Revoke: ')+items.length+' | '+el('scope').textContent;
    el('warning').textContent=action==='issue'?'Any previous links for these contacts will stop working. Delivery: '+el('channel').value:'These links will stop working immediately.';
    dialog.returnValue='';
    dialog.onclose=()=>{
      if (dialog.returnValue!=='yes') return;
      run(async()=>{
        const result=await api(action,{...scope(),items,channel:el('channel').value,studentId:studentId||undefined});
        if (result.links.length) showLinks(result.links);
        await load(page);
        status.textContent=items.length+(action==='revoke'?' revoked.':result.links.length?' private links created.':' queued for delivery.');
      });
    };
    dialog.showModal();
  }
  el('issue').onclick=()=>review('issue');
  el('revoke').onclick=()=>review('revoke');
  school.onchange=()=>run(campuses);
  campus.onchange=()=>run(()=>load(1));
  el('load').onclick=()=>{query=el('search').value.trim();run(()=>load(1));};
  el('inviteStatus').onchange=()=>el('load').click();
  el('search').onkeydown=e=>{if(e.key==='Enter') el('load').click();};
  el('refresh').onclick=()=>run(()=>load(page));
  el('prev').onclick=()=>run(()=>load(page-1));
  el('next').onclick=()=>run(()=>load(page+1));
  await run(async()=>{
    await shell.boot();
    const result=await api('schools',{});
    if (!result.schools.length) throw new Error('No eligible schools. Public demo schools cannot issue invitations.');
    fill(school,result.schools,studentId?target.get('institutionId'):shell.getActiveProfile()?.tenantId);
    if(studentId){
      school.disabled=true;
      if(school.value!==target.get('institutionId'))throw Error('School unavailable.');
    }
    await campuses();
  });
})();
