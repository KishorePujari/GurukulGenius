(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Homework Analytics',
    activeNav: 'manage_homework',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card hwa-root">' +
        '<div class="dash-card-head table-actions-head">' +
          '<h3>Homework Performance</h3>' +
          '<div>' +
            '<button id="hwaBackBtn" type="button" class="pill">Back</button>' +
            '<button id="hwaRefreshBtn" type="button" class="pill">Refresh</button>' +
          '</div>' +
        '</div>' +
        '<div class="admin-filters table-filters hwa-filters">' +
          '<label class="masters-field"><span>Institution</span><select id="hwaInstitution"></select></label>' +
          '<label class="masters-field"><span>Campus</span><select id="hwaCampus"></select></label>' +
          '<label class="masters-field"><span>Course</span><select id="hwaCourse"></select></label>' +
          '<label class="masters-field"><span>Section</span><select id="hwaSection"></select></label>' +
          '<label class="masters-field"><span>Subject</span><select id="hwaSubject"></select></label>' +
          '<label class="masters-field"><span>From</span><input id="hwaFromDate" type="date" /></label>' +
          '<label class="masters-field"><span>To</span><input id="hwaToDate" type="date" /></label>' +
          '<button id="hwaLoadBtn" type="button" class="pill">Load Analytics</button>' +
        '</div>' +
        '<div id="hwaSummary" class="hwp-summary-chips"></div>' +
        '<section id="hwaSubjectBars" class="hwa-bars"></section>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Subject</th><th>Homework</th><th>Submissions</th><th>Evaluated</th><th>Late</th><th>Eval %</th></tr></thead><tbody id="hwaBody"></tbody></table></div>' +
        '<p id="hwaStatus" class="msg">Ready.</p>' +
      '</article>'
  });

  document.body.classList.add('masters-page');

  const params = new URLSearchParams(window.location.search);
  const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const el = {
    institution: document.getElementById('hwaInstitution'),
    campus: document.getElementById('hwaCampus'),
    course: document.getElementById('hwaCourse'),
    section: document.getElementById('hwaSection'),
    subject: document.getElementById('hwaSubject'),
    fromDate: document.getElementById('hwaFromDate'),
    toDate: document.getElementById('hwaToDate'),
    loadBtn: document.getElementById('hwaLoadBtn'),
    refreshBtn: document.getElementById('hwaRefreshBtn'),
    backBtn: document.getElementById('hwaBackBtn'),
    summary: document.getElementById('hwaSummary'),
    bars: document.getElementById('hwaSubjectBars'),
    body: document.getElementById('hwaBody'),
    status: document.getElementById('hwaStatus')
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

  function renderSummary(summary) {
    if (!(el.summary instanceof HTMLElement)) return;
    const s = summary || {};
    el.summary.innerHTML =
      `<span class="cap-badge">Homework ${Number(s.totalHomework || 0)}</span>` +
      `<span class="cap-badge hwp-chip-submitted">Submissions ${Number(s.totalSubmissions || 0)}</span>` +
      `<span class="cap-badge hwp-chip-evaluated">Evaluated ${Number(s.evaluatedSubmissions || 0)}</span>` +
      `<span class="cap-badge hwp-chip-late">Late ${Number(s.lateSubmissions || 0)}</span>` +
      `<span class="cap-badge">Pending ${Number(s.pending||0)}</span>` +
      `<span class="cap-badge">Completion ${Number(s.completionRate || 0)}%</span>` +
      `<span class="cap-badge">Evaluation ${Number(s.evaluationRate || 0)}%</span>`;
  }

  function renderBars(rows) {
    if (!(el.bars instanceof HTMLElement)) return;
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) {
      el.bars.innerHTML = '<p class="msg">No subject analytics for selected filter.</p>';
      return;
    }
    el.bars.innerHTML = list.slice(0, 12).map((row) => {
      const submissions = Number(row.totalSubmissions || 0);
      const evaluated = Number(row.evaluatedSubmissions || 0);
      const rate = submissions > 0 ? Math.round((evaluated / submissions) * 1000) / 10 : 0;
      return (
        '<article class="dash-card hwa-bar-item">' +
          `<div class="hwa-bar-head"><strong>${escapeHtml(row.subjectName || '-')}</strong><span>${escapeHtml(rate)}%</span></div>` +
          `<div class="hwa-bar-track"><span class="hwa-bar-fill" style="width:${Math.max(0, Math.min(100, rate))}%"></span></div>` +
        '</article>'
      );
    }).join('');
  }

  function renderTable(rows) {
    if (!(el.body instanceof HTMLElement)) return;
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) {
      el.body.innerHTML = '<tr><td colspan="6">No analytics rows found.</td></tr>';
      return;
    }
    el.body.innerHTML = list.map((row) => {
      const submissions = Number(row.totalSubmissions || 0);
      const evaluated = Number(row.evaluatedSubmissions || 0);
      const evalRate = submissions > 0 ? Math.round((evaluated / submissions) * 1000) / 10 : 0;
      return (
        '<tr>' +
          `<td>${escapeHtml(row.subjectName)}</td>` +
          `<td>${escapeHtml(row.totalHomework)}</td>` +
          `<td>${escapeHtml(row.totalSubmissions)}</td>` +
          `<td>${escapeHtml(row.evaluatedSubmissions)}</td>` +
          `<td>${escapeHtml(row.lateSubmissions)}</td>` +
          `<td>${escapeHtml(evalRate)}%</td>` +
        '</tr>'
      );
    }).join('');
  }

  async function loadAnalytics() {
    setStatus('Loading analytics...');
    const out = await window.GGShell.getJson(window.GGShell.api(`/homework/analytics?${buildQuery({
      token: window.GGShell.getSessionToken(),
      institutionId: (el.institution && el.institution.value) || undefined,
      campusId: (el.campus && el.campus.value) || undefined,
      courseId: (el.course && el.course.value) || undefined,
      sectionId: (el.section && el.section.value) || undefined,
      subjectId: (el.subject && el.subject.value) || undefined,
      fromDate: (el.fromDate && el.fromDate.value) || undefined,
      toDate: (el.toDate && el.toDate.value) || undefined
    })}`));
    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to load homework analytics.', true);
      return;
    }
    renderSummary(out.summary || {});
    renderBars(out.bySubject || []);
    renderTable(out.bySubject || []);
    setStatus(`Analytics loaded for ${escapeHtml(out.fromDate)} to ${escapeHtml(out.toDate)}.`);
  }

  function bind() {
    if (el.campus) el.campus.addEventListener('change', refreshSections);
    if (el.course) el.course.addEventListener('change', refreshSections);
    if (el.loadBtn) el.loadBtn.addEventListener('click', loadAnalytics);
    if (el.refreshBtn) el.refreshBtn.addEventListener('click', loadAnalytics);
    if (el.backBtn) el.backBtn.addEventListener('click', () => { window.location.href = './manage_homework.html'; });
    if (el.institution) {
      el.institution.addEventListener('change', async () => {
        const ok = await loadLookups();
        if (!ok) return;
        await loadAnalytics();
      });
    }
  }

  async function boot() {
    bind();
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    if (el.fromDate) el.fromDate.value = `${yyyy}-${mm}-01`;
    if (el.toDate) el.toDate.value = `${yyyy}-${mm}-${dd}`;

    const ok = await loadLookups();
    if (!ok) return;
    await loadAnalytics();
  }

  window.GGShell.boot().then(boot);
})();
