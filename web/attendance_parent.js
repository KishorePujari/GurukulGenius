(function () {
  'use strict';

  const C = window.GGAttendanceCommon;

  window.GGShell.mountPage({
    title: 'Parent Attendance',
    activeNav: 'attendance_parent',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card">' +
        '<div class="dash-card-head table-actions-head"><button id="awLoadBtn" type="button" class="pill">Load Summary</button></div>' +
        '<div class="admin-filters">' +
          '<select id="awInstitution"></select>' +
          '<select id="awStudent"></select>' +
          '<input id="awMonth" type="month" />' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody id="awMetaBody"></tbody></table></div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Date</th><th>Present</th><th>Absent</th><th>Leave</th><th>Late</th><th>Half Day</th></tr></thead><tbody id="awDailyBody"></tbody></table></div>' +
        '<p id="awStatus" class="msg"></p>' +
      '</section>'
  });

  document.body.classList.add('attendance-page');

  const el = {
    institution: document.getElementById('awInstitution'),
    student: document.getElementById('awStudent'),
    month: document.getElementById('awMonth'),
    loadBtn: document.getElementById('awLoadBtn'),
    metaBody: document.getElementById('awMetaBody'),
    dailyBody: document.getElementById('awDailyBody'),
    status: document.getElementById('awStatus')
  };

  function institutionId() {
    return String(el.institution.value || '').trim();
  }

  function studentId() {
    return String(el.student.value || '').trim();
  }

  async function loadContext() {
    const out = await C.loadLookups({ institutionId: institutionId() || C.getActiveInstitutionId() });
    if (!out.ok) return C.setStatus(el.status, out.error || 'Unable to load context', true);

    C.fillSelect(el.institution, out.data.institutions, (x) => x.id, (x) => x.name, false);
    const activeId = C.getActiveInstitutionId();
    if (activeId && out.data.institutions.some((x) => String(x.id) === activeId)) el.institution.value = activeId;

    const wardOut = await window.GGShell.getJson(window.GGShell.api(`/attendance/wards?${C.buildQuery({ token: C.token(), institutionId: institutionId() || undefined })}`));
    const rows = wardOut && wardOut.ok && Array.isArray(wardOut.rows) ? wardOut.rows : [];
    C.fillSelect(el.student, rows, (x) => x.studentId, (x) => `${x.fullName || '-'} • ${x.admissionNumber || '-'}${x.sectionName ? ` • ${x.sectionName}` : ''}`, true, 'Select Ward');

    await loadSummary();
  }

  async function loadSummary() {
    const sid = studentId();
    if (!sid) {
      el.metaBody.innerHTML = '<tr><td colspan="2">Select ward to view summary.</td></tr>';
      el.dailyBody.innerHTML = '<tr><td colspan="6">No daily data.</td></tr>';
      return C.setStatus(el.status, 'Select ward first.', true);
    }

    C.setStatus(el.status, 'Loading attendance summary...');
    const out = await window.GGShell.getJson(window.GGShell.api(`/attendance/ward-summary?${C.buildQuery({ token: C.token(), institutionId: institutionId() || undefined, studentId: sid, month: String(el.month.value || '').trim() || undefined })}`));
    if (!out || out.ok === false) return C.setStatus(el.status, (out && out.error) || 'Unable to load summary', true);

    const totals = out.totals || {};
    const student = out.student || {};
    const peer = out.peer || {};

    const metaRows = [
      ['Student', student.fullName || '-'],
      ['Month', out.month || '-'],
      ['Section', student.sectionName || '-'],
      ['Present', totals.present || 0],
      ['Absent', totals.absent || 0],
      ['Leave', totals.leave || 0],
      ['Late', totals.late || 0],
      ['Half Day', totals.halfDay || 0],
      ['Total Marked', totals.totalMarked || 0],
      ['Attendance %', totals.attendancePercent || 0],
      ['Section Strength', peer.sectionStrength || 0],
      ['Section Median %', peer.medianPercent || 0],
      ['Section Percentile', peer.myPercentile || 0]
    ];

    el.metaBody.innerHTML = metaRows
      .map((row) => `<tr><td>${C.escapeHtml(row[0])}</td><td>${C.escapeHtml(row[1])}</td></tr>`)
      .join('');

    const daily = Array.isArray(out.daily) ? out.daily : [];
    el.dailyBody.innerHTML =
      daily
        .map((row) =>
          '<tr>' +
            `<td>${C.escapeHtml(row.date || '-')}</td>` +
            `<td>${C.escapeHtml(row.present || 0)}</td>` +
            `<td>${C.escapeHtml(row.absent || 0)}</td>` +
            `<td>${C.escapeHtml(row.leave || 0)}</td>` +
            `<td>${C.escapeHtml(row.late || 0)}</td>` +
            `<td>${C.escapeHtml(row.halfDay || 0)}</td>` +
          '</tr>'
        )
        .join('') || '<tr><td colspan="6">No attendance rows for selected month.</td></tr>';

    C.setStatus(el.status, 'Summary loaded.');
  }

  function bind() {
    el.institution.addEventListener('change', loadContext);
    el.student.addEventListener('change', loadSummary);
    el.month.addEventListener('change', loadSummary);
    el.loadBtn.addEventListener('click', loadSummary);
  }

  (async function boot() {
    await window.GGShell.boot();
    el.month.value = C.getMonthIso();
    bind();
    await loadContext();
  })();
})();
