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
      <p>Use one worksheet with up to 500 rows (1 MB). Keep codes as text, use 10-digit mobiles and remove formulas. Existing records will not be changed.</p>
      <p>${staff?'Select category and employment type from the template lists.':'Use the current academic year’s class and section names. Enter at least one parent’s name and mobile. Siblings may share a number.'} Last name is optional. This creates records, not logins.</p>
      <div class="batch-line">
        <label id="batchCampusLabel">Campus<select id="batchCampus"></select></label>
        <button class="pill" id="batchTemplate">Download template</button>
      </div>
      <div class="batch-line">
        <label>Completed workbook<input id="batchFile" type="file" accept=".xlsx"></label>
        <button class="pill" id="batchPreview">Preview</button>
      </div>
    </div>
    <p role="status" id="batchStatus"></p>
    <section id="batchReview" hidden>
      <div class="batch-list" tabindex="0" aria-label="Import preview">
        <table><thead><tr><th>Row</th><th>Code</th><th>Name</th><th>${staff?'Employment':'Class / section / roll'}</th><th>Mobile</th><th>Validation</th></tr></thead>
          <tbody id="batchRows"></tbody></table>
      </div>
      <button id="batchConfirm" class="pill batch-primary" hidden></button>
    </section>
    <details><summary>Recent imports for this campus</summary><ul id="batchHistory"></ul></details>`;
  document.body.append(dialog);
  const el = id=>dialog.querySelector('#batch'+id);
  const campus = el('Campus'), status = el('Status'), file = el('File');
  let institutionId, pending, busy = false, generation = 0;
  async function api(action,body={}) {
    const shell = window.GGShell;
    const response = await fetch(shell.api('/people-import/'+action),{
      method:'POST',headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({kind,institutionId,campusId:action==='options'?undefined:campus.value,...body})
    });
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || 'Unable to complete import.');
    return result;
  }
  function clear() {
    pending = null;
    el('Review').hidden = el('Confirm').hidden = true;
    el('Rows').replaceChildren();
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
  async function recent() {
    const ticket = ++generation;
    el('History').replaceChildren();
    if (!campus.value) return;
    try {
      const {rows} = await api('history');
      if (ticket!==generation) return;
      el('History').textContent = rows.length?'':'No imports yet.';
      for (const row of rows) {
        const item = document.createElement('li');
        item.textContent = new Date(row.imported).toLocaleString()+' | '+row.count+' records | '+row.id.slice(0,8);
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
      recent();
    });
  };
  dialog.oncancel = event=>{if (busy) event.preventDefault();};
  el('Close').onclick = ()=>dialog.close();
  dialog.onclose = ()=>{generation++;clear();file.value='';};
  campus.onchange = ()=>{clear();file.value='';recent();};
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
      for (const row of result.preview) {
        const tr = document.createElement('tr');
        if (row.errors.length) tr.className = 'batch-error';
        [row.line,row.code,row.name,row.detail,row.contacts.join(', '),row.errors.join('; ')||'Ready'].forEach((value,i)=>{
          const td = document.createElement('td');
          td.dataset.label = headers[i];
          td.textContent = value;
          tr.append(td);
        });
        fragment.append(tr);
      }
      el('Rows').replaceChildren(fragment);
      el('Review').hidden = false;
      const count = result.preview.length;
      status.textContent = result.school+' | '+result.campus+' | '+count+' rows. '+(result.invalid
        ? result.invalid+' need correction. Fix the workbook and preview again. Nothing was imported.'
        : 'Ready to import. Confirm within 15 minutes.');
      if (result.jobId) {
        pending = {jobId:result.jobId,file:data};
        el('Confirm').textContent = 'Confirm import of '+count+' records';
        el('Confirm').hidden = false;
      }
      status.scrollIntoView({block:'nearest'});
    });
  };
  el('Confirm').onclick = ()=>run('Importing records...',async ()=>{
    const result = await api('confirm',pending);
    clear();
    file.value = '';
    status.textContent = result.count+' records imported. Reference: '+result.jobId.slice(0,8);
    recent();
    reload.click();
  });
  return enabled=>{trigger.hidden=!enabled;trigger.style.display=enabled?'':'none';};
};
