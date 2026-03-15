(function () {
  'use strict';

  const C = window.GGAttendanceCommon;

  window.GGShell.mountPage({
    title: 'Student Leave Requests',
    activeNav: 'attendance_leaves',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card">' +
        '<div class="dash-card-head table-actions-head"><button id="alLoadBtn" type="button" class="pill">Load Requests</button></div>' +
        '<div class="admin-filters">' +
          '<select id="alInstitution"></select>' +
          '<select id="alCampus"></select>' +
          '<select id="alStudent"></select>' +
          '<input id="alFrom" type="date" />' +
          '<input id="alTo" type="date" />' +
          '<input id="alReason" placeholder="Leave reason" />' +
          '<input id="alAttachment" type="file" accept=".pdf,image/*" />' +
          '<select id="alStatusFilter"><option value="">All Status</option><option value="PENDING">PENDING</option><option value="APPROVED">APPROVED</option><option value="REJECTED">REJECTED</option><option value="CANCELLED">CANCELLED</option></select>' +
          '<button id="alRequestBtn" type="button" class="pill">Request Leave</button>' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Student</th><th>Section</th><th>From</th><th>To</th><th>Days</th><th>Status</th><th>Reason</th><th>Attachment</th><th>Action</th></tr></thead><tbody id="alBody"></tbody></table></div>' +
        '<p id="alStatus" class="msg"></p>' +
      '</section>'
  });

  document.body.classList.add('attendance-page');

  const el = {
    institution: document.getElementById('alInstitution'),
    campus: document.getElementById('alCampus'),
    student: document.getElementById('alStudent'),
    from: document.getElementById('alFrom'),
    to: document.getElementById('alTo'),
    reason: document.getElementById('alReason'),
    attachment: document.getElementById('alAttachment'),
    statusFilter: document.getElementById('alStatusFilter'),
    loadBtn: document.getElementById('alLoadBtn'),
    requestBtn: document.getElementById('alRequestBtn'),
    body: document.getElementById('alBody'),
    status: document.getElementById('alStatus')
  };

  function institutionId() { return String(el.institution.value || '').trim(); }
  function campusId() { return String(el.campus.value || '').trim(); }
  function studentId() { return String(el.student.value || '').trim(); }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!file) return resolve('');
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Unable to read attachment'));
      reader.readAsDataURL(file);
    });
  }

  async function loadStudentsFallback() {
    const out = await window.GGShell.getJson(window.GGShell.api(`/students/list?${C.buildQuery({ token: C.token(), institutionId: institutionId() || undefined, campusId: campusId() || undefined, page: 1, pageSize: 500, isActive: true })}`));
    if (!out || out.ok === false) return [];
    return (Array.isArray(out.rows) ? out.rows : []).map((x) => ({ studentId: x.studentId, fullName: x.fullName, admissionNumber: x.admissionNumber || x.studentUniqueId || '', sectionName: x.sectionName || '' }));
  }

  async function loadContext() {
    const out = await C.loadLookups({ institutionId: institutionId() || C.getActiveInstitutionId() });
    if (!out.ok) return C.setStatus(el.status, out.error || 'Unable to load context', true);

    C.fillSelect(el.institution, out.data.institutions, (x) => x.id, (x) => x.name, false);
    const activeId = C.getActiveInstitutionId();
    if (activeId && out.data.institutions.some((x) => String(x.id) === activeId)) el.institution.value = activeId;
    C.fillSelect(el.campus, out.data.campuses, (x) => x.id, (x) => x.name, true, 'All Campuses');

    const wardOut = await window.GGShell.getJson(window.GGShell.api(`/attendance/wards?${C.buildQuery({ token: C.token(), institutionId: institutionId() || undefined })}`));
    let studentRows = wardOut && wardOut.ok ? (Array.isArray(wardOut.rows) ? wardOut.rows : []) : [];
    if (!studentRows.length) studentRows = await loadStudentsFallback();

    C.fillSelect(el.student, studentRows, (x) => x.studentId, (x) => `${x.fullName || '-'} • ${x.admissionNumber || '-'}${x.sectionName ? ` • ${x.sectionName}` : ''}`, true, 'Select Student');

    await loadRequests();
  }

  async function requestLeave() {
    if (!studentId()) return C.setStatus(el.status, 'Select student first.', true);
    const fromDate = String(el.from.value || '').trim();
    const toDate = String(el.to.value || '').trim();
    if (!fromDate || !toDate) return C.setStatus(el.status, 'From/To date required.', true);
    const attachmentFile = el.attachment && el.attachment.files && el.attachment.files[0] ? el.attachment.files[0] : null;
    let attachmentDataUrl = '';
    if (attachmentFile) {
      const maxBytes = 8 * 1024 * 1024;
      if (attachmentFile.size > maxBytes) return C.setStatus(el.status, 'Attachment too large. Max 8MB allowed.', true);
      attachmentDataUrl = String(await readFileAsDataUrl(attachmentFile));
    }

    C.setStatus(el.status, 'Submitting request...');
    const out = await window.GGShell.postJson(window.GGShell.api('/attendance/leaves/request'), {
      token: C.token(),
      institutionId: institutionId() || undefined,
      studentId: studentId(),
      fromDate,
      toDate,
      reason: String(el.reason.value || '').trim() || undefined,
      attachmentDataUrl: attachmentDataUrl || undefined,
      attachmentFileName: attachmentFile ? String(attachmentFile.name || '') : undefined,
      attachmentMimeType: attachmentFile ? String(attachmentFile.type || '') : undefined
    });

    if (!out || out.ok === false) return C.setStatus(el.status, (out && out.error) || 'Unable to request leave', true);
    if (el.attachment) el.attachment.value = '';
    C.setStatus(el.status, 'Leave requested.');
    await loadRequests();
  }

  async function reviewLeave(id, decision) {
    if (!id) return;
    const note = decision === 'REJECT' ? (window.prompt('Reason for rejection') || '').trim() : '';
    const out = await window.GGShell.postJson(window.GGShell.api('/attendance/leaves/review'), {
      token: C.token(),
      institutionId: institutionId() || undefined,
      leaveRequestId: id,
      decision,
      note: note || undefined
    });
    if (!out || out.ok === false) return C.setStatus(el.status, (out && out.error) || 'Unable to review leave', true);
    C.setStatus(el.status, `Leave ${decision === 'APPROVE' ? 'approved' : 'rejected'}.`);
    await loadRequests();
  }

  async function loadRequests() {
    C.setStatus(el.status, 'Loading requests...');
    const fromDate = String(el.from.value || '').trim();
    const toDate = String(el.to.value || '').trim();
    const query = C.buildQuery({
      token: C.token(),
      institutionId: institutionId() || undefined,
      campusId: campusId() || undefined,
      studentId: studentId() || undefined,
      status: String(el.statusFilter.value || '').trim() || undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      page: 1,
      pageSize: 100
    });
    const out = await window.GGShell.getJson(window.GGShell.api(`/attendance/leaves?${query}`));
    if (!out || out.ok === false) return C.setStatus(el.status, (out && out.error) || 'Unable to load requests', true);

    const rows = Array.isArray(out.rows) ? out.rows : [];
    el.body.innerHTML = rows.map((row) => {
      const canReview = Boolean(out.canReview) && String(row.status || '') === 'PENDING';
      const actions = canReview
        ? `<button type="button" class="pill al-approve" data-id="${C.escapeHtml(row.leave_request_id)}">Approve</button><button type="button" class="pill al-reject" data-id="${C.escapeHtml(row.leave_request_id)}">Reject</button>`
        : '-';
      const attachmentPath = String(row.attachment_path || '').trim();
      const attachmentName = String(row.attachment_file_name || '').trim() || 'Download';
      const attachmentHtml = attachmentPath
        ? `<a class="pill" href="${C.escapeHtml(window.GGShell.api(attachmentPath))}" target="_blank" rel="noopener noreferrer">${C.escapeHtml(attachmentName)}</a>`
        : '-';
      return (
        '<tr>' +
        `<td>${C.escapeHtml(row.student_name || '-')}</td>` +
        `<td>${C.escapeHtml(row.section_name || '-')}</td>` +
        `<td>${C.escapeHtml(row.from_date || '-')}</td>` +
        `<td>${C.escapeHtml(row.to_date || '-')}</td>` +
        `<td>${C.escapeHtml(row.total_days || 0)}</td>` +
        `<td>${C.escapeHtml(row.status || '-')}</td>` +
        `<td>${C.escapeHtml(row.reason || '-')}</td>` +
        `<td>${attachmentHtml}</td>` +
        `<td>${actions}</td>` +
        '</tr>'
      );
    }).join('') || '<tr><td colspan="9">No leave requests found.</td></tr>';

    Array.from(document.querySelectorAll('.al-approve')).forEach((btn) => btn.addEventListener('click', () => reviewLeave(String(btn.getAttribute('data-id') || ''), 'APPROVE')));
    Array.from(document.querySelectorAll('.al-reject')).forEach((btn) => btn.addEventListener('click', () => reviewLeave(String(btn.getAttribute('data-id') || ''), 'REJECT')));

    C.setStatus(el.status, `Loaded ${rows.length} request(s).`);
  }

  function bind() {
    el.institution.addEventListener('change', loadContext);
    el.campus.addEventListener('change', loadContext);
    el.statusFilter.addEventListener('change', loadRequests);
    el.student.addEventListener('change', loadRequests);
    el.loadBtn.addEventListener('click', loadRequests);
    el.requestBtn.addEventListener('click', requestLeave);
  }

  (async function boot() {
    await window.GGShell.boot();
    el.from.value = C.getTodayIso();
    el.to.value = C.getTodayIso();
    bind();
    await loadContext();
  })();
})();
