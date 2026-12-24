(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Access Debug',
    activeNav: 'access_debug',
    contentHtml: `
      <article class="dash-card">
        <div class="dash-card-head">
          <h3>Effective Access Snapshot</h3>
          <button id="accessDebugRefreshBtn" type="button" class="pill">Refresh</button>
        </div>
        <p id="accessDebugStatus" class="msg"></p>
        <div id="accessDebugPane" class="access-grid"></div>
      </article>
    `
  });

  const refreshBtn = document.getElementById('accessDebugRefreshBtn');
  const statusEl = document.getElementById('accessDebugStatus');
  const pane = document.getElementById('accessDebugPane');
  const companyRoles = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const institutionAdminRoles = new Set(['CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN']);

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function listHtml(items) {
    if (!Array.isArray(items) || !items.length) return '<p class="msg">-</p>';
    return `<ul class="access-list">${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
  }

  function tableFromRoleConfig(items) {
    if (!Array.isArray(items) || !items.length) return '<p class="msg">No role config rows found.</p>';
    const rows = items.map((row) => `
      <tr>
        <td>${row.roleCode}</td>
        <td>${row.roleName || '-'}</td>
        <td>${row.roleScope || '-'}</td>
        <td>${Array.isArray(row.permissions) ? row.permissions.join(', ') : '-'}</td>
      </tr>
    `).join('');
    return `
      <div class="table-wrap">
        <table class="entity-table">
          <thead><tr><th>Role Code</th><th>Role Name</th><th>Scope</th><th>Permissions</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function tableFromOverrides(items) {
    if (!Array.isArray(items) || !items.length) return '<p class="msg">No active account overrides.</p>';
    const rows = items.map((row) => `
      <tr>
        <td>${row.permissionCode}</td>
        <td>${row.effect}</td>
        <td>${row.reason || '-'}</td>
        <td>${row.validFrom || '-'}</td>
        <td>${row.validUntil || '-'}</td>
      </tr>
    `).join('');
    return `
      <div class="table-wrap">
        <table class="entity-table">
          <thead><tr><th>Permission</th><th>Effect</th><th>Reason</th><th>Valid From</th><th>Valid Until</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function tableFromFeatureFlags(items) {
    if (!Array.isArray(items) || !items.length) return '<p class="msg">No feature flags resolved.</p>';
    const rows = items.map((row) => `
      <tr>
        <td>${row.featureCode}</td>
        <td>${row.isEnabled ? 'Enabled' : 'Disabled'}</td>
        <td>${row.source}</td>
        <td><code>${JSON.stringify(row.config || {})}</code></td>
      </tr>
    `).join('');
    return `
      <div class="table-wrap">
        <table class="entity-table">
          <thead><tr><th>Feature</th><th>State</th><th>Source</th><th>Config</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function render(snapshot) {
    pane.innerHTML = `
      <section class="dash-card">
        <div class="dash-card-head"><h3>Context</h3><span class="pill">${snapshot.generatedAt || '-'}</span></div>
        <div class="context-card">
          <strong>${snapshot.roleCode || '-'} (${window.GGShell.toRoleDisplayName(snapshot.roleCode || '')})</strong>
          <div class="context-meta">Tenant: ${snapshot.tenantId || '-'}</div>
          <div class="context-meta">Campus: ${snapshot.campusId || '-'}</div>
          <div class="context-meta">Roles: ${(snapshot.roleCodes || []).join(', ') || '-'}</div>
        </div>
      </section>

      <section class="dash-card">
        <div class="dash-card-head"><h3>Effective Permissions</h3></div>
        ${listHtml(snapshot.effectivePermissions || [])}
      </section>

      <section class="dash-card access-full">
        <div class="dash-card-head"><h3>Role Level Config</h3></div>
        ${tableFromRoleConfig(snapshot.roleConfig || [])}
      </section>

      <section class="dash-card access-full">
        <div class="dash-card-head"><h3>Account Permission Overrides</h3></div>
        ${tableFromOverrides(snapshot.accountPermissionOverrides || [])}
      </section>

      <section class="dash-card access-full">
        <div class="dash-card-head"><h3>Effective Feature Flags</h3></div>
        ${tableFromFeatureFlags(snapshot.effectiveFeatureFlags || [])}
      </section>
    `;
  }

  async function loadSnapshot() {
    setStatus('Loading effective access...');
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api('/auth/me/effective-access?token=' + encodeURIComponent(token)));
    if (!out.ok) {
      pane.innerHTML = '';
      return setStatus(out.error || 'Failed to load access snapshot', true);
    }
    render(out.snapshot || {});
    setStatus('Loaded.');
  }

  refreshBtn.addEventListener('click', loadSnapshot);

  (async () => {
    await window.GGShell.boot();
    const role = String(window.GGShell.getRoleCode() || '').toUpperCase();
    if (!companyRoles.has(role) && !institutionAdminRoles.has(role)) {
      pane.innerHTML = '';
      setStatus('This screen is available only for company and institution admin roles.', true);
      return;
    }
    await loadSnapshot();
  })();
})();
