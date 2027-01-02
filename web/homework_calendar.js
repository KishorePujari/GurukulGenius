(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Homework Calendar',
    activeNav: new URLSearchParams(location.search).get('from')==='feed'?'homework_parent':'manage_homework',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card hwc-root">' +
        '<div class="dash-card-head table-actions-head">' +
          '<h3>Monthly Homework Calendar</h3><p class="msg">Homework appears on its due date, or on its publication date if there is no deadline.</p>' +
          '<div>' +
            '<button id="hwcBackBtn" type="button" class="pill">Back</button>' +
            '<button id="hwcRefreshBtn" type="button" class="pill">Refresh</button>' +
          '</div>' +
        '</div>' +
        '<div class="admin-filters table-filters hwc-filters">' +
          '<label class="masters-field"><span>Institution</span><select id="hwcInstitution"></select></label>' +
          '<label class="masters-field"><span>Campus</span><select id="hwcCampus"></select></label>' +
          '<label class="masters-field"><span>Course</span><select id="hwcCourse"></select></label>' +
          '<label class="masters-field"><span>Section</span><select id="hwcSection"></select></label>' +
          '<label class="masters-field"><span>Subject</span><select id="hwcSubject"></select></label>' +
          '<label class="masters-field"><span>Month</span><input id="hwcMonth" type="month" /></label>' +
          '<button id="hwcLoadBtn" type="button" class="pill">Load Calendar</button>' +
        '</div>' +
        '<div id="hwcSummary" class="hwp-summary-chips"></div>' +
        '<section id="hwcGrid" class="hwc-grid"></section>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Date</th><th>Total</th><th>Published</th><th>Closed</th><th>Draft</th><th>Archived</th></tr></thead><tbody id="hwcBody"></tbody></table></div>' +
        '<p id="hwcStatus" class="msg">Ready.</p>' +
      '</article>'
  });

  document.body.classList.add('masters-page');

  const params = new URLSearchParams(window.location.search);
  const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const el = {
    institution: document.getElementById('hwcInstitution'),
    campus: document.getElementById('hwcCampus'),
    course: document.getElementById('hwcCourse'),
    section: document.getElementById('hwcSection'),
    subject: document.getElementById('hwcSubject'),
    month: document.getElementById('hwcMonth'),
    loadBtn: document.getElementById('hwcLoadBtn'),
    refreshBtn: document.getElementById('hwcRefreshBtn'),
    backBtn: document.getElementById('hwcBackBtn'),
    summary: document.getElementById('hwcSummary'),
    grid: document.getElementById('hwcGrid'),
    body: document.getElementById('hwcBody'),
    status: document.getElementById('hwcStatus')
  };

  const state = {
    institutions: [],
    campuses: [],
    courses: [],
    sections: [],
    subjects: [],
    initialSelectionApplied: false
  };

  function activeProfile() {
    return window.GGShell.getActiveProfile ? (window.GGShell.getActiveProfile() || {}) : {};
  }

  let source;
  function monthlyRecords(month){
    const days=new Map();
    const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'});
    let total=0;
    for(const row of source.rows()){
      if(!Number.isFinite(Date.parse(row.date)))continue;
      const dueDate=date.format(new Date(row.date));
      if(!dueDate.startsWith(month+'-'))continue;
      const day=days.get(dueDate)||{dueDate,totalCount:0,publishedCount:0,closedCount:0,draftCount:0,archivedCount:0};
      day.totalCount++;
      day.publishedCount++;
      total++;
      days.set(dueDate,day);
    }
    return {ok:true,month,rows:[...days.values()].sort((a,b)=>a.dueDate.localeCompare(b.dueDate)),totals:{total,published:total}};
  }
  function isCompanyRole() {
    const role = String(activeProfile().roleCode || '').trim().toUpperCase();
    return COMPANY_ROLES.has(role);
  }

  function setStatus(text, isError) {
    if (!(el.status instanceof HTMLElement)) return;
    el.status.textContent = String(text || '');
    el.status.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildQuery(paramsObj) {
    const out = new URLSearchParams();
    Object.entries(paramsObj || {}).forEach(([key, value]) => {
      if (value == null || String(value).trim() === '') return;
      out.set(key, String(value));
    });
    return out.toString();
  }

  function fillSelect(select, rows, valueKey, labelKey, includeAll) {
    if (!(select instanceof HTMLSelectElement)) return;
    const options = [];
    if (includeAll) options.push('<option value="">All</option>');
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      options.push(`<option value="${escapeHtml(row[valueKey])}">${escapeHtml(row[labelKey])}</option>`);
    });
    select.innerHTML = options.join('');
  }

  function refreshSections() {
    const campusId = String((el.campus && el.campus.value) || '').trim();
    const courseId = String((el.course && el.course.value) || '').trim();
    const list = state.sections.filter((x) => {
      const byCampus = !campusId || String(x.campusId || '') === campusId;
      const byCourse = !courseId || String(x.courseId || '') === courseId;
      return byCampus && byCourse;
    });
    fillSelect(el.section, list, 'id', 'name', true);
  }

  function applyInitialSelections() {
    if (state.initialSelectionApplied) return;
    const qpInstitution = String(params.get('institutionId') || '').trim();
    const qpCampus = String(params.get('campusId') || '').trim();
    if (el.institution instanceof HTMLSelectElement && qpInstitution) el.institution.value = qpInstitution;
    if (el.campus instanceof HTMLSelectElement && qpCampus) el.campus.value = qpCampus;
    state.initialSelectionApplied = true;
  }

  async function loadLookups() {
    const active = activeProfile();
    const selectedInstitution = String((el.institution && el.institution.value) || '').trim();
    const qpInstitution = String(params.get('institutionId') || '').trim();
    const profileInstitution = String(active.institutionId || active.institution_id || '').trim();
    const requestedInstitution = isCompanyRole()
      ? (selectedInstitution || qpInstitution || '')
      : (selectedInstitution || qpInstitution || profileInstitution || '');
    const out = await window.GGShell.getJson(window.GGShell.api(`/homework/lookups?${buildQuery({
      token: window.GGShell.getSessionToken(),
      institutionId: requestedInstitution || undefined
    })}`));
    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to load context.', true);
      return false;
    }
    state.institutions = Array.isArray(out.institutions) ? out.institutions : [];
    state.campuses = Array.isArray(out.campuses) ? out.campuses : [];
    state.courses = Array.isArray(out.courses) ? out.courses : [];
    state.sections = Array.isArray(out.sections) ? out.sections : [];
    state.subjects = Array.isArray(out.subjects) ? out.subjects : [];

    fillSelect(el.institution, state.institutions, 'id', 'name', false);
    if (el.institution instanceof HTMLSelectElement) {
      const options = state.institutions.map((x) => String(x.id || ''));
      const preferred = String(selectedInstitution || qpInstitution || profileInstitution || '').trim();
      if (preferred && options.includes(preferred)) {
        el.institution.value = preferred;
      } else if (options.length && !String(el.institution.value || '').trim()) {
        el.institution.value = options[0];
      }
    }
    fillSelect(el.campus, state.campuses, 'id', 'name', true);
    fillSelect(el.course, state.courses, 'id', 'name', true);
    fillSelect(el.subject, state.subjects, 'id', 'name', true);
    refreshSections();
    applyInitialSelections();
    window.GGShell.selectContext(el.institution);
    window.GGShell.selectContext(el.campus);
    refreshSections();
    return true;
  }

  function renderCalendarGrid(rows, monthKey) {
    if (!(el.grid instanceof HTMLElement)) return;
    const month = /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : new Date().toISOString().slice(0, 7);
    const first = new Date(`${month}-01T00:00:00`);
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const firstDay = first.getDay(); // 0=Sun
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const byDate = new Map((Array.isArray(rows) ? rows : []).map((x) => [String(x.dueDate || ''), x]));
    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const cells = [];

    for (let i = 0; i < firstDay; i += 1) {
      cells.push('<article class="hwc-day hwc-day-empty" aria-hidden="true"></article>');
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dd = String(day).padStart(2, '0');
      const key = `${month}-${dd}`;
      const row = byDate.get(key) || {};
      const total = Number(row.totalCount || 0);
      const published = Number(row.publishedCount || 0);
      const closed = Number(row.closedCount || 0);
      const draft = Number(row.draftCount || 0);
      const archived = Number(row.archivedCount || 0);
      const isToday = key === todayKey;
      const dayClass = [
        'hwc-day',
        isToday ? 'hwc-day-today' : '',
        total > 0 ? 'hwc-day-active' : 'hwc-day-idle'
      ].filter(Boolean).join(' ');
      const marker = total > 0 ? '<span class="hwc-dot" aria-hidden="true"></span>' : '';
      cells.push(
        `<article class="${dayClass}" title="${escapeHtml(key)}">` +
          '<header class="hwc-day-head">' +
            `<strong>${escapeHtml(dd)}</strong>` +
            marker +
          '</header>' +
          `<div class="hwc-day-total">${escapeHtml(total)} homework</div>` +
          '<div class="hwc-day-breakup">' +
            `<span class="hwc-chip hwc-chip-published">P ${escapeHtml(published)}</span>` +
            `<span class="hwc-chip hwc-chip-closed">C ${escapeHtml(closed)}</span>` +
            `<span class="hwc-chip hwc-chip-draft">D ${escapeHtml(draft)}</span>` +
            `<span class="hwc-chip hwc-chip-archived">A ${escapeHtml(archived)}</span>` +
          '</div>' +
        '</article>'
      );
    }
    el.grid.innerHTML =
      `<div class="hwc-month-title">${escapeHtml(first.toLocaleString(undefined, { month: 'long', year: 'numeric' }))}</div>` +
      `<div class="hwc-weekdays">${weekDays.map((d) => `<span>${d}</span>`).join('')}</div>` +
      `<div class="hwc-month-grid">${cells.join('')}</div>`;
  }

  function renderTable(rows) {
    if (!(el.body instanceof HTMLElement)) return;
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) {
      el.body.innerHTML = '<tr><td colspan="6">No calendar rows for selected month.</td></tr>';
      return;
    }
    el.body.innerHTML = list.map((row) => (
      '<tr>' +
        `<td>${escapeHtml(row.dueDate)}</td>` +
        `<td>${escapeHtml(row.totalCount)}</td>` +
        `<td>${escapeHtml(row.publishedCount)}</td>` +
        `<td>${escapeHtml(row.closedCount)}</td>` +
        `<td>${escapeHtml(row.draftCount)}</td>` +
        `<td>${escapeHtml(row.archivedCount)}</td>` +
      '</tr>'
    )).join('');
  }

  function renderSummary(totals) {
    if (!(el.summary instanceof HTMLElement)) return;
    const t = totals || {};
    el.summary.innerHTML =
      `<span class="cap-badge">Total ${Number(t.total || 0)}</span>` +
      `<span class="cap-badge hwp-chip-pending">Published ${Number(t.published || 0)}</span>` +
      `<span class="cap-badge hwp-chip-submitted">Closed ${Number(t.closed || 0)}</span>` +
      `<span class="cap-badge">Draft ${Number(t.draft || 0)}</span>` +
      `<span class="cap-badge hwp-chip-late">Archived ${Number(t.archived || 0)}</span>`;
  }

  async function loadCalendar() {
    const month = String((el.month && el.month.value) || new Date().toISOString().slice(0, 7)).trim();
    setStatus('Loading calendar...');
    const out = source?monthlyRecords(month):await window.GGShell.getJson(window.GGShell.api(`/homework/calendar?${buildQuery({
      token: window.GGShell.getSessionToken(),
      institutionId: (el.institution && el.institution.value) || undefined,
      campusId: (el.campus && el.campus.value) || undefined,
      courseId: (el.course && el.course.value) || undefined,
      sectionId: (el.section && el.section.value) || undefined,
      subjectId: (el.subject && el.subject.value) || undefined,
      studentId:window.GGShell.getActiveWard?.()?.studentId||undefined,
      month
    })}`));

    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to load homework calendar.', true);
      return;
    }
    renderSummary(out.totals || {});
    renderCalendarGrid(out.rows || [], out.month || month);
    renderTable(out.rows || []);
    setStatus(`Calendar loaded for ${out.month || month}.`);
  }

  function bind() {
    if (el.campus) el.campus.addEventListener('change', refreshSections);
    if (el.course) el.course.addEventListener('change', refreshSections);
    if (el.loadBtn) el.loadBtn.addEventListener('click', loadCalendar);
    if (el.refreshBtn) el.refreshBtn.addEventListener('click', loadCalendar);
    if (el.backBtn) el.backBtn.addEventListener('click', () => { window.location.href = new URLSearchParams(location.search).get('from')==='feed'?'./homework_parent.html':'./manage_homework.html'; });
    if (el.institution) {
      el.institution.addEventListener('change', async () => {
        const ok = await loadLookups();
        if (!ok) return;
        await loadCalendar();
      });
    }
  }

  async function boot() {
    const saved=window.GGShell.savedScreen?.();
    source=window.GGShell.collection?.()||(saved&&{rows:()=>saved.valid()?saved.record.rows:[]});
    bind();
    if (el.month) el.month.value = new Date().toISOString().slice(0, 7);
    if(source){
      for(const field of [el.institution,el.campus,el.course,el.section,el.subject])field.closest('label').hidden=true;
      source.subscribe?.(loadCalendar);
      el.month.onchange=loadCalendar;
      el.refreshBtn.addEventListener('click',()=>source.refresh?.());
    }else if(!await loadLookups())return;
    await loadCalendar();
  }

  window.GGShell.boot().then(boot);
})();
