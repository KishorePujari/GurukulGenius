(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Institution Capability Overrides',
    activeNav: 'institution_config',
    includeContextPanel: false,
    contentHtml: `
      <article class="dash-card institution-config-card">
        <div class="dash-card-head table-actions-head page-title-actions-head">
          <h3>Institution Capability Overrides</h3>
          <div class="table-actions-right">
            <a href="./company_config.html" class="pill">Software Capabilities</a>
            <button id="institutionCapabilitiesRefreshBtn" type="button" class="pill">Refresh</button>
          </div>
        </div>
        <p class="msg institution-config-intro">Company roles can override software capability defaults per institution.</p>

        <section class="capability-filters institution-config-filters">
          <select id="institutionOverrideInstitutionSelect" aria-label="Select institution"></select>
          <input id="institutionOverrideSearchInput" type="search" placeholder="Search capability code, name or permission" aria-label="Search capabilities" />
          <details id="institutionOverrideModuleBox" class="capability-module-picker">
            <summary id="institutionOverrideModuleSummary">Modules: All</summary>
            <div id="institutionOverrideModuleOptions" class="capability-module-options"></div>
          </details>
          <label class="capability-changed-only">
            <input id="institutionOverrideChangedOnlyInput" type="checkbox" />
            <span>Show only overridden</span>
          </label>
          <div class="institution-config-chips">
            <span id="institutionOverrideSelectionChip" class="pill">Institution: Not selected</span>
          </div>
        </section>

        <p id="institutionCapabilitiesStatus" class="msg"></p>
        <section id="institutionCapabilitiesPane" class="capability-module-grid"></section>
      </article>
    `
  });

  const pane = document.getElementById('institutionCapabilitiesPane');
  const statusEl = document.getElementById('institutionCapabilitiesStatus');
  const refreshBtn = document.getElementById('institutionCapabilitiesRefreshBtn');
  const institutionSelect = document.getElementById('institutionOverrideInstitutionSelect');
  const searchInput = document.getElementById('institutionOverrideSearchInput');
  const moduleFilterSummary = document.getElementById('institutionOverrideModuleSummary');
  const moduleFilterOptions = document.getElementById('institutionOverrideModuleOptions');
  const changedOnlyInput = document.getElementById('institutionOverrideChangedOnlyInput');
  const selectionChip = document.getElementById('institutionOverrideSelectionChip');

  const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const readOnlyReason = 'View-only access.';

  let canManageInstitution = false;
  let activeInstitutionId = '';
  let capabilities = [];
  const effectiveByCode = new Map();
  const selectedModules = new Set();
  let moduleFilterMode = 'all';
  let searchQuery = '';

  function token() {
    return String(window.GGShell.getSessionToken() || '').trim();
  }

  function roleCode() {
    return String(window.GGShell.getRoleCode() || '').trim().toUpperCase();
  }

  function isCompanyRole() {
    return COMPANY_ROLES.has(roleCode());
  }

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function selectedInstitutionLabel() {
    return institutionSelect?.options?.[institutionSelect.selectedIndex]?.text || '';
  }

  function updateSelectionChip() {
    if (!selectionChip) return;
    const label = selectedInstitutionLabel();
    selectionChip.textContent = label ? `Institution: ${label}` : 'Institution: Not selected';
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function asStringArray(value) {
    if (!Array.isArray(value)) return [];
    return value.map((item) => String(item || '').trim()).filter(Boolean);
  }

  function normalizeCapability(raw) {
    const featureCode = String(raw.featureCode || raw.feature_code || '').trim();
    const featureName = String(raw.featureName || raw.feature_name || featureCode).trim();
    const productEnabled = Boolean(raw.productEnabled);
    const institutionEnabled = raw.institutionEnabled == null ? null : Boolean(raw.institutionEnabled);
    const allowInstitutionOverride = raw.allowInstitutionOverride == null ? true : Boolean(raw.allowInstitutionOverride);
    const effectiveEnabled = raw.effectiveEnabled == null
      ? (allowInstitutionOverride && institutionEnabled != null ? institutionEnabled : productEnabled)
      : Boolean(raw.effectiveEnabled);
    const source = String(raw.source || (allowInstitutionOverride && institutionEnabled != null ? 'INSTITUTION' : 'PRODUCT')).toUpperCase();
    return {
      featureCode,
      featureName,
      moduleCode: String(raw.moduleCode || raw.module_code || 'GENERAL').trim().toUpperCase() || 'GENERAL',
      description: String(raw.description || '').trim(),
      allowInstitutionOverride:allowInstitutionOverride&&!raw.planRestricted,
      planRestricted:Boolean(raw.planRestricted),
      isCoreCapability: raw.isCoreCapability == null ? false : Boolean(raw.isCoreCapability),
      productEnabled,
      institutionEnabled,
      effectiveEnabled,
      source,
      relatedPermissionCodes: asStringArray(raw.relatedPermissionCodes || raw.related_permission_codes)
    };
  }

  async function loadEffectiveCapabilities() {
    effectiveByCode.clear();
    if (!activeInstitutionId) return;
    const out = await window.GGShell.getJson(
      window.GGShell.api(
        `/software-capabilities/institutions/${encodeURIComponent(activeInstitutionId)}/effective-capabilities?token=${encodeURIComponent(token())}`
      )
    );
    if (!out || !out.ok || !Array.isArray(out.capabilities)) return;
    out.capabilities.forEach((row) => {
      const code = String(row.featureCode || '').trim().toUpperCase();
      if (!code) return;
      effectiveByCode.set(code, {
        hardDependencies: asStringArray(row.hardDependencies),
        unmetHardDependencies: asStringArray(row.unmetHardDependencies)
      });
    });
  }

  function institutionLabel(row) {
    return `${String(row.code || '-') } • ${String(row.name || '-')}`;
  }

  function moduleList() {
    return Array.from(new Set(capabilities.map((x) => String(x.moduleCode || 'GENERAL').trim().toUpperCase()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));
  }

  function updateModuleSummary() {
    const modules = moduleList();
    if (!modules.length || moduleFilterMode === 'all') {
      moduleFilterSummary.textContent = 'Modules: All';
      return;
    }
    if (moduleFilterMode === 'none') {
      moduleFilterSummary.textContent = 'Modules: None';
      return;
    }
    const picked = Array.from(selectedModules).sort((a, b) => a.localeCompare(b));
    moduleFilterSummary.textContent = `Modules: ${picked.join(', ')}`;
  }

  function renderModuleFilter() {
    const modules = moduleList();
    moduleFilterOptions.innerHTML = '';
    const quickActions = document.createElement('div');
    quickActions.className = 'capability-module-quick-actions';
    quickActions.innerHTML = `
      <button type="button" data-action="all">All</button>
      <button type="button" data-action="none">None</button>
    `;
    quickActions.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-action');
        selectedModules.clear();
        if (action === 'all') {
          moduleFilterMode = 'all';
          modules.forEach((m) => selectedModules.add(m));
        } else {
          moduleFilterMode = 'none';
        }
        renderModuleFilter();
        renderCapabilities();
      });
    });
    moduleFilterOptions.appendChild(quickActions);

    modules.forEach((moduleCode) => {
      const id = `institutionOverrideModule_${moduleCode}`;
      const row = document.createElement('label');
      row.className = 'capability-module-option';
      row.innerHTML = `
        <input id="${id}" type="checkbox" value="${escapeHtml(moduleCode)}" />
        <span>${escapeHtml(moduleCode)}</span>
      `;
      const input = row.querySelector('input');
      input.checked = moduleFilterMode === 'all' || selectedModules.has(moduleCode);
      input.addEventListener('change', () => {
        moduleFilterMode = 'custom';
        if (input.checked) selectedModules.add(moduleCode);
        else selectedModules.delete(moduleCode);
        if (!selectedModules.size) moduleFilterMode = 'none';
        if (selectedModules.size === modules.length) moduleFilterMode = 'all';
        updateModuleSummary();
        renderCapabilities();
      });
      moduleFilterOptions.appendChild(row);
    });
    updateModuleSummary();
  }

  function filteredCapabilities() {
    const modules = moduleList();
    const showAllModules = moduleFilterMode === 'all' || selectedModules.size === modules.length;
    const showNoneModules = moduleFilterMode === 'none';
    const onlyOverrides = Boolean(changedOnlyInput.checked);
    const q = String(searchQuery || '').trim().toLowerCase();
    return capabilities.filter((item) => {
      const moduleCode = String(item.moduleCode || 'GENERAL').trim().toUpperCase();
      if (showNoneModules) return false;
      if (!showAllModules && !selectedModules.has(moduleCode)) return false;
      if (onlyOverrides && item.institutionEnabled == null) return false;
      if (q) {
        const hay = [
          item.featureCode,
          item.featureName,
          item.description,
          item.moduleCode,
          ...(Array.isArray(item.relatedPermissionCodes) ? item.relatedPermissionCodes : [])
        ]
          .map((x) => String(x || '').toLowerCase())
          .join(' ');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function groupedCapabilities(items) {
    const groups = new Map();
    items.forEach((item) => {
      const key = String(item.moduleCode || 'GENERAL').trim().toUpperCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    });
    return Array.from(groups.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([moduleCode, features]) => ({
        moduleCode,
        features: features.sort((x, y) => String(x.featureName || x.featureCode).localeCompare(String(y.featureName || y.featureCode)))
      }));
  }

  function saveModeText(item) {
    if (item.institutionEnabled == null) return `Auto (${item.productEnabled ? 'Product ON' : 'Product OFF'})`;
    return item.institutionEnabled ? 'Force ON' : 'Force OFF';
  }

  async function saveCapability(featureCode, nextValue, controls) {
    const payload = {
      token: token(),
      institutionId: activeInstitutionId,
      featureCode,
      isEnabled: nextValue === 'auto' ? controls.productEnabled : nextValue === 'true',
      useProductDefault: nextValue === 'auto'
    };
    controls.row.classList.add('is-saving');
    controls.saveBtn.disabled = true;
    const out = await window.GGShell.putJson(window.GGShell.api('/software-capabilities/institution'), payload);
    controls.row.classList.remove('is-saving');
    controls.saveBtn.disabled = false;
    return out;
  }

  function renderFeatureRow(item) {
    const permissionText = item.relatedPermissionCodes.length
      ? escapeHtml(item.relatedPermissionCodes.join(', '))
      : '<span class="capability-feature-links-warning">No mapped permissions</span>';
    const coreBadge = item.isCoreCapability ? '<span class="capability-core-badge">Core</span>' : '';
    const dependencyMeta = effectiveByCode.get(String(item.featureCode || '').trim().toUpperCase()) || null;
    const hardDeps = dependencyMeta ? asStringArray(dependencyMeta.hardDependencies) : [];
    const unmetDeps = dependencyMeta ? asStringArray(dependencyMeta.unmetHardDependencies) : [];
    const dependencyHint = unmetDeps.length
      ? `<div class="capability-dependency-note capability-dependency-warn">Hard deps unmet: ${escapeHtml(unmetDeps.join(', '))}</div>`
      : hardDeps.length
        ? `<div class="capability-dependency-note capability-dependency-ok">Hard deps: ${escapeHtml(hardDeps.join(', '))}</div>`
        : '<div class="capability-dependency-note">No hard dependencies</div>';
    const row = document.createElement('div');
    row.className = 'capability-feature-row';
    row.innerHTML = `
      <div class="capability-feature-meta">
        <div class="capability-feature-name">${escapeHtml(item.featureName || item.featureCode)} ${coreBadge}</div>
        <div class="capability-feature-code">${escapeHtml(item.featureCode)}</div>
        <div class="capability-feature-desc">${escapeHtml(item.description || 'No description provided.')}</div>
        <div class="capability-feature-links">Permissions: ${permissionText}</div>
        ${dependencyHint}
      </div>
      <div class="capability-feature-actions">
        <div class="capability-toggle-wrap">
          <select class="c-enabled">
            <option value="auto" ${item.institutionEnabled == null ? 'selected' : ''}>Auto (${item.productEnabled ? 'Product ON' : 'Product OFF'})</option>
            <option value="true" ${item.institutionEnabled === true ? 'selected' : ''}>Force ON</option>
            <option value="false" ${item.institutionEnabled === false ? 'selected' : ''}>Force OFF</option>
          </select>
          <button type="button" class="pill c-save">Save</button>
        </div>
        <div class="context-meta">Effective: ${item.effectiveEnabled ? 'Enabled' : 'Disabled'} • Source: ${item.planRestricted ? 'Pilot plan' : item.source === 'INSTITUTION' ? 'INSTITUTION' : 'SOFTWARE'}</div>
        <div class="context-meta">Override: ${item.allowInstitutionOverride ? 'Allowed' : 'Not Allowed'} • Current: ${saveModeText(item)}</div>
        ${item.isCoreCapability ? '<div class="context-meta">Core capability guardrail: Force OFF is blocked.</div>' : ''}
      </div>
    `;
    const select = row.querySelector('.c-enabled');
    const saveBtn = row.querySelector('.c-save');
    const forceOffOption = select.querySelector('option[value="false"]');
    if (item.isCoreCapability && forceOffOption) forceOffOption.disabled = true;
    if (item.isCoreCapability && String(select.value) === 'false') {
      select.value = item.institutionEnabled === true ? 'true' : 'auto';
    }
    const disabled = !canManageInstitution || !item.allowInstitutionOverride;
    window.GGShell.applyReadOnlyState(select, disabled, item.allowInstitutionOverride ? readOnlyReason : 'Override not allowed for this capability.');
    window.GGShell.applyReadOnlyState(saveBtn, disabled, item.allowInstitutionOverride ? readOnlyReason : 'Override not allowed for this capability.');

    saveBtn.addEventListener('click', async () => {
      if (!item.allowInstitutionOverride) return setStatus('Override not allowed for this capability.', true);
      if (window.GGShell.denyIfReadOnly(!canManageInstitution, (msg) => setStatus(msg, true), readOnlyReason)) return;
      if (item.isCoreCapability && String(select.value || 'auto') === 'false') {
        return setStatus(`${item.featureCode} is a core capability and cannot be forced OFF.`, true);
      }
      const out = await saveCapability(item.featureCode, String(select.value || 'auto'), {
        row,
        saveBtn,
        productEnabled: item.productEnabled
      });
      if (!out.ok) return setStatus(out.error || 'Failed to save override.', true);
      setStatus(`Saved override for ${item.featureCode}.`);
      await loadCapabilities();
    });
    return row;
  }

  function renderCapabilities() {
    pane.innerHTML = '';
    const items = filteredCapabilities();
    if (!items.length) {
      pane.innerHTML = '<article class="capability-module-card"><div class="dash-card-head"><h3>No capabilities found</h3></div><p class="msg">Try changing module filter or disabling "Show only overridden".</p></article>';
      return;
    }
    groupedCapabilities(items).forEach((group) => {
      const card = document.createElement('article');
      card.className = 'capability-module-card';
      card.innerHTML = `
        <div class="dash-card-head">
          <h3>${escapeHtml(group.moduleCode)}</h3>
          <span class="pill">${group.features.length} capability${group.features.length === 1 ? '' : 'ies'}</span>
        </div>
        <div class="capability-feature-list"></div>
      `;
      const list = card.querySelector('.capability-feature-list');
      group.features.forEach((item) => list.appendChild(renderFeatureRow(item)));
      pane.appendChild(card);
    });
  }

  function setInstitutionOptions(rows, preferredId) {
    institutionSelect.innerHTML = '';
    rows.forEach((row) => {
      const option = document.createElement('option');
      option.value = String(row.id || row.institutionId || '').trim();
      option.textContent = institutionLabel({ code: row.code || row.tenantId || row.tenant_id || '-', name: row.name || row.institutionName || row.institution_name || '-' });
      institutionSelect.appendChild(option);
    });
    if (preferredId && rows.some((x) => String(x.id || x.institutionId || '') === preferredId)) {
      institutionSelect.value = preferredId;
    }
  }

  async function loadInstitutions() {
    const profile = window.GGShell.getActiveProfile() || {};
    const ownInstitutionId = String(profile.tenantId || profile.institutionId || '').trim();
    if (!isCompanyRole()) {
      setInstitutionOptions([{ id: ownInstitutionId, code: profile.tenantCode || profile.tenantId || '-', name: profile.tenantName || 'Current Institution' }], ownInstitutionId);
      institutionSelect.disabled = true;
      activeInstitutionId = ownInstitutionId;
      updateSelectionChip();
      return;
    }

    const params = new URLSearchParams({
      token: token(),
      page: '1',
      pageSize: '100',
      isActive: 'true'
    });
    const code = new URLSearchParams(location.search).get('schoolCode');
    if (code) params.set('search',code);
    const out = await window.GGShell.getJson(window.GGShell.api(`/institution/institutions?${params.toString()}`));
    if (!out.ok) {
      setStatus(out.error || 'Unable to load institutions.', true);
      return;
    }
    const rows = Array.isArray(out.institutions) ? out.institutions : [];
    if (!rows.length) {
      institutionSelect.innerHTML = '<option value="">No active institutions</option>';
      institutionSelect.disabled = true;
      activeInstitutionId = '';
      return;
    }
    const requested = new URLSearchParams(location.search).get('institutionId');
    if (requested && !rows.some(row => (row.id || row.institutionId) === requested)) {
      institutionSelect.replaceChildren();
      activeInstitutionId = '';
      setStatus('Requested institution not in the available list.',true);
      return;
    }
    setInstitutionOptions(rows, activeInstitutionId || requested || ownInstitutionId);
    activeInstitutionId = String(institutionSelect.value || '').trim();
    updateSelectionChip();
  }

  async function loadCapabilities() {
    if (!activeInstitutionId) {
      pane.innerHTML = '';
      setStatus('Select an institution to load overrides.', true);
      return;
    }
    updateSelectionChip();
    setStatus(`Loading overrides for ${institutionSelect.options[institutionSelect.selectedIndex]?.text || activeInstitutionId}...`);
    pane.innerHTML = '';
    const params = new URLSearchParams({
      token: token(),
      institutionId: activeInstitutionId
    });
    const out = await window.GGShell.getJson(window.GGShell.api(`/software-capabilities?${params.toString()}`));
    if (!out.ok) {
      return setStatus(out.error || 'Failed to load institution capabilities', true);
    }
    canManageInstitution = Boolean(out.canManageInstitution);
    capabilities = Array.isArray(out.capabilities) ? out.capabilities.map(normalizeCapability).filter((x) => x.featureCode) : [];
    await loadEffectiveCapabilities();
    moduleFilterMode = 'all';
    selectedModules.clear();
    moduleList().forEach((m) => selectedModules.add(m));
    renderModuleFilter();
    renderCapabilities();
    if (!canManageInstitution) {
      setStatus('Read-only: your profile cannot change institution overrides.', true);
    } else {
      setStatus(`Loaded ${capabilities.length} capabilities for selected institution.`);
    }
  }

  async function bootPage() {
    await window.GGShell.boot();
    document.body.classList.add('institution-config-page');
    await loadInstitutions();
    await loadCapabilities();
  }

  institutionSelect.addEventListener('change', async () => {
    activeInstitutionId = String(institutionSelect.value || '').trim();
    updateSelectionChip();
    await loadCapabilities();
  });
  refreshBtn.addEventListener('click', loadCapabilities);
  changedOnlyInput.addEventListener('change', renderCapabilities);
  searchInput.addEventListener('input', () => {
    searchQuery = String(searchInput.value || '');
    renderCapabilities();
  });

  bootPage();
})();
