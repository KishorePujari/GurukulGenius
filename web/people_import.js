window.attachPeopleImport = function (kind,add,school,filter,reload) {
  const staff = kind==='staff';
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'pill';
  trigger.textContent = 'Import Excel';
  trigger.hidden = true;
  add.after(trigger);
  const dialog = document.createElement('dialog');
  dialog.className = 'people-import';
  dialog.setAttribute('aria-labelledby','batchTitle');
  dialog.innerHTML = `
    <div class="batch-line">
      <h2 id="batchTitle">Import ${staff?'staff':'students and parents'}</h2>
      <button class="pill" id="batchClose">Close</button>
    </div>
    <p id="batchTarget"></p>
    <div id="batchInputs" hidden>
      <p>Use up to 500 rows (1 MB). Keep codes as text, use 10-digit mobiles and remove formulas. Match by ${staff?'employee code':'admission number'}. Existing records change only if you approve them.</p>
      <p>${staff?'Choose category, employment type and role from the lists.':'Leave Section blank only for classes without sections. Include at least one parent name and mobile. Siblings may share a parent. Use YYYY-MM-DD for dates.'}</p>
      <div class="batch-line">
        <label id="batchCampusLabel">Campus<select id="batchCampus"></select></label>
        <label hidden id="batchBoardLabel">Board<select id="batchBoard"></select></label>
        <label hidden id="batchMethodLabel">After import<select id="batchMethod"></select></label>
        <button class="pill" id="batchTemplate">Download template</button>
      </div>
      <div class="batch-line">
        <label>Completed workbook<input id="batchFile" type="file" accept=".xlsx"></label>
        <button class="pill" id="batchPreview">Preview</button>
      </div>
    </div>
    <p role="status" id="batchStatus"></p>
    <section id="batchReview" hidden>
      <div class="batch-line">
        <label>Show rows<select id="batchFilter"><option value="">All rows</option><option>New</option><option>Modified</option><option>Conflict</option><option>Unchanged</option></select></label>
        <span id="batchSelection" aria-live="polite"></span>
      </div>
      <div class="batch-list" tabindex="0" aria-label="Import preview">
        <table><thead><tr><th>Row</th><th>Code</th><th>Name</th><th>${staff?'Employment':'Class / section / roll'}</th><th>Mobile</th><th>Validation</th></tr></thead>
          <tbody id="batchRows"></tbody></table>
      </div>
      <button id="batchConfirm" class="pill batch-primary" hidden></button>
      <button id="batchErrors" class="pill" hidden>Download row errors</button>
    </section>
    <section id="batchLinks" hidden></section>
    <details><summary>Recent imports for this campus</summary><ul id="batchHistory"></ul></details>`;
  document.body.append(dialog);
  const el = id=>dialog.querySelector('#batch'+id);
  const campus = el('Campus'), status = el('Status'), file = el('File');
  let institutionId, pending, busy = false, generation = 0;
  const method=el('Method'),board=el('Board');
  async function api(action,body={}) {
    const shell = window.GGShell;
    const response = await fetch(shell.api('/people-import/'+action),{
      method:'POST',headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({kind,institutionId,campusId:action==='options'?undefined:campus.value,
        ...(['template','preview','confirm'].includes(action)?{method:method.value||'NONE',boardId:board.value||undefined}:{}),...body})
    });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Unable to complete import.');
    return result;
  }
  function clear() {
    pending = null;
    el('Links').replaceChildren();
    el('Links').hidden=el('Errors').hidden=true;
    el('Errors').onclick=null;
    el('Review').hidden = el('Confirm').hidden = true;
    el('Rows').replaceChildren();
    el('Filter').onchange=null;
    el('Filter').value='';
    status.textContent = '';
  }
  async function run(text,fn) {
    if (busy) return;
    busy = true;
    dialog.querySelectorAll('button,input,select').forEach(node=>node.disabled=true);
    status.textContent = text;
    try { await fn(); }
    catch (err) { status.textContent = err.message; }
    finally {
      busy = false;
      dialog.querySelectorAll('button,input,select').forEach(node=>node.disabled=false);
    }
  }
  async function recent(configure=true) {
    const ticket = ++generation;
    el('History').replaceChildren();
    if(configure){
      method.replaceChildren();board.replaceChildren();
      el('BoardLabel').hidden=el('MethodLabel').hidden=true;
    }
    if (!campus.value) return;
    try {
      const {rows,settings,activationPage} = await api('history');
      if (ticket!==generation) return;
      if(configure&&settings){
        const labels={NONE:'Import records only',MANUAL:'Prepare private links',SMS:'Send activation SMS'};
        const canShare=activationPage||location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname);
        for(const m of settings.methods)if(m!=='MANUAL'||canShare)method.add(new Option(labels[m],m));
        method.value=settings.method==='MANUAL'&&!canShare?'NONE':settings.method;
        el('MethodLabel').hidden=method.options.length<2;
        el('Target').textContent=settings.school+' / '+settings.campus+
          (!canShare&&settings.methods.includes('MANUAL')?' · Open the secure school website to prepare private links.':'');
        if(settings.boards.length>1)board.add(new Option('Choose board',''));
        for(const b of settings.boards)board.add(new Option(b.name,b.id));
        el('BoardLabel').hidden=settings.boards.length<2;
      }
      el('History').textContent = rows.length?'':'No imports yet.';
      for (const row of rows) {
        const item = document.createElement('li');
        item.textContent = new Date(row.imported).toLocaleString()+' | '+(row.count-(row.updated||0))+' new, '+(row.updated||0)+' updated, '+(row.skipped||0)+' skipped, '+(row.conflicts||0)+' conflicts, '+(row.invited||0)+' invitations';
        el('History').append(item);
      }
    } catch { if (ticket===generation) el('History').textContent = 'History unavailable.'; }
  }
  trigger.onclick = ()=>{
    clear();
    institutionId = school.value || window.GGShell.getActiveProfile()?.tenantId;
    el('Inputs').hidden = true;
    el('Target').textContent = '';
    el('History').replaceChildren();
    dialog.showModal();
    run('Checking access...',async ()=>{
      const {campuses} = await api('options');
      if (!campuses.length) throw new Error('No active campus is available for import.');
      campus.replaceChildren(...campuses.map(c=>new Option(c.name,c.id)));
      if (campuses.length>1) {
        campus.prepend(new Option('Choose a campus',''));
        campus.value = filter.value || '';
      }
      el('CampusLabel').hidden = campuses.length===1;
      el('Target').textContent = campuses[0].school+(campuses.length===1?' | '+campuses[0].name:'');
      el('Inputs').hidden = false;
      status.textContent = '';
      await recent();
    });
  };
  dialog.oncancel = event=>{if (busy) event.preventDefault();};
  el('Close').onclick = ()=>dialog.close();
  dialog.onclose = ()=>{generation++;clear();file.value='';};
  campus.onchange = ()=>{clear();file.value='';run('Checking campus...',async()=>{await recent();status.textContent='';});};
  board.onchange=()=>{clear();file.value='';};
  method.onchange=clear;
  file.onchange = clear;
  el('Template').onclick = ()=>run('Preparing workbook...',async ()=>{
    if (!campus.value) throw new Error('Choose a campus first.');
    const result = await api('template');
    const link = document.createElement('a');
    link.href = 'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,'+result.file;
    link.download = staff?'Staff.xlsx':'Students-and-parents.xlsx';
    link.click();
    status.textContent = '';
  });
  el('Preview').onclick = ()=>{
    clear();
    run('Validating rows...',async ()=>{
      if (!campus.value) throw new Error('Choose a campus first.');
      const selected = file.files[0];
      if (!selected || !/\.xlsx$/i.test(selected.name) || selected.size>1048576) throw new Error('Choose an .xlsx file up to 1 MB.');
      const data = await new Promise((resolve,reject)=>{
        const reader = new FileReader();
        reader.onload = ()=>resolve(reader.result.split(',')[1]);
        reader.onerror = ()=>reject(new Error('Unable to open the file.'));
        reader.readAsDataURL(selected);
      });
      const result = await api('preview',{file:data});
      const headers = Array.from(dialog.querySelectorAll('th'),th=>th.textContent);
      const fragment = document.createDocumentFragment();
      const approved=new Set();
      const totals=result.totals;
      function selection(){
        const count=totals.New+approved.size;
        el('Selection').textContent=totals.New+' new and '+approved.size+' approved changes selected across all rows.';
        el('Confirm').hidden=!result.jobId||!count;
        el('Confirm').textContent=(approved.size?'Apply '+count+' selected '+(count===1?'row':'rows'):'Import '+count+' new '+(count===1?'record':'records')+' only')+
          (result.invites?(method.value==='SMS'?' and send SMS':' and prepare links'):'');
      }
      for (const row of result.preview) {
        const tr = document.createElement('tr');
        tr.dataset.status=row.status;
        if (row.errors.length) tr.className = 'batch-error';
        [row.line,row.code,row.name,row.detail,row.contacts.join(', '),[row.status,...row.errors].join(': ')].forEach((value,i)=>{
          const td = document.createElement('td');
          td.dataset.label = headers[i];
          td.textContent = value;
          tr.append(td);
        });
        if(row.status==='Modified'){
          const cell=tr.lastElementChild;
          for(const change of row.changes){
            const detail=document.createElement('div');
            detail.textContent=change.field+': '+(change.before||'(empty)')+' → '+(change.after||'(empty)');
            cell.append(detail);
          }
          const label=document.createElement('label'),check=document.createElement('input');
          label.className='batch-approve';
          check.type='checkbox';
          check.setAttribute('aria-label','Approve changes to '+row.code+' on row '+row.line);
          check.onchange=()=>{
            if(check.checked)approved.add(row.line);else approved.delete(row.line);
            selection();
          };
          label.append(check,'Approve changes');cell.append(label);
        }
        fragment.append(tr);
      }
      el('Rows').replaceChildren(fragment);
      el('Filter').onchange=()=>{
        for(const row of el('Rows').children)row.hidden=!!el('Filter').value&&row.dataset.status!==el('Filter').value;
      };
      el('Review').hidden = false;
      if(result.invalid){
        el('Errors').hidden=false;
        el('Errors').onclick=()=>{
          const report=result.preview.filter(r=>r.errors.length).map(r=>'Row '+r.line+': '+r.errors.join('; ')).join('\n');
          const link=document.createElement('a');
          link.href=URL.createObjectURL(new Blob([report],{type:'text/plain'}));
          link.download='Import-errors.txt';link.click();
          setTimeout(()=>URL.revokeObjectURL(link.href),1000);
        };
      }
      status.textContent=result.school+' | '+result.campus+' | '+totals.New+' new, '+totals.Unchanged+' unchanged, '+
        totals.Modified+' modified, '+totals.Conflict+' conflicts. '+(totals.Conflict?'Conflicts are excluded. ':'')+
        (result.jobId?'Confirm within 15 minutes. '+result.invites+' new invitations.':'Nothing to import.');
      if(result.jobId)pending={jobId:result.jobId,file:data,approved};
      selection();
      status.scrollIntoView({block:'nearest'});
    });
  };
  el('Confirm').onclick = ()=>run('Importing records...',async ()=>{
    const result = await api('confirm',{...pending,approved:[...pending.approved]});
    clear();
    file.value = '';
    status.textContent = (result.replayed?'Already completed. ':'')+result.created+' created, '+result.updated+' updated, '+
      result.skipped+' skipped, '+result.conflicts+' conflicts.'+(result.invited?' '+result.invited+' invitations prepared.':'');
    if(result.links?.length){
      const box=el('Links');
      box.hidden=false;
      box.textContent='Verify each recipient before sharing privately. Links are shown once and expire in 48 hours. Use User Invitations to replace a lost link.';
      for(const item of result.links){
        const row=document.createElement('p'),copy=document.createElement('button');
        row.textContent=item.name+' ('+item.role+', '+item.masked+') ';
        copy.className='pill';copy.textContent='Copy private link';
        copy.onclick=async()=>{
          const url=new URL(result.activationPage||'./activate_user.html',location.href);
          if(url.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(url.hostname)){
            status.textContent='Use the secure school website to share links. Set up the activation web address before importing.';
            return;
          }
          url.hash=item.token;
          try{await navigator.clipboard.writeText(url.href);copy.textContent='Copied';}
          catch{status.textContent='Clipboard unavailable. Use User Invitations to issue a replacement.';}
        };
        row.append(copy);box.append(row);
      }
    }
    recent(false);
    reload.click();
  });
  return enabled=>{trigger.hidden=!enabled;trigger.style.display=enabled?'':'none';};
};
