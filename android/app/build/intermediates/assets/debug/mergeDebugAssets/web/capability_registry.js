(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Capability Registry',
    activeNav: 'capability_registry',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card">' +
        '<div class="dash-card-head table-actions-head page-title-actions-head">' +
          '<h3>Capability Registry</h3>' +
          '<div class="table-actions-right">' +
            '<a href="./capability_features.html" class="pill">Capability Features</a>' +
            '<a href="./capability_dependencies.html" class="pill">Capability Dependencies</a>' +
            '<button id="capRegistryRefreshBtn" type="button" class="pill">Refresh</button>' +
            '<button id="openCapRegistryModalBtn" type="button" class="pill cta-create-inst"><span class="cta-create-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M11 5h2v14h-2zM5 11h14v2H5z"/></svg></span><span>Add Capability</span><span class="cta-create-sheen" aria-hidden="true"></span></button>' +
          '</div>' +
        '</div>' +
        '<div class="admin-filters">' +
          '<input id="capRegistrySearchInput" placeholder="Search code/name/module" />' +
          '<select id="capRegistryModuleFilter" aria-label="Module"><option value="">All Modules</option></select>' +
          '<select id="capRegistryActiveFilter" aria-label="Active status"><option value="">All Status</option><option value="true">Active</option><option value="false">Inactive</option></select>' +
          '<button id="capRegistryLoadBtn" type="button" class="pill">Load</button>' +
        '</div>' +
        '<div class="table-wrap">' +
          '<table class="entity-table">' +
            '<thead><tr><th>Capability Code</th><th>Name</th><th>Module</th><th>Override</th><th>Features</th><th>Active</th><th>Actions</th></tr></thead>' +
            '<tbody id="capRegistryTableBody"></tbody>' +
          '</table>' +
        '</div>' +
        '<p id="capRegistryStatus" class="msg"></p>' +
      '</article>' +
      window.GGShell.templates.adminModal({
        id: 'capRegistryModal',
        titleId: 'capRegistryModalTitle',
        title: 'Add Capability',
        bodyHtml:
          '<input id="capRegistryIdInput" type="hidden" />' +
          '<div class="admin-form-grid">' +
            '<label>Capability Code *<input id="capRegistryCodeInput" placeholder="STORE_MANAGEMENT" /></label>' +
            '<label>Name *<input id="capRegistryNameInput" placeholder="Store Management" /></label>' +
            '<label>Module *<input id="capRegistryModuleInput" placeholder="OPERATIONS" /></label>' +
            '<label>Sort Order<input id="capRegistrySortInput" type="number" step="1" min="0" value="100" /></label>' +
            '<label>Allow Institution Override<select id="capRegistryAllowOverrideInput"><option value="true">true</option><option value="false">false</option></select></label>' +
            '<label>Active<select id="capRegistryActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
            '<label class="access-full">Description<textarea id="capRegistryDescInput" rows="3" placeholder="Capability description"></textarea></label>' +
          '</div>' +
          '<p id="capRegistryModalStatus" class="msg"></p>',
        saveBtnId: 'saveCapRegistryBtn',
        closeBtnId: 'closeCapRegistryModalBtn'
      })
  });

  const body = document.getElementById('capRegistryTableBody');
  const statusEl = document.getElementById('capRegistryStatus');
  const searchInput = document.getElementById('capRegistrySearchInput');
  const moduleFilter = document.getElementById('capRegistryModuleFilter');
  const activeFilter = document.getElementById('capRegistryActiveFilter');
  const refreshBtn = document.getElementById('capRegistryRefreshBtn');
  const loadBtn = document.getElementById('capRegistryLoadBtn');
  const openBtn = document.getElementById('openCapRegistryModalBtn');

  const modal = document.getElementById('capRegistryModal');
  const modalTitle = document.getElementById('capRegistryModalTitle');
  const modalStatus = document.getElementById('capRegistryModalStatus');
  const closeModalBtn = document.getElementById('closeCapRegistryModalBtn');
  const saveBtn = document.getElementById('saveCapRegistryBtn');
  const codeInput = document.getElementById('capRegistryCodeInput');
  const nameInput = document.getElementById('capRegistryNameInput');
  const moduleInput = document.getElementById('capRegistryModuleInput');
  const sortInput = document.getElementById('capRegistrySortInput');
  const allowOverrideInput = document.getElementById('capRegistryAllowOverrideInput');
  const activeInput = document.getElementById('capRegistryActiveInput');
  const descInput = document.getElementById('capRegistryDescInput');

  let canManage = false;
  let capabilities = [];

  function token() { return window.GGShell.getSessionToken(); }
  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }
  function setModalStatus(text, isError) {
    modalStatus.textContent = String(text || '');
    modalStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }
  function normalizeCode(value) {
    return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  }
  function moduleOptions() {
    const modules = Array.from(new Set(capabilities.map((item) => String(item.moduleCode || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));
    let html = '<option value="">All Modules</option>';
    modules.forEach((moduleCode) => {
      html += `<option value="${escapeHtml(moduleCode)}">${escapeHtml(moduleCode)}</option>`;
    });
    moduleFilter.innerHTML = html;
  }
  function filteredRows() {
    const query = String(searchInput.value || '').trim().toLowerCase();
    const moduleCode = String(moduleFilter.value || '').trim().toUpperCase();
    const activeValue = String(activeFilter.value || '').trim();
    return capabilities.filter((item) => {
      if (moduleCode && String(item.moduleCode || '').trim().toUpperCase() !== moduleCode) return false;
      if (activeValue) {
        const want = activeValue === 'true';
        if (Boolean(item.isActive) !== want) return false;
      }
      if (!query) return true;
      const hay = `${item.capabilityCode || ''} ${item.capabilityName || ''} ${item.moduleCode || ''}`.toLowerCase();
      return hay.includes(query);
    });
  }

  function render() {
    const rows = filteredRows();
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="7">No capabilities found</td></tr>';
      return;
    }
    body.innerHTML = rows.map((item) => {
      const code = escapeHtml(item.capabilityCode);
      const actions = canManage
        ? `<button type="button" class="pill" data-action="edit" data-code="${code}">Modify</button>`
        : '<span class="context-meta">View only</span>';
      return (
        '<tr>' +
          `<td><strong>${code}</strong></td>` +
          `<td>${escapeHtml(item.capabilityName)}</td>` +
          `<td>${escapeHtml(item.moduleCode)}</td>` +
          `<td>${item.allowInstitutionOverride ? 'true' : 'false'}</td>` +
          `<td>${Array.isArray(item.mappedFeatures) ? item.mappedFeatures.length : 0}</td>` +
          `<td>${item.isActive ? 'true' : 'false'}</td>` +
          `<td>${actions} <a class="pill" href="./capability_features.html?cap=${encodeURIComponent(item.capabilityCode)}">Features</a></td>` +
        '</tr>'
      );
    }).join('');
  }

  async function loadRegistry() {
    setStatus('Loading capability registry...');
    const out = await window.GGShell.getJson(window.GGShell.api(`/software-capabilities/registry?token=${encodeURIComponent(token())}`));
    if (!out.ok) {
      setStatus(out.error || 'Unable to load capability registry.', true);
      return;
    }
    canManage = Boolean(out.canManage);
    capabilities = Array.isArray(out.capabilities) ? out.capabilities : [];
    moduleOptions();
    render();
    setStatus(`Loaded ${capabilities.length} capabilities.`);
    window.GGShell.applyReadOnlyState(openBtn, !canManage, 'View-only access.');
  }

  function openModal(item) {
    const isEdit = Boolean(item);
    modalTitle.textContent = isEdit ? 'Modify Capability' : 'Add Capability';
    codeInput.value = isEdit ? String(item.capabilityCode || '') : '';
    nameInput.value = isEdit ? String(item.capabilityName || '') : '';
    moduleInput.value = isEdit ? String(item.moduleCode || 'GENERAL') : 'GENERAL';
    sortInput.value = isEdit ? String(Number(item.sortOrder || 100)) : '100';
    allowOverrideInput.value = isEdit ? (item.allowInstitutionOverride ? 'true' : 'false') : 'true';
    activeInput.value = isEdit ? (item.isActive ? 'true' : 'false') : 'true';
    descInput.value = isEdit ? String(item.description || '') : '';
    setModalStatus('');
    if (modal) modal.classList.remove('hidden');
  }

  function closeModal() {
    if (modal) modal.classList.add('hidden');
  }

  async function saveRegistry() {
    if (!canManage) return;
    const payload = {
      token: token(),
      capabilityCode: normalizeCode(codeInput.value),
      capabilityName: String(nameInput.value || '').trim(),
      moduleCode: normalizeCode(moduleInput.value) || 'GENERAL',
      description: String(descInput.value || '').trim(),
      allowInstitutionOverride: String(allowOverrideInput.value || 'true') === 'true',
      sortOrder: Number(sortInput.value || 100),
      isActive: String(activeInput.value || 'true') === 'true'
    };
    if (!payload.capabilityCode || !payload.capabilityName || !payload.moduleCode) {
      setModalStatus('Capability code, name and module are required.', true);
      return;
    }
    setModalStatus('Saving...');
    saveBtn.disabled = true;
    const out = await window.GGShell.putJson(window.GGShell.api('/software-capabilities/registry'), payload);
    saveBtn.disabled = false;
    if (!out.ok) {
      setModalStatus(out.error || 'Unable to save capability.', true);
      return;
    }
    closeModal();
    await loadRegistry();
    setStatus(`Capability ${payload.capabilityCode} saved.`);
  }

  body.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-action="edit"]');
    if (!btn) return;
    const code = String(btn.getAttribute('data-code') || '');
    const item = capabilities.find((row) => String(row.capabilityCode || '').toUpperCase() === code.toUpperCase());
    if (item) openModal(item);
  });

  [searchInput, moduleFilter, activeFilter].forEach((node) => {
    node.addEventListener('input', render);
    node.addEventListener('change', render);
  });
  loadBtn.addEventListener('click', loadRegistry);
  refreshBtn.addEventListener('click', loadRegistry);
  openBtn.addEventListener('click', () => openModal(null));
  closeModalBtn.addEventListener('click', closeModal);
  saveBtn.addEventListener('click', saveRegistry);
  modal.addEventListener('click', (event) => { if (event.target === modal) closeModal(); });

  (async () => {
    await window.GGShell.boot();
    await loadRegistry();
  })();
})();
