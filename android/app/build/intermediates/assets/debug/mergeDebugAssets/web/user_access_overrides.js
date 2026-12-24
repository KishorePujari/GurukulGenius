(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'User Access Overrides',
    activeNav: 'user_access_overrides',
    contentHtml: `
      <article class="dash-card">
        <div class="dash-card-head">
          <h3>User-Level Allow / Revoke Exceptions</h3>
          <button id="userOverrideRefreshBtn" type="button" class="pill">Refresh</button>
        </div>
        <div class="admin-filters">
          <input id="userOverrideSearchInput" type="text" placeholder="Search by name or mobile..." />
          <button id="userOverrideSearchBtn" type="button" class="pill">Search</button>
        </div>
        <p id="userOverrideStatus" class="msg"></p>
        <div id="userOverrideAccountsPane" class="notification-list"></div>
      </article>

      <article class="dash-card">
        <div class="dash-card-head"><h3>Selected User Overrides</h3></div>
        <div class="admin-filters">
          <input id="selectedAccountIdInput" type="text" placeholder="Selected account id" readonly />
          <input id="overridePermissionCodeInput" type="text" list="overridePermissionList" placeholder="Permission code (example: users.manage)" />
          <datalist id="overridePermissionList"></datalist>
          <select id="overrideEffectInput" aria-label="Permission effect">
            <option value="ALLOW">ALLOW</option>
            <option value="REVOKE">REVOKE</option>
          </select>
          <select id="overrideReasonPresetInput" aria-label="Reason for override">
            <option value="">Reason preset</option>
            <option value="Temporary support access">Temporary support access</option>
            <option value="Audit and compliance control">Audit and compliance control</option>
            <option value="Emergency access update">Emergency access update</option>
            <option value="Institution policy exception">Institution policy exception</option>
          </select>
          <input id="overrideReasonInput" type="text" placeholder="Reason (required)" />
          <select id="overrideValidityPresetInput" aria-label="Override duration">
            <option value="none">No expiry</option>
            <option value="1d">1 day</option>
            <option value="7d">7 days</option>
            <option value="30d">30 days</option>
            <option value="custom">Custom date/time</option>
          </select>
          <input id="overrideValidUntilInput" type="datetime-local" style="display:none;" />
          <button id="applyUserOverrideBtn" type="button" class="pill">Apply</button>
        </div>
        <div class="table-wrap">
          <table class="entity-table">
            <thead>
              <tr>
                <th>Permission</th>
                <th>Effect</th>
                <th>Reason</th>
                <th>Valid From</th>
                <th>Valid Until</th>
              </tr>
            </thead>
            <tbody id="userOverrideTableBody"></tbody>
          </table>
        </div>
      </article>

      <article class="dash-card">
        <div class="dash-card-head"><h3>Effective Access Preview</h3></div>
        <div class="admin-filters">
          <input id="accessPreviewSearchInput" type="text" placeholder="Filter preview by permission/module/source..." />
        </div>
        <p id="accessPreviewMeta" class="msg"></p>
        <div class="table-wrap">
          <table class="entity-table">
            <thead>
              <tr>
                <th>Permission</th>
                <th>Role Baseline</th>
                <th>Institution RBAC</th>
                <th>User Override</th>
                <th>Final</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody id="accessPreviewTableBody"></tbody>
          </table>
        </div>
      </article>
    `
  });

  const statusEl = document.getElementById('userOverrideStatus');
  const refreshBtn = document.getElementById('userOverrideRefreshBtn');
  const searchInput = document.getElementById('userOverrideSearchInput');
  const searchBtn = document.getElementById('userOverrideSearchBtn');
  const accountsPane = document.getElementById('userOverrideAccountsPane');
  const selectedAccountIdInput = document.getElementById('selectedAccountIdInput');
  const permissionCodeInput = document.getElementById('overridePermissionCodeInput');
  const permissionListEl = document.getElementById('overridePermissionList');
  const effectInput = document.getElementById('overrideEffectInput');
  const reasonPresetInput = document.getElementById('overrideReasonPresetInput');
  const reasonInput = document.getElementById('overrideReasonInput');
  const validityPresetInput = document.getElementById('overrideValidityPresetInput');
  const validUntilInput = document.getElementById('overrideValidUntilInput');
  const applyBtn = document.getElementById('applyUserOverrideBtn');
  const tableBody = document.getElementById('userOverrideTableBody');
  const previewSearchInput = document.getElementById('accessPreviewSearchInput');
  const previewMetaEl = document.getElementById('accessPreviewMeta');
  const previewTableBody = document.getElementById('accessPreviewTableBody');
  let previewRows = [];
  let previewRoles = [];
  const ROLE_MANAGEMENT_RANK = {
    COMPANY_CEO: 1000,
    COMPANY_ASSOCIATE: 900,
    CHAIRMAN_FOUNDER: 800,
    SUPER_ADMIN: 700,
    CAMPUS_ADMIN: 600,
    PRINCIPAL: 500,
    VICE_PRINCIPAL: 450,
    HR_ADMIN: 420,
    TEACHER: 400,
    PARENT: 300,
    STUDENT: 200,
    USER: 100
  };

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function roleRank(roleCode) {
    return Number(ROLE_MANAGEMENT_RANK[String(roleCode || '').trim().toUpperCase()] || 10);
  }

  function actorRoleCodes() {
    const profile = window.GGShell.getActiveProfile ? window.GGShell.getActiveProfile() : null;
    const fromProfile = Array.isArray(profile && profile.roleCodes) ? profile.roleCodes : [];
    const primary = String(window.GGShell.getRoleCode ? window.GGShell.getRoleCode() : '').trim();
    return Array.from(
      new Set(
        fromProfile
          .concat(primary ? [primary] : [])
          .map((x) => String(x || '').trim().toUpperCase())
          .filter(Boolean)
      )
    );
  }

  function canManageTargetRoles(targetRoles) {
    const actorCodes = actorRoleCodes();
    const targetCodes = Array.isArray(targetRoles) ? targetRoles.map((x) => String(x || '').trim().toUpperCase()).filter(Boolean) : [];
    const targetMax = targetCodes.reduce((max, code) => Math.max(max, roleRank(code)), 0);
    if (actorCodes.includes('COMPANY_CEO')) return true;
    if (actorCodes.includes('COMPANY_ASSOCIATE')) return targetMax < roleRank('COMPANY_ASSOCIATE');
    const actorMax = actorCodes.reduce((max, code) => Math.max(max, roleRank(code)), 0);
    return targetMax < actorMax;
  }

  function renderOverrides(rows) {
    const items = Array.isArray(rows) ? rows : [];
    if (!items.length) {
      tableBody.innerHTML = '<tr><td colspan="5">No overrides for selected account.</td></tr>';
      return;
    }

    tableBody.innerHTML = items.map((row) => `
      <tr>
        <td>${escapeHtml(row.permissionCode)}</td>
        <td>${escapeHtml(row.effect)}</td>
        <td>${escapeHtml(row.reason || '-')}</td>
        <td>${escapeHtml(row.validFrom || '-')}</td>
        <td>${escapeHtml(row.validUntil || '-')}</td>
      </tr>
    `).join('');
  }

  function updatePermissionPicker(rows) {
    const permissions = Array.from(new Set((Array.isArray(rows) ? rows : []).map((row) => String(row.permissionCode || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));
    permissionListEl.innerHTML = permissions.map((code) => `<option value="${escapeHtml(code)}"></option>`).join('');
  }

  function renderPreview() {
    const query = String(previewSearchInput.value || '').trim().toLowerCase();
    const rows = previewRows.filter((row) => {
      if (!query) return true;
      const hay = `${row.permissionCode} ${row.permissionName} ${row.moduleCode} ${row.source} ${row.userOverride || ''}`.toLowerCase();
      return hay.includes(query);
    });

    if (!rows.length) {
      previewTableBody.innerHTML = '<tr><td colspan="6">No preview rows found.</td></tr>';
      return;
    }

    previewTableBody.innerHTML = rows.map((row) => `
      <tr>
        <td>
          <strong>${escapeHtml(row.permissionName || row.permissionCode)}</strong>
          <div class="context-meta">${escapeHtml(row.permissionCode)} • ${escapeHtml(row.moduleCode)}</div>
        </td>
        <td>${row.roleAllowed ? 'ALLOWED' : 'BLOCKED'}</td>
        <td>${escapeHtml(row.institutionOverride || '-')}</td>
        <td>${escapeHtml(row.userOverride || '-')}</td>
        <td><strong>${row.finalAllowed ? 'ALLOWED' : 'BLOCKED'}</strong></td>
        <td>${escapeHtml(row.source)}</td>
      </tr>
    `).join('');
  }

  function renderAccounts(accounts) {
    const rows = Array.isArray(accounts) ? accounts : [];
    if (!rows.length) {
      accountsPane.innerHTML = '<section class="policy-row"><div class="policy-head">No users found.</div></section>';
      return;
    }
    accountsPane.innerHTML = '';
    rows.forEach((account) => {
      const canSelect = canManageTargetRoles(account.roles || []);
      const row = document.createElement('section');
      row.className = 'policy-row';
      row.innerHTML = `
        <div class="policy-head">${escapeHtml(account.displayName)} <span class="context-meta">(${escapeHtml(account.mobile)})</span></div>
        <div class="context-meta">Account: ${escapeHtml(account.accountId)} • Roles: ${escapeHtml((account.roles || []).join(', ') || '-')}</div>
        <div class="policy-form">
          <button type="button" class="choose-btn ${canSelect ? '' : 'readonly-dither'}" ${canSelect ? '' : 'disabled aria-disabled="true" title="You cannot modify peer or higher roles."'}>Select</button>
          <span></span>
          <span></span>
        </div>
      `;
      if (canSelect) {
        row.querySelector('.choose-btn').addEventListener('click', async () => {
          selectedAccountIdInput.value = String(account.accountId || '');
          await loadSelectedAccountOverrides();
        });
      }
      accountsPane.appendChild(row);
    });
  }

  async function loadSelectedAccountOverrides() {
    const accountId = String(selectedAccountIdInput.value || '').trim();
    if (!accountId) {
      renderOverrides([]);
      previewRows = [];
      previewRoles = [];
      previewMetaEl.textContent = '';
      renderPreview();
      return;
    }
    setStatus('Loading selected account overrides and preview...');
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(
      window.GGShell.api('/security/users/overrides?token=' + encodeURIComponent(token) + '&accountId=' + encodeURIComponent(accountId))
    );
    if (!out.ok) return setStatus(out.error || 'Failed to load overrides', true);
    renderOverrides(out.overrides || []);

    const previewOut = await window.GGShell.getJson(
      window.GGShell.api('/security/users/access-preview?token=' + encodeURIComponent(token) + '&accountId=' + encodeURIComponent(accountId))
    );
    if (!previewOut.ok) return setStatus(previewOut.error || 'Failed to load access preview', true);
    previewRows = Array.isArray(previewOut.preview) ? previewOut.preview : [];
    previewRoles = Array.isArray(previewOut.roles) ? previewOut.roles : [];
    updatePermissionPicker(previewRows);
    renderPreview();
    previewMetaEl.textContent = `Roles: ${previewRoles.join(', ') || '-'} • Rows: ${previewRows.length}`;
    setStatus('Loaded selected account overrides and preview.');
  }

  async function searchAccounts() {
    const q = String(searchInput.value || '').trim();
    if (!q) {
      accountsPane.innerHTML = '<section class="policy-row"><div class="policy-head">Enter search text to find users.</div></section>';
      return;
    }
    setStatus('Searching users...');
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(
      window.GGShell.api('/security/users/search?token=' + encodeURIComponent(token) + '&q=' + encodeURIComponent(q))
    );
    if (!out.ok) return setStatus(out.error || 'Failed to search users', true);
    renderAccounts(out.accounts || []);
    setStatus('Search complete.');
  }

  async function applyOverride() {
    const accountId = String(selectedAccountIdInput.value || '').trim();
    const permissionCode = String(permissionCodeInput.value || '').trim();
    const reason = String(reasonInput.value || '').trim();
    if (!accountId || !permissionCode) return setStatus('Select user and enter permission code.', true);
    if (!reason) return setStatus('Reason is required for user-level exception.', true);

    const validPreset = String(validityPresetInput.value || 'none');
    let validUntil = '';
    if (validPreset === 'custom') {
      validUntil = String(validUntilInput.value || '').trim();
      if (!validUntil) return setStatus('Select custom valid-until date/time.', true);
    } else if (validPreset !== 'none') {
      const now = new Date();
      const next = new Date(now.getTime());
      if (validPreset === '1d') next.setDate(next.getDate() + 1);
      if (validPreset === '7d') next.setDate(next.getDate() + 7);
      if (validPreset === '30d') next.setDate(next.getDate() + 30);
      validUntil = next.toISOString();
    }

    setStatus('Saving override...');
    const out = await window.GGShell.putJson(window.GGShell.api('/security/users/overrides'), {
      token: window.GGShell.getSessionToken(),
      accountId,
      permissionCode,
      effect: effectInput.value,
      reason,
      validUntil: validUntil || undefined
    });
    if (!out.ok) return setStatus(out.error || 'Failed to save override', true);
    permissionCodeInput.value = '';
    reasonInput.value = '';
    reasonPresetInput.value = '';
    validityPresetInput.value = 'none';
    validUntilInput.value = '';
    validUntilInput.style.display = 'none';
    setStatus('Override saved.');
    await loadSelectedAccountOverrides();
  }

  refreshBtn.addEventListener('click', loadSelectedAccountOverrides);
  searchBtn.addEventListener('click', searchAccounts);
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') searchAccounts();
  });
  reasonPresetInput.addEventListener('change', () => {
    const preset = String(reasonPresetInput.value || '').trim();
    if (preset && !String(reasonInput.value || '').trim()) reasonInput.value = preset;
  });
  validityPresetInput.addEventListener('change', () => {
    validUntilInput.style.display = validityPresetInput.value === 'custom' ? '' : 'none';
  });
  previewSearchInput.addEventListener('input', renderPreview);
  applyBtn.addEventListener('click', applyOverride);

  (async () => {
    await window.GGShell.boot();
    accountsPane.innerHTML = '<section class="policy-row"><div class="policy-head">Search users to apply access exceptions.</div></section>';
    renderOverrides([]);
    renderPreview();
  })();
})();
