(function () {
  'use strict';

  const title = String(document.body.getAttribute('data-page-title') || 'Module');
  const activeNav = String(document.body.getAttribute('data-active-nav') || '');
  const desc = String(document.body.getAttribute('data-page-desc') || 'Dedicated page created. Module-specific UI/API implementation is next.');

  const MODULE_ROUTE_MAP = {
    students: { endpoint: '/students', moduleCode: 'students', manageLabel: 'Add / Edit Students' },
    attendance: { endpoint: '/attendance', moduleCode: 'attendance', manageLabel: 'Run Attendance Operations' },
    timetable_exams: { endpoint: '/academics', moduleCode: 'academics', manageLabel: 'Update Timetable / Exams' },
    fees_collections: { endpoint: '/fees', moduleCode: 'fees', manageLabel: 'Manage Fee Records' },
    transport: { endpoint: '/transport', moduleCode: 'transport', manageLabel: 'Manage Transport' },
    staff_settings: { endpoint: '/hr-staff', moduleCode: 'hr-staff', manageLabel: 'Manage Staff Settings' },
    salary_settings: { endpoint: '/hr-staff', moduleCode: 'hr-staff', manageLabel: 'Manage Salary Settings' },
    payroll_processing: { endpoint: '/hr-staff', moduleCode: 'hr-staff', manageLabel: 'Run Payroll Processing' },
    notifications_communication: { endpoint: '/notifications/status', moduleCode: 'notifications', manageLabel: 'Manage Notification Policies' }
  };

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderModuleCard() {
    const map = MODULE_ROUTE_MAP[activeNav] || null;
    const endpoint = map ? map.endpoint : '';
    const moduleCode = map ? map.moduleCode : activeNav || 'module';
    const manageLabel = map ? map.manageLabel : 'Manage';
    const readOnlyReason = `View-only access for ${title}.`;

    return `
      <article class="dash-card">
        <div class="dash-card-head">
          <h3>${escapeHtml(title)}</h3>
          <span id="moduleAccessBadge" class="pill">Loading...</span>
        </div>
        <p class="msg">${escapeHtml(desc)}</p>
        <div class="admin-filters">
          <input id="moduleApiEndpointInput" aria-label="API endpoint" type="text" value="${escapeHtml(endpoint || 'No API mapped')}" readonly />
          <input id="moduleApiCodeInput" aria-label="Module code" type="text" value="${escapeHtml(moduleCode)}" readonly />
          <button id="moduleStatusRefreshBtn" type="button" class="pill">Refresh Access</button>
          <button id="moduleManageActionBtn" type="button" class="pill">${escapeHtml(manageLabel)}</button>
        </div>
        <p id="moduleAccessStatus" class="msg"></p>
      </article>
      <article class="dash-card">
        <div class="dash-card-head"><h3>Access Guidance</h3></div>
        <div class="context-meta">This page now validates backend access for ${escapeHtml(moduleCode)} before enabling management actions.</div>
        <div class="context-meta">If user has only view permission, modify action remains visible but disabled (dithered).</div>
        <div class="context-meta">Read-only message: ${escapeHtml(readOnlyReason)}</div>
      </article>
    `;
  }

  window.GGShell.mountPage({
    title,
    activeNav,
    contentHtml: renderModuleCard()
  });

  const accessBadgeEl = document.getElementById('moduleAccessBadge');
  const statusEl = document.getElementById('moduleAccessStatus');
  const refreshBtn = document.getElementById('moduleStatusRefreshBtn');
  const manageBtn = document.getElementById('moduleManageActionBtn');
  const readOnlyReason = `View-only access for ${title}.`;

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  async function loadModuleAccess() {
    const map = MODULE_ROUTE_MAP[activeNav] || null;
    if (!map || !map.endpoint) {
      accessBadgeEl.textContent = 'No API';
      window.GGShell.applyReadOnlyState(manageBtn, true, 'No backend API mapping configured for this page.');
      return setStatus('No module API mapping configured yet for this page.', true);
    }

    setStatus('Loading module access...');
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api(`${map.endpoint}?token=` + encodeURIComponent(token)));
    if (!out.ok) {
      accessBadgeEl.textContent = 'Denied';
      accessBadgeEl.style.color = 'var(--message-error,#7d2e2e)';
      window.GGShell.applyReadOnlyState(manageBtn, true, readOnlyReason);
      return setStatus(out.error || 'Unable to load module access', true);
    }
    const canManage = Boolean(out.canManage);
    accessBadgeEl.textContent = canManage ? 'Manage' : 'View Only';
    accessBadgeEl.style.color = canManage ? 'var(--message-success,#1d5f35)' : 'var(--message-error,#7d2e2e)';
    window.GGShell.applyReadOnlyState(manageBtn, !canManage, readOnlyReason);
    setStatus(canManage ? 'Manage access available.' : 'View-only access: modify actions are disabled.');
  }

  manageBtn.addEventListener('click', () => {
    if (window.GGShell.denyIfReadOnly(manageBtn.disabled, (msg) => setStatus(msg, true), readOnlyReason)) return;
    setStatus('Manage action scaffold ready. Module-specific CRUD flow is next.');
  });
  refreshBtn.addEventListener('click', loadModuleAccess);

  (async () => {
    await window.GGShell.boot();
    await loadModuleAccess();
  })();
})();
