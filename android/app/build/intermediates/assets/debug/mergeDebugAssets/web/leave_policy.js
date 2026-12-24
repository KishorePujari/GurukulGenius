(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Institution Leave Policy',
    activeNav: 'leave_policy',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card">' +
        '<div class="dash-card-head"><h3>Leave Policies</h3><button id="leavePolicyLoadBtn" type="button" class="pill">Load</button></div>' +
        '<div class="admin-form-grid">' +
          '<label>Institution<select id="leavePolicyInstitutionSelect"></select></label>' +
          '<label>Leave Type<input id="leavePolicyTypeInput" placeholder="CL / SL / EL" /></label>' +
          '<label>Annual Quota Days<input id="leavePolicyQuotaInput" type="number" min="0" step="0.5" /></label>' +
          '<label>Carry Forward Limit<input id="leavePolicyCarryInput" type="number" min="0" step="0.5" /></label>' +
          '<label>Requires Approval<select id="leavePolicyApprovalInput"><option value="true">Yes</option><option value="false">No</option></select></label>' +
          '<label>Active<select id="leavePolicyActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
          '<button id="leavePolicySaveBtn" type="button" class="pill">Save Policy</button>' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Leave Type</th><th>Quota</th><th>Carry</th><th>Approval</th><th>Active</th></tr></thead><tbody id="leavePolicyTableBody"></tbody></table></div>' +
        '<p id="leavePolicyStatus" class="msg"></p>' +
      '</section>' +
      '<section class="dash-card">' +
        '<div class="dash-card-head"><h3>Leave Requests</h3><button id="leaveRequestLoadBtn" type="button" class="pill">Refresh</button></div>' +
        '<p id="leaveTaskContextHint" class="hint hidden"></p>' +
        '<div class="admin-filters">' +
          '<select id="leaveRequestStatusFilter" aria-label="Leave status"><option value=\"\">All Status</option><option value=\"PENDING\">Pending</option><option value=\"APPROVED\">Approved</option><option value=\"REJECTED\">Rejected</option><option value=\"CANCELLED\">Cancelled</option></select>' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Staff</th><th>Type</th><th>From</th><th>To</th><th>Days</th><th>Status</th><th>Action</th></tr></thead><tbody id="leaveRequestTableBody"></tbody></table></div>' +
        '<p id="leaveRequestStatus" class="msg"></p>' +
      '</section>'
  });

  const institutionSelect = document.getElementById('leavePolicyInstitutionSelect');
  const loadBtn = document.getElementById('leavePolicyLoadBtn');
  const saveBtn = document.getElementById('leavePolicySaveBtn');
  const typeInput = document.getElementById('leavePolicyTypeInput');
  const quotaInput = document.getElementById('leavePolicyQuotaInput');
  const carryInput = document.getElementById('leavePolicyCarryInput');
  const approvalInput = document.getElementById('leavePolicyApprovalInput');
  const activeInput = document.getElementById('leavePolicyActiveInput');
  const policyTableBody = document.getElementById('leavePolicyTableBody');
  const policyStatus = document.getElementById('leavePolicyStatus');

  const requestLoadBtn = document.getElementById('leaveRequestLoadBtn');
  const requestStatusFilter = document.getElementById('leaveRequestStatusFilter');
  const requestTableBody = document.getElementById('leaveRequestTableBody');
  const requestStatus = document.getElementById('leaveRequestStatus');
  const leaveTaskContextHint = document.getElementById('leaveTaskContextHint');

  function setPolicyStatus(text, isError) {
    policyStatus.textContent = String(text || '');
    policyStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setRequestStatus(text, isError) {
    requestStatus.textContent = String(text || '');
    requestStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function selectedInstitutionId() {
    return String(institutionSelect.value || '').trim();
  }

  function escapeHtml(v) {
    return String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  async function loadInstitutions() {
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/lookups?token=' + encodeURIComponent(window.GGShell.getSessionToken())));
    if (!out.ok) throw new Error(out.error || 'Unable to load institutions');
    const items = Array.isArray(out.institutions) ? out.institutions : [];
    institutionSelect.innerHTML = items.map((it) => `<option value="${escapeHtml(it.id)}">${escapeHtml(it.name)}</option>`).join('');
    const active = window.GGShell.getActiveProfile() || {};
    const activeId = String(active.tenantId || '').trim();
    if (activeId && items.some((x) => String(x.id || '') === activeId)) institutionSelect.value = activeId;
  }

  async function loadPolicies() {
    const institutionId = selectedInstitutionId();
    if (!institutionId) return;
    setPolicyStatus('Loading policies...');
    const q = new URLSearchParams({ token: window.GGShell.getSessionToken(), institutionId });
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/leave/policies?' + q.toString()));
    if (!out.ok) return setPolicyStatus(out.error || 'Unable to load policies', true);
    const rows = Array.isArray(out.rows) ? out.rows : [];
    policyTableBody.innerHTML = rows.map((row) => (
      `<tr><td>${escapeHtml(row.leave_type || '')}</td><td>${escapeHtml(row.annual_quota_days || 0)}</td><td>${escapeHtml(row.carry_forward_limit_days || 0)}</td><td>${row.requires_manager_approval ? 'Yes' : 'No'}</td><td>${row.is_active ? 'true' : 'false'}</td></tr>`
    )).join('') || '<tr><td colspan="5">No policies found.</td></tr>';
    setPolicyStatus('Loaded.');
  }

  async function savePolicy() {
    const institutionId = selectedInstitutionId();
    const leaveType = String(typeInput.value || '').trim().toUpperCase();
    if (!institutionId || !leaveType) return setPolicyStatus('Institution and leave type are required', true);
    setPolicyStatus('Saving policy...');
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/leave/policies/upsert'), {
      token: window.GGShell.getSessionToken(),
      institutionId,
      leaveType,
      annualQuotaDays: Number(quotaInput.value || 0),
      carryForwardLimitDays: Number(carryInput.value || 0),
      requiresManagerApproval: String(approvalInput.value || 'true') === 'true',
      isActive: String(activeInput.value || 'true') === 'true'
    });
    if (!out.ok) return setPolicyStatus(out.error || 'Unable to save policy', true);
    typeInput.value = '';
    quotaInput.value = '';
    carryInput.value = '';
    await loadPolicies();
    setPolicyStatus('Policy saved.');
  }

  async function loadRequests() {
    const institutionId = selectedInstitutionId();
    if (!institutionId) return;
    setRequestStatus('Loading requests...');
    const q = new URLSearchParams({ token: window.GGShell.getSessionToken(), institutionId });
    const status = String(requestStatusFilter.value || '').trim();
    if (status) q.set('status', status);
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/leave/requests?' + q.toString()));
    if (!out.ok) return setRequestStatus(out.error || 'Unable to load requests', true);
    const rows = Array.isArray(out.rows) ? out.rows : [];
    requestTableBody.innerHTML = rows.map((row) => {
      const canReview = String(row.status || '') === 'PENDING';
      const actions = canReview
        ? `<button type="button" class="pill" data-action="approve" data-id="${escapeHtml(row.id)}">Approve</button><button type="button" class="pill" data-action="reject" data-id="${escapeHtml(row.id)}">Reject</button>`
        : '-';
      return `<tr><td>${escapeHtml(row.full_name || '-')}</td><td>${escapeHtml(row.leave_type || '-')}</td><td>${escapeHtml(row.from_date || '-')}</td><td>${escapeHtml(row.to_date || '-')}</td><td>${escapeHtml(row.total_days || 0)}</td><td>${escapeHtml(row.status || '-')}</td><td>${actions}</td></tr>`;
    }).join('') || '<tr><td colspan="7">No requests found.</td></tr>';
    requestTableBody.querySelectorAll('button[data-action="approve"]').forEach((btn) => btn.addEventListener('click', () => reviewRequest(String(btn.getAttribute('data-id') || ''), 'APPROVE')));
    requestTableBody.querySelectorAll('button[data-action="reject"]').forEach((btn) => btn.addEventListener('click', () => reviewRequest(String(btn.getAttribute('data-id') || ''), 'REJECT')));
    setRequestStatus('Loaded.');
  }

  async function reviewRequest(requestId, decision) {
    if (!requestId) return;
    const note = decision === 'REJECT' ? (window.prompt('Reason for rejection') || '').trim() : '';
    setRequestStatus(`${decision === 'APPROVE' ? 'Approving' : 'Rejecting'} request...`);
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/leave/requests/review'), {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      requestId,
      decision,
      note: note || undefined
    });
    if (!out.ok) return setRequestStatus(out.error || 'Unable to update request', true);
    await loadRequests();
  }

  loadBtn.addEventListener('click', loadPolicies);
  saveBtn.addEventListener('click', savePolicy);
  requestLoadBtn.addEventListener('click', loadRequests);
  requestStatusFilter.addEventListener('change', loadRequests);
  institutionSelect.addEventListener('change', async () => {
    await loadPolicies();
    await loadRequests();
  });

  (async () => {
    await window.GGShell.boot();
    const params = new URLSearchParams(window.location.search);
    const sourceFromQuery = String(params.get('source') || '').trim().toLowerCase();
    const requestStatusFromQuery = String(params.get('requestStatus') || '').trim().toUpperCase();
    if (['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'].includes(requestStatusFromQuery)) {
      requestStatusFilter.value = requestStatusFromQuery;
    }
    if (leaveTaskContextHint && sourceFromQuery === 'tasks') {
      leaveTaskContextHint.classList.remove('hidden');
      leaveTaskContextHint.textContent = 'Opened from Tasks: showing leave requests with task filters.';
    }
    await loadInstitutions();
    await loadPolicies();
    await loadRequests();
  })();
})();
