(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Institution Capability Overrides',
    activeNav: 'institution_config',
    contentHtml: `
      <article class="dash-card">
        <div class="dash-card-head">
          <h3>Institution-Level Overrides</h3>
          <button id="institutionCapabilitiesRefreshBtn" type="button" class="pill">Refresh</button>
        </div>
        <p class="msg">Institution settings override software defaults where allowed. Access: Company roles, Chairman Founder, Super Admin.</p>
        <p id="institutionCapabilitiesStatus" class="msg"></p>
        <div id="institutionCapabilitiesPane" class="notification-list"></div>
      </article>
    `
  });

  const pane = document.getElementById('institutionCapabilitiesPane');
  const statusEl = document.getElementById('institutionCapabilitiesStatus');
  const refreshBtn = document.getElementById('institutionCapabilitiesRefreshBtn');
  let canManageInstitution = false;
  let activeInstitutionId = '';
  const readOnlyReason = 'Read-only access. You can view institution capabilities but cannot change overrides.';

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? '#b42318' : '';
  }

  function roleText() {
    return window.GGShell.toRoleDisplayName(window.GGShell.getRoleCode());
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
      allowInstitutionOverride,
      productEnabled,
      institutionEnabled,
      effectiveEnabled,
      source,
      relatedPermissionCodes: asStringArray(raw.relatedPermissionCodes || raw.related_permission_codes)
    };
  }

  function autoEnabledText(capability) {
    return capability.institutionEnabled == null ? 'Auto (Product Default)' : (capability.institutionEnabled ? 'Enabled' : 'Disabled');
  }

  function renderCapabilityRow(capability) {
    const sourceText = capability.source === 'INSTITUTION' ? 'INSTITUTION' : 'SOFTWARE';
    const permissionText = capability.relatedPermissionCodes.length
      ? capability.relatedPermissionCodes.join(', ')
      : 'No mapped permissions';
    const row = document.createElement('section');
    row.className = 'policy-row';
    row.innerHTML = `
      <div class="policy-head">${capability.featureName} <span class="context-meta">(${capability.featureCode})</span></div>
      <div class="context-meta">${capability.description || 'No description provided.'}</div>
      <div class="policy-form">
        <select class="c-enabled">
          <option value="auto" ${capability.institutionEnabled == null ? 'selected' : ''}>Auto (${capability.productEnabled ? 'Product ON' : 'Product OFF'})</option>
          <option value="true" ${capability.institutionEnabled === true ? 'selected' : ''}>Force ON</option>
          <option value="false" ${capability.institutionEnabled === false ? 'selected' : ''}>Force OFF</option>
        </select>
        <button type="button" class="c-save">Save</button>
        <span class="context-meta">Effective: ${capability.effectiveEnabled ? 'Enabled' : 'Disabled'} • Source: ${sourceText}</span>
      </div>
      <div class="context-meta">Institution Override: ${capability.allowInstitutionOverride ? 'Allowed' : 'Not Allowed'} • Current: ${autoEnabledText(capability)}</div>
      <div class="context-meta">Mapped Permissions: ${permissionText}</div>
    `;
    const select = row.querySelector('.c-enabled');
    const saveBtn = row.querySelector('.c-save');
    const disabled = !canManageInstitution || !capability.allowInstitutionOverride;
    window.GGShell.applyReadOnlyState(
      select,
      disabled,
      capability.allowInstitutionOverride ? readOnlyReason : 'Institution override is not allowed for this capability.'
    );
    window.GGShell.applyReadOnlyState(
      saveBtn,
      disabled,
      capability.allowInstitutionOverride ? readOnlyReason : 'Institution override is not allowed for this capability.'
    );

    saveBtn.addEventListener('click', async () => {
      if (!capability.allowInstitutionOverride) {
        setStatus('Institution override is not allowed for this capability.', true);
        return;
      }
      if (window.GGShell.denyIfReadOnly(!canManageInstitution, (msg) => setStatus(msg, true), readOnlyReason)) return;
      const next = select.value;
      const out = await window.GGShell.putJson(window.GGShell.api('/security/capabilities/institution'), {
        token: window.GGShell.getSessionToken(),
        featureCode: capability.featureCode,
        isEnabled: next === 'auto' ? capability.productEnabled : next === 'true',
        useProductDefault: next === 'auto'
      });
      if (!out.ok) return setStatus(out.error || 'Failed to save institution override', true);
      setStatus(next === 'auto' ? `Reset ${capability.featureCode} to software default.` : `Saved override for ${capability.featureCode}.`);
      await loadPage();
    });

    return row;
  }

  async function loadPage() {
    setStatus('Loading institution overrides...');
    pane.innerHTML = '';
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api('/security/capabilities?token=' + encodeURIComponent(token)));
    if (!out.ok) return setStatus(out.error || 'Failed to load institution capabilities', true);

    activeInstitutionId = String(out.institutionId || '');
    canManageInstitution = Boolean(out.canManageInstitution);
    const items = Array.isArray(out.capabilities) ? out.capabilities.map(normalizeCapability).filter((item) => item.featureCode) : [];
    if (!items.length) {
      pane.innerHTML = '<section class="policy-row"><div class="policy-head">No capability rows found.</div></section>';
      return setStatus('No capabilities configured.');
    }

    items.forEach((capability) => pane.appendChild(renderCapabilityRow(capability)));
    if (!canManageInstitution) {
      setStatus(`Read only. ${roleText()} cannot update institution-level overrides for institution ${activeInstitutionId || '-'}.`, true);
    } else {
      setStatus(`Loaded for institution ${activeInstitutionId || '-'}.`);
    }
  }

  refreshBtn.addEventListener('click', loadPage);

  (async () => {
    await window.GGShell.boot();
    await loadPage();
  })();
})();
