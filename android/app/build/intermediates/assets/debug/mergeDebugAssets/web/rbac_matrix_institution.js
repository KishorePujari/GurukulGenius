(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Institution Role Access (RBAC)',
    activeNav: 'rbac_matrix_institution',
    contentHtml: `
      <article class="dash-card access-full">
        <div class="dash-card-head">
          <h3>Role Access (Institution Overrides)</h3>
          <button id="rbacRefreshBtn" type="button" class="pill">Refresh</button>
        </div>
        <p class="msg">Settings: override role permissions for a selected institution without changing software baseline.</p>
        <div class="admin-filters">
          <select id="rbacInstitutionSelect" aria-label="Institution">
            <option value="">Select institution</option>
          </select>
          <input id="rbacSearchInput" type="text" placeholder="Search permission / module..." />
          <input id="rbacCapabilitySearchInput" type="text" placeholder="Filter by capability code..." />
          <select id="rbacModuleSelect" aria-label="Module">
            <option value="">All modules</option>
          </select>
          <select id="rbacBulkRoleSelect" aria-label="Role for bulk changes">
            <option value="">Bulk role</option>
          </select>
          <button id="rbacAllowModuleBtn" type="button" class="pill">Allow All In Module</button>
          <button id="rbacResetModuleBtn" type="button" class="pill">Reset Module</button>
        </div>
        <p id="rbacStatus" class="msg"></p>
        <div id="rbacMatrixWrap" class="table-wrap"></div>
      </article>
    `
  });

  const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const refreshBtn = document.getElementById('rbacRefreshBtn');
  const institutionSelect = document.getElementById('rbacInstitutionSelect');
  const searchInput = document.getElementById('rbacSearchInput');
  const capabilitySearchInput = document.getElementById('rbacCapabilitySearchInput');
  const moduleSelect = document.getElementById('rbacModuleSelect');
  const bulkRoleSelect = document.getElementById('rbacBulkRoleSelect');
  const allowModuleBtn = document.getElementById('rbacAllowModuleBtn');
  const resetModuleBtn = document.getElementById('rbacResetModuleBtn');
  const statusEl = document.getElementById('rbacStatus');
  const wrap = document.getElementById('rbacMatrixWrap');
  let snapshot = null;
  let busy = false;
  let activeInstitutionId = '';
  const readOnlyReason = 'Read-only access. You can view RBAC matrix but cannot change role permissions.';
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

  function roleCode() {
    return String(window.GGShell.getRoleCode() || '').trim().toUpperCase();
  }

  function isCompanyRole() {
    return COMPANY_ROLES.has(roleCode());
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
    return value
      .map((item) => String(item || '').trim())
      .filter(Boolean);
  }

  function normalizeSnapshot(raw) {
    const roles = Array.isArray(raw.roles)
      ? raw.roles.map((row) => ({
          roleCode: String(row.roleCode || row.role_code || '').trim(),
          roleName: String(row.roleName || row.role_name || row.roleCode || row.role_code || '').trim()
        }))
      : [];
    const permissions = Array.isArray(raw.permissions)
      ? raw.permissions.map((row) => ({
          permissionCode: String(row.permissionCode || row.permission_code || '').trim(),
          permissionName: String(row.permissionName || row.permission_name || row.permissionCode || row.permission_code || '').trim(),
          moduleCode: String(row.moduleCode || row.module_code || 'GENERAL').trim().toUpperCase() || 'GENERAL',
          relatedCapabilityCodes: asStringArray(row.relatedCapabilityCodes || row.related_capability_codes)
        }))
      : [];
    const rolePermissions = Array.isArray(raw.rolePermissions)
      ? raw.rolePermissions.map((row) => ({
          roleCode: String(row.roleCode || row.role_code || '').trim(),
          permissionCode: String(row.permissionCode || row.permission_code || '').trim(),
          isAllowed: Boolean(row.isAllowed),
          source: String(row.source || 'GLOBAL')
        }))
      : [];
    return {
      ...raw,
      roles,
      permissions,
      rolePermissions
    };
  }

  function roleSortWeight(roleCodeValue) {
    const role = String(roleCodeValue || '').toUpperCase();
    if (role === 'COMPANY_CEO') return 1;
    if (role === 'COMPANY_ASSOCIATE') return 2;
    if (role === 'CHAIRMAN_FOUNDER') return 3;
    if (role === 'SUPER_ADMIN') return 4;
    if (role === 'CAMPUS_ADMIN') return 5;
    return 100;
  }

  function roleRank(roleCodeValue) {
    return Number(ROLE_MANAGEMENT_RANK[String(roleCodeValue || '').trim().toUpperCase()] || 10);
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

  function canManageTargetRole(roleCodeValue) {
    if (!(snapshot && snapshot.canManage)) return false;
    const actorCodes = actorRoleCodes();
    const targetRank = roleRank(roleCodeValue);
    if (actorCodes.includes('COMPANY_CEO')) return true;
    if (actorCodes.includes('COMPANY_ASSOCIATE')) return targetRank < roleRank('COMPANY_ASSOCIATE');
    const actorMax = actorCodes.reduce((max, code) => Math.max(max, roleRank(code)), 0);
    return targetRank < actorMax;
  }

  function roleList() {
    if (!snapshot || !Array.isArray(snapshot.roles)) return [];
    return snapshot.roles
      .slice()
      .sort((a, b) => roleSortWeight(a.roleCode) - roleSortWeight(b.roleCode) || String(a.roleCode).localeCompare(String(b.roleCode)));
  }

  function roleLabel(role) {
    return role && role.roleName ? `${role.roleName} (${role.roleCode})` : String(role && role.roleCode ? role.roleCode : '');
  }

  function moduleList() {
    if (!snapshot || !Array.isArray(snapshot.permissions)) return [];
    return Array.from(new Set(snapshot.permissions.map((row) => String(row.moduleCode || 'GENERAL').trim().toUpperCase()).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b)
    );
  }

  function renderFilterOptions() {
    if (!snapshot) return;
    const roles = roleList();
    const modules = moduleList();

    const currentModule = String(moduleSelect.value || '');
    const currentRole = String(bulkRoleSelect.value || '');

    moduleSelect.innerHTML = '<option value="">All modules</option>';
    modules.forEach((moduleCode) => {
      const opt = document.createElement('option');
      opt.value = moduleCode;
      opt.textContent = moduleCode;
      moduleSelect.appendChild(opt);
    });
    if (modules.includes(currentModule)) moduleSelect.value = currentModule;

    bulkRoleSelect.innerHTML = '<option value="">Bulk role</option>';
    roles.forEach((role) => {
      const opt = document.createElement('option');
      opt.value = role.roleCode;
      opt.textContent = roleLabel(role);
      bulkRoleSelect.appendChild(opt);
    });
    if (roles.some((row) => row.roleCode === currentRole)) bulkRoleSelect.value = currentRole;
  }

  function permissionList() {
    if (!snapshot || !Array.isArray(snapshot.permissions)) return [];
    const query = String(searchInput.value || '').trim().toLowerCase();
    const capabilityQuery = String(capabilitySearchInput.value || '').trim().toLowerCase();
    const moduleFilter = String(moduleSelect.value || '').trim().toUpperCase();
    let rows = snapshot.permissions.slice();
    if (moduleFilter) {
      rows = rows.filter((row) => String(row.moduleCode || '').trim().toUpperCase() === moduleFilter);
    }
    if (query) {
      rows = rows.filter((row) => {
        const hay = `${row.permissionCode} ${row.permissionName} ${row.moduleCode} ${(row.relatedCapabilityCodes || []).join(' ')}`.toLowerCase();
        return hay.includes(query);
      });
    }
    if (capabilityQuery) {
      rows = rows.filter((row) => (row.relatedCapabilityCodes || []).some((code) => String(code || '').toLowerCase().includes(capabilityQuery)));
    }
    return rows.sort((a, b) => String(a.moduleCode).localeCompare(String(b.moduleCode)) || String(a.permissionCode).localeCompare(String(b.permissionCode)));
  }

  function mapping() {
    const out = new Map();
    const rows = snapshot && Array.isArray(snapshot.rolePermissions) ? snapshot.rolePermissions : [];
    rows.forEach((row) => {
      const key = `${row.roleCode}::${row.permissionCode}`;
      out.set(key, {
        isAllowed: Boolean(row.isAllowed),
        source: String(row.source || 'GLOBAL')
      });
    });
    return out;
  }

  function currentInstitutionLabel() {
    return institutionSelect?.options?.[institutionSelect.selectedIndex]?.text || activeInstitutionId;
  }

  async function togglePermission(roleCodeValue, permissionCode, nextAllowed) {
    if (busy) return;
    if (!activeInstitutionId) return setStatus('Select institution first.', true);
    if (window.GGShell.denyIfReadOnly(!(snapshot && snapshot.canManage), (msg) => setStatus(msg, true), readOnlyReason)) return;
    busy = true;
    setStatus('Saving institution RBAC override...');
    const out = await window.GGShell.putJson(window.GGShell.api('/security/rbac/role-permission'), {
      token: window.GGShell.getSessionToken(),
      institutionId: activeInstitutionId,
      roleCode: roleCodeValue,
      permissionCode,
      isAllowed: Boolean(nextAllowed)
    });
    busy = false;
    if (!out.ok) return setStatus(out.error || 'Failed to update RBAC mapping', true);
    setStatus(`Updated ${roleCodeValue} / ${permissionCode} for ${currentInstitutionLabel()}.`);
    await loadMatrix();
  }

  function renderMatrix() {
    if (!snapshot) return;
    const roles = roleList();
    const permissions = permissionList();
    const canManage = Boolean(snapshot.canManage);
    const map = mapping();

    if (!roles.length || !permissions.length) {
      wrap.innerHTML = '<div class="msg" style="padding:10px;">No matrix rows found.</div>';
      return;
    }

    let html = '<table class="entity-table"><thead><tr><th>Functionality</th>';
    roles.forEach((role) => {
      html += `<th>${escapeHtml(role.roleCode)}</th>`;
    });
    html += '</tr></thead><tbody>';

    permissions.forEach((permission) => {
      html += `<tr><td><strong>${escapeHtml(permission.permissionName)}</strong><div class="context-meta">${escapeHtml(permission.permissionCode)} • ${escapeHtml(permission.moduleCode)}</div><div class="context-meta">Capabilities: ${escapeHtml((permission.relatedCapabilityCodes || []).join(', ') || '-')}</div></td>`;
      roles.forEach((role) => {
        const key = `${role.roleCode}::${permission.permissionCode}`;
        const current = map.get(key) || { isAllowed: false, source: 'GLOBAL' };
        const label = current.isAllowed ? 'ALLOWED' : 'BLOCKED';
        const nextAllowed = !current.isAllowed;
        const sourceHint = current.source === 'INSTITUTION' ? 'Institution override' : 'Software baseline';
        const style = current.isAllowed ? 'background:#eaf6ed;border-color:#c8e7d1;color:#1d5f35;' : 'background:#fff3f3;border-color:#efcaca;color:#7d2e2e;';
        const canManageRole = canManageTargetRole(role.roleCode);
        const disabledReason = !canManage
          ? 'Read-only access. You cannot change RBAC.'
          : 'You cannot modify peer or higher roles.';
        html += `<td><button type="button" class="pill rbac-cell-btn ${(canManageRole ? '' : 'readonly-dither')}" ${canManageRole ? '' : `disabled aria-disabled="true" title="${escapeHtml(disabledReason)}"`} style="${style}" title="${escapeHtml(sourceHint)}" data-role-code="${escapeHtml(role.roleCode)}" data-permission-code="${escapeHtml(permission.permissionCode)}" data-next-allowed="${nextAllowed ? 'true' : 'false'}">${label}</button></td>`;
      });
      html += '</tr>';
    });

    html += '</tbody></table>';
    wrap.innerHTML = html;

    wrap.querySelectorAll('.rbac-cell-btn').forEach((btn) => {
      btn.addEventListener('click', () => togglePermission(btn.getAttribute('data-role-code'), btn.getAttribute('data-permission-code'), btn.getAttribute('data-next-allowed') === 'true'));
    });
  }

  async function loadInstitutions() {
    const profile = window.GGShell.getActiveProfile() || {};
    const ownInstitutionId = String(profile.tenantId || profile.institutionId || '').trim();
    if (!isCompanyRole()) {
      institutionSelect.innerHTML = '';
      const option = document.createElement('option');
      option.value = ownInstitutionId;
      option.textContent = `${String(profile.tenantCode || '-') } • ${String(profile.tenantName || 'Current Institution')}`;
      institutionSelect.appendChild(option);
      institutionSelect.disabled = true;
      activeInstitutionId = ownInstitutionId;
      return;
    }

    const out = await window.GGShell.getJson(
      window.GGShell.api(`/institution/institutions?${new URLSearchParams({
        token: window.GGShell.getSessionToken(),
        page: '1',
        pageSize: '100',
        isActive: 'true'
      }).toString()}`)
    );
    if (!out.ok) return setStatus(out.error || 'Unable to load institutions.', true);
    const rows = Array.isArray(out.institutions) ? out.institutions : [];
    institutionSelect.innerHTML = '';
    rows.forEach((row) => {
      const id = String(row.institutionId || row.id || '').trim();
      if (!id) return;
      const option = document.createElement('option');
      option.value = id;
      option.textContent = `${String(row.code || '-') } • ${String(row.name || '-')}`;
      institutionSelect.appendChild(option);
    });
    activeInstitutionId = String(institutionSelect.value || ownInstitutionId || '').trim();
    if (!activeInstitutionId && ownInstitutionId) activeInstitutionId = ownInstitutionId;
  }

  async function loadMatrix() {
    if (!activeInstitutionId) {
      wrap.innerHTML = '';
      snapshot = null;
      return setStatus('Select institution to load matrix.', true);
    }
    setStatus(`Loading role matrix for ${currentInstitutionLabel()}...`);
    const token = window.GGShell.getSessionToken();
    const params = new URLSearchParams({ token, institutionId: activeInstitutionId });
    const out = await window.GGShell.getJson(window.GGShell.api('/security/rbac/matrix?' + params.toString()));
    if (!out.ok) {
      wrap.innerHTML = '';
      snapshot = null;
      return setStatus(out.error || 'Failed to load role matrix', true);
    }
    snapshot = normalizeSnapshot(out);
    window.GGShell.applyReadOnlyState(allowModuleBtn, !Boolean(snapshot.canManage), readOnlyReason);
    window.GGShell.applyReadOnlyState(resetModuleBtn, !Boolean(snapshot.canManage), readOnlyReason);
    renderFilterOptions();
    renderMatrix();
    if (!out.canManage) {
      setStatus('Read only view. Role updates are restricted for your profile.', true);
    } else {
      setStatus(`Loaded institution overrides for ${currentInstitutionLabel()}.`);
    }
  }

  refreshBtn.addEventListener('click', loadMatrix);
  searchInput.addEventListener('input', renderMatrix);
  capabilitySearchInput.addEventListener('input', renderMatrix);
  moduleSelect.addEventListener('change', renderMatrix);
  institutionSelect.addEventListener('change', async () => {
    activeInstitutionId = String(institutionSelect.value || '').trim();
    await loadMatrix();
  });

  async function allowAllInModule() {
    if (busy) return;
    if (!activeInstitutionId) return setStatus('Select institution first.', true);
    if (window.GGShell.denyIfReadOnly(!(snapshot && snapshot.canManage), (msg) => setStatus(msg, true), readOnlyReason)) return;
    if (!snapshot) return;
    const roleCodeValue = String(bulkRoleSelect.value || '').trim();
    const moduleCode = String(moduleSelect.value || '').trim().toUpperCase();
    if (!roleCodeValue) return setStatus('Select a role for bulk action.', true);
    if (!canManageTargetRole(roleCodeValue)) return setStatus('Not allowed to modify peer or higher roles.', true);
    if (!moduleCode) return setStatus('Select a module to allow all permissions.', true);

    const rows = permissionList().filter((row) => String(row.moduleCode || '').trim().toUpperCase() === moduleCode);
    if (!rows.length) return setStatus('No permission rows found for selected module/filter.', true);

    busy = true;
    setStatus(`Allowing ${rows.length} permissions for ${roleCodeValue} in ${moduleCode}...`);
    for (const row of rows) {
      const out = await window.GGShell.putJson(window.GGShell.api('/security/rbac/role-permission'), {
        token: window.GGShell.getSessionToken(),
        institutionId: activeInstitutionId,
        roleCode: roleCodeValue,
        permissionCode: row.permissionCode,
        isAllowed: true
      });
      if (!out.ok) {
        busy = false;
        return setStatus(out.error || `Failed while updating ${row.permissionCode}`, true);
      }
    }
    busy = false;
    setStatus(`Allowed ${rows.length} permissions for ${roleCodeValue} in ${moduleCode}.`);
    await loadMatrix();
  }

  async function resetModuleOverrides() {
    if (busy) return;
    if (!activeInstitutionId) return setStatus('Select institution first.', true);
    if (window.GGShell.denyIfReadOnly(!(snapshot && snapshot.canManage), (msg) => setStatus(msg, true), readOnlyReason)) return;
    if (!snapshot) return;
    const roleCodeValue = String(bulkRoleSelect.value || '').trim();
    const moduleCode = String(moduleSelect.value || '').trim().toUpperCase();
    if (!roleCodeValue) return setStatus('Select a role for bulk action.', true);
    if (!canManageTargetRole(roleCodeValue)) return setStatus('Not allowed to modify peer or higher roles.', true);
    if (!moduleCode) return setStatus('Select a module to reset to defaults.', true);

    busy = true;
    setStatus(`Resetting overrides for ${roleCodeValue} in ${moduleCode}...`);
    const out = await window.GGShell.putJson(window.GGShell.api('/security/rbac/role-permission/reset'), {
      token: window.GGShell.getSessionToken(),
      institutionId: activeInstitutionId,
      roleCode: roleCodeValue,
      moduleCode
    });
    busy = false;
    if (!out.ok) return setStatus(out.error || 'Failed to reset module overrides', true);
    setStatus(`Reset completed. Cleared ${Number(out.cleared || 0)} override row(s).`);
    await loadMatrix();
  }

  allowModuleBtn.addEventListener('click', allowAllInModule);
  resetModuleBtn.addEventListener('click', resetModuleOverrides);

  (async () => {
    await window.GGShell.boot();
    await loadInstitutions();
    await loadMatrix();
  })();
})();
