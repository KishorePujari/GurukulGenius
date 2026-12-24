(function () {
  'use strict';

  const C = window.GGAttendanceCommon;

  const REPORTS = [
    { code: 'DAILY_REGISTER', name: 'Daily Register' },
    { code: 'MONTHLY_REGISTER', name: 'Monthly Register' },
    { code: 'STUDENT_SUMMARY', name: 'Student Summary' },
    { code: 'CLASS_SUMMARY', name: 'Class Summary' },
    { code: 'TEACHER_COMPLIANCE', name: 'Teacher Compliance' },
    { code: 'LEAVE_REPORT', name: 'Leave Report' }
  ];

  window.GGShell.mountPage({
    title: 'Attendance Reports',
    activeNav: 'attendance_reports',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card">' +
        '<div class="dash-card-head table-actions-head">' +
          '<h3>Attendance Reports</h3>' +
          '<div class="table-actions-head-buttons">' +
            '<button id="arptLoadBtn" type="button" class="pill">Load</button>' +
            '<button id="arptCsvBtn" type="button" class="pill">Export CSV</button>' +
          '</div>' +
        '</div>' +
        '<div class="admin-filters">' +
          '<select id="arptInstitution"></select>' +
          '<select id="arptCampus"></select>' +
          '<select id="arptCourse" aria-label="Course"></select>' +
          '<select id="arptSection" aria-label="Section"></select>' +
          '<select id="arptAcademicYear" aria-label="Academic year"></select>' +
          '<select id="arptReportType" aria-label="Report type"></select>' +
          '<input id="arptFromDate" aria-label="From date" type="date" />' +
          '<input id="arptToDate" aria-label="To date" type="date" />' +
        '</div>' +
        '<div class="table-pagination-row">' +
          '<div id="arptMeta" class="msg table-pagination-meta"></div>' +
          '<div class="table-pagination-controls">' +
            '<select id="arptPageSize" aria-label="Records per page"></select>' +
            '<button id="arptPrevBtn" type="button" class="pill">Prev</button>' +
            '<button id="arptNextBtn" type="button" class="pill">Next</button>' +
          '</div>' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead id="arptHead"></thead><tbody id="arptBody"></tbody></table></div>' +
        '<p id="arptStatus" class="msg"></p>' +
      '</section>'
  });

  document.body.classList.add('attendance-page');

  const el = {
    institution: document.getElementById('arptInstitution'),
    campus: document.getElementById('arptCampus'),
    course: document.getElementById('arptCourse'),
    section: document.getElementById('arptSection'),
    academicYear: document.getElementById('arptAcademicYear'),
    reportType: document.getElementById('arptReportType'),
    fromDate: document.getElementById('arptFromDate'),
    toDate: document.getElementById('arptToDate'),
    loadBtn: document.getElementById('arptLoadBtn'),
    csvBtn: document.getElementById('arptCsvBtn'),
    prevBtn: document.getElementById('arptPrevBtn'),
    nextBtn: document.getElementById('arptNextBtn'),
    pageSize: document.getElementById('arptPageSize'),
    meta: document.getElementById('arptMeta'),
    head: document.getElementById('arptHead'),
    body: document.getElementById('arptBody'),
    status: document.getElementById('arptStatus')
  };

  const state = {
    lookups: { institutions: [], campuses: [], courses: [], academicYears: [], sections: [] },
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
    rows: []
  };

  function institutionId() { return String(el.institution.value || '').trim(); }
  function campusId() { return String(el.campus.value || '').trim(); }
  function courseId() { return String(el.course.value || '').trim(); }
  function sectionId() { return String(el.section.value || '').trim(); }
  function academicYearId() { return String(el.academicYear.value || '').trim(); }
  function reportType() { return String(el.reportType.value || 'DAILY_REGISTER').trim(); }

  function defaultFromDate() {
    const today = C.getTodayIso();
    return `${today.slice(0, 8)}01`;
  }

  function titleFromKey(key) {
    return String(key || '')
      .replace(/_/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, (m) => m.toUpperCase());
  }

  function renderSectionOptions() {
    const rows = (state.lookups.sections || []).filter((row) => {
      if (campusId() && String(row.campusId || '') !== campusId()) return false;
      if (courseId() && String(row.courseId || '') !== courseId()) return false;
      if (academicYearId() && String(row.academicYearId || '') !== academicYearId()) return false;
      return true;
    });
    C.fillSelect(el.section, rows, (x) => x.id, (x) => x.name, true, 'All Sections');
  }

  function renderTable() {
    const rows = Array.isArray(state.rows) ? state.rows : [];
    if (!rows.length) {
      el.head.innerHTML = '<tr><th>Result</th></tr>';
      el.body.innerHTML = '<tr><td>No rows found for selected filters.</td></tr>';
      return;
    }
    const keys = Object.keys(rows[0] || {});
    el.head.innerHTML = `<tr>${keys.map((key) => `<th>${C.escapeHtml(titleFromKey(key))}</th>`).join('')}</tr>`;
    el.body.innerHTML = rows
      .map((row) => `<tr>${keys.map((key) => `<td>${C.escapeHtml(row[key] == null ? '' : row[key])}</td>`).join('')}</tr>`)
      .join('');
  }

  function escapeCsv(value) {
    const text = String(value == null ? '' : value);
    if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  }

  function exportCsv() {
    const rows = Array.isArray(state.rows) ? state.rows : [];
    if (!rows.length) {
      C.setStatus(el.status, 'No rows to export.', true);
      return;
    }
    const keys = Object.keys(rows[0] || {});
    const lines = [keys.join(',')];
    rows.forEach((row) => {
      lines.push(keys.map((k) => escapeCsv(row[k])).join(','));
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const d = C.getTodayIso();
    anchor.href = url;
    anchor.download = `attendance_${String(reportType() || 'report').toLowerCase()}_${d}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function loadContext(preferredInstitutionId) {
    const out = await C.loadLookups({
      institutionId: preferredInstitutionId || institutionId() || C.getActiveInstitutionId()
    });
    if (!out.ok) {
      C.setStatus(el.status, out.error || 'Unable to load context', true);
      return;
    }
    state.lookups = out.data;
    C.fillSelect(el.institution, state.lookups.institutions, (x) => x.id, (x) => x.name, false);
    const activeId = C.getActiveInstitutionId();
    if (preferredInstitutionId && state.lookups.institutions.some((x) => String(x.id) === preferredInstitutionId)) {
      el.institution.value = preferredInstitutionId;
    } else if (activeId && state.lookups.institutions.some((x) => String(x.id) === activeId)) {
      el.institution.value = activeId;
    }

    C.fillSelect(el.campus, state.lookups.campuses, (x) => x.id, (x) => x.name, true, 'All Campuses');
    C.fillSelect(el.course, state.lookups.courses, (x) => x.id, (x) => x.name, true, 'All Courses');
    C.fillSelect(el.academicYear, state.lookups.academicYears, (x) => x.id, (x) => x.name, true, 'All Academic Years');
    renderSectionOptions();
  }

  async function loadReports() {
    C.setStatus(el.status, 'Loading attendance reports...');
    const out = await window.GGShell.getJson(
      window.GGShell.api(`/attendance/reports?${C.buildQuery({
        token: C.token(),
        institutionId: institutionId() || undefined,
        campusId: campusId() || undefined,
        courseId: courseId() || undefined,
        sectionId: sectionId() || undefined,
        academicYearId: academicYearId() || undefined,
        reportType: reportType(),
        fromDate: String(el.fromDate.value || '').trim() || undefined,
        toDate: String(el.toDate.value || '').trim() || undefined,
        page: state.page,
        pageSize: state.pageSize
      })}`)
    );
    if (!out || out.ok === false) {
      C.setStatus(el.status, (out && out.error) || 'Unable to load reports', true);
      return;
    }

    state.total = Number(out.total || 0);
    state.totalPages = Math.max(1, Number(out.totalPages || 1));
    state.page = Math.min(Math.max(1, Number(out.page || 1)), state.totalPages);
    state.rows = Array.isArray(out.rows) ? out.rows : [];

    renderTable();
    el.meta.textContent = `Page ${state.page} of ${state.totalPages} • ${state.total} record(s)`;
    el.prevBtn.disabled = state.page <= 1;
    el.nextBtn.disabled = state.page >= state.totalPages;
    C.setStatus(el.status, `Loaded ${state.rows.length} row(s) for ${reportType().replace(/_/g, ' ')}.`);
  }

  function bind() {
    el.institution.addEventListener('change', async () => {
      await loadContext(String(el.institution.value || '').trim());
      state.page = 1;
      await loadReports();
    });
    el.campus.addEventListener('change', () => { state.page = 1; });
    el.course.addEventListener('change', () => { renderSectionOptions(); state.page = 1; });
    el.academicYear.addEventListener('change', () => { renderSectionOptions(); state.page = 1; });
    el.section.addEventListener('change', () => { state.page = 1; });
    el.reportType.addEventListener('change', () => { state.page = 1; });
    el.fromDate.addEventListener('change', () => { state.page = 1; });
    el.toDate.addEventListener('change', () => { state.page = 1; });
    el.pageSize.addEventListener('change', () => {
      state.pageSize = Number(el.pageSize.value || 20);
      state.page = 1;
      loadReports();
    });

    el.loadBtn.addEventListener('click', () => {
      state.page = 1;
      loadReports();
    });
    el.csvBtn.addEventListener('click', exportCsv);
    el.prevBtn.addEventListener('click', async () => {
      if (state.page <= 1) return;
      state.page -= 1;
      await loadReports();
    });
    el.nextBtn.addEventListener('click', async () => {
      if (state.page >= state.totalPages) return;
      state.page += 1;
      await loadReports();
    });
  }

  (async function boot() {
    await window.GGShell.boot();
    C.fillSelect(el.reportType, REPORTS, (x) => x.code, (x) => x.name, false);
    C.fillSelect(el.pageSize, [{ id: 10, name: '10' }, { id: 20, name: '20' }, { id: 50, name: '50' }, { id: 100, name: '100' }], (x) => x.id, (x) => x.name, false);
    el.pageSize.value = '20';
    el.fromDate.value = defaultFromDate();
    el.toDate.value = C.getTodayIso();
    bind();
    await loadContext();
    await loadReports();
  })();
})();
