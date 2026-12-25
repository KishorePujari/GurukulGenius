(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Workflow Approvals',
    activeNav: 'workflow_approvals',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card">' +
        '<div class="dash-card-head"><h3>Qualification / Experience Requests</h3><button id="wfLoadBtn" type="button" class="pill">Load</button></div>' +
        '<p id="wfTaskContextHint" class="hint hidden"></p>' +
        '<div class="admin-filters">' +
          '<select id="wfInstitutionSelect" aria-label="Institution"></select>' +
          '<select id="wfStatusFilter" aria-label="Status"><option value="PENDING">Pending</option><option value="">All</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select>' +
          '<input id="wfStaffIdInput" type="search" aria-label="Staff name" placeholder="Search by staff name" />' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>When</th><th>Type</th><th>Staff</th><th>Action</th><th>Status</th><th>Requested changes</th><th>Review</th></tr></thead><tbody id="wfTableBody"></tbody></table></div>' +
        '<p id="wfStatus" class="msg"></p>' +
      '</section>'
  });

  const institutionSelect = document.getElementById('wfInstitutionSelect');
  const statusFilter = document.getElementById('wfStatusFilter');
  const staffIdInput = document.getElementById('wfStaffIdInput');
  const loadBtn = document.getElementById('wfLoadBtn');
  const tableBody = document.getElementById('wfTableBody');
  const statusEl = document.getElementById('wfStatus');
  const taskContextHint = document.getElementById('wfTaskContextHint');

  function cleanText(value) {
    return String(value || '').trim();
  }

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function escapeHtml(v) {
    return String(v || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function loadInstitutions() {
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/lookups?token=' + encodeURIComponent(window.GGShell.getSessionToken())));
    if (!out.ok) throw new Error(out.error || 'Unable to load institutions');
    const institutions = Array.isArray(out.institutions) ? out.institutions : [];
    institutionSelect.innerHTML = institutions.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
    const active = window.GGShell.getActiveProfile() || {};
    const activeId = cleanText(active.tenantId);
    if (activeId && institutions.some((x) => String(x.id || '') === activeId)) institutionSelect.value = activeId;
  }

  function selectedInstitutionId() {
    return cleanText(institutionSelect.value);
  }

  let taskStaff='',requests=[],sequence=0;
  function filterNames(){
    const term=staffIdInput.value.trim().toLowerCase();
    for(const row of tableBody.rows)row.hidden=!!row.cells[2]&&!row.cells[2].textContent.toLowerCase().includes(term);
    setStatus(requests.length && !Array.from(tableBody.rows).some(r=>!r.hidden)?'No matching staff.':'');
  }
  function details(data){
    const labels={qualificationName:'Qualification',degreeName:'Degree',institutionName:'Institution',
      completionYear:'Year',percentageOrCgpa:'Grade',teacherTraining:'Teacher training',certificationName:'Certificate',
      isHighest:'Highest qualification',employerName:'Employer',roleName:'Position',startDate:'From',endDate:'To',
      notes:'Notes',documentUrl:'Document'};
    return Object.entries(labels).filter(([key])=>data?.[key]!=null && data[key]!=='').map(([key,label])=>{
      const value=data[key];
      const text=key==='documentUrl'?'Attached':typeof value==='boolean'?(value?'Yes':'No'):String(value);
      return '<div><strong>'+label+':</strong> '+escapeHtml(text)+'</div>';
    }).join('')||'No additional details';
  }
  async function loadRows() {
    const current=++sequence;
    tableBody.replaceChildren();
    const institutionId = selectedInstitutionId();
    if (!institutionId) return;
    setStatus('Loading workflow requests...');
    const q = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId
    });
    const status = cleanText(statusFilter.value);
    const staffId = taskStaff;
    if (status) q.set('status', status);
    if (staffId) q.set('staffId', staffId);
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/staff/workflow/requests?' + q.toString()));
    if(current!==sequence)return;
    if (!out.ok) return setStatus(out.error || 'Unable to load workflow requests', true);
    const rows = Array.isArray(out.rows) ? out.rows : [];
    requests=rows;
    tableBody.innerHTML = rows.map((row) => {
      const canReview = String(row.status || '') === 'PENDING';
      const actions = canReview
        ? '<button type="button" class="pill" data-action="approve" data-id="' + escapeHtml(row.id) + '" data-type="' + escapeHtml(row.request_type) + '">Approve</button>' +
          '<button type="button" class="pill" data-action="approveLock" data-id="' + escapeHtml(row.id) + '" data-type="' + escapeHtml(row.request_type) + '">Approve & Lock</button>' +
          '<button type="button" class="pill" data-action="reject" data-id="' + escapeHtml(row.id) + '" data-type="' + escapeHtml(row.request_type) + '">Reject</button>'
        : '-';
      return '<tr>' +
        '<td>' + escapeHtml(row.created_at || '-') + '</td>' +
        '<td>' + escapeHtml(row.request_type || '-') + '</td>' +
        '<td>' + escapeHtml(row.full_name || '-') + '</td>' +
        '<td>' + escapeHtml(row.action_type || '-') + '</td>' +
        '<td>' + escapeHtml(row.status || '-') + '</td>' +
        '<td>' + details(row.payload) + '</td>' +
        '<td>' + actions + '</td>' +
      '</tr>';
    }).join('') || '<tr><td colspan="7">No requests found.</td></tr>';

    tableBody.querySelectorAll('button[data-action="approve"]').forEach((btn) => {
      btn.addEventListener('click', () => reviewRequest(btn, false, false));
    });
    tableBody.querySelectorAll('button[data-action="approveLock"]').forEach((btn) => {
      btn.addEventListener('click', () => reviewRequest(btn, false, true));
    });
    tableBody.querySelectorAll('button[data-action="reject"]').forEach((btn) => {
      btn.addEventListener('click', () => reviewRequest(btn, true, false));
    });
    filterNames();
  }

  async function reviewRequest(btn, isReject, lockAfterApprove) {
    const id = cleanText(btn.getAttribute('data-id'));
    const requestType = cleanText(btn.getAttribute('data-type')).toUpperCase();
    if (!id || !requestType) return;
    const note = isReject ? (window.prompt('Rejection reason') || '').trim() : (window.prompt('Review notes (optional)') || '').trim();
    if (isReject && !note) return setStatus('Rejection reason is required', true);
    setStatus('Submitting review...');
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/staff/workflow/request/review'), {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      requestType,
      requestId: id,
      decision: isReject ? 'REJECT' : 'APPROVE',
      reviewNotes: note || undefined,
      lockAfterApprove: isReject ? undefined : Boolean(lockAfterApprove)
    });
    if (!out.ok) return setStatus(out.error || 'Unable to review request', true);
    await loadRows();
  }

  loadBtn.addEventListener('click', loadRows);
  statusFilter.addEventListener('change', loadRows);
  institutionSelect.addEventListener('change', ()=>{
    taskStaff='';staffIdInput.value='';taskContextHint.classList.add('hidden');void loadRows();
  });
  staffIdInput.addEventListener('input',filterNames);

  (async function boot() {
    await window.GGShell.boot();
    await loadInstitutions();
    const params = new URLSearchParams(window.location.search);
    const sourceFromQuery = cleanText(params.get('source')).toLowerCase();
    const statusFromQuery = cleanText(params.get('status')).toUpperCase();
    const staffIdFromQuery = cleanText(params.get('staffId'));
    if (['PENDING', 'APPROVED', 'REJECTED'].includes(statusFromQuery)) statusFilter.value = statusFromQuery;
    taskStaff=staffIdFromQuery;
    if (taskContextHint && (sourceFromQuery === 'tasks'||taskStaff)) {
      taskContextHint.classList.remove('hidden');
      taskContextHint.textContent = taskStaff?'Showing requests for one staff member. ':'Showing requests from Tasks.';
      if(taskStaff){
        const reset=document.createElement('button');
        reset.type='button';reset.className='pill';reset.textContent='Show all staff';
        reset.onclick=()=>{taskStaff='';staffIdInput.value='';taskContextHint.classList.add('hidden');void loadRows();};
        taskContextHint.append(reset);
      }
    }
    await loadRows();
  })();
})();
