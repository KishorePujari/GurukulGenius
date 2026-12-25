(function () {
  'use strict';

  const C = window.GGAttendanceCommon;
  const params = new URLSearchParams(window.location.search || '');
  const preferredMode = String(params.get('mode') || '').trim().toLowerCase() === 'requester' ? 'requester' : 'reviewer';

  window.GGShell.mountPage({
    title: preferredMode === 'requester' ? 'Leaves' : 'Student Leave Requests',
    activeNav: preferredMode === 'requester' ? 'leaves_root' : 'attendance_leaves',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card">' +
        '<div class="dash-card-head table-actions-head">' +
          '<div>' +
            `<h3 id="alPageHeading">${preferredMode === 'requester' ? 'Leaves' : 'Student Leave Requests'}</h3>` +
            `<p id="alPageSubheading" class="msg">${preferredMode === 'requester' ? 'Review previous leave requests, apply for a new leave, or cancel a pending one.' : 'Review and process student leave requests for your institution.'}</p>` +
          '</div>' +
          '<button id="alLoadBtn" type="button" class="pill">Load Requests</button>' +
        '</div>' +
        '<div class="admin-filters">' +
          '<select id="alInstitution" aria-label="Institution"></select>' +
          '<select id="alCampus" aria-label="Campus"></select>' +
          '<select id="alStudent" aria-label="Student"></select>' +
          '<input id="alFrom" aria-label="Leave start date" type="date" />' +
          '<input id="alTo" aria-label="Leave end date" type="date" />' +
          '<select id="alStatusFilter" aria-label="Status"><option value="">All Status</option><option value="PENDING">PENDING</option><option value="APPROVED">APPROVED</option><option value="REJECTED">REJECTED</option><option value="CANCELLED">CANCELLED</option></select>' +
        '</div>' +
        '<div id="alRequestCard" class="dash-card" style="margin-top:16px;">' +
          '<div class="dash-card-head table-actions-head"><h3>Apply For Leave</h3></div>' +
          '<div class="admin-filters">' +
            '<input id="alReason" placeholder="Leave reason" />' +
            '<button id="alRequestBtn" type="button" class="pill">Request Leave</button>' +
          '</div>' +
        '</div>' +
        '<div class="table-wrap" style="margin-top:16px;"><table class="entity-table"><thead><tr><th>Student</th><th>Section</th><th>From</th><th>To</th><th>Days</th><th>Status</th><th>Reason</th><th>Attachment</th><th>Action</th></tr></thead><tbody id="alBody"></tbody></table></div>' +
        '<p id="alStatus" class="msg"></p>' +
      '</section>'
  });

  document.body.classList.add('attendance-page');

  const el = {
    pageHeading: document.getElementById('alPageHeading'),
    pageSubheading: document.getElementById('alPageSubheading'),
    requestCard: document.getElementById('alRequestCard'),
    institution: document.getElementById('alInstitution'),
    campus: document.getElementById('alCampus'),
    student: document.getElementById('alStudent'),
    from: document.getElementById('alFrom'),
    to: document.getElementById('alTo'),
    reason: document.getElementById('alReason'),
    statusFilter: document.getElementById('alStatusFilter'),
    loadBtn: document.getElementById('alLoadBtn'),
    requestBtn: document.getElementById('alRequestBtn'),
    body: document.getElementById('alBody'),
    status: document.getElementById('alStatus')
  };
  if(preferredMode==='reviewer'&&params.get('status')==='PENDING')el.statusFilter.value='PENDING';

  const state = {
    mode: preferredMode,
    canRequest: false,
    canCancel: false,
    canReview: false,
    studentRows: [],
    campuses: [],
    institutions: []
  };

  function institutionId() { return String(el.institution.value || '').trim(); }
  function campusId() { return String(el.campus.value || '').trim(); }
  function studentId() { return String(el.student.value || '').trim(); }

  function wardStudentId() {
    const activeWard = window.GGShell.getActiveWard ? (window.GGShell.getActiveWard() || {}) : {};
    return String(activeWard.studentId || activeWard.id || '').trim();
  }

  function activeWardRecord() {
    return window.GGShell.getActiveWard ? (window.GGShell.getActiveWard() || null) : null;
  }

  function activeProfile() {
    return window.GGShell.getActiveProfile ? (window.GGShell.getActiveProfile() || {}) : {};
  }

  function currentRoleCode() {
    return window.GGShell.getRoleCode ? String(window.GGShell.getRoleCode() || '').trim().toUpperCase() : '';
  }

  function isWardAwareRequester() {
    const roleCode = currentRoleCode();
    return roleCode === 'PARENT' || roleCode === 'STUDENT';
  }

  function setControlVisibility(node, visible) {
    if (!(node instanceof HTMLElement)) return;
    node.style.display = visible ? '' : 'none';
  }

  function showActionError(message) {
    const text = String(message || 'Something went wrong.').trim() || 'Something went wrong.';
    C.setStatus(el.status, text, true);
    if (window.GGShell && typeof window.GGShell.showErrorDialog === 'function') {
      window.GGShell.showErrorDialog(text, { title: 'Leave Request Error' });
      return;
    }
  }

  function syncRequesterSelectors() {
    if (state.mode !== 'requester') {
      setControlVisibility(el.institution, true);
      setControlVisibility(el.campus, true);
      setControlVisibility(el.student, true);
      return;
    }

    const hasInstitutionChoice = state.institutions.length > 1;
    const hasCampusChoice = !isWardAwareRequester() && state.campuses.length > 1;
    const activeWard = activeWardRecord();
    const linkedStudents = state.studentRows;
    const hasStudentChoice = !activeWard && linkedStudents.length > 1;

    setControlVisibility(el.institution, hasInstitutionChoice);
    setControlVisibility(el.campus, hasCampusChoice);
    setControlVisibility(el.student, hasStudentChoice);
  }

  function syncChrome() {
    if (el.pageHeading) {
      if (state.mode === 'requester') {
        const activeWard = activeWardRecord();
        const wardName = String((activeWard && (activeWard.fullName || activeWard.studentName)) || '').trim();
        el.pageHeading.textContent = wardName ? `Leaves for ${wardName}` : 'Leaves';
      } else {
        el.pageHeading.textContent = 'Student Leave Requests';
      }
    }
    if (el.pageSubheading) {
      if (state.mode === 'requester') {
        const activeWard = activeWardRecord();
        const wardName = String((activeWard && (activeWard.fullName || activeWard.studentName)) || '').trim();
        el.pageSubheading.textContent = wardName
          ? `Review previous leave requests, apply for a new leave, or cancel a pending one for ${wardName}.`
          : 'Review previous leave requests, apply for a new leave, or cancel a pending one.';
      } else {
        el.pageSubheading.textContent = 'Review and process student leave requests for your institution.';
      }
    }
    if (el.requestCard) el.requestCard.style.display = state.mode === 'requester' ? '' : 'none';
    syncRequesterSelectors();
  }

  async function loadStudentsFallback() {
    const out = await window.GGShell.getJson(window.GGShell.api(`/students/list?${C.buildQuery({ token: C.token(), institutionId: institutionId() || undefined, campusId: campusId() || undefined, page: 1, pageSize: 500, isActive: true })}`));
    if (!out || out.ok === false) return [];
    return (Array.isArray(out.rows) ? out.rows : []).map((x) => ({
      studentId: x.studentId,
      fullName: x.fullName,
      admissionNumber: x.admissionNumber || x.studentUniqueId || '',
      sectionName: x.sectionName || ''
    }));
  }

  function applyStudentOptions(studentRows) {
    state.studentRows = Array.isArray(studentRows) ? studentRows.slice() : [];
    C.fillSelect(
      el.student,
      state.studentRows,
      (x) => x.studentId,
      (x) => `${x.fullName || '-'}${x.admissionNumber ? ` • ${x.admissionNumber}` : ''}${x.sectionName ? ` • ${x.sectionName}` : ''}`,
      true,
      state.mode === 'requester' ? 'Select Student' : 'All Students'
    );
    if (state.mode === 'requester' && state.studentRows.length === 1) {
      el.student.value = String(state.studentRows[0].studentId || '');
    }
    const activeWardId = wardStudentId();
    if (state.mode === 'requester' && activeWardId && state.studentRows.some((row) => String(row.studentId || '') === activeWardId)) {
      el.student.value = activeWardId;
    }
  }

  async function loadContext() {
    const out = await C.loadLookups({ institutionId: institutionId() || C.getActiveInstitutionId() });
    if (!out.ok) return showActionError(out.error || 'Unable to load context');

    state.institutions = Array.isArray(out.data.institutions) ? out.data.institutions.slice() : [];
    state.campuses = Array.isArray(out.data.campuses) ? out.data.campuses.slice() : [];

    C.fillSelect(el.institution, out.data.institutions, (x) => x.id, (x) => x.name, false);
    const activeId = C.getActiveInstitutionId() || String(activeProfile().tenantId || '').trim();
    if (activeId && out.data.institutions.some((x) => String(x.id) === activeId)) el.institution.value = activeId;
    C.fillSelect(el.campus, out.data.campuses, (x) => x.id, (x) => x.name, true, 'All Campuses');

    if (!isWardAwareRequester()) {
      const ward = activeWardRecord();
      const wardCampusId = String((ward && ward.campusId) || '').trim();
      const profileCampusId = String(activeProfile().campusId || '').trim();
      const campusChoice = wardCampusId || profileCampusId;
      if (campusChoice && out.data.campuses.some((x) => String(x.id) === campusChoice)) {
        el.campus.value = campusChoice;
      } else if (state.mode === 'requester' && out.data.campuses.length === 1) {
        el.campus.value = String(out.data.campuses[0].id || '');
      }
    } else {
      el.campus.value = '';
    }

    const wardOut = await window.GGShell.getJson(window.GGShell.api(`/attendance/wards?${C.buildQuery({ token: C.token(), institutionId: institutionId() || undefined })}`));
    let studentRows = wardOut && wardOut.ok ? (Array.isArray(wardOut.rows) ? wardOut.rows : []) : [];
    if (!studentRows.length) studentRows = await loadStudentsFallback();
    if (state.mode === 'requester' && !isWardAwareRequester() && campusId()) {
      const selectedCampusId = campusId();
      const filteredByCampus = studentRows.filter((row) => String(row.campusId || row.campus_id || '') === selectedCampusId);
      if (filteredByCampus.length) studentRows = filteredByCampus;
    }
    applyStudentOptions(studentRows);

    await loadRequests();
  }

  async function requestLeave() {
    if (!state.canRequest) return C.setStatus(el.status, 'You do not have leave request access.', true);
    if (!studentId()) return C.setStatus(el.status, 'Select student first.', true);
    const fromDate = String(el.from.value || '').trim();
    const toDate = String(el.to.value || '').trim();
    if (!fromDate || !toDate) return C.setStatus(el.status, 'From/To date required.', true);

    C.setStatus(el.status, 'Submitting request...');
    const out = await window.GGShell.postJson(window.GGShell.api('/attendance/leaves/request'), {
      token: C.token(),
      institutionId: institutionId() || undefined,
      studentId: studentId(),
      fromDate,
      toDate,
      reason: String(el.reason.value || '').trim() || undefined
    });

    if (!out || out.ok === false) return showActionError((out && out.error) || 'Unable to request leave');
    if (el.reason) el.reason.value = '';
    C.setStatus(el.status, 'Leave requested.');
    await loadRequests();
  }

  async function submitDecision(id, decision) {
    if (!id) return;
    const isReject = decision === 'REJECT';
    const isCancel = decision === 'CANCEL';
    const note = isReject ? (window.prompt('Reason for rejection') || '').trim() : '';
    if (isCancel && !window.confirm('Cancel this pending leave request?')) return;
    const out = await window.GGShell.postJson(window.GGShell.api('/attendance/leaves/review'), {
      token: C.token(),
      institutionId: institutionId() || undefined,
      leaveRequestId: id,
      decision,
      note: note || undefined
    });
    if (!out || out.ok === false) return showActionError((out && out.error) || 'Unable to update leave request');
    const verb = isCancel ? 'cancelled' : (decision === 'APPROVE' ? 'approved' : 'rejected');
    C.setStatus(el.status, `Leave ${verb}.`);
    await loadRequests();
  }

  function renderActionCell(row) {
    const isPending = String(row.status || '').toUpperCase() === 'PENDING';
    const leaveId = C.escapeHtml(row.leave_request_id || '');
    if (!isPending) return '-';
    if (state.mode === 'reviewer' && state.canReview) {
      return `<button type="button" class="pill al-approve" data-id="${leaveId}">Approve</button><button type="button" class="pill al-reject" data-id="${leaveId}">Reject</button>`;
    }
    if (state.mode === 'requester' && state.canCancel) {
      return `<button type="button" class="pill al-cancel" data-id="${leaveId}">Cancel</button>`;
    }
    return '-';
  }

  function bindRowActions() {
    Array.from(document.querySelectorAll('.al-approve')).forEach((btn) => btn.addEventListener('click', () => submitDecision(String(btn.getAttribute('data-id') || ''), 'APPROVE')));
    Array.from(document.querySelectorAll('.al-reject')).forEach((btn) => btn.addEventListener('click', () => submitDecision(String(btn.getAttribute('data-id') || ''), 'REJECT')));
    Array.from(document.querySelectorAll('.al-cancel')).forEach((btn) => btn.addEventListener('click', () => submitDecision(String(btn.getAttribute('data-id') || ''), 'CANCEL')));
  }

  async function loadRequests() {
    C.setStatus(el.status, 'Loading requests...');
    const requestFromDate = String(el.from.value || '').trim();
    const requestToDate = String(el.to.value || '').trim();
    const useDateFilters = state.mode !== 'requester';
    const query = C.buildQuery({
      token: C.token(),
      institutionId: institutionId() || undefined,
      campusId: campusId() || undefined,
      studentId: studentId() || undefined,
      status: String(el.statusFilter.value || '').trim() || undefined,
      fromDate: useDateFilters ? (requestFromDate || undefined) : undefined,
      toDate: useDateFilters ? (requestToDate || undefined) : undefined,
      page: 1,
      pageSize: 100
    });
    const out = await window.GGShell.getJson(window.GGShell.api(`/attendance/leaves?${query}`));
    if (!out || out.ok === false) return showActionError((out && out.error) || 'Unable to load requests');

    state.canRequest = Boolean(out.canRequest);
    state.canCancel = Boolean(out.canCancel);
    state.canReview = Boolean(out.canReview);
    if (preferredMode !== 'requester' && !state.canReview && state.canRequest) state.mode = 'requester';
    syncChrome();

    const rows = Array.isArray(out.rows) ? out.rows : [];
    el.body.innerHTML = rows.map((row) => {
      const attachmentPath = String(row.attachment_path || '').trim();
      const attachmentName = String(row.attachment_file_name || '').trim() || 'Download';
      const attachmentHtml = attachmentPath
        ? `<a class="pill" ${window.GGShell.fileAttributes(attachmentPath,institutionId())} target="_blank" rel="noopener noreferrer">${C.escapeHtml(attachmentName)}</a>`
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
        `<td>${renderActionCell(row)}</td>` +
        '</tr>'
      );
    }).join('') || '<tr><td colspan="9">No leave requests found.</td></tr>';

    bindRowActions();
    C.setStatus(el.status, `Loaded ${rows.length} request(s).`);
  }

  function bind() {
    el.institution.addEventListener('change', loadContext);
    el.campus.addEventListener('change', loadContext);
    el.statusFilter.addEventListener('change', loadRequests);
    el.student.addEventListener('change', loadRequests);
    el.loadBtn.addEventListener('click', loadRequests);
    el.requestBtn.addEventListener('click', requestLeave);
    window.addEventListener('gg:ward-changed', async () => {
      if (state.mode !== 'requester') return;
      syncChrome();
      await loadContext();
    });
  }

  (async function boot() {
    await window.GGShell.boot();
    el.from.value = C.getTodayIso();
    el.to.value = C.getTodayIso();
    el.reason.maxLength=800;
    const saved=window.GGShell.savedScreen?.();
    if(saved && preferredMode==='requester'){
      const child=saved.record.rows.find(r=>r.id==='student');
      for(const input of [el.institution,el.campus,el.student,el.statusFilter])input.style.display='none';
      el.pageSubheading.textContent=(child?.title||'Student')+' | Connect to cancel or check the latest status.';
      el.loadBtn.textContent='Refresh';
      el.loadBtn.onclick=()=>location.reload();
      const history=document.createElement('section');
      el.body.closest('table').replaceWith(history);
      for(const row of saved.record.rows.filter(r=>r.id!=='student')){
        const line=document.createElement('p');
        line.textContent=row.date+' to '+row.body+' | '+row.title;
        history.append(line);
      }
      el.requestBtn.textContent='Save leave request';
      el.requestBtn.onclick=async()=>{
        el.requestBtn.disabled=true;
        try{
          await window.GGFlows.leave(el.from.value,el.to.value,el.reason.value.trim());
          el.reason.value='';
          C.setStatus(el.status,'Saved on this device. Waiting for school confirmation.');
          void window.GGFlows.retry();
        }catch(error){C.setStatus(el.status,error.message,true);}
        finally{el.requestBtn.disabled=false;}
      };
      return;
    }
    syncChrome();
    bind();
    await loadContext();
  })();
})();
