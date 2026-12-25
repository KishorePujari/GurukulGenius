(async function () {
  'use strict';
  const shell = window.GGShell;
  shell.mountPage({title:'Onboard Institution',activeNav:'onboarding',contentHtml:`
    <article class="dash-card setup">
      <h3>Onboard Institution</h3>
      <p id="setupStatus" role="status">Loading setup options...</p>
      <section id="invitePanel" hidden>
        <h3 id="schoolCreated" tabindex="-1"></h3>
        <p>Share privately with the administrator. The single-use link expires in 48 hours and cannot be retrieved later.</p>
        <p id="localWarning" hidden>Local preview only. For remote invitations use the hosted HTTPS site.</p>
        <div class="row">
          <button class="pill" id="copyInvite">Copy activation link</button>
          <button class="pill" id="dismissInvite">Close</button>
        </div>
        <input id="manualLink" aria-label="Activation link" readonly hidden>
      </section>
      <form id="newSchool" hidden>
        <fieldset class="split">
          <div>
            <div class="fields">
              <label>Institution name<input name="name" minlength="2" maxlength="120" required></label>
              <label>Short name<input name="shortName" minlength="2" maxlength="40" required></label>
              <label>Starter template<select name="template" required></select></label>
              <label>Board (optional)<select name="boardId"><option value="">Set up later</option></select></label>
              <label class="wide">Logo (optional, PNG or JPEG up to 3 MB)<input id="schoolLogo" type="file" accept="image/jpeg,image/png"></label>
            </div>
            <h4>Campus address</h4>
            <div class="fields">
              <label>Street address<input name="address" minlength="2" maxlength="200" required></label>
              <label>City<input name="city" minlength="2" maxlength="80" required></label>
              <label>State<input name="state" minlength="2" maxlength="80" required></label>
              <label>PIN code<input name="pin" inputmode="numeric" pattern="[1-9][0-9]{5}" required></label>
            </div>
            <h4>First Super Admin</h4>
            <div class="fields">
              <label>Full name<input name="adminName" minlength="2" maxlength="120" required></label>
              <label>Mobile number<input name="mobile" inputmode="tel" pattern="[0-9]{10,15}" maxlength="15" placeholder="10 to 15 digits" required></label>
            </div>
            <details>
              <summary>Campus and academic year</summary>
              <div class="fields">
                <label class="wide">Campus name<input name="campusName" value="Main Campus" minlength="2" maxlength="120" required></label>
                <label>Starts<input type="date" name="startDate" required></label>
                <label>Ends<input type="date" name="endDate" required></label>
              </div>
            </details>
          </div>
          <aside>
            <img id="schoolMark" width="64" height="64" alt="Institution logo" hidden>
            <h3 id="previewName"></h3>
            <p id="previewCampus"></p>
            <h4>Included in setup</h4>
            <p id="previewClasses"></p>
            <p id="previewSubjects"></p>
            <label class="check"><input name="daily" type="checkbox" checked>Daily attendance</label>
            <h4>Administrator invitation</h4>
            <p>After creation, copy the activation link and send it privately. No SMS will be sent.</p>
            <button class="pill create">Onboard institution</button>
            <div role="status" id="formStatus"></div>
          </aside>
        </fieldset>
      </form>
    </article>
    <article class="dash-card setup">
      <div class="row"><h3>Onboarding history</h3><a class="pill" href="./readiness.html">Institution readiness</a></div>
      <a href="./onboarding.html">Show all invitations</a><div id="schoolHistory"></div>
      <div class="row"><button class="pill" id="previousJobs">Prev</button>
        <span id="jobsPage"></span><button class="pill" id="nextJobs">Next</button></div>
      <div role="status" id="historyStatus"></div>
    </article>`});
  const el = id => document.getElementById(id);
  const form = el('newSchool'), fields = form.elements, status = el('setupStatus');
  let options, requestId, link, page = 1;
  async function api(path, data) {
    const response = await window.GGShell.platformFetch(shell.api('/onboarding/'+path), {
      method:data ? 'POST' : 'GET',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:data ? JSON.stringify(data) : undefined
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || 'Unable to finish setup.');
    return result;
  }
  function preview() {
    const template = options.templates.find(t=>t.code===fields.template.value);
    el('previewName').textContent = fields.namedItem('name').value || template.name;
    el('previewCampus').textContent = fields.campusName.value+' | '+fields.startDate.value+' to '+fields.endDate.value;
    const classes = template.classes;
    el('previewClasses').textContent = classes.length
      ? classes[0]+' to '+classes.at(-1)+' with section A in each class.' : 'Campus and academic year only.';
    el('previewSubjects').textContent = template.subjects.join(', ');
    fields.daily.parentElement.hidden = fields.daily.disabled = !options.daily || !classes.length;
  }
  function defaults() {
    form.reset();
    const now = new Date();
    const year = now.getFullYear() - (now.getMonth()<3 ? 1 : 0);
    fields.startDate.value = year+'-04-01';
    fields.endDate.value = (year+1)+'-03-31';
    requestId = null;
    el('schoolMark').hidden = true;
    preview();
  }
  async function logo(file) {
    if (!file) return;
    if (!['image/png','image/jpeg'].includes(file.type) || file.size>3*1024*1024) throw new Error('Select a JPEG or PNG up to 3 MB.');
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    const scale = Math.min(1,160/Math.max(bitmap.width,bitmap.height));
    canvas.width = Math.max(1,Math.round(bitmap.width*scale));
    canvas.height = Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    return canvas.toDataURL();
  }
  function showInvite(name, token) {
    const url = new URL('./activate_admin.html', location.href);
    url.hash = token;
    link = url.href;
    el('manualLink').hidden = true;
    el('manualLink').value = '';
    el('invitePanel').hidden = false;
    el('localWarning').hidden = location.protocol==='https:';
    el('schoolCreated').textContent = name+' | Invitation ready';
    el('schoolCreated').focus();
  }
  el('copyInvite').onclick = async () => {
    try {
      await navigator.clipboard.writeText(link);
      status.textContent = 'Activation link copied.';
    } catch {
      el('manualLink').hidden = false;
      el('manualLink').value = link;
      el('manualLink').select();
      status.textContent = 'Copy the selected link.';
    }
  };
  el('dismissInvite').onclick = () => {
    link = el('manualLink').value = status.textContent = '';
    el('invitePanel').hidden = true;
  };
  let selectedJob = new URLSearchParams(location.search).get('job');
  async function history(target) {
    try {
      const result = await api('jobs?page='+target+(selectedJob?'&job='+encodeURIComponent(selectedJob):''));
      page = target;
      el('previousJobs').disabled = page===1;
      el('nextJobs').disabled = !result.more;
      el('jobsPage').textContent = 'Page '+page;
      el('schoolHistory').textContent = result.rows.length ? '' : 'No institutions onboarded yet.';
      el('historyStatus').textContent = '';
      for (const job of result.rows) {
        const row = document.createElement('div');
        row.className = 'row entry';
        const label = document.createElement('span');
        label.textContent = [job.name,job.code,new Date(job.created).toLocaleDateString(),job.invitation].join(' | ');
        const linkToSchool = document.createElement('a');
        linkToSchool.className = 'pill';
        linkToSchool.href = './readiness.html?institutionId='+encodeURIComponent(job.institutionId);
        linkToSchool.textContent = 'Check readiness';
        row.append(label,linkToSchool);
        if (job.invitation!=='Activated') {
          const button = document.createElement('button');
          button.className = 'pill';
          button.textContent = 'Replace link';
          button.onclick = async () => {
            if (!button.dataset.confirm) {
              button.dataset.confirm = 'yes';
              button.textContent = 'Invalidate old link and replace';
              return;
            }
            button.disabled = true;
            try {
              const result = await api('jobs/'+job.id+'/invitation',{});
              status.textContent = '';
              showInvite(job.name,result.invitation);
              await history(page);
            } catch (err) { el('historyStatus').textContent = err.message; }
            finally { button.disabled = false; }
          };
          row.append(button);
        }
        el('schoolHistory').append(row);
      }
    } catch (err) { el('historyStatus').textContent = err.message; }
  }
  el('previousJobs').onclick = () => history(page-1);
  el('nextJobs').onclick = () => history(page+1);
  form.oninput = () => { requestId = null; preview(); };
  form.addEventListener('invalid',e=>{ if (e.target.closest('details')) e.target.closest('details').open = true; },true);
  el('schoolLogo').onchange = async () => {
    el('schoolMark').hidden = true;
    el('formStatus').textContent = '';
    try {
      const src = await logo(el('schoolLogo').files[0]);
      if (src) { el('schoolMark').src = src; el('schoolMark').hidden = false; }
    } catch (err) { el('formStatus').textContent = err.message; }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (!data.boardId) delete data.boardId;
    data.daily = !fields.daily.disabled && fields.daily.checked;
    const group = form.querySelector('fieldset');
    group.disabled = true;
    el('formStatus').textContent = 'Creating institution...';
    try {
      requestId ||= crypto.randomUUID();
      data.requestId = requestId;
      data.logo = await logo(el('schoolLogo').files[0]);
      const result = await api('jobs/create',data);
      defaults();
      el('formStatus').textContent = '';
      el('dismissInvite').click();
      status.textContent = result.replayed ? 'Already created. Check history to replace the invitation if needed.' : 'Institution created.';
      if (result.invitation) showInvite(result.job.name,result.invitation);
      else status.scrollIntoView();
      selectedJob = null;
      await history(1);
    } catch (err) { el('formStatus').textContent = err.message; }
    finally { group.disabled = false; }
  };
  try {
    await shell.boot();
    options = await api('templates');
    options.templates.forEach(t=>fields.template.add(new Option(t.name,t.code)));
    options.boards.forEach(b=>fields.boardId.add(new Option(b.name,b.id)));
    defaults();
    status.textContent = '';
    form.hidden = false;
    await history(1);
    if (selectedJob) el('schoolHistory').scrollIntoView();
  } catch (err) { status.textContent = err.message; }
})();
