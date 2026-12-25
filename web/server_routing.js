(async function () {
  'use strict';
  const shell = window.GGShell;
  shell.mountPage({title:'Server Routing', activeNav:'server_routing', contentHtml:`
    <article class="dash-card routing">
      <div class="dash-card-head"><h3>Institution Routing</h3><button class="pill" id="reloadRoutes">Refresh</button></div>
      <p id="routeStatus" role="status" class="msg">Loading assignments...</p>
      <form id="assignment" hidden>
        <label>Institution<select id="school" required></select></label>
        <label>Destination<select id="destination" required></select></label>
        <button class="pill">Review change</button>
      </form>
      <section id="reviewRoute" hidden>
        <p id="summary"></p>
        <button class="pill" id="confirmRoute">Confirm assignment</button>
        <button class="pill" id="cancelRoute">Cancel</button>
      </section>
    </article>
    <article class="dash-card routing">
      <h3>Server Registry</h3>
      <p>LOCAL runs on the central server. Approve remote destinations in deployment settings first.</p>
      <form id="editServer" hidden>
        <label>Server<select id="serverCode" required></select></label>
        <label>Region<input id="serverRegion" required maxlength="80"></label>
        <label>Availability<select id="enabled"><option>Enabled</option><option>Disabled</option></select></label>
        <button class="pill">Save server</button>
      </form>
      <p id="serverList"></p>
    </article>`});
  const el = id => document.getElementById(id);
  const school = el('school'), target = el('destination'), code = el('serverCode');
  const review = el('reviewRoute'), status = el('routeStatus');
  let data, pending;
  const current = () => data.schools.find(s => s.id === school.value);
  function showSchool() {
    review.hidden = true;
    target.value = current()?.code || '';
    status.textContent = current() ? 'Current server: ' + current().code : 'No active institutions.';
  }
  function showServer() {
    const server = data.servers.find(s => s.code === code.value);
    el('serverRegion').value = server?.region || '';
    el('enabled').selectedIndex = server?.enabled === false ? 1 : 0;
  }
  async function request(path, body) {
    const response = await window.GGShell.platformFetch(shell.api('/routing/' + path), {
      method: body ? 'PUT' : 'GET', body: JSON.stringify(body),
      headers: {Authorization:'Bearer ' + shell.getSessionToken(), 'Content-Type':'application/json'}
    });
    const out = await response.json();
    if (!response.ok || !out.ok) throw new Error(out.error || 'Routing request failed');
    return out;
  }
  async function refresh(path, body) {
    review.hidden = el('reloadRoutes').disabled = true;
    el('assignment').hidden = el('editServer').hidden = true;
    try {
      if (body) await request(path, body);
      const selected = school.value || new URLSearchParams(location.search).get('institutionId'), selectedCode = code.value;
      data = await request('registry');
      school.replaceChildren(...data.schools.map(s => new Option(s.name + ' (' + s.school + ')',s.id)));
      if (selected) school.value = selected;
      target.replaceChildren(...data.servers.filter(s => s.enabled && data.approved.includes(s.code))
        .map(s => new Option(s.code + ' / ' + s.region,s.code)));
      code.replaceChildren(...data.approved.filter(c => c !== 'LOCAL').map(c => new Option(c,c)));
      if (data.approved.includes(selectedCode)) code.value = selectedCode;
      el('serverList').textContent = data.servers.map(s => s.code + ' / ' + s.region +
        (!data.approved.includes(s.code) ? ' (not configured)' : s.enabled ? '' : ' (disabled)')).join(' | ');
      showServer();
      showSchool();
      el('assignment').hidden = !school.value;
      el('editServer').hidden = !code.value;
      if (body) status.textContent = 'Saved. ' + status.textContent;
    } catch (error) {
      status.textContent = error.message;
    } finally {
      el('reloadRoutes').disabled = false;
    }
  }
  school.onchange = showSchool;
  target.onchange = () => { review.hidden = true; };
  code.onchange = showServer;
  el('reloadRoutes').onclick = () => refresh();
  el('editServer').onsubmit = event => {
    event.preventDefault();
    refresh('servers',{code:code.value,region:el('serverRegion').value.trim(),enabled:!el('enabled').selectedIndex});
  };
  el('assignment').onsubmit = event => {
    event.preventDefault();
    const row = current();
    if (row.code === target.value) return showSchool();
    pending = {institutionId:row.id,code:target.value,version:row.version};
    el('summary').textContent = school.selectedOptions[0].text + ': ' + row.code + ' to ' + target.value +
      '. New requests will use this server immediately. No data will be moved.';
    review.hidden = false;
    el('confirmRoute').focus();
  };
  el('confirmRoute').onclick = () => refresh('assignments',pending);
  el('cancelRoute').onclick = showSchool;
  await shell.boot();
  await refresh();
})();
