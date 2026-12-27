(function () {
  'use strict';

  const C = window.GGAttendanceCommon;

  window.GGShell.mountPage({
    title: 'Attendance Compliance',
    activeNav: 'attendance_compliance',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card">' +
        '<div class="dash-card-head table-actions-head"><button id="acPending" type="button" class="pill" aria-pressed="false">Below target</button><button id="acLoadBtn" type="button" class="pill">Load</button></div>' +
        '<div class="admin-filters">' +
          '<select id="acInstitution"></select>' +
          '<select id="acCampus"></select>' +
          '<input id="acMonth" aria-label="Month" type="month" />' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Teacher</th><th>Code</th><th>Expected</th><th>Actual</th><th>Marked Days</th><th>Compliance %</th></tr></thead><tbody id="acBody"></tbody></table></div>' +
        '<p id="acStatus" class="msg"></p>' +
      '</section>'
  });

  document.body.classList.add('attendance-page');

  const el = {
    institution: document.getElementById('acInstitution'),
    campus: document.getElementById('acCampus'),
    month: document.getElementById('acMonth'),
    loadBtn: document.getElementById('acLoadBtn'),
    body: document.getElementById('acBody'),
    status: document.getElementById('acStatus')
  };

  function institutionId() { return String(el.institution.value || '').trim(); }
  function campusId() { return String(el.campus.value || '').trim(); }

  async function loadContext() {
    const selectedInstitutionBefore = institutionId();
    const out = await C.loadLookups({ institutionId: institutionId() || C.getActiveInstitutionId() });
    if (!out.ok) return C.setStatus(el.status, out.error || 'Unable to load context', true);
    C.fillSelect(el.institution, out.data.institutions, (x) => x.id, (x) => x.name, false);
    const activeId = C.getActiveInstitutionId();
    if (selectedInstitutionBefore && out.data.institutions.some((x) => String(x.id) === selectedInstitutionBefore)) {
      el.institution.value = selectedInstitutionBefore;
    } else if (activeId && out.data.institutions.some((x) => String(x.id) === activeId)) {
      el.institution.value = activeId;
    }
    C.fillSelect(el.campus, out.data.campuses, (x) => x.id, (x) => x.name, true, 'All Campuses');
    await loadCompliance();
  }

  async function loadCompliance() {
    C.setStatus(el.status, 'Loading compliance...');
    const out = await window.GGShell.getJson(window.GGShell.api(`/attendance/compliance?${C.buildQuery({ token: C.token(), institutionId: institutionId() || undefined, campusId: campusId() || undefined, month: String(el.month.value || '').trim() || undefined })}`));
    if (!out || out.ok === false) return C.setStatus(el.status, (out && out.error) || 'Unable to load compliance', true);

    results=Array.isArray(out.rows)?out.rows:[];
    render();
  }

  const pending=document.getElementById('acPending');
  let results=[];
  function render(){
    const below=results.filter(r=>Number(r.actual_periods)<Number(r.expected_periods));
    const rows=pending.getAttribute('aria-pressed')==='true'?below:results;
    el.body.innerHTML = rows.map((row) =>
      '<tr>' +
      `<td>${C.escapeHtml(row.full_name || '-')}</td>` +
      `<td>${C.escapeHtml(row.employee_code || '-')}</td>` +
      `<td>${C.escapeHtml(row.expected_periods || 0)}</td>` +
      `<td>${C.escapeHtml(row.actual_periods || 0)}</td>` +
      `<td>${C.escapeHtml(row.marked_days || 0)}</td>` +
      `<td>${C.escapeHtml(row.compliance_percent || 0)}</td>` +
      '</tr>'
    ).join('') || '<tr><td colspan="6">No compliance data found.</td></tr>';

    C.setStatus(el.status,below.length+' below target out of '+results.length+' staff.');
  }

  function bind() {
    pending.onclick=()=>{
      pending.setAttribute('aria-pressed',String(pending.getAttribute('aria-pressed')!=='true'));
      pending.textContent=pending.getAttribute('aria-pressed')==='true'?'Show all':'Below target';
      render();
    };
    el.institution.addEventListener('change', loadContext);
    el.campus.addEventListener('change', loadCompliance);
    el.month.addEventListener('change', loadCompliance);
    el.loadBtn.addEventListener('click', loadCompliance);
  }

  (async function boot() {
    await window.GGShell.boot();
    el.month.value = C.getMonthIso();
    bind();
    await loadContext();
  })();
})();
