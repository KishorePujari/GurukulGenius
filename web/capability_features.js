(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Capability Features',
    activeNav: 'capability_features',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card">' +
        '<div class="dash-card-head table-actions-head page-title-actions-head">' +
          '<h3>Capability to Feature Mapping</h3>' +
          '<div class="table-actions-right">' +
            '<a href="./capability_registry.html" class="pill">Capability Registry</a>' +
            '<a href="./capability_dependencies.html" class="pill">Capability Dependencies</a>' +
            '<button id="capFeatureRefreshBtn" type="button" class="pill">Refresh</button>' +
          '</div>' +
        '</div>' +
        '<div class="admin-filters">' +
          '<select id="capFeatureCapabilitySelect" aria-label="Capability"><option value="">Select Capability</option></select>' +
          '<input id="capFeatureSearchInput" placeholder="Filter by permission code/name" />' +
        '</div>' +
        '<div class="table-wrap">' +
          '<table class="entity-table">' +
            '<thead><tr><th>Permission Code</th><th>Name</th><th>Module</th><th>Status</th><th>Actions</th></tr></thead>' +
            '<tbody id="capFeatureTableBody"></tbody>' +
          '</table>' +
        '</div>' +
        '<p id="capFeatureStatus" class="msg"></p>' +
      '</article>' +
      window.GGShell.templates.adminModal({
        id: 'capFeatureModal',
        titleId: 'capFeatureModalTitle',
        title: 'Map Feature',
        bodyHtml:
          '<div class="admin-form-grid">' +
            '<label>Capability<select id="capFeatureModalCapability"></select></label>' +
            '<label>Permission Code *<input id="capFeatureCodeInput" placeholder="users.manage" list="capFeaturePermissionList" /></label>' +
            '<datalist id="capFeaturePermissionList"></datalist>' +
            '<label>Permission Name *<input id="capFeatureNameInput" placeholder="Users Manage" /></label>' +
            '<label>Permission Module *<input id="capFeatureModuleInput" placeholder="ADMIN" /></label>' +
            '<label>Active<select id="capFeatureActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
          '</div>' +
          '<p id="capFeatureModalStatus" class="msg"></p>',
        saveBtnId: 'saveCapFeatureBtn',
        closeBtnId: 'closeCapFeatureModalBtn'
      }) +
      '<div class="dash-card" style="margin-top:12px;">' +
        '<div class="dash-card-head table-actions-head"><h3>Quick Actions</h3><button id="openCapFeatureModalBtn" type="button" class="pill">Map Feature</button></div>' +
        '<p class="msg">Tip: pick a capability, then map/unmap permissions. New permission codes are auto-created.</p>' +
      '</div>'
  });

  const capabilitySelect = document.getElementById('capFeatureCapabilitySelect');
  const searchInput = document.getElementById('capFeatureSearchInput');
  const tableBody = document.getElementById('capFeatureTableBody');
  const statusEl = document.getElementById('capFeatureStatus');
  const refreshBtn = document.getElementById('capFeatureRefreshBtn');
  const openBtn = document.getElementById('openCapFeatureModalBtn');

  const modal = document.getElementById('capFeatureModal');
  const modalTitle = document.getElementById('capFeatureModalTitle');
  const closeModalBtn = document.getElementById('closeCapFeatureModalBtn');
  const saveBtn = document.getElementById('saveCapFeatureBtn');
  const modalCapability = document.getElementById('capFeatureModalCapability');
  const codeInput = document.getElementById('capFeatureCodeInput');
  const nameInput = document.getElementById('capFeatureNameInput');
  const moduleInput = document.getElementById('capFeatureModuleInput');
  const activeInput = document.getElementById('capFeatureActiveInput');
  const modalStatus = document.getElementById('capFeatureModalStatus');
  const permissionDatalist = document.getElementById('capFeaturePermissionList');

  let canManage = false;
  let capabilities = [];
  let permissions = [];

  function token() { return window.GGShell.getSessionToken(); }
  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function normalizeCode(value) {
    return String(value || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '.').replace(/^\.+|\.+$/g, '');
  }
  function normalizeModule(value) {
    return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'GENERAL';
  }
  function selectedCapabilityCode() {
    return String(capabilitySelect.value || '').trim().toUpperCase();
  }
  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }
  function setModalStatus(text, isError) {
    modalStatus.textContent = String(text || '');
    modalStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }
  function getInstitutionIdForRbac() {
    const profile = window.GGShell.getActiveProfile();
    if (!profile || typeof profile !== 'object') return '';
    return String(profile.institutionId || profile.institution_id || '').trim();
  }

  function fillCapabilitySelects() {
    let html = '<option value="">Select Capability</option>';
    capabilities.forEach((item) => {
      const code = String(item.capabilityCode || '').trim().toUpperCase();
      if (!code) return;
      html += `<option value="${escapeHtml(code)}">${escapeHtml(code)} • ${escapeHtml(item.capabilityName || code)}</option>`;
    });
    capabilitySelect.innerHTML = html;
    modalCapability.innerHTML = html;

    const params = new URLSearchParams(window.location.search || '');
    const fromQuery = String(params.get('cap') || '').trim().toUpperCase();
    if (fromQuery && capabilities.some((row) => String(row.capabilityCode || '').toUpperCase() === fromQuery)) {
      capabilitySelect.value = fromQuery;
      modalCapability.value = fromQuery;
    }
  }

  function fillPermissionDatalist() {
    permissionDatalist.innerHTML = permissions
      .map((row) => `<option value="${escapeHtml(row.permissionCode)}">${escapeHtml(row.permissionName || row.permissionCode)} (${escapeHtml(row.moduleCode)})</option>`)
      .join('');
  }

  function filteredMappedFeatures() {
    const code = selectedCapabilityCode();
    if (!code) return [];
    const cap = capabilities.find((row) => String(row.capabilityCode || '').toUpperCase() === code);
    const mapped = cap && Array.isArray(cap.mappedFeatures) ? cap.mappedFeatures : [];
    const query = String(searchInput.value || '').trim().toLowerCase();
    if (!query) return mapped;
    return mapped.filter((row) => {
      const hay = `${row.permissionCode || ''} ${row.permissionName || ''} ${row.moduleCode || ''}`.toLowerCase();
      return hay.includes(query);
    });
  }

  function renderTable() {
    const code = selectedCapabilityCode();
    if (!code) {
      tableBody.innerHTML = '<tr><td colspan="5">Select a capability to view mapped features.</td></tr>';
      return;
    }
    const rows = filteredMappedFeatures();
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="5">No mapped features found for selected capability.</td></tr>';
      return;
    }
    tableBody.innerHTML = rows.map((row) => {
      const permCode = escapeHtml(row.permissionCode || '');
      const actions = canManage
        ? `<button type="button" class="pill" data-action="deactivate" data-perm="${permCode}">Unmap</button>`
        : '<span class="context-meta">View only</span>';
      return (
        '<tr>' +
          `<td>${permCode}</td>` +
          `<td>${escapeHtml(row.permissionName || row.permissionCode || '')}</td>` +
          `<td>${escapeHtml(row.moduleCode || 'GENERAL')}</td>` +
          '<td>true</td>' +
          `<td>${actions}</td>` +
        '</tr>'
      );
    }).join('');
  }

  async function loadPermissions() {
    const institutionId = getInstitutionIdForRbac();
    const params = new URLSearchParams({ token: token() });
    if (institutionId) params.set('institutionId', institutionId);
    const out = await window.GGShell.getJson(window.GGShell.api(`/security/rbac/matrix?${params.toString()}`));
    if (!out.ok) return;
    permissions = Array.isArray(out.permissions) ? out.permissions : [];
    fillPermissionDatalist();
  }

  async function loadRegistry() {
    setStatus('Loading capability mappings...');
    const out = await window.GGShell.getJson(window.GGShell.api(`/software-capabilities/registry?token=${encodeURIComponent(token())}`));
    if (!out.ok) {
      setStatus(out.error || 'Unable to load capability mappings.', true);
      return;
    }
    canManage = Boolean(out.canManage);
    capabilities = Array.isArray(out.capabilities) ? out.capabilities : [];
    fillCapabilitySelects();
    renderTable();
    setStatus(`Loaded ${capabilities.length} capabilities.`);
    window.GGShell.applyReadOnlyState(openBtn, !canManage, 'View-only access.');
  }

  function openModal() {
    modalTitle.textContent = 'Map Feature';
    modalCapability.value = selectedCapabilityCode();
    codeInput.value = '';
    nameInput.value = '';
    moduleInput.value = 'GENERAL';
    activeInput.value = 'true';
    setModalStatus('');
    if (modal) modal.classList.remove('hidden');
  }
  function closeModal() {
    if (modal) modal.classList.add('hidden');
  }

  function syncPermissionMetadata() {
    const code = normalizeCode(codeInput.value);
    if (!code) return;
    const match = permissions.find((row) => normalizeCode(row.permissionCode) === code);
    if (!match) return;
    if (!String(nameInput.value || '').trim()) nameInput.value = String(match.permissionName || match.permissionCode || '');
    if (!String(moduleInput.value || '').trim()) moduleInput.value = String(match.moduleCode || 'GENERAL');
  }

  async function upsertMapping(isActive) {
    if (!canManage) return;
    const capabilityCode = String(modalCapability.value || '').trim().toUpperCase();
    const permissionCode = normalizeCode(codeInput.value);
    const permissionName = String(nameInput.value || '').trim();
    const permissionModuleCode = normalizeModule(moduleInput.value);
    if (!capabilityCode || !permissionCode) {
      setModalStatus('Capability and permission code are required.', true);
      return;
    }
    if (isActive && !permissionName) {
      const known = permissions.some((row) => normalizeCode(row.permissionCode) === permissionCode);
      if (!known) {
        setModalStatus('Permission name is required for a new permission code.', true);
        return;
      }
    }
    setModalStatus('Saving mapping...');
    saveBtn.disabled = true;
    const out = await window.GGShell.putJson(window.GGShell.api('/software-capabilities/registry/feature'), {
      token: token(),
      capabilityCode,
      permissionCode,
      permissionName,
      permissionModuleCode,
      isActive: Boolean(isActive)
    });
    saveBtn.disabled = false;
    if (!out.ok) {
      setModalStatus(out.error || 'Unable to save mapping.', true);
      return;
    }
    closeModal();
    await Promise.all([loadPermissions(), loadRegistry()]);
    capabilitySelect.value = capabilityCode;
    renderTable();
    setStatus(`${permissionCode} ${isActive ? 'mapped' : 'unmapped'} for ${capabilityCode}.`);
  }

  tableBody.addEventListener('click', async (event) => {
    const btn = event.target.closest('button[data-action="deactivate"]');
    if (!btn) return;
    const perm = normalizeCode(btn.getAttribute('data-perm') || '');
    if (!perm) return;
    modalCapability.value = selectedCapabilityCode();
    codeInput.value = perm;
    nameInput.value = '';
    moduleInput.value = '';
    await upsertMapping(false);
  });

  refreshBtn.addEventListener('click', async () => {
    await Promise.all([loadPermissions(), loadRegistry()]);
    renderTable();
  });
  capabilitySelect.addEventListener('change', () => {
    modalCapability.value = selectedCapabilityCode();
    renderTable();
  });
  searchInput.addEventListener('input', renderTable);
  openBtn.addEventListener('click', openModal);
  closeModalBtn.addEventListener('click', closeModal);
  codeInput.addEventListener('blur', syncPermissionMetadata);
  saveBtn.addEventListener('click', () => upsertMapping(String(activeInput.value || 'true') === 'true'));
  modal.addEventListener('click', (event) => { if (event.target === modal) closeModal(); });

  (async () => {
    await window.GGShell.boot();
    await Promise.all([loadPermissions(), loadRegistry()]);
    renderTable();
  })();
})();
