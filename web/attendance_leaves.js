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
      `<section class="dash-card news-tools leave-board">
        <div class="dash-card-head">
          <h3 id="alPageHeading">Leaves</h3>
          <button id="alLoadBtn" type="button" class="pill">Refresh</button>
        </div>
        <p id="alPageSubheading" class="msg"></p>
        <div class="leave-fields leave-scope">
          <label>Institution<select id="alInstitution"></select></label>
          <label>Campus<select id="alCampus"></select></label>
          <label>Student<select id="alStudent"></select></label>
        </div>
        <section class="leave-editor">
          <h4 id="alFormTitle">Apply for leave</h4>
          <div class="leave-fields">
            <label>From<input id="alFrom" type="date"></label>
            <label>To<input id="alTo" type="date"></label>
            <div id="alRequestCard">
              <label>Reason<input id="alReason" placeholder="Reason for leave"></label>
              <button id="alRequestBtn" type="button" class="pill">Request leave</button>
            </div>
          </div>
        </section>
        <p id="alStatus" class="msg" role="status"></p>
        <div class="leave-history">
          <h4>Requests</h4>
          <select id="alStatusFilter" aria-label="Filter requests by status"><option value="">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="CANCELLED">Cancelled</option></select>
        </div>
        <div id="alBody"></div>
      </section>`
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
    node.closest('label').hidden=!visible;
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
      setControlVisibility(el.institution, state.institutions.length > 1);
      setControlVisibility(el.campus, state.campuses.length > 1);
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
    const applying=state.mode==='requester';
    document.getElementById('alFormTitle').textContent=applying?'Apply for leave':'Filter by date';
    el.loadBtn.textContent=applying?'Refresh':'Load requests';
    el.requestCard.hidden=!applying;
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
      } else if (out.data.campuses.length === 1) {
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

  function renderHistory(rows) {
    if(preferredMode==='requester'){
      let host=document.getElementById('leaveCalendar');
      if(!host){
        host=document.createElement('div');
        host.id='leaveCalendar';
        el.body.before(host);
      }
      window.GGDates.dateDisclosure(host,'Leave calendar',rows.map(r=>({
        from:String(r.from_date).slice(0,10),to:String(r.to_date).slice(0,10),
        label:r.status,text:'Leave · '+r.status,tone:r.status==='APPROVED'?'LEAVE':'event'
      })));
    }
    const esc=C.escapeHtml;
    const date=value=>{
      const raw=String(value||'').slice(0,10);
      const d=new Date(raw+'T12:00:00');
      return Number.isNaN(+d)?raw:d.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
    };
    el.body.innerHTML=rows.map(row=>{
      const status=String(row.status||'').toUpperCase();
      const tone=status==='APPROVED'?'news-done':status==='PENDING'?'news-tag':status==='REJECTED'?'news-tag danger':'';
      const start=date(row.from_date),end=date(row.to_date);
      const action=renderActionCell(row);
      const path=String(row.attachment_path||'').trim();
      return `<article class="leave-entry">
        <div>
          <div class="leave-line">
            <strong>${esc(start===end?start:start+' to '+end)}</strong>
            ${row.total_days?`<span>${esc(String(row.total_days))} ${Number(row.total_days)===1?'day':'days'}</span>`:''}
            <span class="${tone}">${esc(status.slice(0,1)+status.slice(1).toLowerCase())}</span>
          </div>
          <div class="leave-student">${[row.student_name,row.section_name].filter(Boolean).map(esc).join(' · ')}</div>
          ${row.reason?`<p dir="auto" class="news-copy">${esc(row.reason)}</p>`:''}
        </div>
        ${path||action!=='-'?`<div class="leave-actions">
          ${path?`<a class="pill" ${window.GGShell.fileAttributes(path,institutionId())} target="_blank" rel="noopener noreferrer">${esc(row.attachment_file_name||'Download')}</a>`:''}
          ${action==='-'?'':action}
        </div>`:''}
      </article>`;
    }).join('')||'<p class="leave-empty">No leave requests found.</p>';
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
    renderHistory(rows);
    bindRowActions();
    C.setStatus(el.status, '');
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
      const source=window.GGShell.collection?.();
      const child=saved.record.rows.find(r=>r.id==='student');
      for(const input of [el.institution,el.campus,el.student])setControlVisibility(input,false);
      const history=()=>(source?source.rows():saved.valid()?saved.record.rows:[]).filter(r=>r.id!=='student').map(r=>({from_date:r.date,to_date:r.body,status:r.title}));
      el.statusFilter.onchange=()=>renderHistory(history().filter(r=>!el.statusFilter.value||r.status===el.statusFilter.value));
      el.pageSubheading.textContent=(child?.title||'Student')+' | Connect to cancel or check the latest status.';
      el.loadBtn.textContent='Refresh';
      el.loadBtn.onclick=()=>source?source.refresh():location.reload();
      source?.subscribe(el.statusFilter.onchange);
      if(!saved.transport)window.GGShell.onVerified?.(async()=>{
        await loadContext();
        if(!saved.valid())return;
        el.statusFilter.onchange=loadRequests;
        el.loadBtn.onclick=loadRequests;
      });
      el.statusFilter.onchange();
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
