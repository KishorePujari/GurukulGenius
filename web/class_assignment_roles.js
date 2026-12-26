(function () {
  'use strict';

  const scope = String(document.body.getAttribute('data-assignment-role-scope') || 'software').trim().toLowerCase();
  const isSoftware = scope === 'software';
  const pageTitle = isSoftware ? 'Class Assignment Roles (Software)' : 'Class Assignment Roles (Institution)';
  const navKey = isSoftware ? 'class_assignment_roles_software' : 'class_assignment_roles_institution';

  window.GGShell.mountPage({
    title: pageTitle,
    activeNav: navKey,
    includeContextPanel: false,
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: pageTitle,
        addBtnId: isSoftware ? 'addRoleBtn' : '',
        addBtnLabel: 'Add Role',
        filtersHtml:
          (isSoftware ? '' : '<select id="rolesInstitutionSelect" aria-label="Institution"></select>') +
          '<button id="rolesLoadBtn" type="button" class="pill">Load</button><button id="rolesSaveBtn" type="button" class="pill">Save</button>',
        pageMetaId: 'rolesMeta',
        tableHeadHtml: '<tr><th>Role Code</th><th>Display Name</th><th>Role Type</th><th>Sort</th><th>' + (isSoftware ? 'Active' : 'Enabled') + '</th></tr>',
        tableBodyId: 'rolesBody',
        statusId: 'rolesStatus'
      })
  });

  const institutionSelect = document.getElementById('rolesInstitutionSelect');
  const loadBtn = document.getElementById('rolesLoadBtn');
  const saveBtn = document.getElementById('rolesSaveBtn');
  const addRoleBtn = document.getElementById('addRoleBtn');
  const tableBody = document.getElementById('rolesBody');
  const statusEl = document.getElementById('rolesStatus');
  const metaEl = document.getElementById('rolesMeta');

  let rows = [];
  let canManage = false;
  let institutions = [];

  function token() {
    return String(window.GGShell.getSessionToken() || '').trim();
  }

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function selectedInstitutionId() {
    if (isSoftware) return '';
    return String(institutionSelect && institutionSelect.value ? institutionSelect.value : '').trim();
  }

  function renderInstitutionOptions() {
    if (isSoftware || !institutionSelect) return;
    if (!institutions.length) {
      institutionSelect.innerHTML = '<option value="">No institutions</option>';
      return;
    }
    institutionSelect.innerHTML = institutions.map((item) => `<option value="${item.institutionId}">${item.code} • ${item.name}</option>`).join('');
  }

  function renderRows() {
    if (!tableBody) return;
    tableBody.innerHTML = '';
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="5">No roles found.</td></tr>';
      metaEl.textContent = '0 record(s)';
      return;
    }
    rows.forEach((row, idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><input data-field="roleCode" data-index="${idx}" value="${escapeHtml(row.roleCode || '')}" ${isSoftware ? '' : 'disabled'} /></td>
        <td><input data-field="displayName" data-index="${idx}" value="${escapeHtml(row.displayName || '')}" ${canManage ? '' : 'disabled'} /></td>
        <td>
          <select data-field="roleType" data-index="${idx}" ${isSoftware ? '' : 'disabled'}>
            <option value="GENERAL" ${row.roleType === 'GENERAL' ? 'selected' : ''}>GENERAL</option>
            <option value="SUBJECT" ${row.roleType === 'SUBJECT' ? 'selected' : ''}>SUBJECT</option>
          </select>
        </td>
        <td><input data-field="sortOrder" data-index="${idx}" type="number" min="0" max="9999" value="${Number(row.sortOrder || 100)}" ${canManage ? '' : 'disabled'} /></td>
        <td><input data-field="isEnabled" data-index="${idx}" type="checkbox" ${row.isEnabled ? 'checked' : ''} ${canManage ? '' : 'disabled'} /></td>
      `;
      tableBody.appendChild(tr);
    });
    metaEl.textContent = `${rows.length} record(s)`;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function collectRowsFromUI() {
    const next = rows.map((row) => ({ ...row }));
    const elements = tableBody.querySelectorAll('[data-field][data-index]');
    elements.forEach((el) => {
      const index = Number(el.getAttribute('data-index') || -1);
      const field = String(el.getAttribute('data-field') || '').trim();
      if (!next[index]) return;
      if (el instanceof HTMLInputElement && el.type === 'checkbox') {
        next[index][field] = Boolean(el.checked);
      } else {
        next[index][field] = String(el.value || '').trim();
      }
    });
    rows = next.map((row) => ({
      ...row,
      sortOrder: Number(row.sortOrder || 100),
      isEnabled: Boolean(row.isEnabled)
    }));
  }

  async function loadInstitutions() {
    if (isSoftware) return true;
    if (window.GGShell.getRoleCode() === 'SUPER_ADMIN') {
      institutionSelect.classList.add('hidden');
      institutions = await window.GGShell.loadInstitutionContext(institutionSelect, setStatus);
      return institutions.length > 0;
    }
    const out = await window.GGShell.getJson(window.GGShell.api('/institution/institutions?' + new URLSearchParams({
      token: token(),
      page: '1',
      pageSize: '100',
      isActive: 'true'
    }).toString()));
    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Failed to load institutions', true);
      institutions = [];
      renderInstitutionOptions();
      return false;
    }
    institutions = Array.isArray(out.institutions) ? out.institutions : [];
    renderInstitutionOptions();
    return institutions.length > 0;
  }

  async function loadRows() {
    setStatus('Loading...');
    const endpoint = isSoftware ? '/academics/section-assignment-roles/software' : '/academics/section-assignment-roles/institution';
    const params = new URLSearchParams({ token: token() });
    if (!isSoftware && selectedInstitutionId()) params.set('institutionId', selectedInstitutionId());
    const out = await window.GGShell.getJson(window.GGShell.api(endpoint + '?' + params.toString()));
    if (!out || out.ok === false) {
      rows = [];
      renderRows();
      setStatus((out && out.error) || 'Failed to load roles', true);
      return;
    }
    canManage = Boolean(out.canManage);
    window.GGShell.applyReadOnlyState(saveBtn, !canManage, 'View-only access. You cannot modify assignment roles.');
    if (addRoleBtn) window.GGShell.applyReadOnlyState(addRoleBtn, !canManage, 'View-only access. You cannot modify assignment roles.');
    rows = (Array.isArray(out.roles) ? out.roles : []).map((row) => ({
      softwareRoleId: String(row.softwareRoleId || ''),
      roleCode: String(row.roleCode || ''),
      displayName: String(row.displayName || ''),
      roleType: String(row.roleType || 'GENERAL') === 'SUBJECT' ? 'SUBJECT' : 'GENERAL',
      sortOrder: Number(row.sortOrder || 100),
      isEnabled: Boolean(row.isEnabled)
    }));
    renderRows();
    setStatus(canManage ? 'Ready.' : 'View-only access.');
  }

  async function saveRows() {
    if (!canManage) return setStatus('View-only access.', true);
    collectRowsFromUI();
    const payload = isSoftware
      ? {
          token: token(),
          roles: rows.map((row) => ({
            softwareRoleId: row.softwareRoleId || undefined,
            roleCode: String(row.roleCode || '').trim().toUpperCase(),
            displayName: String(row.displayName || '').trim(),
            roleType: row.roleType === 'SUBJECT' ? 'SUBJECT' : 'GENERAL',
            sortOrder: Number(row.sortOrder || 100),
            isActive: Boolean(row.isEnabled)
          }))
        }
      : {
          token: token(),
          institutionId: selectedInstitutionId() || undefined,
          roles: rows.map((row) => ({
            softwareRoleId: row.softwareRoleId,
            displayName: String(row.displayName || '').trim() || undefined,
            sortOrder: Number(row.sortOrder || 100),
            isEnabled: Boolean(row.isEnabled),
            isActive: true
          }))
        };
    setStatus('Saving...');
    const out = await window.GGShell.postJson(window.GGShell.api(isSoftware ? '/academics/section-assignment-roles/software/upsert' : '/academics/section-assignment-roles/institution/upsert'), payload);
    if (!out || out.ok === false) return setStatus((out && out.error) || 'Failed to save roles', true);
    setStatus('Saved.');
    await loadRows();
  }

  function addSoftwareRoleRow() {
    if (!isSoftware || !canManage) return;
    rows.push({
      softwareRoleId: '',
      roleCode: '',
      displayName: '',
      roleType: 'GENERAL',
      sortOrder: rows.length ? Number(rows[rows.length - 1].sortOrder || 100) + 10 : 100,
      isEnabled: true
    });
    renderRows();
  }

  (async () => {
    await window.GGShell.boot();
    if (!(await loadInstitutions())) {
      if (!isSoftware) return;
    }
    await loadRows();
    if (!isSoftware && institutionSelect) {
      institutionSelect.addEventListener('change', () => {
        void loadRows();
      });
    }
    loadBtn.addEventListener('click', () => { void loadRows(); });
    saveBtn.addEventListener('click', () => { void saveRows(); });
    if (addRoleBtn) addRoleBtn.addEventListener('click', addSoftwareRoleRow);
  })();
})();
