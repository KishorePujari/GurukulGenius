(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Software Capabilities',
    activeNav: 'company_config',
    contentHtml: `
      <article class="dash-card">
        <div class="dash-card-head">
          <h3>Software-Level Feature Flags</h3>
          <div class="table-actions-right">
            <a href="./capability_registry.html" class="pill">Capability Registry</a>
            <a href="./capability_features.html" class="pill">Capability Features</a>
            <a href="./capability_dependencies.html" class="pill">Capability Dependencies</a>
            <button id="softwareCapabilitiesRefreshBtn" type="button" class="pill">Refresh</button>
          </div>
        </div>
        <p class="msg">Define platform capabilities like in-app notifications, push, SMS, email and Bot. This is managed only by company roles.</p>

        <section class="capability-filters">
          <details id="moduleFilterBox" class="capability-module-picker">
            <summary id="moduleFilterSummary">Modules: All</summary>
            <div id="moduleFilterOptions" class="capability-module-options"></div>
          </details>
          <input id="capabilitySearchInput" type="text" placeholder="Search capability (name/code/description)..." />
          <label class="capability-changed-only">
            <input id="capabilityChangedOnlyInput" type="checkbox" />
            <span>Show changed only</span>
          </label>
        </section>

        <p id="softwareCapabilitiesStatus" class="msg"></p>
        <section id="softwareCapabilitiesPane" class="capability-module-grid"></section>
      </article>
    `
  });

  const pane = document.getElementById('softwareCapabilitiesPane');
  const statusEl = document.getElementById('softwareCapabilitiesStatus');
  const refreshBtn = document.getElementById('softwareCapabilitiesRefreshBtn');
  const searchInput = document.getElementById('capabilitySearchInput');
  const changedOnlyInput = document.getElementById('capabilityChangedOnlyInput');
  const moduleFilterSummary = document.getElementById('moduleFilterSummary');
  const moduleFilterOptions = document.getElementById('moduleFilterOptions');

  let capabilities = [];
  let canManage = false;
  const effectiveByCode = new Map();
  const readOnlyReason = 'Read-only access. You can view capabilities but cannot update software flags.';
  const selectedModules = new Set();
  let moduleFilterMode = 'all';
  const recentChanges = new Map();
  const RECENT_CHANGE_KEY = 'gg_capability_recent_changes';
  const NO_ACCESS_REDIRECT = './dashboard.html';

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function asStringArray(value) {
    if (!Array.isArray(value)) return [];
    return value
      .map((item) => String(item || '').trim())
      .filter(Boolean);
  }

  function normalizeCapability(raw) {
    const featureCode = String(raw.featureCode || raw.feature_code || '').trim();
    const featureName = String(raw.featureName || raw.feature_name || featureCode).trim();
    const moduleCode = String(raw.moduleCode || raw.module_code || 'GENERAL').trim().toUpperCase() || 'GENERAL';
    const description = String(raw.description || '').trim();
    const relatedPermissionCodes = asStringArray(raw.relatedPermissionCodes || raw.related_permission_codes);
    return {
      featureCode,
      featureName,
      moduleCode,
      description,
      allowInstitutionOverride: raw.allowInstitutionOverride == null ? true : Boolean(raw.allowInstitutionOverride),
      isCoreCapability: raw.isCoreCapability == null ? false : Boolean(raw.isCoreCapability),
      productEnabled: Boolean(raw.productEnabled),
      institutionEnabled: raw.institutionEnabled == null ? null : Boolean(raw.institutionEnabled),
      effectiveEnabled: Boolean(raw.effectiveEnabled),
      source: String(raw.source || 'PRODUCT'),
      productConfig: raw.productConfig || raw.product_config || {},
      institutionConfig: raw.institutionConfig || raw.institution_config || {},
      relatedPermissionCodes
    };
  }

  async function loadEffectiveCapabilities() {
    effectiveByCode.clear();
    const out = await window.GGShell.getJson(
      window.GGShell.api('/software-capabilities/me/effective-capabilities?token=' + encodeURIComponent(window.GGShell.getSessionToken()))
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

  function roleText() {
    return window.GGShell.toRoleDisplayName(window.GGShell.getRoleCode());
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function moduleList() {
    return Array.from(
      new Set(
        capabilities
          .map((x) => String(x.moduleCode || 'GENERAL').trim().toUpperCase())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));
  }

  function loadRecentChanges() {
    recentChanges.clear();
    try {
      const raw = JSON.parse(localStorage.getItem(RECENT_CHANGE_KEY) || '{}');
      if (!raw || typeof raw !== 'object') return;
      Object.keys(raw).forEach((featureCode) => {
        const ts = Number(raw[featureCode]);
        if (Number.isFinite(ts) && ts > 0) recentChanges.set(String(featureCode), ts);
      });
    } catch (_err) {
      // ignore
    }
  }

  function persistRecentChanges() {
    try {
      const out = {};
      recentChanges.forEach((value, key) => {
        out[String(key)] = Number(value);
      });
      localStorage.setItem(RECENT_CHANGE_KEY, JSON.stringify(out));
    } catch (_err) {
      // ignore
    }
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
          modules.forEach((moduleCode) => selectedModules.add(moduleCode));
        } else {
          moduleFilterMode = 'none';
        }
        renderModuleFilter();
        renderCapabilities();
      });
    });
    moduleFilterOptions.appendChild(quickActions);

    modules.forEach((moduleCode) => {
      const id = `moduleFilter_${moduleCode}`;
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
        if (selectedModules.size === 0) moduleFilterMode = 'none';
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
    const query = String(searchInput.value || '').trim().toLowerCase();
    const showChangedOnly = Boolean(changedOnlyInput.checked);
    return capabilities.filter((item) => {
      const moduleCode = String(item.moduleCode || 'GENERAL').trim().toUpperCase();
      if (showNoneModules) return false;
      if (!showAllModules && !selectedModules.has(moduleCode)) return false;
      if (showChangedOnly && !recentChanges.has(String(item.featureCode || ''))) return false;
      if (!query) return true;
      const hay = `${item.featureName || ''} ${item.featureCode || ''} ${item.description || ''} ${moduleCode}`.toLowerCase();
      return hay.includes(query);
    });
  }

  function groupedCapabilities(items) {
    const groups = new Map();
    items.forEach((item) => {
      const moduleCode = String(item.moduleCode || 'GENERAL').trim().toUpperCase();
      if (!groups.has(moduleCode)) groups.set(moduleCode, []);
      groups.get(moduleCode).push(item);
    });
    return Array.from(groups.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([moduleCode, features]) => ({
        moduleCode,
        features: features.sort((x, y) => String(x.featureName || x.featureCode || '').localeCompare(String(y.featureName || y.featureCode || '')))
      }));
  }

  async function saveCapability(featureCode, isEnabled, toggleEl) {
    const out = await window.GGShell.putJson(window.GGShell.api('/software-capabilities/software'), {
      token: window.GGShell.getSessionToken(),
      featureCode,
      isEnabled
    });
    if (!out.ok) return out;
    const index = capabilities.findIndex((x) => String(x.featureCode) === String(featureCode));
    if (index >= 0) {
      capabilities[index].productEnabled = Boolean(isEnabled);
      capabilities[index].effectiveEnabled = Boolean(isEnabled);
      capabilities[index].source = 'PRODUCT';
    }
    recentChanges.set(String(featureCode), Date.now());
    persistRecentChanges();
    if (toggleEl) {
      toggleEl.checked = Boolean(isEnabled);
      toggleEl.setAttribute('aria-label', isEnabled ? 'Capability enabled' : 'Capability disabled');
    }
    return out;
  }

  function renderFeatureRow(item) {
    const permissionList = asStringArray(item.relatedPermissionCodes);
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
    const mappingHint = permissionList.length
      ? `Mapped Permissions (${permissionList.length}): ${escapeHtml(permissionList.join(', '))}`
      : `Mapped Permissions (0): None mapped yet. <a href="./rbac_matrix.html">Open RBAC Matrix</a>`;
    const coreBadge = item.isCoreCapability ? '<span class="capability-core-badge">Core</span>' : '';
    row.innerHTML = `
      <div class="capability-feature-meta">
        <div class="capability-feature-name">${escapeHtml(item.featureName || item.featureCode)} ${coreBadge}</div>
        <div class="capability-feature-code">${escapeHtml(item.featureCode)}</div>
        <div class="capability-feature-desc">${escapeHtml(item.description || '')}</div>
        <div class="capability-feature-links ${permissionList.length ? '' : 'capability-feature-links-warning'}">${mappingHint}</div>
        ${dependencyHint}
      </div>
      <div class="capability-feature-actions">
        <span class="capability-saving hidden">Saving...</span>
        <label class="capability-toggle-wrap" title="${canManage ? 'Toggle to save instantly' : 'Read only'}">
          <input type="checkbox" class="notif-toggle capability-toggle" ${item.productEnabled ? 'checked' : ''} ${canManage ? '' : 'disabled'} />
        </label>
        ${item.isCoreCapability ? '<span class="context-meta">Core capability: disable blocked.</span>' : ''}
      </div>
    `;

    const toggle = row.querySelector('.capability-toggle');
    const saving = row.querySelector('.capability-saving');
    window.GGShell.applyReadOnlyState(toggle, !canManage, readOnlyReason);
    toggle.addEventListener('change', async () => {
      if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
      const next = toggle.checked;
      if (!next && item.isCoreCapability) {
        toggle.checked = true;
        setStatus(`${item.featureCode} is a core capability and cannot be disabled.`, true);
        return;
      }
      toggle.disabled = true;
      row.classList.add('is-saving');
      saving.classList.remove('hidden');
      setStatus(`Saving ${item.featureCode}...`);
      const out = await saveCapability(item.featureCode, next, toggle);
      toggle.disabled = false;
      row.classList.remove('is-saving');
      saving.classList.add('hidden');
      if (!out.ok) {
        toggle.checked = !next;
        return setStatus(out.error || `Failed to update ${item.featureCode}`, true);
      }
      setStatus(`${item.featureCode} ${next ? 'enabled' : 'disabled'}.`);
      await loadEffectiveCapabilities();
      renderCapabilities();
    });

    return row;
  }

  function renderCapabilities() {
    const items = filteredCapabilities();
    const groups = groupedCapabilities(items);
    pane.innerHTML = '';
    if (!groups.length) {
      pane.innerHTML = '<section class="policy-row"><div class="policy-head">No capabilities found for selected filters.</div></section>';
      return;
    }

    groups.forEach((group) => {
      const card = document.createElement('article');
      card.className = 'dash-card capability-module-card';
      card.innerHTML = `
        <div class="dash-card-head">
          <h3>${escapeHtml(group.moduleCode)}</h3>
          <span class="pill">${group.features.length}</span>
        </div>
        <div class="capability-feature-list"></div>
      `;
      const list = card.querySelector('.capability-feature-list');
      group.features.forEach((item) => list.appendChild(renderFeatureRow(item)));
      pane.appendChild(card);
    });
  }

  async function loadPage() {
    setStatus('Loading software capabilities...');
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api('/software-capabilities?token=' + encodeURIComponent(token)));
    if (!out.ok) {
      pane.innerHTML = '';
      if (String(out.error || '').toLowerCase().includes('not allowed') || String(out.error || '').toLowerCase().includes('not authorized')) {
        window.location.href = NO_ACCESS_REDIRECT;
        return;
      }
      return setStatus(out.error || 'Failed to load software capabilities', true);
    }

    capabilities = Array.isArray(out.capabilities) ? out.capabilities.map(normalizeCapability).filter((item) => item.featureCode) : [];
    await loadEffectiveCapabilities();
    canManage = Boolean(out.canManageSoftware);
    if (!canManage) {
      window.location.href = NO_ACCESS_REDIRECT;
      return;
    }
    moduleFilterMode = 'all';
    selectedModules.clear();
    moduleList().forEach((m) => selectedModules.add(m));
    renderModuleFilter();
    renderCapabilities();
    setStatus('Loaded.');
  }

  refreshBtn.addEventListener('click', loadPage);
  searchInput.addEventListener('input', renderCapabilities);
  changedOnlyInput.addEventListener('change', renderCapabilities);

  (async () => {
    await window.GGShell.boot();
    loadRecentChanges();
    await loadPage();
  })();
})();
