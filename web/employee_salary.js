(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Staff Management',
    activeNav: 'employee_salary',
    includeContextPanel: false,
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Staff Directory',
        addBtnId: 'openStaffCreateBtn',
        addBtnLabel: 'Add Staff',
        filtersHtml:
          '<select id="staffInstitutionSelect"></select>' +
          '<select id="staffCampusFilter"></select>' +
          '<select id="staffTypeFilter"><option value="">All Types</option><option value="TEACHING">Teaching</option><option value="NON_TEACHING">Non-Teaching</option></select>' +
          '<select id="staffActiveFilter"><option value="">All Status</option><option value="true">Active</option><option value="false">Inactive</option></select>' +
          '<input id="staffSearchInput" placeholder="Search code/name/mobile" />' +
          '<select id="staffPageSizeInput"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select>' +
          '<button id="loadStaffBtn" type="button" class="pill">Load</button>' +
          '<button id="staffPrevBtn" type="button" class="pill">Prev</button>' +
          '<button id="staffNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'staffPageMeta',
        tableHeadHtml: '<tr><th>Code</th><th>Name</th><th>Mobile</th><th>Type</th><th>Campus</th><th>Department</th><th>Designation</th><th>Gross</th><th>Active</th><th>Actions</th></tr>',
        tableBodyId: 'staffTableBody',
        statusId: 'staffStatus'
      }) +
      window.GGShell.templates.adminModal({
        id: 'staffModal',
        titleId: 'staffModalTitle',
        title: 'Add Staff',
        bodyHtml:
          '<input id="staffIdInput" type="hidden" />' +
          '<div class="staff-modal-content">' +
            '<div class="wizard-steps wizard-steps-tabs">' +
              '<button id="staffStep1Btn" type="button" class="pill wizard-step-btn wizard-step-tab active" aria-selected="true"><span class="wizard-step-icon"><svg viewBox="0 0 24 24"><path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.3 0-8 2.1-8 4.5V21h16v-2.5c0-2.4-3.7-4.5-8-4.5z"/></svg></span><span class="wizard-step-label">Identity</span></button>' +
              '<button id="staffStep2Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false"><span class="wizard-step-icon"><svg viewBox="0 0 24 24"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3H4zm0 5h16v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm3 2v2h4v-2zm0 3v2h7v-2z"/></svg></span><span class="wizard-step-label">Employment</span></button>' +
              '<button id="staffStep3Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false"><span class="wizard-step-icon"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4zm3 3v2h10V7zm0 4v2h10v-2zm0 4v2h7v-2z"/></svg></span><span class="wizard-step-label">Address</span></button>' +
              '<button id="staffStep4Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false"><span class="wizard-step-icon"><svg viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5zm2.5.5v1h13V8zm0 3v5h13v-5z"/></svg></span><span class="wizard-step-label">Bank</span></button>' +
              '<button id="staffStep5Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false"><span class="wizard-step-icon"><svg viewBox="0 0 24 24"><path d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm3 1v10h12V7zm2 2h8v2H8zm0 4h5v2H8z"/></svg></span><span class="wizard-step-label">Pay</span></button>' +
            '</div>' +
            '<section id="staffStep1Pane" class="form-section staff-wizard-step">' +
              '<div class="form-section-title">Identity</div>' +
              '<div class="admin-form-grid">' +
                '<label>Staff Code<input id="staffCodeInput" placeholder="Auto generated if empty" /></label>' +
                '<label>Mobile Number<input id="staffMobileInput" inputmode="numeric" maxlength="10" placeholder="10 digit mobile" /></label>' +
                '<label>First Name<input id="staffFirstNameInput" /></label>' +
                '<label>Middle Name<input id="staffMiddleNameInput" /></label>' +
                '<label>Last Name<input id="staffLastNameInput" /></label>' +
                '<label>Date of Birth<input id="staffDobInput" type="date" /></label>' +
                '<label>Gender<select id="staffGenderInput"><option value="">Select</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option><option value="PREFER_NOT_TO_SAY">Prefer Not To Say</option></select></label>' +
                '<label>Email<input id="staffEmailInput" type="email" placeholder="name@example.com" /></label>' +
                '<label>PAN<input id="staffPanInput" /></label>' +
                '<label>Aadhaar<input id="staffAadhaarInput" /></label>' +
                '<label>PF Number<input id="staffPfInput" /></label>' +
                '<label>ESI Number<input id="staffEsiInput" /></label>' +
                '<label>Active<select id="staffActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
              '</div>' +
            '</section>' +
            '<section id="staffStep2Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Employment</div>' +
              '<div class="admin-form-grid">' +
                '<label>Campus<select id="staffCampusInput"></select></label>' +
                '<label>Staff Type<select id="staffTypeInput"><option value="TEACHING">Teaching</option><option value="NON_TEACHING">Non-Teaching</option></select></label>' +
                '<label>Employment Type<select id="staffEmploymentTypeInput"><option value="">Select</option><option value="FULL_TIME">Full Time</option><option value="PART_TIME">Part Time</option><option value="CONTRACT">Contract</option></select></label>' +
                '<label>Department<select id="staffDepartmentInput"></select></label>' +
                '<label>Designation<select id="staffDesignationInput"></select></label>' +
                '<label>Role<select id="staffRoleInput"></select></label>' +
                '<label>Joining Date<input id="staffJoiningDateInput" type="date" /></label>' +
                '<label>Experience (Years)<input id="staffExperienceInput" type="number" step="0.1" min="0" /></label>' +
              '</div>' +
            '</section>' +
            '<section id="staffStep3Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Address & Emergency</div>' +
              '<div class="admin-form-grid">' +
                '<label>Address Line 1<input id="staffAddressLine1Input" /></label>' +
                '<label>Address Line 2<input id="staffAddressLine2Input" /></label>' +
                '<label>City<input id="staffCityInput" /></label>' +
                '<label>State<input id="staffStateInput" /></label>' +
                '<label>Postal Code<input id="staffPostalCodeInput" /></label>' +
                '<label>Country<input id="staffCountryInput" value="India" /></label>' +
                '<label>Emergency Contact Name<input id="staffEmergencyNameInput" /></label>' +
                '<label>Emergency Contact Mobile<input id="staffEmergencyMobileInput" inputmode="numeric" /></label>' +
              '</div>' +
            '</section>' +
            '<section id="staffStep4Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Bank Details</div>' +
              '<div class="admin-form-grid">' +
                '<label>Bank A/C Name<input id="staffBankAccountNameInput" /></label>' +
                '<label>Bank A/C Number<input id="staffBankAccountNumberInput" /></label>' +
                '<label>Bank IFSC<input id="staffBankIfscInput" /></label>' +
                '<label>Bank Name<input id="staffBankNameInput" /></label>' +
                '<label>Bank Branch<input id="staffBankBranchInput" /></label>' +
              '</div>' +
            '</section>' +
            '<section id="staffStep5Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Pay Details</div>' +
              '<div class="admin-form-grid">' +
                '<label>Salary Basic<input id="staffSalaryBasicInput" type="number" min="0" step="0.01" /></label>' +
                '<label>Salary DA<input id="staffSalaryDaInput" type="number" min="0" step="0.01" /></label>' +
                '<label>Salary TA<input id="staffSalaryTaInput" type="number" min="0" step="0.01" /></label>' +
                '<label>Salary HRA<input id="staffSalaryHraInput" type="number" min="0" step="0.01" /></label>' +
                '<label>Other Allowance<input id="staffSalaryOtherInput" type="number" min="0" step="0.01" /></label>' +
                '<label>PF Deduction<input id="staffSalaryPfInput" type="number" min="0" step="0.01" /></label>' +
                '<label>Other Deduction<input id="staffSalaryOtherDeductionInput" type="number" min="0" step="0.01" /></label>' +
              '</div>' +
            '</section>' +
            '<div id="staffWizardNav" class="wizard-nav"><button id="staffWizardPrevBtn" type="button" class="pill">Back</button><button id="staffWizardNextBtn" type="button" class="pill">Next</button></div>' +
            '<p id="staffModalStatus" class="msg"></p>' +
          '</div>',
        saveBtnId: 'saveStaffBtn',
        closeBtnId: 'closeStaffModalBtn'
      })
  });

  document.body.classList.add('staff-management-page');

  const institutionSelect = document.getElementById('staffInstitutionSelect');
  const campusFilter = document.getElementById('staffCampusFilter');
  const typeFilter = document.getElementById('staffTypeFilter');
  const activeFilter = document.getElementById('staffActiveFilter');
  const searchInput = document.getElementById('staffSearchInput');
  const pageSizeSelect = document.getElementById('staffPageSizeInput');
  const loadBtn = document.getElementById('loadStaffBtn');
  const prevBtn = document.getElementById('staffPrevBtn');
  const nextBtn = document.getElementById('staffNextBtn');
  const addBtn = document.getElementById('openStaffCreateBtn');
  const tableBody = document.getElementById('staffTableBody');
  const pageMetaEl = document.getElementById('staffPageMeta');
  const statusEl = document.getElementById('staffStatus');

  const modal = document.getElementById('staffModal');
  const modalTitle = document.getElementById('staffModalTitle');
  const saveBtn = document.getElementById('saveStaffBtn');
  const closeBtn = document.getElementById('closeStaffModalBtn');
  const modalStatusEl = document.getElementById('staffModalStatus');
  const wizardNav = document.getElementById('staffWizardNav');
  const modalActions = modal ? modal.querySelector('.admin-actions') : null;

  const stepBtns = [
    document.getElementById('staffStep1Btn'),
    document.getElementById('staffStep2Btn'),
    document.getElementById('staffStep3Btn'),
    document.getElementById('staffStep4Btn'),
    document.getElementById('staffStep5Btn')
  ];
  const stepPanes = [
    document.getElementById('staffStep1Pane'),
    document.getElementById('staffStep2Pane'),
    document.getElementById('staffStep3Pane'),
    document.getElementById('staffStep4Pane'),
    document.getElementById('staffStep5Pane')
  ];
  const wizardPrevBtn = document.getElementById('staffWizardPrevBtn');
  const wizardNextBtn = document.getElementById('staffWizardNextBtn');

  const staffIdInput = document.getElementById('staffIdInput');
  const staffCodeInput = document.getElementById('staffCodeInput');
  const staffMobileInput = document.getElementById('staffMobileInput');
  const staffFirstNameInput = document.getElementById('staffFirstNameInput');
  const staffMiddleNameInput = document.getElementById('staffMiddleNameInput');
  const staffLastNameInput = document.getElementById('staffLastNameInput');
  const staffDobInput = document.getElementById('staffDobInput');
  const staffGenderInput = document.getElementById('staffGenderInput');
  const staffEmailInput = document.getElementById('staffEmailInput');
  const staffPanInput = document.getElementById('staffPanInput');
  const staffAadhaarInput = document.getElementById('staffAadhaarInput');
  const staffPfInput = document.getElementById('staffPfInput');
  const staffEsiInput = document.getElementById('staffEsiInput');
  const staffActiveInput = document.getElementById('staffActiveInput');

  const staffCampusInput = document.getElementById('staffCampusInput');
  const staffTypeInput = document.getElementById('staffTypeInput');
  const staffEmploymentTypeInput = document.getElementById('staffEmploymentTypeInput');
  const staffDepartmentInput = document.getElementById('staffDepartmentInput');
  const staffDesignationInput = document.getElementById('staffDesignationInput');
  const staffRoleInput = document.getElementById('staffRoleInput');
  const staffJoiningDateInput = document.getElementById('staffJoiningDateInput');
  const staffExperienceInput = document.getElementById('staffExperienceInput');

  const staffAddressLine1Input = document.getElementById('staffAddressLine1Input');
  const staffAddressLine2Input = document.getElementById('staffAddressLine2Input');
  const staffCityInput = document.getElementById('staffCityInput');
  const staffStateInput = document.getElementById('staffStateInput');
  const staffPostalCodeInput = document.getElementById('staffPostalCodeInput');
  const staffCountryInput = document.getElementById('staffCountryInput');
  const staffEmergencyNameInput = document.getElementById('staffEmergencyNameInput');
  const staffEmergencyMobileInput = document.getElementById('staffEmergencyMobileInput');

  const staffBankAccountNameInput = document.getElementById('staffBankAccountNameInput');
  const staffBankAccountNumberInput = document.getElementById('staffBankAccountNumberInput');
  const staffBankIfscInput = document.getElementById('staffBankIfscInput');
  const staffBankNameInput = document.getElementById('staffBankNameInput');
  const staffBankBranchInput = document.getElementById('staffBankBranchInput');

  const staffSalaryBasicInput = document.getElementById('staffSalaryBasicInput');
  const staffSalaryDaInput = document.getElementById('staffSalaryDaInput');
  const staffSalaryTaInput = document.getElementById('staffSalaryTaInput');
  const staffSalaryHraInput = document.getElementById('staffSalaryHraInput');
  const staffSalaryOtherInput = document.getElementById('staffSalaryOtherInput');
  const staffSalaryPfInput = document.getElementById('staffSalaryPfInput');
  const staffSalaryOtherDeductionInput = document.getElementById('staffSalaryOtherDeductionInput');

  const readOnlyReason = 'View-only access. You can view staff but cannot modify.';
  let page = 1;
  let pageSize = 10;
  let totalPages = 1;
  let canManage = false;
  let rows = [];
  let lookups = { institutions: [], campuses: [], departments: [], designations: [], roles: [] };
  let validationRules = {
    requirePan: false,
    requireAadhaar: false,
    requireDob: false,
    requireGender: false,
    requireEmail: false,
    requireAddress: false,
    requireEmergencyContact: false,
    requireBloodGroup: false,
    requireBankDetails: false,
    requireProfilePhoto: false,
    panRegex: '^[A-Z]{5}[0-9]{4}[A-Z]{1}$',
    aadhaarRegex: '^[0-9]{12}$',
    emailRegex: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$'
  };
  let wizardStep = 1;
  let validationBound = false;

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? '#b42318' : '';
  }

  function setModalStatus(text, isError) {
    modalStatusEl.textContent = String(text || '');
    modalStatusEl.style.color = isError ? '#b42318' : '';
  }

  function clearFieldError(inputEl) {
    if (!inputEl) return;
    inputEl.classList.remove('input-invalid');
    const labelEl = inputEl.closest('label');
    if (!labelEl) return;
    const msgEl = labelEl.querySelector('.field-error-text');
    if (msgEl) msgEl.remove();
  }

  function setFieldError(inputEl, message) {
    if (!inputEl) return;
    const text = String(message || '').trim();
    if (!text) return;
    inputEl.classList.add('input-invalid');
    const labelEl = inputEl.closest('label');
    if (!labelEl) return;
    let msgEl = labelEl.querySelector('.field-error-text');
    if (!msgEl) {
      msgEl = document.createElement('span');
      msgEl.className = 'field-error-text';
      labelEl.appendChild(msgEl);
    }
    msgEl.textContent = text;
  }

  function clearAllFieldErrors() {
    [
      staffMobileInput, staffFirstNameInput, staffDobInput, staffGenderInput, staffEmailInput, staffPanInput, staffAadhaarInput,
      staffCampusInput, staffAddressLine1Input, staffCityInput, staffEmergencyMobileInput,
      staffBankAccountNameInput, staffBankAccountNumberInput, staffBankIfscInput
    ].forEach(clearFieldError);
  }

  function updateStepErrorBadges(counts) {
    stepBtns.forEach((btn, idx) => {
      if (!btn) return;
      const step = idx + 1;
      const count = Number((counts && counts[step]) || 0);
      let badge = btn.querySelector('.wizard-step-error-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'wizard-step-error-badge hidden';
        btn.appendChild(badge);
      }
      if (count > 0) {
        badge.textContent = String(count);
        badge.classList.remove('hidden');
        btn.classList.add('has-errors');
      } else {
        badge.textContent = '';
        badge.classList.add('hidden');
        btn.classList.remove('has-errors');
      }
    });
  }

  function bindValidationClear() {
    if (validationBound) return;
    validationBound = true;
    [
      staffMobileInput, staffFirstNameInput, staffDobInput, staffGenderInput, staffEmailInput, staffPanInput, staffAadhaarInput,
      staffCampusInput, staffAddressLine1Input, staffCityInput, staffEmergencyMobileInput,
      staffBankAccountNameInput, staffBankAccountNumberInput, staffBankIfscInput
    ].forEach((input) => {
      if (!input) return;
      const ev = input.tagName === 'SELECT' ? 'change' : 'input';
      input.addEventListener(ev, () => clearFieldError(input));
    });
  }

  function escapeHtml(v) {
    return String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function selectedInstitutionId() {
    return String(institutionSelect.value || '').trim();
  }

  function selectedCampusId() {
    return String(campusFilter.value || '').trim();
  }

  function setLabelRequired(inputEl, required) {
    if (!inputEl) return;
    const labelEl = inputEl.closest('label');
    if (!labelEl) return;
    let textNode = null;
    for (const node of Array.from(labelEl.childNodes)) {
      if (node && node.nodeType === Node.TEXT_NODE && String(node.textContent || '').trim()) {
        textNode = node;
        break;
      }
    }
    if (!textNode) {
      textNode = document.createTextNode(' ');
      labelEl.insertBefore(textNode, labelEl.firstChild || null);
    }
    if (!labelEl.dataset.baseLabel) {
      labelEl.dataset.baseLabel = String(textNode.textContent || '').trim();
    }
    const base = String(labelEl.dataset.baseLabel || '').trim();
    textNode.textContent = required ? `${base} *` : `${base}`;
  }

  function applyRequiredMarkers() {
    const mobileRequired = true;
    const firstNameRequired = true;
    const campusRequired = true;
    setLabelRequired(staffMobileInput, mobileRequired);
    setLabelRequired(staffFirstNameInput, firstNameRequired);
    setLabelRequired(staffCampusInput, campusRequired);

    setLabelRequired(staffDobInput, Boolean(validationRules.requireDob));
    setLabelRequired(staffGenderInput, Boolean(validationRules.requireGender));
    setLabelRequired(staffEmailInput, Boolean(validationRules.requireEmail));
    setLabelRequired(staffPanInput, Boolean(validationRules.requirePan));
    setLabelRequired(staffAadhaarInput, Boolean(validationRules.requireAadhaar));

    const addressRequired = Boolean(validationRules.requireAddress);
    setLabelRequired(staffAddressLine1Input, addressRequired);
    setLabelRequired(staffCityInput, addressRequired);

    setLabelRequired(staffEmergencyMobileInput, Boolean(validationRules.requireEmergencyContact));

    const bankRequired = Boolean(validationRules.requireBankDetails);
    setLabelRequired(staffBankAccountNameInput, bankRequired);
    setLabelRequired(staffBankAccountNumberInput, bankRequired);
    setLabelRequired(staffBankIfscInput, bankRequired);
  }

  function updatePager(total) {
    pageMetaEl.textContent = `Page ${page} of ${Math.max(1, totalPages)} • ${total} record(s)`;
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = page >= totalPages;
  }

  function setWizardStep(nextStep) {
    wizardStep = Math.max(1, Math.min(5, Number(nextStep || 1)));
    stepPanes.forEach((pane, idx) => pane && pane.classList.toggle('hidden', wizardStep !== idx + 1));
    stepBtns.forEach((btn, idx) => {
      if (!btn) return;
      const active = wizardStep === idx + 1;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    window.GGShell.applyReadOnlyState(wizardPrevBtn, wizardStep === 1, 'Already at first step');
    window.GGShell.applyReadOnlyState(wizardNextBtn, wizardStep === 5, 'Already at last step');
    saveBtn.classList.toggle('hidden', wizardStep !== 5);
  }

  function moveWizardNavToFooter() {
    if (!modalActions || !wizardNav || !wizardPrevBtn || !wizardNextBtn || !saveBtn) return;
    modalActions.insertBefore(wizardPrevBtn, saveBtn);
    modalActions.insertBefore(wizardNextBtn, saveBtn);
    wizardNav.remove();
  }

  function renderInstitutionOptions() {
    const activeProfile = window.GGShell.getActiveProfile() || {};
    const fallbackId = String(activeProfile.tenantId || '').trim();
    const fallbackName = String(activeProfile.tenantName || 'Institution').trim();
    const options = Array.isArray(lookups.institutions) ? lookups.institutions : [];
    if (!options.length && fallbackId) {
      institutionSelect.innerHTML = `<option value="${escapeHtml(fallbackId)}">${escapeHtml(fallbackName)}</option>`;
      return;
    }
    institutionSelect.innerHTML = options.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
    const preferred = options.find((item) => item.id === fallbackId);
    if (preferred) institutionSelect.value = preferred.id;
  }

  function renderCampusOptions() {
    const items = Array.isArray(lookups.campuses) ? lookups.campuses : [];
    const options = items.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
    campusFilter.innerHTML = `<option value="">All Campuses</option>${options}`;
    staffCampusInput.innerHTML = `<option value="">Select Campus</option>${options}`;
  }

  function renderMasterOptions() {
    const departments = Array.isArray(lookups.departments) ? lookups.departments : [];
    const designations = Array.isArray(lookups.designations) ? lookups.designations : [];
    const roles = Array.isArray(lookups.roles) ? lookups.roles : [];
    staffDepartmentInput.innerHTML = `<option value="">Select Department</option>${departments.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('')}`;
    staffDesignationInput.innerHTML = `<option value="">Select Designation</option>${designations.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('')}`;
    staffRoleInput.innerHTML = `<option value="">Auto by staff type</option>${roles.map((item) => `<option value="${escapeHtml(item.roleCode)}">${escapeHtml(item.roleName)}</option>`).join('')}`;
  }

  async function loadLookups() {
    const q = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    const selected = selectedInstitutionId();
    if (selected) q.set('institutionId', selected);
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/lookups?' + q.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load staff lookups');
    canManage = Boolean(out.canManage);
    lookups = {
      institutions: Array.isArray(out.institutions) ? out.institutions : [],
      campuses: Array.isArray(out.campuses) ? out.campuses : [],
      departments: Array.isArray(out.departments) ? out.departments : [],
      designations: Array.isArray(out.designations) ? out.designations : [],
      roles: Array.isArray(out.roles) ? out.roles : []
    };
    renderInstitutionOptions();
    renderCampusOptions();
    renderMasterOptions();
    window.GGShell.applyReadOnlyState(addBtn, !canManage, readOnlyReason);
  }

  async function loadValidationRules() {
    const institutionId = selectedInstitutionId();
    if (!institutionId) return;
    const q = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/validation-rules?' + q.toString()));
    if (!out.ok) return;
    const rules = out.rules || {};
    validationRules = {
      requirePan: Boolean(rules.requirePan),
      requireAadhaar: Boolean(rules.requireAadhaar),
      requireDob: Boolean(rules.requireDob),
      requireGender: Boolean(rules.requireGender),
      requireEmail: Boolean(rules.requireEmail),
      requireAddress: Boolean(rules.requireAddress),
      requireEmergencyContact: Boolean(rules.requireEmergencyContact),
      requireBloodGroup: Boolean(rules.requireBloodGroup),
      requireBankDetails: Boolean(rules.requireBankDetails),
      requireProfilePhoto: Boolean(rules.requireProfilePhoto),
      panRegex: String(rules.panRegex || '^[A-Z]{5}[0-9]{4}[A-Z]{1}$'),
      aadhaarRegex: String(rules.aadhaarRegex || '^[0-9]{12}$'),
      emailRegex: String(rules.emailRegex || '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$')
    };
    applyRequiredMarkers();
  }

  function renderTable() {
    if (!Array.isArray(rows) || !rows.length) {
      tableBody.innerHTML = '<tr><td colspan="10">No staff found.</td></tr>';
      return;
    }
    tableBody.innerHTML = rows.map((row) => {
      const actionLabel = row.isActive ? 'Deactivate' : 'Activate';
      return (
        '<tr>' +
        `<td>${escapeHtml(row.staffCode)}</td>` +
        `<td>${escapeHtml(row.fullName)}</td>` +
        `<td>${escapeHtml(row.mobileNumber)}</td>` +
        `<td>${escapeHtml(row.staffType)}</td>` +
        `<td>${escapeHtml(row.campusName || '-')}</td>` +
        `<td>${escapeHtml(row.departmentName || '-')}</td>` +
        `<td>${escapeHtml(row.designationName || '-')}</td>` +
        `<td>${escapeHtml(Number(row.salaryGross || 0).toFixed(2))}</td>` +
        `<td>${row.isActive ? 'true' : 'false'}</td>` +
        `<td><button type="button" class="pill" data-action="edit" data-id="${escapeHtml(row.id)}">Edit</button><button type="button" class="pill" data-action="status" data-id="${escapeHtml(row.id)}">${actionLabel}</button></td>` +
        '</tr>'
      );
    }).join('');
    tableBody.querySelectorAll('button[data-action="edit"]').forEach((btn) => btn.addEventListener('click', () => openEdit(String(btn.getAttribute('data-id') || '').trim())));
    tableBody.querySelectorAll('button[data-action="status"]').forEach((btn) => {
      window.GGShell.applyReadOnlyState(btn, !canManage, readOnlyReason);
      btn.addEventListener('click', async () => {
        if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
        const id = String(btn.getAttribute('data-id') || '').trim();
        const row = rows.find((x) => x.id === id);
        if (!row) return;
        await updateStatus(id, !row.isActive);
      });
    });
  }

  async function loadRows() {
    const institutionId = selectedInstitutionId();
    if (!institutionId) {
      setStatus('Select institution to continue.', true);
      tableBody.innerHTML = '<tr><td colspan="10">Select institution.</td></tr>';
      return;
    }
    const q = new URLSearchParams({ token: window.GGShell.getSessionToken(), institutionId, page: String(page), pageSize: String(pageSize) });
    const search = String(searchInput.value || '').trim();
    const campusId = selectedCampusId();
    const staffType = String(typeFilter.value || '').trim();
    const active = String(activeFilter.value || '').trim();
    if (search) q.set('search', search);
    if (campusId) q.set('campusId', campusId);
    if (staffType) q.set('staffType', staffType);
    if (active) q.set('isActive', active);
    setStatus('Loading staff...');
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/staff?' + q.toString()));
    if (!out.ok) {
      setStatus(out.error || 'Unable to load staff', true);
      tableBody.innerHTML = '<tr><td colspan="10">Failed to load.</td></tr>';
      return;
    }
    rows = Array.isArray(out.rows) ? out.rows : [];
    totalPages = Number(out.totalPages || 1);
    renderTable();
    updatePager(Number(out.total || rows.length));
    setStatus('Loaded.');
  }

  function clearModal() {
    [
      staffIdInput, staffCodeInput, staffMobileInput, staffFirstNameInput, staffMiddleNameInput, staffLastNameInput,
      staffDobInput, staffEmailInput, staffPanInput, staffAadhaarInput, staffPfInput, staffEsiInput, staffCampusInput,
      staffEmploymentTypeInput, staffDepartmentInput, staffDesignationInput, staffRoleInput, staffJoiningDateInput,
      staffExperienceInput, staffAddressLine1Input, staffAddressLine2Input, staffCityInput, staffStateInput,
      staffPostalCodeInput, staffEmergencyNameInput, staffEmergencyMobileInput, staffBankAccountNameInput,
      staffBankAccountNumberInput, staffBankIfscInput, staffBankNameInput, staffBankBranchInput, staffSalaryBasicInput,
      staffSalaryDaInput, staffSalaryTaInput, staffSalaryHraInput, staffSalaryOtherInput, staffSalaryPfInput,
      staffSalaryOtherDeductionInput
    ].forEach((el) => { if (el) el.value = ''; });
    staffGenderInput.value = '';
    staffTypeInput.value = 'TEACHING';
    staffCountryInput.value = 'India';
    staffActiveInput.value = 'true';
    setModalStatus('', false);
    setWizardStep(1);
  }

  function openCreate() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    clearModal();
    modalTitle.textContent = 'Add Staff';
    modal.classList.remove('hidden');
  }

  function openEdit(id) {
    const row = rows.find((item) => String(item.id) === String(id));
    if (!row) return;
    clearModal();
    modalTitle.textContent = 'Edit Staff';
    staffIdInput.value = row.id || '';
    staffCodeInput.value = row.staffCode || '';
    staffMobileInput.value = row.mobileNumber || '';
    const names = String(row.fullName || '').split(' ');
    staffFirstNameInput.value = names.shift() || '';
    staffLastNameInput.value = names.join(' ');
    staffTypeInput.value = row.staffType || 'TEACHING';
    staffCampusInput.value = row.campusId || '';
    staffDepartmentInput.value = row.departmentId || '';
    staffDesignationInput.value = row.designationId || '';
    staffRoleInput.value = row.roleCode || '';
    staffJoiningDateInput.value = row.joiningDate || '';
    staffActiveInput.value = row.isActive ? 'true' : 'false';
    modal.classList.remove('hidden');
  }

  function closeModal() {
    modal.classList.add('hidden');
  }

  function validateStep1() {
    const counts = {};
    let firstInput = null;
    let firstMessage = '';
    const add = (input, message) => {
      if (!firstInput) {
        firstInput = input;
        firstMessage = message;
      }
      counts[1] = Number(counts[1] || 0) + 1;
      setFieldError(input, message);
    };
    const mobile = String(staffMobileInput.value || '').trim();
    const firstName = String(staffFirstNameInput.value || '').trim();
    const dob = String(staffDobInput.value || '').trim();
    const gender = String(staffGenderInput.value || '').trim();
    const email = String(staffEmailInput.value || '').trim();
    const pan = String(staffPanInput.value || '').trim().toUpperCase();
    const aadhaar = String(staffAadhaarInput.value || '').trim();
    if (!/^\d{10}$/.test(mobile)) add(staffMobileInput, 'Enter valid 10-digit mobile number.');
    if (!firstName) add(staffFirstNameInput, 'First name is required.');
    if (validationRules.requireDob && !dob) add(staffDobInput, 'Date of birth is mandatory as per HR settings.');
    if (validationRules.requireGender && !gender) add(staffGenderInput, 'Gender is mandatory as per HR settings.');
    if (validationRules.requireEmail && !email) add(staffEmailInput, 'Email is mandatory as per HR settings.');
    if (validationRules.requirePan && !pan) add(staffPanInput, 'PAN is mandatory as per HR settings.');
    if (validationRules.requireAadhaar && !aadhaar) add(staffAadhaarInput, 'Aadhaar is mandatory as per HR settings.');
    if (email) {
      try {
        if (!(new RegExp(validationRules.emailRegex)).test(email)) add(staffEmailInput, 'Email format is invalid as per HR settings.');
      } catch (_err) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) add(staffEmailInput, 'Email format is invalid.');
      }
    }
    if (pan) {
      try {
        if (!(new RegExp(validationRules.panRegex)).test(pan)) add(staffPanInput, 'PAN format is invalid as per HR settings.');
      } catch (_err) {
        if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan)) add(staffPanInput, 'PAN format is invalid.');
      }
    }
    if (aadhaar) {
      try {
        if (!(new RegExp(validationRules.aadhaarRegex)).test(aadhaar)) add(staffAadhaarInput, 'Aadhaar format is invalid as per HR settings.');
      } catch (_err) {
        if (!/^[0-9]{12}$/.test(aadhaar)) add(staffAadhaarInput, 'Aadhaar format is invalid.');
      }
    }
    return { ok: !firstInput, firstInput, firstMessage, counts, step: 1 };
  }

  function validateStep2() {
    const counts = {};
    let firstInput = null;
    let firstMessage = '';
    const add = (input, message) => {
      if (!firstInput) {
        firstInput = input;
        firstMessage = message;
      }
      counts[2] = Number(counts[2] || 0) + 1;
      setFieldError(input, message);
    };
    const campusId = String(staffCampusInput.value || '').trim();
    if (!campusId) add(staffCampusInput, 'Campus is required.');
    return { ok: !firstInput, firstInput, firstMessage, counts, step: 2 };
  }

  function validateStep3() {
    const counts = {};
    let firstInput = null;
    let firstMessage = '';
    const add = (input, message) => {
      if (!firstInput) {
        firstInput = input;
        firstMessage = message;
      }
      counts[3] = Number(counts[3] || 0) + 1;
      setFieldError(input, message);
    };
    const addressLine1 = String(staffAddressLine1Input.value || '').trim();
    const city = String(staffCityInput.value || '').trim();
    const emergencyMobile = String(staffEmergencyMobileInput.value || '').trim();
    if (validationRules.requireAddress && !(addressLine1 && city)) {
      if (!addressLine1) add(staffAddressLine1Input, 'Address line 1 is mandatory as per HR settings.');
      if (!city) add(staffCityInput, 'City is mandatory as per HR settings.');
    }
    if (validationRules.requireEmergencyContact && !/^\d{10}$/.test(emergencyMobile)) {
      add(staffEmergencyMobileInput, 'Emergency contact mobile (10-digit) is mandatory as per HR settings.');
    }
    if (emergencyMobile && !/^\d{10}$/.test(emergencyMobile)) {
      add(staffEmergencyMobileInput, 'Emergency contact mobile must be 10 digits.');
    }
    return { ok: !firstInput, firstInput, firstMessage, counts, step: 3 };
  }

  function validateStep4() {
    const counts = {};
    let firstInput = null;
    let firstMessage = '';
    const add = (input, message) => {
      if (!firstInput) {
        firstInput = input;
        firstMessage = message;
      }
      counts[4] = Number(counts[4] || 0) + 1;
      setFieldError(input, message);
    };
    if (!validationRules.requireBankDetails) return { ok: true, firstInput, firstMessage, counts, step: 4 };
    const name = String(staffBankAccountNameInput.value || '').trim();
    const number = String(staffBankAccountNumberInput.value || '').trim();
    const ifsc = String(staffBankIfscInput.value || '').trim().toUpperCase();
    if (!name) add(staffBankAccountNameInput, 'Bank account name is mandatory as per HR settings.');
    if (!number) add(staffBankAccountNumberInput, 'Bank account number is mandatory as per HR settings.');
    if (!ifsc) add(staffBankIfscInput, 'IFSC is mandatory as per HR settings.');
    if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) add(staffBankIfscInput, 'Bank IFSC format is invalid.');
    return { ok: !firstInput, firstInput, firstMessage, counts, step: 4 };
  }

  function mergeCounts(target, source) {
    Object.keys(source || {}).forEach((key) => {
      target[key] = Number(target[key] || 0) + Number(source[key] || 0);
    });
  }

  function validateStep(stepNumber) {
    const step = Number(stepNumber || wizardStep);
    if (step === 1) return validateStep1();
    if (step === 2) return validateStep2();
    if (step === 3) return validateStep3();
    if (step === 4) return validateStep4();
    return { ok: true, firstInput: null, firstMessage: '', counts: {}, step };
  }

  function validateStepWithUi(stepNumber) {
    clearAllFieldErrors();
    const result = validateStep(stepNumber);
    updateStepErrorBadges(result.counts || {});
    if (!result.ok && result.firstInput) {
      result.firstInput.focus();
      result.firstInput.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    return result;
  }

  function validateAllWithUi() {
    clearAllFieldErrors();
    const counts = {};
    let first = null;
    for (let step = 1; step <= 4; step += 1) {
      const res = validateStep(step);
      mergeCounts(counts, res.counts || {});
      if (!first && !res.ok) first = res;
    }
    updateStepErrorBadges(counts);
    if (first && first.firstInput) {
      first.firstInput.focus();
      first.firstInput.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return first;
    }
    return { ok: true, firstInput: null, firstMessage: '', counts, step: 5 };
  }

  async function saveStaff() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setModalStatus(msg, true), readOnlyReason)) return;
    const validation = validateAllWithUi();
    if (!validation.ok) {
      setWizardStep(validation.step || 1);
      return setModalStatus(validation.firstMessage || 'Please correct highlighted fields.', true);
    }
    if (validationRules.requireProfilePhoto) {
      return setModalStatus('Profile photo is mandatory in HR settings. Photo upload field is not yet enabled on this screen.', true);
    }
    const institutionId = selectedInstitutionId();
    if (!institutionId) return setModalStatus('Select institution to continue.', true);

    const payload = {
      token: window.GGShell.getSessionToken(),
      institutionId,
      staffId: String(staffIdInput.value || '').trim() || undefined,
      staffCode: String(staffCodeInput.value || '').trim() || undefined,
      mobileNumber: String(staffMobileInput.value || '').trim(),
      firstName: String(staffFirstNameInput.value || '').trim(),
      middleName: String(staffMiddleNameInput.value || '').trim() || undefined,
      lastName: String(staffLastNameInput.value || '').trim() || undefined,
      dateOfBirth: String(staffDobInput.value || '').trim() || undefined,
      gender: String(staffGenderInput.value || '').trim() || undefined,
      email: String(staffEmailInput.value || '').trim() || undefined,
      panNumber: String(staffPanInput.value || '').trim() || undefined,
      aadhaarNumber: String(staffAadhaarInput.value || '').trim() || undefined,
      pfNumber: String(staffPfInput.value || '').trim() || undefined,
      esiNumber: String(staffEsiInput.value || '').trim() || undefined,
      campusId: String(staffCampusInput.value || '').trim() || undefined,
      staffType: String(staffTypeInput.value || '').trim() || 'TEACHING',
      employmentType: String(staffEmploymentTypeInput.value || '').trim() || undefined,
      departmentId: String(staffDepartmentInput.value || '').trim() || undefined,
      designationId: String(staffDesignationInput.value || '').trim() || undefined,
      roleCode: String(staffRoleInput.value || '').trim() || undefined,
      joiningDate: String(staffJoiningDateInput.value || '').trim() || undefined,
      experienceYears: Number(staffExperienceInput.value || 0),
      addressLine1: String(staffAddressLine1Input.value || '').trim() || undefined,
      addressLine2: String(staffAddressLine2Input.value || '').trim() || undefined,
      city: String(staffCityInput.value || '').trim() || undefined,
      state: String(staffStateInput.value || '').trim() || undefined,
      postalCode: String(staffPostalCodeInput.value || '').trim() || undefined,
      country: String(staffCountryInput.value || '').trim() || undefined,
      emergencyContactName: String(staffEmergencyNameInput.value || '').trim() || undefined,
      emergencyContactMobile: String(staffEmergencyMobileInput.value || '').trim() || undefined,
      bankAccountName: String(staffBankAccountNameInput.value || '').trim() || undefined,
      bankAccountNumber: String(staffBankAccountNumberInput.value || '').trim() || undefined,
      bankIfsc: String(staffBankIfscInput.value || '').trim() || undefined,
      bankName: String(staffBankNameInput.value || '').trim() || undefined,
      bankBranch: String(staffBankBranchInput.value || '').trim() || undefined,
      salaryBasic: Number(staffSalaryBasicInput.value || 0),
      salaryDa: Number(staffSalaryDaInput.value || 0),
      salaryTa: Number(staffSalaryTaInput.value || 0),
      salaryHra: Number(staffSalaryHraInput.value || 0),
      salaryOtherAllowance: Number(staffSalaryOtherInput.value || 0),
      salaryDeductionPf: Number(staffSalaryPfInput.value || 0),
      salaryDeductionOther: Number(staffSalaryOtherDeductionInput.value || 0),
      isActive: String(staffActiveInput.value || 'true') === 'true'
    };

    setModalStatus('Saving staff...');
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/staff/upsert'), payload);
    if (!out.ok) return setModalStatus(out.error || 'Failed to save staff', true);
    setModalStatus('Saved successfully.');
    closeModal();
    await loadRows();
  }

  async function updateStatus(staffId, isActive) {
    const out = await window.GGShell.patchJson(window.GGShell.api('/hr-staff/staff/status'), {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      staffId,
      isActive
    });
    if (!out.ok) return setStatus(out.error || 'Failed to update status', true);
    await loadRows();
    setStatus('Status updated.');
  }

  stepBtns.forEach((btn, idx) => btn && btn.addEventListener('click', () => setWizardStep(idx + 1)));
  wizardPrevBtn.addEventListener('click', () => setWizardStep(wizardStep - 1));
  wizardNextBtn.addEventListener('click', () => {
    const validation = validateStepWithUi(wizardStep);
    if (!validation.ok) return setModalStatus(validation.firstMessage || 'Please correct highlighted fields.', true);
    setModalStatus('', false);
    setWizardStep(wizardStep + 1);
  });

  loadBtn.addEventListener('click', async () => { page = 1; await loadRows(); });
  prevBtn.addEventListener('click', async () => { if (page > 1) { page -= 1; await loadRows(); } });
  nextBtn.addEventListener('click', async () => { if (page < totalPages) { page += 1; await loadRows(); } });
  institutionSelect.addEventListener('change', async () => {
    try {
      await loadLookups();
      await loadValidationRules();
      page = 1;
      await loadRows();
    } catch (err) {
      setStatus(String(err && err.message ? err.message : err), true);
    }
  });
  searchInput.addEventListener('keydown', async (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    page = 1;
    await loadRows();
  });
  pageSizeSelect.addEventListener('change', async () => {
    pageSize = Number(pageSizeSelect.value || 10);
    page = 1;
    await loadRows();
  });
  addBtn.addEventListener('click', openCreate);
  closeBtn.addEventListener('click', closeModal);
  saveBtn.addEventListener('click', saveStaff);

  (async function boot() {
    await window.GGShell.boot();
    moveWizardNavToFooter();
    bindValidationClear();
    pageSize = Number(pageSizeSelect.value || 10);
    applyRequiredMarkers();
    try {
      await loadLookups();
      await loadValidationRules();
      await loadRows();
    } catch (err) {
      setStatus(String(err && err.message ? err.message : err || 'Failed to load page'), true);
    }
  })();
})();
