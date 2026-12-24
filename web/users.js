(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Users',
    activeNav: 'users',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card">' +
        '<div class="dash-card-head table-actions-head page-title-actions-head">' +
          '<h3>Users</h3>' +
          '<button id="openUserCreateBtn" type="button" class="pill cta-create-inst"><span class="cta-create-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M11 5h2v14h-2zM5 11h14v2H5z"/></svg></span><span>Add User</span><span class="cta-create-sheen" aria-hidden="true"></span></button>' +
        '</div>' +
        '<div class="admin-filters">' +
          '<select id="usersInstitutionSelect" aria-label="Institution"></select>' +
          '<input id="usersSearchInput" placeholder="Search name/mobile/account" />' +
          '<select id="usersRoleFilterSelect" aria-label="Role"><option value="">All Roles</option></select>' +
          '<select id="usersCampusFilterSelect" aria-label="Campus"><option value="">All Campuses</option></select>' +
          '<select id="usersActiveFilterSelect" aria-label="Active status"><option value="">All Status</option><option value="true">Active</option><option value="false">Inactive</option></select>' +
          '<select id="usersPageSizeInput" aria-label="Records per page"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select>' +
          '<button id="loadUsersBtn" type="button" class="pill">Load</button>' +
          '<button id="usersPrevBtn" type="button" class="pill">Prev</button>' +
          '<button id="usersNextBtn" type="button" class="pill">Next</button>' +
        '</div>' +
        '<p id="usersPageMeta" class="msg"></p>' +
        '<div class="table-wrap">' +
          '<table class="entity-table">' +
            '<thead><tr><th>Name</th><th>Mobile</th><th>Roles</th><th>Campus</th><th>Active</th><th>Actions</th></tr></thead>' +
            '<tbody id="usersTableBody"></tbody>' +
          '</table>' +
        '</div>' +
        '<p id="usersStatus" class="msg"></p>' +
      '</article>' +
      window.GGShell.templates.adminModal({
        id: 'userModal',
        titleId: 'userModalTitle',
        title: 'Add User',
        bodyHtml:
          '<input id="userAccountIdInput" type="hidden" />' +
          '<div class="admin-form-grid">' +
            '<label>Mobile<input id="userMobileInput" name="mobile" inputmode="numeric" maxlength="15" placeholder="10 to 15 digits" /></label>' +
            '<label>Display Name<input id="userDisplayNameInput" name="displayName" placeholder="User name" /></label>' +
            '<label>Temporary password (required for new users)<input id="userPasswordInput" name="defaultPassword" type="password" autocomplete="new-password" minlength="12" maxlength="120" placeholder="12 or more characters" /></label>' +
            '<label>Active<select id="userActiveInput" name="isActive"><option value="true">true</option><option value="false">false</option></select></label>' +
            '<label class="access-full">Roles<div id="userRoleOptions" class="users-role-grid"></div></label>' +
            '<label class="access-full">Campus Access<div id="userCampusOptions" class="users-role-grid"></div></label>' +
            '<label>Primary Campus<select id="userPrimaryCampusSelect" name="primaryCampusId"><option value="">Auto</option></select></label>' +
          '</div>' +
          '<p id="userModalStatus" class="msg"></p>',
        saveBtnId: 'saveUserBtn',
        closeBtnId: 'closeUserModalBtn'
      })
  });

  const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const HIGH_ADMIN_ROLES = new Set(['CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN', 'PRINCIPAL']);
  const CAMPUS_ADMIN_BLOCKED_TARGET_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE', 'CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN']);
  const NO_ACCESS_REDIRECT = './dashboard.html';

  const tableBody = document.getElementById('usersTableBody');
  const tableWrap = tableBody ? tableBody.closest('.table-wrap') : null;
  const statusEl = document.getElementById('usersStatus');
  const pageMetaEl = document.getElementById('usersPageMeta');
  const institutionSelect = document.getElementById('usersInstitutionSelect');
  const searchInput = document.getElementById('usersSearchInput');
  const roleFilterSelect = document.getElementById('usersRoleFilterSelect');
  const campusFilterSelect = document.getElementById('usersCampusFilterSelect');
  const activeFilterSelect = document.getElementById('usersActiveFilterSelect');
  const pageSizeSelect = document.getElementById('usersPageSizeInput');
  const loadBtn = document.getElementById('loadUsersBtn');
  const prevBtn = document.getElementById('usersPrevBtn');
  const nextBtn = document.getElementById('usersNextBtn');
  const addBtn = document.getElementById('openUserCreateBtn');

  const modal = document.getElementById('userModal');
  const modalTitle = document.getElementById('userModalTitle');
  const modalStatusEl = document.getElementById('userModalStatus');
  const closeModalBtn = document.getElementById('closeUserModalBtn');
  const saveBtn = document.getElementById('saveUserBtn');
  const accountIdInput = document.getElementById('userAccountIdInput');
  const mobileInput = document.getElementById('userMobileInput');
  const displayNameInput = document.getElementById('userDisplayNameInput');
  const passwordInput = document.getElementById('userPasswordInput');
  const activeInput = document.getElementById('userActiveInput');
  const roleOptionsWrap = document.getElementById('userRoleOptions');
  const campusOptionsWrap = document.getElementById('userCampusOptions');
  const primaryCampusSelect = document.getElementById('userPrimaryCampusSelect');

  let page = 1;
  let pageSize = 10;
  let totalPages = 1;
  let canManage = false;
  let users = [];
  let roles = [];
  let campuses = [];
  const usersByAccount = new Map();

  window.GGShell.setupTableControls({
    tableWrap,
    pageMeta: pageMetaEl,
    pageSize: pageSizeSelect,
    prevBtn,
    nextBtn
  });

  function token() { return window.GGShell.getSessionToken(); }
  function activeProfile() { return window.GGShell.getActiveProfile() || null; }
  function institutionId() { return String(institutionSelect && institutionSelect.value || '').trim(); }
  function roleCode() {
    return String(window.GGShell.getRoleCode() || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function canManageByRole() {
    const role = roleCode();
    return COMPANY_ROLES.has(role) || HIGH_ADMIN_ROLES.has(role);
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildQuery(params) {
    const out = new URLSearchParams();
    Object.keys(params || {}).forEach(function (key) {
      const value = params[key];
      if (value === undefined || value === null || value === '') return;
      out.set(key, String(value));
    });
    return out.toString();
  }

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setModalStatus(text, isError) {
    modalStatusEl.textContent = String(text || '');
    modalStatusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function institutionLabel(row) {
    return `${String(row.code || '-')} • ${String(row.name || '-')}`;
  }

  function roleDisplayFromCodes(codes) {
    return (codes || []).map((x) => window.GGShell.toRoleDisplayName(x)).join(', ') || '-';
  }

  function normalizedCodes(codes) {
    return (codes || []).map((x) => String(x || '').trim().toUpperCase()).filter(Boolean);
  }

  function canManageTargetRow(row) {
    if (!canManage) return false;
    if (roleCode() !== 'CAMPUS_ADMIN') return true;
    const targetCodes = new Set(normalizedCodes(row && row.roleCodes));
    return !Array.from(targetCodes).some((code) => CAMPUS_ADMIN_BLOCKED_TARGET_ROLES.has(code));
  }

  function renderRoleOptions(selected) {
    const selectedSet = new Set((selected || []).map((x) => String(x || '').toUpperCase()));
    roleOptionsWrap.innerHTML = roles.map((row) => {
      const code = String(row.roleCode || '').toUpperCase();
      const checked = selectedSet.has(code) ? ' checked' : '';
      return `<label class="check-row"><input type="checkbox" data-role="${escapeHtml(code)}"${checked} /><span>${escapeHtml(row.roleName || window.GGShell.toRoleDisplayName(code))}</span></label>`;
    }).join('');
  }

  function renderCampusOptions(selected) {
    const selectedSet = new Set((selected || []).map((x) => String(x || '')));
    campusOptionsWrap.innerHTML = campuses.map((row) => {
      const id = String(row.campusId || '');
      const checked = selectedSet.has(id) ? ' checked' : '';
      return `<label class="check-row"><input type="checkbox" data-campus="${escapeHtml(id)}"${checked} /><span>${escapeHtml(row.name || row.code || '-')}</span></label>`;
    }).join('');
    syncPrimaryCampusOptions();
  }

  function selectedRoleCodes() {
    return Array.from(roleOptionsWrap.querySelectorAll('input[type="checkbox"][data-role]:checked')).map((node) =>
      String(node.getAttribute('data-role') || '').toUpperCase()
    ).filter(Boolean);
  }

  function selectedCampusIds() {
    return Array.from(campusOptionsWrap.querySelectorAll('input[type="checkbox"][data-campus]:checked')).map((node) =>
      String(node.getAttribute('data-campus') || '').trim()
    ).filter(Boolean);
  }

  function syncPrimaryCampusOptions() {
    const selected = new Set(selectedCampusIds());
    const current = String(primaryCampusSelect.value || '').trim();
    let html = '<option value="">Auto</option>';
    campuses.forEach((row) => {
      const id = String(row.campusId || '');
      if (!selected.has(id)) return;
      html += `<option value="${escapeHtml(id)}">${escapeHtml(row.name || row.code || '-')}</option>`;
    });
    primaryCampusSelect.innerHTML = html;
    if (current && selected.has(current)) primaryCampusSelect.value = current;
  }

  function applyManageState() {
    window.GGShell.applyReadOnlyState(addBtn, !canManage, 'View-only access.');
    window.GGShell.applyReadOnlyState(saveBtn, !canManage, 'View-only access.');
    if (!canManage && modal && !modal.classList.contains('hidden')) closeModal();
  }

  function renderTable() {
    if (!Array.isArray(users) || !users.length) {
      tableBody.innerHTML = '<tr><td colspan="6">No users found</td></tr>';
      return;
    }
    tableBody.innerHTML = users.map((row) => {
      const aid = escapeHtml(row.accountId);
      const campusText = Array.isArray(row.campusNames) && row.campusNames.length
        ? row.campusNames.join(', ')
        : (row.campusName || '-');
      const canManageTarget = canManageTargetRow(row);
      const actions = canManageTarget
        ? `<button type="button" class="pill" data-action="edit" data-account-id="${aid}">Edit</button><button type="button" class="pill" data-action="toggle" data-account-id="${aid}">${row.isActive ? 'Deactivate' : 'Activate'}</button>`
        : '<span class="context-meta">View only</span>';
      return (
        '<tr>' +
          `<td>${escapeHtml(row.displayName || '-')}</td>` +
          `<td>${escapeHtml(row.mobile || '-')}</td>` +
          `<td>${escapeHtml(roleDisplayFromCodes(row.roleCodes))}</td>` +
          `<td>${escapeHtml(campusText)}</td>` +
          `<td>${row.isActive ? 'true' : 'false'}</td>` +
          `<td>${actions}</td>` +
        '</tr>'
      );
    }).join('');
  }

  function updatePager(total) {
    totalPages = Math.max(1, Math.ceil(Number(total || 0) / pageSize));
    pageMetaEl.textContent = `Page ${page} of ${totalPages} • ${Number(total || 0)} record(s)`;
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = page >= totalPages;
    prevBtn.title = prevBtn.disabled ? 'No previous page' : 'Previous page';
    nextBtn.title = nextBtn.disabled ? 'No next page' : 'Next page';
  }

  async function loadInstitutions() {
    const out = await window.GGShell.getJson(window.GGShell.api('/auth/users/institutions?' + buildQuery({ token: token() })));
    if (!out.ok) throw new Error(out.error || 'Failed to load institutions');
    const rows = Array.isArray(out.institutions) ? out.institutions : [];
    if (!rows.length) throw new Error('No institution found for this user');
    institutionSelect.innerHTML = rows.map((row) => `<option value="${escapeHtml(row.institutionId)}">${escapeHtml(institutionLabel(row))}</option>`).join('');
    const active = activeProfile();
    const preferred = String(active && active.tenantId || '').trim();
    if (preferred && rows.some((row) => String(row.institutionId || '') === preferred)) {
      institutionSelect.value = preferred;
    }
  }

  async function loadRolesAndCampuses() {
    const inst = institutionId();
    const [rolesOut, campusesOut] = await Promise.all([
      window.GGShell.getJson(window.GGShell.api('/auth/users/roles?' + buildQuery({ token: token(), institutionId: inst || undefined }))),
      window.GGShell.getJson(window.GGShell.api('/auth/users/campuses?' + buildQuery({ token: token(), institutionId: inst || undefined })))
    ]);
    if (!rolesOut.ok) throw new Error(rolesOut.error || 'Failed to load roles');
    if (!campusesOut.ok) throw new Error(campusesOut.error || 'Failed to load campuses');
    roles = Array.isArray(rolesOut.roles) ? rolesOut.roles : [];
    campuses = Array.isArray(campusesOut.campuses) ? campusesOut.campuses : [];

    roleFilterSelect.innerHTML = '<option value="">All Roles</option>' +
      roles.map((row) => `<option value="${escapeHtml(row.roleCode)}">${escapeHtml(row.roleName || window.GGShell.toRoleDisplayName(row.roleCode))}</option>`).join('');
    campusFilterSelect.innerHTML = '<option value="">All Campuses</option>' +
      campuses.map((row) => `<option value="${escapeHtml(row.campusId)}">${escapeHtml(row.name || row.code || '-')}</option>`).join('');
    renderRoleOptions([]);
    renderCampusOptions([]);
  }

  async function loadUsers() {
    const out = await window.GGShell.getJson(window.GGShell.api('/auth/users?' + buildQuery({
      token: token(),
      institutionId: institutionId() || undefined,
      page,
      pageSize,
      search: String(searchInput.value || '').trim() || undefined,
      roleCode: String(roleFilterSelect.value || '').trim() || undefined,
      campusId: String(campusFilterSelect.value || '').trim() || undefined,
      isActive: String(activeFilterSelect.value || '').trim() || undefined
    })));
    if (!out.ok) throw new Error(out.error || 'Failed to load users');
    users = Array.isArray(out.users) ? out.users : [];
    usersByAccount.clear();
    users.forEach((row) => usersByAccount.set(String(row.accountId || ''), row));
    renderTable();
    updatePager(out.total || 0);
    setStatus('Loaded.');
  }

  function resetModal() {
    accountIdInput.value = '';
    mobileInput.value = '';
    displayNameInput.value = '';
    passwordInput.value = '';
    activeInput.value = 'true';
    renderRoleOptions([]);
    renderCampusOptions([]);
    if (window.GGShell.clearFieldErrors && modal) window.GGShell.clearFieldErrors(modal);
    setModalStatus('');
  }

  function openModalForCreate() {
    resetModal();
    modalTitle.textContent = 'Add User';
    modal.classList.remove('hidden');
  }

  function openModalForEdit(row) {
    resetModal();
    accountIdInput.value = String(row.accountId || '');
    mobileInput.value = String(row.mobile || '');
    displayNameInput.value = String(row.displayName || '');
    activeInput.value = row.isActive ? 'true' : 'false';
    renderRoleOptions(row.roleCodes || []);
    const campusIds = Array.isArray(row.campusIds) && row.campusIds.length
      ? row.campusIds
      : (row.campusId ? [row.campusId] : []);
    renderCampusOptions(campusIds);
    const primary = String(row.primaryCampusId || row.campusId || '').trim();
    if (primary) primaryCampusSelect.value = primary;
    modalTitle.textContent = 'Modify User';
    modal.classList.remove('hidden');
  }

  function closeModal() {
    modal.classList.add('hidden');
  }

  async function saveUser() {
    const mobile = String(mobileInput.value || '').trim();
    const displayName = String(displayNameInput.value || '').trim();
    const password = String(passwordInput.value || '').trim();
    const roleCodes = selectedRoleCodes();
    const campusIds = selectedCampusIds();
    if (!/^\d{10,15}$/.test(mobile)) return setModalStatus('Mobile must be 10-15 digits.', true);
    if (!accountIdInput.value && !password) return setModalStatus('Enter a temporary password for the new user.', true);
    if (password && password.length < 12) return setModalStatus('Temporary password must be at least 12 characters.', true);
    if (!roleCodes.length) return setModalStatus('Select at least one role.', true);

    if (window.GGShell.clearFieldErrors && modal) window.GGShell.clearFieldErrors(modal);
    const out = await window.GGShell.postJson(window.GGShell.api('/auth/users/upsert'), {
      token: token(),
      institutionId: institutionId() || undefined,
      accountId: String(accountIdInput.value || '').trim() || undefined,
      mobile,
      displayName: displayName || undefined,
      isActive: String(activeInput.value || 'true') === 'true',
      defaultPassword: password || undefined,
      roleCodes,
      campusIds,
      primaryCampusId: String(primaryCampusSelect.value || '').trim() || undefined
    });
    if (!out.ok) {
      if (window.GGShell.applyFieldErrors && modal && Array.isArray(out.errors)) {
        window.GGShell.applyFieldErrors(modal, out.errors);
      }
      throw new Error(out.error || 'Failed to save user');
    }
    closeModal();
    await loadUsers();
    setStatus('User saved.');
  }

  async function toggleUser(accountId) {
    const row = usersByAccount.get(String(accountId || ''));
    if (!row) return;
    const rowCampusIds = Array.isArray(row.campusIds) && row.campusIds.length
      ? row.campusIds
      : (row.campusId ? [row.campusId] : []);
    const out = await window.GGShell.postJson(window.GGShell.api('/auth/users/upsert'), {
      token: token(),
      institutionId: institutionId() || undefined,
      accountId: row.accountId,
      mobile: row.mobile,
      displayName: row.displayName || undefined,
      isActive: !row.isActive,
      roleCodes: row.roleCodes || ['USER'],
      campusIds: rowCampusIds,
      primaryCampusId: String(row.primaryCampusId || row.campusId || '').trim() || undefined
    });
    if (!out.ok) throw new Error(out.error || 'Failed to update user status');
    await loadUsers();
    setStatus(`User ${row.isActive ? 'deactivated' : 'activated'}.`);
  }

  function bindEvents() {
    institutionSelect.addEventListener('change', async function () {
      page = 1;
      try {
        await loadRolesAndCampuses();
        await loadUsers();
      } catch (error) {
        setStatus(error.message || 'Failed to refresh institution data', true);
      }
    });
    pageSizeSelect.addEventListener('change', function () {
      pageSize = Math.max(1, Math.min(100, Number(pageSizeSelect.value || 10)));
      page = 1;
      loadUsers().catch((error) => setStatus(error.message || 'Failed to load users', true));
    });
    loadBtn.addEventListener('click', function () {
      page = 1;
      loadUsers().catch((error) => setStatus(error.message || 'Failed to load users', true));
    });
    prevBtn.addEventListener('click', function () {
      if (page <= 1) return;
      page -= 1;
      loadUsers().catch((error) => setStatus(error.message || 'Failed to load users', true));
    });
    nextBtn.addEventListener('click', function () {
      if (page >= totalPages) return;
      page += 1;
      loadUsers().catch((error) => setStatus(error.message || 'Failed to load users', true));
    });
    addBtn.addEventListener('click', function () {
      if (!canManage) return setStatus('View-only access.', true);
      openModalForCreate();
    });
    closeModalBtn.addEventListener('click', closeModal);
    saveBtn.addEventListener('click', function () {
      if (!canManage) return setModalStatus('View-only access.', true);
      saveUser().catch((error) => setModalStatus(error.message || 'Failed to save user', true));
    });
    campusOptionsWrap.addEventListener('change', syncPrimaryCampusOptions);
    tableBody.addEventListener('click', function (event) {
      const target = event.target instanceof HTMLElement ? event.target.closest('button[data-action][data-account-id]') : null;
      if (!target) return;
      const action = String(target.getAttribute('data-action') || '').trim();
      const accountId = String(target.getAttribute('data-account-id') || '').trim();
      if (!accountId) return;
      if (action === 'edit') {
        const row = usersByAccount.get(accountId);
        if (!row) return;
        if (!canManageTargetRow(row)) return setStatus('Not allowed to modify this user.', true);
        openModalForEdit(row);
        return;
      }
      if (action === 'toggle') {
        const row = usersByAccount.get(accountId);
        if (!row || !canManageTargetRow(row)) return setStatus('Not allowed to modify this user.', true);
        toggleUser(accountId).catch((error) => setStatus(error.message || 'Failed to update status', true));
      }
    });
    if (modal) {
      modal.addEventListener('click', function (event) {
        if (event.target === modal) closeModal();
      });
    }
  }

  async function boot() {
    await window.GGShell.boot();
    const tk = token();
    if (!tk) {
      window.location.href = './index.html?reason=unauthorized';
      return;
    }
    canManage = canManageByRole();
    applyManageState();
    pageSize = Number(pageSizeSelect.value || 10);

    try {
      await loadInstitutions();
      await loadRolesAndCampuses();
      await loadUsers();
      setStatus('Ready.');
    } catch (error) {
      const msg = String(error && error.message || 'Unable to load users');
      setStatus(msg, true);
      if (msg.toLowerCase().includes('not allowed')) {
        window.location.href = NO_ACCESS_REDIRECT;
      }
    }
  }

  bindEvents();
  boot().catch((error) => {
    setStatus(String(error && error.message || 'Unable to load users'), true);
  });
})();
