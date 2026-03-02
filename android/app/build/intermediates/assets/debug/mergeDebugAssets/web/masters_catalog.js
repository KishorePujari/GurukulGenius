(function () {
  'use strict';

  const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const ROLE_SCOPES = new Set(['COMPANY', 'INSTITUTION', 'CAMPUS', 'USER']);
  const QUALIFICATION_LEVELS = new Set(['GRADUATE', 'POST_GRADUATE', 'DIPLOMA', 'DOCTORATE', 'OTHER']);
  const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;
  const NO_ACCESS_REDIRECT = './dashboard.html';
  const READ_ONLY_REASON = 'View-only access. You cannot modify this catalog.';

  const TYPE_CONFIG = {
    boards: {
      type: 'boards',
      navKey: 'boards_master',
      pageTitle: 'Boards Master',
      heading: 'Product Boards',
      addLabel: 'Add Board',
      singular: 'Board',
      requiresInstitution: false,
      companyOnly: true,
      hasCode: true,
      hasDescription: true,
      hasQualificationLevel: false,
      hasDefaultRoles: false,
      hasRoleScope: false,
      hasSort: true,
      codeLabel: 'Board Code',
      codePlaceholder: 'e.g. CBSE',
      nameLabel: 'Board Name',
      namePlaceholder: 'e.g. Central Board',
      searchPlaceholder: 'Search code, name or description',
      columns: ['Code', 'Board Name', 'Description', 'Sort', 'Active']
    },
    countries: {
      type: 'countries',
      navKey: 'countries_master',
      pageTitle: 'Countries Master',
      heading: 'Product Countries',
      addLabel: 'Add Country',
      singular: 'Country',
      requiresInstitution: false,
      companyOnly: true,
      hasCode: true,
      hasDescription: false,
      hasQualificationLevel: false,
      hasDefaultRoles: false,
      hasRoleScope: false,
      hasSort: true,
      codeLabel: 'Country Code',
      codePlaceholder: 'e.g. IN',
      nameLabel: 'Country Name',
      namePlaceholder: 'e.g. India',
      searchPlaceholder: 'Search code or country name',
      columns: ['Code', 'Country Name', 'Sort', 'Active']
    },
    states: {
      type: 'states',
      navKey: 'states_master',
      pageTitle: 'States Master',
      heading: 'Country States',
      addLabel: 'Add State',
      singular: 'State',
      requiresInstitution: false,
      requiresCountry: true,
      companyOnly: true,
      hasCode: true,
      hasDescription: false,
      hasQualificationLevel: false,
      hasDefaultRoles: false,
      hasRoleScope: false,
      hasSort: true,
      codeLabel: 'State Code',
      codePlaceholder: 'e.g. KA',
      nameLabel: 'State Name',
      namePlaceholder: 'e.g. Karnataka',
      searchPlaceholder: 'Search country/state code/name',
      columns: ['Country', 'Code', 'State Name', 'Sort', 'Active']
    },
    courses: {
      type: 'courses',
      navKey: 'courses_master',
      pageTitle: 'Courses Master',
      heading: 'Institution Courses',
      addLabel: 'Add Course',
      singular: 'Course',
      requiresInstitution: true,
      companyOnly: false,
      hasCode: true,
      hasDescription: true,
      hasQualificationLevel: false,
      hasDefaultRoles: false,
      hasRoleScope: false,
      hasSort: true,
      codeLabel: 'Course Code',
      codePlaceholder: 'e.g. GRADE_1',
      nameLabel: 'Course Name',
      namePlaceholder: 'e.g. Grade 1',
      searchPlaceholder: 'Search code, name or description',
      columns: ['Code', 'Course Name', 'Description', 'Sort', 'Active']
    },
    departments: {
      type: 'departments',
      navKey: 'departments_master',
      pageTitle: 'Departments Master',
      heading: 'Product Departments',
      addLabel: 'Add Department',
      singular: 'Department',
      requiresInstitution: false,
      companyOnly: true,
      hasCode: true,
      hasDescription: false,
      hasQualificationLevel: false,
      hasDefaultRoles: false,
      hasRoleScope: false,
      hasSort: true,
      codeLabel: 'Department Code',
      codePlaceholder: 'e.g. SCIENCE',
      nameLabel: 'Department Name',
      namePlaceholder: 'e.g. Science',
      searchPlaceholder: 'Search department code or name',
      columns: ['Code', 'Department Name', 'Sort', 'Active']
    },
    designations: {
      type: 'designations',
      navKey: 'designations_master',
      pageTitle: 'Designations Master',
      heading: 'Product Designations',
      addLabel: 'Add Designation',
      singular: 'Designation',
      requiresInstitution: false,
      companyOnly: true,
      hasCode: true,
      hasDescription: false,
      hasQualificationLevel: false,
      hasDefaultRoles: true,
      hasRoleScope: false,
      hasSort: true,
      codeLabel: 'Designation Code',
      codePlaceholder: 'e.g. PRINCIPAL',
      nameLabel: 'Designation Name',
      namePlaceholder: 'e.g. Principal',
      searchPlaceholder: 'Search designation code or name',
      columns: ['Code', 'Designation Name', 'Default Roles', 'Sort', 'Active']
    },
    subjects: {
      type: 'subjects',
      navKey: 'subjects_master',
      pageTitle: 'Subjects Master',
      heading: 'Institution Subjects',
      addLabel: 'Add Subject',
      singular: 'Subject',
      requiresInstitution: true,
      companyOnly: false,
      hasCode: false,
      hasDescription: false,
      hasQualificationLevel: false,
      hasDefaultRoles: false,
      hasRoleScope: false,
      hasSort: true,
      codeLabel: 'Code',
      codePlaceholder: '',
      nameLabel: 'Subject Name',
      namePlaceholder: 'e.g. Mathematics',
      searchPlaceholder: 'Search subject name',
      columns: ['Subject Name', 'Sort', 'Active']
    },
    qualifications: {
      type: 'qualifications',
      navKey: 'qualifications_master',
      pageTitle: 'Qualifications Master',
      heading: 'Product Qualifications',
      addLabel: 'Add Qualification',
      singular: 'Qualification',
      requiresInstitution: false,
      companyOnly: false,
      hasCode: false,
      hasDescription: false,
      hasQualificationLevel: true,
      hasDefaultRoles: false,
      hasRoleScope: false,
      hasSort: true,
      codeLabel: 'Code',
      codePlaceholder: '',
      nameLabel: 'Qualification Name',
      namePlaceholder: 'e.g. B.Ed',
      searchPlaceholder: 'Search qualification name or level',
      columns: ['Level', 'Qualification Name', 'Sort', 'Active']
    },
    roles: {
      type: 'roles',
      navKey: 'roles_master',
      pageTitle: 'Roles Master',
      heading: 'Role Catalog',
      addLabel: 'Add Role',
      singular: 'Role',
      requiresInstitution: false,
      companyOnly: true,
      hasCode: true,
      hasDescription: false,
      hasQualificationLevel: false,
      hasDefaultRoles: false,
      hasRoleScope: true,
      hasSort: false,
      codeLabel: 'Role Code',
      codePlaceholder: 'e.g. HR_MANAGER',
      nameLabel: 'Role Name',
      namePlaceholder: 'e.g. HR Manager',
      searchPlaceholder: 'Search role code, name or scope',
      columns: ['Role Code', 'Role Name', 'Role Scope', 'Active']
    }
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getTypeFromBody() {
    const fromBody = String(document.body.getAttribute('data-master-type') || '').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(TYPE_CONFIG, fromBody)) return fromBody;
    return 'boards';
  }

  const currentType = getTypeFromBody();
  const cfg = TYPE_CONFIG[currentType];
  const institutionFilterHtml = cfg.requiresInstitution
    ? '<label id="mastersInstitutionField" class="masters-field"><span id="mastersInstitutionLabel">Institution</span><select id="mastersInstitutionSelect"></select></label>'
    : '';
  const countryFilterHtml = cfg.requiresCountry
    ? '<label id="mastersCountryField" class="masters-field"><span id="mastersCountryLabel">Country</span><select id="mastersCountrySelect"></select></label>'
    : '';

  window.GGShell.mountPage({
    title: cfg.pageTitle,
    activeNav: cfg.navKey,
    includeContextPanel: false,
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: cfg.heading,
        addBtnId: 'openMasterCreateBtn',
        addBtnLabel: cfg.addLabel,
        filtersHtml:
          institutionFilterHtml +
          countryFilterHtml +
          '<label class="masters-field"><span>Search</span><input id="mastersSearchInput" placeholder="' + escapeHtml(cfg.searchPlaceholder) + '" /></label>' +
          '<label class="masters-field"><span>Status</span><select id="mastersStatusFilter"><option value="">All</option><option value="true">Active</option><option value="false">Inactive</option></select></label>' +
          '<label class="masters-field"><span>Page Size</span><select id="mastersPageSizeInput"><option value="5">5</option><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select></label>' +
          '<button id="mastersLoadBtn" type="button" class="pill">Load</button>' +
          '<button id="mastersPrevBtn" type="button" class="pill">Prev</button>' +
          '<button id="mastersNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'mastersPageMeta',
        tableHeadHtml: '<tr id="mastersTableHeadRow"></tr>',
        tableBodyId: 'mastersTableBody',
        statusId: 'mastersStatus'
      }) +
      window.GGShell.templates.adminModal({
        id: 'masterModal',
        titleId: 'masterModalTitle',
        title: 'Add ' + cfg.singular,
        bodyHtml:
          '<input id="masterIdInput" type="hidden" />' +
          '<div class="admin-form-grid masters-form-grid">' +
            '<label id="masterCodeField"><span id="masterCodeLabel">Code</span><input id="masterCodeInput" maxlength="80" /></label>' +
            '<label id="masterNameField"><span id="masterNameLabel">Name</span><input id="masterNameInput" maxlength="160" /></label>' +
            '<label id="masterRoleScopeField"><span>Role Scope</span><select id="masterRoleScopeInput"><option value="COMPANY">COMPANY</option><option value="INSTITUTION">INSTITUTION</option><option value="CAMPUS">CAMPUS</option><option value="USER">USER</option></select></label>' +
            '<label id="masterCountryField"><span>Country</span><select id="masterCountryInput"></select></label>' +
            '<label id="masterQualificationField"><span>Qualification Level</span><select id="masterQualificationInput"><option value="GRADUATE">GRADUATE</option><option value="POST_GRADUATE">POST_GRADUATE</option><option value="DIPLOMA">DIPLOMA</option><option value="DOCTORATE">DOCTORATE</option><option value="OTHER">OTHER</option></select></label>' +
            '<label id="masterSortField"><span>Sort Order</span><input id="masterSortInput" type="number" min="0" max="9999" value="100" /></label>' +
            '<label id="masterActiveField"><span>Active</span><select id="masterActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
            '<label id="masterDescriptionField" class="masters-field-full"><span>Description</span><textarea id="masterDescriptionInput" rows="3" maxlength="600" placeholder="Optional description"></textarea></label>' +
            '<label id="masterDefaultRolesField" class="masters-field-full"><span>Default Roles</span><select id="masterDefaultRolesInput" multiple size="8"></select></label>' +
          '</div>' +
          '<p id="masterModalStatus" class="msg"></p>',
        saveBtnId: 'saveMasterBtn',
        closeBtnId: 'closeMasterModalBtn'
      })
  });

  document.body.classList.add('masters-page');

  const addBtn = document.getElementById('openMasterCreateBtn');
  const loadBtn = document.getElementById('mastersLoadBtn');
  const prevBtn = document.getElementById('mastersPrevBtn');
  const nextBtn = document.getElementById('mastersNextBtn');
  const searchInput = document.getElementById('mastersSearchInput');
  const statusFilter = document.getElementById('mastersStatusFilter');
  const pageSizeInput = document.getElementById('mastersPageSizeInput');
  const institutionField = document.getElementById('mastersInstitutionField');
  const institutionLabel = document.getElementById('mastersInstitutionLabel');
  const institutionSelect = document.getElementById('mastersInstitutionSelect');
  const countryField = document.getElementById('mastersCountryField');
  const countryLabel = document.getElementById('mastersCountryLabel');
  const countrySelect = document.getElementById('mastersCountrySelect');
  const pageMeta = document.getElementById('mastersPageMeta');
  const statusEl = document.getElementById('mastersStatus');
  const tableHeadRow = document.getElementById('mastersTableHeadRow');
  const tableBody = document.getElementById('mastersTableBody');

  const modal = document.getElementById('masterModal');
  const modalTitle = document.getElementById('masterModalTitle');
  const modalStatusEl = document.getElementById('masterModalStatus');
  const saveBtn = document.getElementById('saveMasterBtn');
  const closeBtn = document.getElementById('closeMasterModalBtn');
  const idInput = document.getElementById('masterIdInput');
  const codeField = document.getElementById('masterCodeField');
  const codeLabel = document.getElementById('masterCodeLabel');
  const codeInput = document.getElementById('masterCodeInput');
  const nameField = document.getElementById('masterNameField');
  const nameLabel = document.getElementById('masterNameLabel');
  const nameInput = document.getElementById('masterNameInput');
  const roleScopeField = document.getElementById('masterRoleScopeField');
  const roleScopeInput = document.getElementById('masterRoleScopeInput');
  const modalCountryField = document.getElementById('masterCountryField');
  const modalCountryInput = document.getElementById('masterCountryInput');
  const qualificationField = document.getElementById('masterQualificationField');
  const qualificationInput = document.getElementById('masterQualificationInput');
  const sortField = document.getElementById('masterSortField');
  const sortInput = document.getElementById('masterSortInput');
  const activeField = document.getElementById('masterActiveField');
  const activeInput = document.getElementById('masterActiveInput');
  const descriptionField = document.getElementById('masterDescriptionField');
  const descriptionInput = document.getElementById('masterDescriptionInput');
  const defaultRolesField = document.getElementById('masterDefaultRolesField');
  const defaultRolesInput = document.getElementById('masterDefaultRolesInput');

  const state = {
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
    nextSortOrder: 100,
    rows: [],
    canManage: false,
    editing: null,
    roleOptions: [],
    institutionOptions: [],
    countryOptions: [],
    searchTimer: null
  };

  function setPageStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? '#b42318' : '';
  }

  function setModalStatus(text, isError) {
    modalStatusEl.textContent = String(text || '');
    modalStatusEl.style.color = isError ? '#b42318' : '';
  }

  function isCompanyRole() {
    return COMPANY_ROLES.has(String(window.GGShell.getRoleCode() || '').trim().toUpperCase());
  }

  function isAccessDeniedMessage(text) {
    const value = String(text || '').toLowerCase();
    return value.includes('not allowed') || value.includes('not authorized');
  }

  function redirectNoAccess() {
    window.location.href = NO_ACCESS_REDIRECT;
  }

  function renderTableHeader() {
    const columns = cfg.columns.map((label) => '<th>' + escapeHtml(label) + '</th>').join('');
    tableHeadRow.innerHTML = columns + '<th>Actions</th>';
  }

  function renderInstitutionOptions() {
    if (!cfg.requiresInstitution || !institutionField || !institutionLabel || !institutionSelect) {
      return;
    }

    institutionField.classList.remove('hidden');
    institutionLabel.textContent = 'Institution';

    if (!state.institutionOptions.length) {
      institutionSelect.innerHTML = '<option value="">No institution found</option>';
      return;
    }

    const optionsHtml = state.institutionOptions
      .map((item) => '<option value="' + escapeHtml(item.institutionId) + '">' + escapeHtml(item.label) + '</option>')
      .join('');
    institutionSelect.innerHTML = optionsHtml;

    const activeInstitutionId = String(window.GGShell.getActiveProfile()?.tenantId || '').trim();
    if (activeInstitutionId) {
      const found = state.institutionOptions.some((item) => item.institutionId === activeInstitutionId);
      if (found) institutionSelect.value = activeInstitutionId;
    }
    if (!institutionSelect.value && state.institutionOptions[0]) {
      institutionSelect.value = state.institutionOptions[0].institutionId;
    }
  }

  function renderCountrySelects() {
    if (!cfg.requiresCountry) return;
    if (!countryField || !countrySelect || !countryLabel || !modalCountryField || !modalCountryInput) return;
    countryField.classList.remove('hidden');
    modalCountryField.classList.remove('hidden');
    countryLabel.textContent = 'Country';

    if (!state.countryOptions.length) {
      countrySelect.innerHTML = '<option value="">No countries found</option>';
      modalCountryInput.innerHTML = '<option value="">No countries found</option>';
      return;
    }

    const optionsHtml = state.countryOptions
      .map((item) => '<option value="' + escapeHtml(item.code) + '">' + escapeHtml(item.code + ' • ' + item.name) + '</option>')
      .join('');
    countrySelect.innerHTML = optionsHtml;
    modalCountryInput.innerHTML = optionsHtml;

    if (!countrySelect.value && state.countryOptions[0]) countrySelect.value = state.countryOptions[0].code;
    if (!modalCountryInput.value && countrySelect.value) modalCountryInput.value = countrySelect.value;
  }

  function requiredInstitutionId() {
    if (!cfg.requiresInstitution) return undefined;
    if (!institutionSelect) throw new Error('Institution selector is unavailable');
    const institutionId = String(institutionSelect.value || '').trim();
    if (!institutionId) throw new Error('Select institution');
    return institutionId;
  }

  function requiredCountryCode() {
    if (!cfg.requiresCountry) return undefined;
    if (!countrySelect) throw new Error('Country selector is unavailable');
    const countryCode = String(countrySelect.value || '').trim().toUpperCase();
    if (!countryCode) throw new Error('Select country');
    return countryCode;
  }

  function applyTypeConfig() {
    renderTableHeader();

    addBtn.classList.add('masters-add-btn');
    addBtn.innerHTML =
      '<span class="masters-btn-icon" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24"><path d="M11 5h2v14h-2zM5 11h14v2H5z"></path></svg>' +
      '</span><span>' + escapeHtml(cfg.addLabel) + '</span>';

    codeLabel.textContent = cfg.codeLabel;
    codeInput.placeholder = cfg.codePlaceholder;
    nameLabel.textContent = cfg.nameLabel;
    nameInput.placeholder = cfg.namePlaceholder;

    codeField.classList.toggle('hidden', !cfg.hasCode);
    descriptionField.classList.toggle('hidden', !cfg.hasDescription);
    qualificationField.classList.toggle('hidden', !cfg.hasQualificationLevel);
    defaultRolesField.classList.toggle('hidden', !cfg.hasDefaultRoles);
    roleScopeField.classList.toggle('hidden', !cfg.hasRoleScope);
    modalCountryField.classList.toggle('hidden', !cfg.requiresCountry);
    sortField.classList.toggle('hidden', !cfg.hasSort);

    if (!cfg.hasSort) sortInput.value = '100';

    activeField.classList.remove('hidden');
    nameField.classList.remove('hidden');
  }

  function updatePageMeta() {
    if (!state.total) {
      pageMeta.textContent = 'No records';
      return;
    }
    const start = ((state.page - 1) * state.pageSize) + 1;
    const end = Math.min(state.total, start + state.rows.length - 1);
    pageMeta.textContent = 'Showing ' + start + '-' + end + ' of ' + state.total + ' • Page ' + state.page + ' of ' + state.totalPages;
  }

  function updatePagerButtons() {
    prevBtn.disabled = state.page <= 1;
    nextBtn.disabled = state.page >= state.totalPages;
    prevBtn.title = prevBtn.disabled ? 'No previous page' : 'Previous page';
    nextBtn.title = nextBtn.disabled ? 'No next page' : 'Next page';
  }

  function rowActionsHtml(row) {
    const id = escapeHtml(String(row.id || ''));
    if (state.canManage) {
      return '<button type="button" class="pill table-action master-edit" data-id="' + id + '">Modify</button>';
    }
    return '<button type="button" class="pill table-action readonly-dither" disabled aria-disabled="true" title="' + escapeHtml(READ_ONLY_REASON) + '">Modify</button>';
  }

  function rowCellsFor(row) {
    const type = cfg.type;
    if (type === 'boards') {
      return [row.code || '-', row.name || '-', row.description || '-', row.sortOrder ?? 100, row.isActive ? 'true' : 'false'];
    }
    if (type === 'courses') {
      return [row.code || '-', row.name || '-', row.description || '-', row.sortOrder ?? 100, row.isActive ? 'true' : 'false'];
    }
    if (type === 'departments') {
      return [row.code || '-', row.name || '-', row.sortOrder ?? 100, row.isActive ? 'true' : 'false'];
    }
    if (type === 'countries') {
      return [row.code || '-', row.name || '-', row.sortOrder ?? 100, row.isActive ? 'true' : 'false'];
    }
    if (type === 'states') {
      const countryLabel = row.countryCode ? (row.countryCode + (row.countryName ? ' • ' + row.countryName : '')) : (row.countryName || '-');
      return [countryLabel || '-', row.code || '-', row.name || '-', row.sortOrder ?? 100, row.isActive ? 'true' : 'false'];
    }
    if (type === 'designations') {
      const roles = Array.isArray(row.defaultRoleCodes) ? row.defaultRoleCodes.join(', ') : '-';
      return [row.code || '-', row.name || '-', roles || '-', row.sortOrder ?? 100, row.isActive ? 'true' : 'false'];
    }
    if (type === 'subjects') {
      return [row.name || '-', row.sortOrder ?? 100, row.isActive ? 'true' : 'false'];
    }
    if (type === 'qualifications') {
      return [row.qualificationLevel || 'OTHER', row.name || '-', row.sortOrder ?? 100, row.isActive ? 'true' : 'false'];
    }
    return [row.code || '-', row.name || '-', row.roleScope || '-', row.isActive ? 'true' : 'false'];
  }

  function renderRows() {
    tableBody.innerHTML = '';
    const columnCount = cfg.columns.length + 1;
    if (!state.rows.length) {
      tableBody.innerHTML = '<tr><td colspan="' + columnCount + '">No records found.</td></tr>';
      updatePageMeta();
      updatePagerButtons();
      return;
    }

    state.rows.forEach((row) => {
      const tr = document.createElement('tr');
      const cells = rowCellsFor(row)
        .map((cell) => '<td title="' + escapeHtml(String(cell || '')) + '">' + escapeHtml(String(cell || '-')) + '</td>')
        .join('');
      tr.innerHTML = cells + '<td>' + rowActionsHtml(row) + '</td>';
      tableBody.appendChild(tr);
    });

    updatePageMeta();
    updatePagerButtons();
  }

  async function loadInstitutions() {
    if (!cfg.requiresInstitution) return;
    if (!institutionSelect || !institutionField || !institutionLabel) return;

    const token = window.GGShell.getSessionToken();
    const params = new URLSearchParams({ token, page: '1', pageSize: '100' });
    const out = await window.GGShell.getJson(window.GGShell.api('/institution/institutions?' + params.toString()));

    if (out.ok && Array.isArray(out.institutions) && out.institutions.length) {
      state.institutionOptions = out.institutions.map((item) => ({
        institutionId: String(item.institutionId || ''),
        label: (String(item.code || '').trim() ? String(item.code || '').trim() + ' • ' : '') + String(item.name || 'Institution')
      })).filter((item) => item.institutionId);
      renderInstitutionOptions();
      return;
    }

    const profile = window.GGShell.getActiveProfile() || {};
    const fallbackInstitutionId = String(profile.tenantId || '').trim();
    const fallbackLabel = String(profile.tenantName || 'Institution').trim();
    if (fallbackInstitutionId) {
      state.institutionOptions = [{ institutionId: fallbackInstitutionId, label: fallbackLabel }];
      renderInstitutionOptions();
      return;
    }

    state.institutionOptions = [];
    renderInstitutionOptions();
    setPageStatus(out.error || 'Unable to load institution context', true);
  }

  async function loadCountries() {
    if (!cfg.requiresCountry) return;
    const token = window.GGShell.getSessionToken();
    const params = new URLSearchParams({
      token,
      type: 'countries',
      page: '1',
      pageSize: '100',
      isActive: 'true'
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/masters/catalog?' + params.toString()));
    if (!out.ok) {
      state.countryOptions = [];
      renderCountrySelects();
      setPageStatus(out.error || 'Unable to load countries', true);
      return;
    }
    state.countryOptions = (Array.isArray(out.rows) ? out.rows : [])
      .map((row) => ({
        code: String(row.code || '').trim().toUpperCase(),
        name: String(row.name || '').trim()
      }))
      .filter((row) => row.code && row.name);
    renderCountrySelects();
  }

  function renderRoleOptions() {
    if (!cfg.hasDefaultRoles) return;
    const html = state.roleOptions
      .map((role) => '<option value="' + escapeHtml(role.roleCode) + '">' + escapeHtml(role.roleCode + ' • ' + role.roleName) + '</option>')
      .join('');
    defaultRolesInput.innerHTML = html;
  }

  async function loadRoleOptions() {
    if (!cfg.hasDefaultRoles) return;
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api('/masters/roles/options?token=' + encodeURIComponent(token)));
    if (!out.ok) {
      setPageStatus(out.error || 'Unable to load role options', true);
      state.roleOptions = [];
      renderRoleOptions();
      return;
    }
    state.roleOptions = Array.isArray(out.roles)
      ? out.roles
          .map((row) => ({
            roleCode: String(row.roleCode || '').trim(),
            roleName: String(row.roleName || row.roleCode || '').trim()
          }))
          .filter((row) => row.roleCode)
      : [];
    renderRoleOptions();
  }

  function clearValidation() {
    [codeInput, nameInput, descriptionInput, qualificationInput, roleScopeInput, sortInput].forEach((input) => {
      if (input) input.classList.remove('input-invalid');
    });
  }

  function markInvalid(input) {
    if (!input) return;
    input.classList.add('input-invalid');
  }

  function openModal(row) {
    if (window.GGShell.denyIfReadOnly(!state.canManage, (msg) => setPageStatus(msg, true), READ_ONLY_REASON)) return;

    state.editing = row || null;
    modalTitle.textContent = (row ? 'Modify ' : 'Add ') + cfg.singular;

    idInput.value = row ? String(row.id || '') : '';
    codeInput.value = row ? String(row.code || '') : '';
    nameInput.value = row ? String(row.name || '') : '';
    roleScopeInput.value = row ? String(row.roleScope || 'INSTITUTION') : 'INSTITUTION';
    modalCountryInput.value = row ? String(row.countryCode || countrySelect?.value || '') : String(countrySelect?.value || '');
    qualificationInput.value = row ? String(row.qualificationLevel || 'OTHER') : 'GRADUATE';
    const addSortDefault = cfg.type === 'courses' ? Number(state.nextSortOrder || 100) : 100;
    sortInput.value = String(row && row.sortOrder != null ? row.sortOrder : addSortDefault);
    activeInput.value = String(row ? row.isActive !== false : true);
    descriptionInput.value = row ? String(row.description || '') : '';

    const selectedDefaultRoles = new Set(Array.isArray(row?.defaultRoleCodes) ? row.defaultRoleCodes.map((x) => String(x || '')) : []);
    Array.prototype.forEach.call(defaultRolesInput.options || [], (opt) => {
      opt.selected = selectedDefaultRoles.has(String(opt.value || ''));
    });

    clearValidation();
    setModalStatus('', false);
    modal.classList.remove('hidden');
  }

  function closeModal() {
    modal.classList.add('hidden');
    setModalStatus('', false);
  }

  function selectedDefaultRoles() {
    const values = [];
    Array.prototype.forEach.call(defaultRolesInput.options || [], (opt) => {
      if (opt.selected && opt.value) values.push(String(opt.value));
    });
    return values;
  }

  function validateForm() {
    clearValidation();

    const code = String(codeInput.value || '').trim().toUpperCase();
    const name = String(nameInput.value || '').trim();
    const roleScope = String(roleScopeInput.value || '').trim().toUpperCase();
    const countryCode = String(modalCountryInput.value || '').trim().toUpperCase();
    const qualificationLevel = String(qualificationInput.value || '').trim().toUpperCase();
    const sortOrder = Number(sortInput.value || 100);
    const description = String(descriptionInput.value || '').trim();

    if (cfg.hasCode) {
      if (!code) {
        markInvalid(codeInput);
        return 'Code is required.';
      }
      if (!CODE_PATTERN.test(code)) {
        markInvalid(codeInput);
        return 'Code must be 2-40 chars with letters, numbers, underscore or hyphen.';
      }
    }

    if (!name) {
      markInvalid(nameInput);
      return cfg.nameLabel + ' is required.';
    }
    if (name.length > 160) {
      markInvalid(nameInput);
      return cfg.nameLabel + ' cannot exceed 160 characters.';
    }

    if (cfg.hasRoleScope && !ROLE_SCOPES.has(roleScope)) {
      markInvalid(roleScopeInput);
      return 'Select a valid role scope.';
    }

    if (cfg.requiresCountry && !countryCode) {
      markInvalid(modalCountryInput);
      return 'Select a country.';
    }

    if (cfg.hasQualificationLevel && !QUALIFICATION_LEVELS.has(qualificationLevel)) {
      markInvalid(qualificationInput);
      return 'Select a valid qualification level.';
    }

    if (cfg.hasSort) {
      if (!Number.isFinite(sortOrder) || sortOrder < 0 || sortOrder > 9999) {
        markInvalid(sortInput);
        return 'Sort Order must be between 0 and 9999.';
      }
    }

    if (cfg.hasDescription && description.length > 600) {
      markInvalid(descriptionInput);
      return 'Description cannot exceed 600 characters.';
    }

    return '';
  }

  async function saveMaster() {
    if (window.GGShell.denyIfReadOnly(!state.canManage, (msg) => setModalStatus(msg, true), READ_ONLY_REASON)) return;

    const validationMessage = validateForm();
    if (validationMessage) {
      setModalStatus(validationMessage, true);
      return;
    }

    let institutionId;
    try {
      institutionId = requiredInstitutionId();
    } catch (error) {
      setModalStatus(error instanceof Error ? error.message : 'Institution is required', true);
      return;
    }

    let countryCode;
    try {
      countryCode = cfg.requiresCountry ? String(modalCountryInput.value || '').trim().toUpperCase() || requiredCountryCode() : undefined;
    } catch (error) {
      setModalStatus(error instanceof Error ? error.message : 'Country is required', true);
      return;
    }

    const payload = {
      token: window.GGShell.getSessionToken(),
      type: cfg.type,
      id: String(idInput.value || '').trim() || undefined,
      institutionId,
      code: cfg.hasCode ? String(codeInput.value || '').trim().toUpperCase() : undefined,
      name: String(nameInput.value || '').trim(),
      roleName: cfg.type === 'roles' ? String(nameInput.value || '').trim() : undefined,
      roleScope: cfg.hasRoleScope ? String(roleScopeInput.value || '').trim().toUpperCase() : undefined,
      countryCode,
      description: cfg.hasDescription ? (String(descriptionInput.value || '').trim() || undefined) : undefined,
      qualificationLevel: cfg.hasQualificationLevel ? String(qualificationInput.value || '').trim().toUpperCase() : undefined,
      sortOrder: cfg.hasSort ? Number(sortInput.value || 100) : undefined,
      isActive: String(activeInput.value || 'true') === 'true',
      defaultRoleCodes: cfg.hasDefaultRoles ? selectedDefaultRoles() : undefined
    };

    setModalStatus('Saving...');
    const out = await window.GGShell.postJson(window.GGShell.api('/masters/catalog/upsert'), payload);
    if (!out.ok) {
      if (cfg.companyOnly && isAccessDeniedMessage(out.error)) {
        redirectNoAccess();
        return;
      }
      setModalStatus(out.error || 'Failed to save', true);
      return;
    }

    closeModal();
    setPageStatus(cfg.singular + ' saved.');
    await loadCatalog();
  }

  async function loadCatalog() {
    let institutionId;
    try {
      institutionId = requiredInstitutionId();
    } catch (error) {
      setPageStatus(error instanceof Error ? error.message : 'Institution is required', true);
      state.rows = [];
      state.total = 0;
      state.totalPages = 1;
      renderRows();
      return;
    }

    let countryCode;
    try {
      countryCode = requiredCountryCode();
    } catch (error) {
      if (cfg.requiresCountry) {
        setPageStatus(error instanceof Error ? error.message : 'Country is required', true);
        state.rows = [];
        state.total = 0;
        state.totalPages = 1;
        renderRows();
        return;
      }
    }

    state.pageSize = Number(pageSizeInput.value || 10);
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      type: cfg.type,
      page: String(state.page),
      pageSize: String(state.pageSize)
    });

    if (institutionId) params.set('institutionId', institutionId);
    if (countryCode) params.set('countryCode', countryCode);

    const search = String(searchInput.value || '').trim();
    if (search) params.set('search', search);

    const activeFilter = String(statusFilter.value || '').trim();
    if (activeFilter) params.set('isActive', activeFilter);

    setPageStatus('Loading...');
    const out = await window.GGShell.getJson(window.GGShell.api('/masters/catalog?' + params.toString()));

    if (!out.ok) {
      if (cfg.companyOnly && isAccessDeniedMessage(out.error)) {
        redirectNoAccess();
        return;
      }
      setPageStatus(out.error || 'Failed to load catalog', true);
      state.rows = [];
      state.total = 0;
      state.totalPages = 1;
      renderRows();
      return;
    }

    state.canManage = Boolean(out.canManage);
    if (cfg.companyOnly && !state.canManage) {
      redirectNoAccess();
      return;
    }

    state.rows = Array.isArray(out.rows) ? out.rows : [];
    state.total = Number(out.total || 0);
    state.totalPages = Math.max(1, Number(out.totalPages || 1));
    state.nextSortOrder = Math.max(0, Number(out.nextSortOrder || 100));

    window.GGShell.applyReadOnlyState(addBtn, !state.canManage, READ_ONLY_REASON);
    window.GGShell.applyReadOnlyState(saveBtn, !state.canManage, READ_ONLY_REASON);

    renderRows();
    setPageStatus(state.canManage ? 'Ready.' : 'View-only access.');
  }

  function bindEvents() {
    loadBtn.addEventListener('click', async () => {
      state.page = 1;
      await loadCatalog();
    });

    pageSizeInput.addEventListener('change', async () => {
      state.page = 1;
      await loadCatalog();
    });

    statusFilter.addEventListener('change', async () => {
      state.page = 1;
      await loadCatalog();
    });

    searchInput.addEventListener('input', () => {
      if (state.searchTimer) window.clearTimeout(state.searchTimer);
      state.searchTimer = window.setTimeout(async () => {
        state.page = 1;
        await loadCatalog();
      }, 250);
    });

    if (cfg.requiresInstitution) {
      institutionSelect.addEventListener('change', async () => {
        state.page = 1;
        await loadCatalog();
      });
    }

    if (cfg.requiresCountry) {
      countrySelect.addEventListener('change', async () => {
        state.page = 1;
        await loadCatalog();
      });
      modalCountryInput.addEventListener('change', () => modalCountryInput.classList.remove('input-invalid'));
    }

    prevBtn.addEventListener('click', async () => {
      if (state.page <= 1) return;
      state.page -= 1;
      await loadCatalog();
    });

    nextBtn.addEventListener('click', async () => {
      if (state.page >= state.totalPages) return;
      state.page += 1;
      await loadCatalog();
    });

    addBtn.addEventListener('click', () => openModal(null));

    tableBody.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!target.classList.contains('master-edit')) return;
      const id = String(target.getAttribute('data-id') || '');
      if (!id) return;
      const row = state.rows.find((item) => String(item.id || '') === id);
      if (row) openModal(row);
    });

    saveBtn.addEventListener('click', saveMaster);
    closeBtn.addEventListener('click', closeModal);

    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeModal();
    });

    [codeInput, nameInput, descriptionInput, sortInput].forEach((input) => {
      if (!input) return;
      input.addEventListener('input', () => input.classList.remove('input-invalid'));
    });

    [qualificationInput, roleScopeInput, modalCountryInput].forEach((input) => {
      if (!input) return;
      input.addEventListener('change', () => input.classList.remove('input-invalid'));
    });
  }

  async function bootstrap() {
    await window.GGShell.boot();

    if (cfg.companyOnly && !isCompanyRole()) {
      redirectNoAccess();
      return;
    }

    applyTypeConfig();
    bindEvents();
    await loadInstitutions();
    await loadCountries();
    await loadRoleOptions();
    await loadCatalog();
  }

  bootstrap().catch((error) => {
    const message = error instanceof Error ? error.message : 'Failed to initialize page';
    setPageStatus(message, true);
  });
})();
