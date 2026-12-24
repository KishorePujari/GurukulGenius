(function () {
  'use strict';

  const C = window.GGAttendanceCommon;
  const READ_ONLY_REASON = 'View-only access. You can request correction but cannot review.';

  window.GGShell.mountPage({
    title: 'Attendance Corrections',
    activeNav: 'attendance_corrections',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card at-shell">' +
        '<div class="dash-card-head table-actions-head"><h3>Attendance Correction Requests</h3><button id="openCorrectionRequestBtn" type="button" class="pill">Request Correction</button></div>' +
        '<div class="admin-filters">' +
          '<select id="acInstitution"></select>' +
          '<select id="acCampus"></select>' +
          '<select id="acSection" aria-label="Section"></select>' +
          '<select id="acStatus" aria-label="Status"><option value=\"\">All Status</option><option value=\"PENDING\">Pending</option><option value=\"APPROVED\">Approved</option><option value=\"REJECTED\">Rejected</option><option value=\"CANCELLED\">Cancelled</option></select>' +
          '<input id="acFromDate" aria-label="From date" type="date" />' +
          '<input id="acToDate" aria-label="To date" type="date" />' +
          '<button id="acLoadBtn" type="button" class="pill">Load</button>' +
        '</div>' +
        '<div class="table-pager-controls">' +
          '<div id="acPageMeta" class="page-meta"></div>' +
          '<div class="table-pager-right">' +
            '<select id="acPageSize" aria-label="Records per page"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select>' +
            '<button id="acPrevBtn" type="button" class="pill">Prev</button>' +
            '<button id="acNextBtn" type="button" class="pill">Next</button>' +
          '</div>' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Date</th><th>Student</th><th>Section</th><th>Old</th><th>Requested</th><th>Status</th><th>Requested By</th><th>Review</th><th>Actions</th></tr></thead><tbody id="acBody"></tbody></table></div>' +
        '<p id="acStatusMsg" class="msg"></p>' +
      '</section>' +
      window.GGShell.templates.adminModal({
        id: 'correctionRequestModal',
        titleId: 'correctionRequestTitle',
        title: 'Request Attendance Correction',
        bodyHtml:
          '<div class="admin-form-grid">' +
            '<label>Institution<select id="crInstitution"></select></label>' +
            '<label>Campus<select id="crCampus"></select></label>' +
            '<label>Section<select id="crSection"></select></label>' +
            '<label>Date<input id="crDate" type="date" /></label>' +
            '<label>Period<input id="crPeriod" type="number" min="1" max="20" value="1" /></label>' +
            '<label>Student<select id="crStudent"></select></label>' +
            '<label>Requested Status<select id="crRequestedStatus"><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="LATE">Late</option><option value="LEAVE">Leave</option><option value="HALF_DAY">Half Day</option></select></label>' +
            '<label class="access-full">Reason<textarea id="crReason" rows="3" placeholder="Why correction is needed"></textarea></label>' +
          '</div>' +
          '<p id="crMsg" class="msg"></p>',
        saveBtnId: 'saveCorrectionRequestBtn',
        closeBtnId: 'closeCorrectionRequestBtn'
      }) +
      window.GGShell.templates.adminModal({
        id: 'correctionReviewModal',
        titleId: 'correctionReviewTitle',
        title: 'Review Correction Request',
        bodyHtml:
          '<input id="cvRequestId" type="hidden" />' +
          '<div id="cvSummary" class="context-meta"></div>' +
          '<div class="admin-form-grid" style="margin-top:10px;">' +
            '<label>Decision<select id="cvDecision"><option value="APPROVE">Approve</option><option value="REJECT">Reject</option><option value="CANCEL">Cancel</option></select></label>' +
            '<label class="access-full">Review Note<textarea id="cvNote" rows="3" placeholder="Optional note"></textarea></label>' +
          '</div>' +
          '<p id="cvMsg" class="msg"></p>',
        saveBtnId: 'saveCorrectionReviewBtn',
        closeBtnId: 'closeCorrectionReviewBtn'
      })
  });

  const el = {
    institution: document.getElementById('acInstitution'),
    campus: document.getElementById('acCampus'),
    section: document.getElementById('acSection'),
    status: document.getElementById('acStatus'),
    fromDate: document.getElementById('acFromDate'),
    toDate: document.getElementById('acToDate'),
    loadBtn: document.getElementById('acLoadBtn'),
    pageMeta: document.getElementById('acPageMeta'),
    pageSize: document.getElementById('acPageSize'),
    prevBtn: document.getElementById('acPrevBtn'),
    nextBtn: document.getElementById('acNextBtn'),
    body: document.getElementById('acBody'),
    statusMsg: document.getElementById('acStatusMsg'),
    openRequestBtn: document.getElementById('openCorrectionRequestBtn'),
    requestModal: document.getElementById('correctionRequestModal'),
    requestSaveBtn: document.getElementById('saveCorrectionRequestBtn'),
    requestCloseBtn: document.getElementById('closeCorrectionRequestBtn'),
    crInstitution: document.getElementById('crInstitution'),
    crCampus: document.getElementById('crCampus'),
    crSection: document.getElementById('crSection'),
    crDate: document.getElementById('crDate'),
    crPeriod: document.getElementById('crPeriod'),
    crStudent: document.getElementById('crStudent'),
    crRequestedStatus: document.getElementById('crRequestedStatus'),
    crReason: document.getElementById('crReason'),
    crMsg: document.getElementById('crMsg'),
    reviewModal: document.getElementById('correctionReviewModal'),
    reviewSaveBtn: document.getElementById('saveCorrectionReviewBtn'),
    reviewCloseBtn: document.getElementById('closeCorrectionReviewBtn'),
    cvRequestId: document.getElementById('cvRequestId'),
    cvSummary: document.getElementById('cvSummary'),
    cvDecision: document.getElementById('cvDecision'),
    cvNote: document.getElementById('cvNote'),
    cvMsg: document.getElementById('cvMsg')
  };

  const state = {
    lookups: { institutions: [], campuses: [], courses: [], academicYears: [], sections: [] },
    rows: [],
    canReview: false,
    page: 1,
    pageSize: 10,
    totalPages: 1,
    studentRows: []
  };
  const initialQuery = new URLSearchParams(window.location.search || '');

  function setStatus(msg, isErr) { C.setStatus(el.statusMsg, msg, isErr); }
  function setRequestMsg(msg, isErr) { C.setStatus(el.crMsg, msg, isErr); }
  function setReviewMsg(msg, isErr) { C.setStatus(el.cvMsg, msg, isErr); }
  function institutionId() { return String(el.institution.value || '').trim(); }
  function campusId() { return String(el.campus.value || '').trim(); }
  function sectionId() { return String(el.section.value || '').trim(); }

  function updatePager(total) {
    el.pageMeta.textContent = `Page ${state.page} of ${Math.max(1, state.totalPages)} • ${Number(total || 0)} record(s)`;
    window.GGShell.applyReadOnlyState(el.prevBtn, state.page <= 1, 'No previous page');
    window.GGShell.applyReadOnlyState(el.nextBtn, state.page >= state.totalPages, 'No next page');
  }

  function renderSections(targetSelect, instId, campus) {
    const rows = (state.lookups.sections || []).filter((x) => {
      if (campus && String(x.campusId || '') !== String(campus)) return false;
      return true;
    });
    C.fillSelect(targetSelect, rows, (x) => x.id, (x) => x.name, true, 'All Sections');
  }

  async function loadContext(preferredInstitutionId) {
    const out = await C.loadLookups({ institutionId: preferredInstitutionId || institutionId() || C.getActiveInstitutionId() });
    if (!out.ok) return setStatus(out.error || 'Unable to load context', true);
    state.lookups = out.data;
    C.fillSelect(el.institution, state.lookups.institutions, (x) => x.id, (x) => x.name, false);
    C.fillSelect(el.campus, state.lookups.campuses, (x) => x.id, (x) => x.name, true, 'All Campuses');
    renderSections(el.section, institutionId(), campusId());

    const fromCampus = String(initialQuery.get('campusId') || '').trim();
    if (fromCampus && Array.isArray(state.lookups.campuses) && state.lookups.campuses.some((x) => String(x.id || '') === fromCampus)) {
      el.campus.value = fromCampus;
      renderSections(el.section, institutionId(), fromCampus);
    }
    const fromSection = String(initialQuery.get('sectionId') || '').trim();
    if (fromSection) el.section.value = fromSection;
  }

  async function loadRows() {
    setStatus('Loading correction requests...');
    const out = await window.GGShell.getJson(window.GGShell.api('/attendance/corrections?' + C.buildQuery({
      token: C.token(),
      institutionId: institutionId() || undefined,
      campusId: campusId() || undefined,
      sectionId: sectionId() || undefined,
      status: String(el.status.value || '').trim() || undefined,
      fromDate: String(el.fromDate.value || '').trim() || undefined,
      toDate: String(el.toDate.value || '').trim() || undefined,
      page: state.page,
      pageSize: state.pageSize
    })));
    if (!out || out.ok === false) {
      state.rows = [];
      el.body.innerHTML = '<tr><td colspan="9">No data.</td></tr>';
      return setStatus((out && out.error) || 'Unable to load corrections', true);
    }
    state.rows = Array.isArray(out.rows) ? out.rows : [];
    state.canReview = Boolean(out.canReview);
    state.totalPages = Math.max(1, Number(out.totalPages || 1));
    if (state.page > state.totalPages) state.page = state.totalPages;
    updatePager(out.total || 0);

    if (!state.rows.length) {
      el.body.innerHTML = '<tr><td colspan="9">No correction requests found.</td></tr>';
      return setStatus('Loaded.');
    }

    el.body.innerHTML = state.rows.map((row) => {
      const action = (String(row.status || '') === 'PENDING' && state.canReview)
        ? `<button type="button" class="pill correction-review-btn" data-id="${C.escapeHtml(row.correction_request_id || '')}">Review</button>`
        : '<button type="button" class="pill readonly-dither" disabled aria-disabled="true">Review</button>';
      return '<tr>' +
        `<td>${C.escapeHtml(row.attendance_date || '-')} • P${C.escapeHtml(row.period_no || '-')}</td>` +
        `<td>${C.escapeHtml(row.student_name || '-')} <span class="context-meta">${C.escapeHtml(row.student_ref || '')}</span></td>` +
        `<td>${C.escapeHtml(row.section_name || '-')}</td>` +
        `<td>${C.escapeHtml(row.old_status || '-')}</td>` +
        `<td>${C.escapeHtml(row.requested_status || '-')}</td>` +
        `<td>${C.escapeHtml(row.status || '-')}</td>` +
        `<td>${C.escapeHtml(row.requested_by_mobile || '-')}</td>` +
        `<td>${C.escapeHtml(row.review_notes || '-')}</td>` +
        `<td>${action}</td>` +
      '</tr>';
    }).join('');
    setStatus('Loaded.');
  }

  async function loadStudentsForRequest() {
    const secId = String(el.crSection.value || '').trim();
    state.studentRows = [];
    C.fillSelect(el.crStudent, [], (x) => x.studentId, (x) => x.fullName, true, 'Select Student');
    if (!secId) return;

    let page = 1;
    let totalPages = 1;
    const rows = [];
    do {
      const out = await window.GGShell.getJson(window.GGShell.api('/students/list?' + C.buildQuery({
        token: C.token(),
        institutionId: String(el.crInstitution.value || '').trim() || undefined,
        campusId: String(el.crCampus.value || '').trim() || undefined,
        page,
        pageSize: 100,
        isActive: true
      })));
      if (!out || out.ok === false) break;
      (Array.isArray(out.rows) ? out.rows : []).forEach((row) => {
        if (String(row.sectionId || '') !== secId) return;
        rows.push({
          studentId: String(row.studentId || ''),
          fullName: String(row.fullName || '-'),
          roll: String(row.rollNumber || row.admissionNumber || '')
        });
      });
      totalPages = Math.max(1, Number(out.totalPages || 1));
      page += 1;
    } while (page <= totalPages && page <= 20);

    state.studentRows = rows;
    C.fillSelect(el.crStudent, rows, (x) => x.studentId, (x) => `${x.fullName} • ${x.roll || '-'}`, true, 'Select Student');
  }

  async function openRequestModal() {
    setRequestMsg('', false);
    C.fillSelect(el.crInstitution, state.lookups.institutions, (x) => x.id, (x) => x.name, false);
    C.fillSelect(el.crCampus, state.lookups.campuses, (x) => x.id, (x) => x.name, true, 'All Campuses');
    renderSections(el.crSection, institutionId(), campusId());
    el.crInstitution.value = institutionId();
    el.crCampus.value = campusId();
    el.crSection.value = sectionId();
    el.crDate.value = C.getTodayIso();
    el.crPeriod.value = '1';
    el.crReason.value = '';
    await loadStudentsForRequest();
    el.requestModal.classList.remove('hidden');
  }

  function closeRequestModal() {
    el.requestModal.classList.add('hidden');
  }

  async function saveRequest() {
    const payload = {
      token: C.token(),
      institutionId: String(el.crInstitution.value || '').trim() || undefined,
      sectionId: String(el.crSection.value || '').trim(),
      studentId: String(el.crStudent.value || '').trim(),
      attendanceDate: String(el.crDate.value || '').trim(),
      periodNo: Number(el.crPeriod.value || 1),
      requestedStatus: String(el.crRequestedStatus.value || '').trim(),
      reason: String(el.crReason.value || '').trim()
    };
    if (!payload.sectionId || !payload.studentId || !payload.attendanceDate || !payload.reason) {
      return setRequestMsg('Section, student, date and reason are required.', true);
    }
    setRequestMsg('Submitting request...');
    const out = await window.GGShell.postJson(window.GGShell.api('/attendance/corrections/request'), payload);
    if (!out || out.ok === false) return setRequestMsg((out && out.error) || 'Unable to submit request', true);
    setRequestMsg('Request submitted.');
    await loadRows();
    window.setTimeout(closeRequestModal, 500);
  }

  function openReviewModal(requestId) {
    const row = state.rows.find((x) => String(x.correction_request_id || '') === String(requestId || ''));
    if (!row) return;
    setReviewMsg('', false);
    el.cvRequestId.value = String(row.correction_request_id || '');
    el.cvDecision.value = 'APPROVE';
    el.cvNote.value = '';
    el.cvSummary.textContent = `${row.attendance_date || '-'} P${row.period_no || '-'} • ${row.student_name || '-'} • ${row.old_status || '-'} → ${row.requested_status || '-'}`;
    el.reviewModal.classList.remove('hidden');
  }

  function closeReviewModal() {
    el.reviewModal.classList.add('hidden');
  }

  async function saveReview() {
    const requestId = String(el.cvRequestId.value || '').trim();
    if (!requestId) return setReviewMsg('Request context missing.', true);
    setReviewMsg('Saving review...');
    const out = await window.GGShell.postJson(window.GGShell.api('/attendance/corrections/review'), {
      token: C.token(),
      institutionId: institutionId() || undefined,
      correctionRequestId: requestId,
      decision: String(el.cvDecision.value || '').trim(),
      note: String(el.cvNote.value || '').trim() || undefined
    });
    if (!out || out.ok === false) return setReviewMsg((out && out.error) || 'Unable to save review', true);
    setReviewMsg('Saved.');
    await loadRows();
    window.setTimeout(closeReviewModal, 500);
  }

  function bind() {
    el.loadBtn.addEventListener('click', () => { state.page = 1; loadRows(); });
    el.pageSize.addEventListener('change', () => { state.pageSize = Number(el.pageSize.value || 10); state.page = 1; loadRows(); });
    el.prevBtn.addEventListener('click', () => { if (state.page > 1) { state.page -= 1; loadRows(); } });
    el.nextBtn.addEventListener('click', () => { if (state.page < state.totalPages) { state.page += 1; loadRows(); } });
    el.campus.addEventListener('change', () => renderSections(el.section, institutionId(), campusId()));
    el.institution.addEventListener('change', async () => { await loadContext(institutionId()); await loadRows(); });
    el.openRequestBtn.addEventListener('click', openRequestModal);
    el.requestSaveBtn.addEventListener('click', saveRequest);
    el.requestCloseBtn.addEventListener('click', closeRequestModal);
    el.requestModal.addEventListener('click', (e) => { if (e.target === el.requestModal) closeRequestModal(); });
    el.crCampus.addEventListener('change', async () => { renderSections(el.crSection, el.crInstitution.value, el.crCampus.value); await loadStudentsForRequest(); });
    el.crSection.addEventListener('change', loadStudentsForRequest);
    el.reviewSaveBtn.addEventListener('click', saveReview);
    el.reviewCloseBtn.addEventListener('click', closeReviewModal);
    el.reviewModal.addEventListener('click', (e) => { if (e.target === el.reviewModal) closeReviewModal(); });
    el.body.addEventListener('click', (e) => {
      const btn = e.target instanceof HTMLElement ? e.target.closest('.correction-review-btn') : null;
      if (!btn) return;
      openReviewModal(String(btn.getAttribute('data-id') || ''));
    });
    window.GGShell.applyReadOnlyState(el.openRequestBtn, false, '');
    window.GGShell.applyReadOnlyState(el.reviewSaveBtn, !state.canReview, READ_ONLY_REASON);
  }

  (async function boot() {
    await window.GGShell.boot();
    state.pageSize = Number(el.pageSize.value || 10);
    const fromInstitution = String(initialQuery.get('institutionId') || '').trim();
    await loadContext(fromInstitution || undefined);
    if (fromInstitution) el.institution.value = fromInstitution;
    bind();
    await loadRows();
  })();
})();
