(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Campus Management',
    activeNav: 'campus_management',
    includeContextPanel: false,
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Campuses',
        addBtnId: 'openCampusCreateBtn',
        addBtnLabel: 'Add Campus',
        filtersHtml: '<select id="campusInstitutionSelect"></select><input id="campusSearchInput" placeholder="Search code/name" /><select id="campusPageSizeInput"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select><button id="loadCampusesBtn" type="button" class="pill">Load</button><button id="campusPrevBtn" type="button" class="pill">Prev</button><button id="campusNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'campusesPageMeta',
        tableHeadHtml: '<tr><th>Code</th><th>Name</th><th>City</th><th>Contact</th><th>Active</th><th>Actions</th></tr>',
        tableBodyId: 'campusesTableBody',
        statusId: 'campusesStatus'
      }) +
      window.GGShell.templates.adminModal({
        id: 'campusModal',
        titleId: 'campusModalTitle',
        title: 'Add Campus',
        bodyHtml:
          '<input id="campusIdInput" type="hidden" />' +
          '<div class="campus-modal-content">' +
            '<div class="wizard-steps wizard-steps-tabs">' +
              '<button id="campusWizardStep1Btn" type="button" class="pill wizard-step-btn wizard-step-tab active" aria-selected="true">' +
                '<span class="wizard-step-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.8v-5.3a2.2 2.2 0 0 0-4.4 0V21H5a1 1 0 0 1-1-1z"/></svg></span>' +
                '<span class="wizard-step-label">Identity</span>' +
              '</button>' +
              '<button id="campusWizardStep2Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false">' +
                '<span class="wizard-step-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3H4zm0 5h16v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm3 2v2h4v-2zm0 3v2h7v-2z"/></svg></span>' +
                '<span class="wizard-step-label">Contact</span>' +
              '</button>' +
              '<button id="campusWizardStep3Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false">' +
                '<span class="wizard-step-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5a2.5 2.5 0 0 0-2.5-2.5H6.5A2.5 2.5 0 0 0 4 18.5zm2.5-.5A.5.5 0 0 0 6 5.5V16a3.9 3.9 0 0 1 1.5-.3H18V5zM8 8h8v1.8H8zm0 3.4h8v1.8H8z"/></svg></span>' +
                '<span class="wizard-step-label">Courses</span>' +
              '</button>' +
            '</div>' +

            '<section id="campusWizardStep1" class="form-section campus-wizard-step">' +
              '<div class="form-section-title">Campus Identity</div>' +
              '<div class="admin-form-grid">' +
                '<label>Campus Code<input id="campusCodeInput" placeholder="CAMPUS_01" /></label>' +
                '<label>Campus Name<input id="campusNameInput" placeholder="Main Campus" /></label>' +
                '<label>Campus Print Label<input id="campusPrintLabelInput" placeholder="Main Campus" /></label>' +
                '<label>Receipt Prefix<input id="campusReceiptPrefixInput" placeholder="RCPT_MAIN" /></label>' +
                '<label>Certificate Prefix<input id="campusCertificatePrefixInput" placeholder="CERT_MAIN" /></label>' +
                '<label>Active<select id="campusActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
              '</div>' +
            '</section>' +

            '<section id="campusWizardStep2" class="form-section campus-wizard-step hidden">' +
              '<div class="form-section-title">Address, Contact and Location</div>' +
              '<div class="admin-form-grid">' +
                '<label>Address Line 1<input id="campusAddressLine1Input" placeholder="Street / Building" /></label>' +
                '<label>Address Line 2<input id="campusAddressLine2Input" placeholder="Area / Landmark" /></label>' +
                '<label>City<input id="campusCityInput" placeholder="Bengaluru" /></label>' +
                '<label>State<select id="campusStateInput"></select></label>' +
                '<label>Postal Code<input id="campusPostalCodeInput" placeholder="560001" /></label>' +
                '<label>Country<select id="campusCountryInput"></select></label>' +
                '<label>Contact Phone<input id="campusContactPhoneInput" placeholder="+919999999999" /></label>' +
                '<label>Contact Email<input id="campusContactEmailInput" placeholder="campus@example.com" /></label>' +
                '<label class="access-full">Website URL<input id="campusWebsiteUrlInput" placeholder="https://campus.example.com" /></label>' +
                '<label>Latitude<input id="campusLatitudeInput" type="number" step="0.0000001" placeholder="12.9715987" /></label>' +
                '<label>Longitude<input id="campusLongitudeInput" type="number" step="0.0000001" placeholder="77.5945660" /></label>' +
                '<label class="access-full">Map' +
                  '<div class="campus-map-toolbar">' +
                    '<button id="campusCenterFromCoordsBtn" type="button" class="pill">Center from Coordinates</button>' +
                    '<button id="campusUseCurrentLocationBtn" type="button" class="pill">Use Current Location</button>' +
                  '</div>' +
                  '<div id="campusMapWrap" class="campus-map-wrap"></div>' +
                  '<div class="context-meta">Click on map to set latitude/longitude.</div>' +
                '</label>' +
              '</div>' +
            '</section>' +

            '<section id="campusWizardStep3" class="form-section campus-wizard-step hidden">' +
              '<div class="form-section-title">Course Enablement</div>' +
              '<div class="admin-form-grid">' +
                '<label class="access-full">Academic Year<select id="campusAcademicYearInput"></select></label>' +
                '<label class="access-full">Enabled Courses<div id="campusEnabledCoursesInput" class="board-checklist" role="group" aria-label="Enabled Courses"></div></label>' +
                '<label class="access-full">Sections by Course' +
                  '<div id="campusCourseSectionsInput" class="course-sections-grid" role="group" aria-label="Sections by Course"></div>' +
                  '<div class="context-meta">Define sections as comma-separated values. Example: A, B, C</div>' +
                '</label>' +
              '</div>' +
            '</section>' +

            '<div class="wizard-nav">' +
              '<button id="campusWizardPrevBtn" type="button" class="pill">Back</button>' +
              '<button id="campusWizardNextBtn" type="button" class="pill">Next</button>' +
            '</div>' +
            '<p id="campusModalStatus" class="msg"></p>' +
          '</div>',
        saveBtnId: 'saveCampusBtn',
        closeBtnId: 'closeCampusModalBtn'
      })
  });

  document.body.classList.add('campus-management-page');

  const institutionSelect = document.getElementById('campusInstitutionSelect');
  const tableBody = document.getElementById('campusesTableBody');
  const tableWrap = tableBody ? tableBody.closest('.table-wrap') : null;
  const statusEl = document.getElementById('campusesStatus');
  const pageMetaEl = document.getElementById('campusesPageMeta');
  const searchInput = document.getElementById('campusSearchInput');
  const pageSizeSelect = document.getElementById('campusPageSizeInput');
  const prevBtn = document.getElementById('campusPrevBtn');
  const nextBtn = document.getElementById('campusNextBtn');
  const loadBtn = document.getElementById('loadCampusesBtn');
  const addBtn = document.getElementById('openCampusCreateBtn');
  const viewSwitchWrap = document.createElement('div');
  viewSwitchWrap.className = 'staff-view-switch responsive-view-switch';
  viewSwitchWrap.innerHTML = '<button id="campusesTableViewBtn" type="button" class="pill active">Table View</button><button id="campusesCardViewBtn" type="button" class="pill">Card View</button>';
  const cardWrap = document.createElement('article');
  cardWrap.id = 'campusesCardWrap';
  cardWrap.className = 'dash-card hidden';
  cardWrap.innerHTML = '<div class="dash-card-head"><h3>Campuses</h3><span class="pill">Compact Cards</span></div><div id="campusesCardList" class="responsive-card-grid"></div>';
  if (tableWrap && tableWrap.parentNode) {
    tableWrap.parentNode.insertBefore(viewSwitchWrap, tableWrap);
    tableWrap.parentNode.insertBefore(cardWrap, tableWrap.nextSibling);
  }
  const tableViewBtn = document.getElementById('campusesTableViewBtn');
  const cardViewBtn = document.getElementById('campusesCardViewBtn');
  const cardList = document.getElementById('campusesCardList');

  const modal = document.getElementById('campusModal');
  const modalTitle = document.getElementById('campusModalTitle');
  const closeModalBtn = document.getElementById('closeCampusModalBtn');
  const saveBtn = document.getElementById('saveCampusBtn');
  const modalStatusEl = document.getElementById('campusModalStatus');
  const modalActions = modal ? modal.querySelector('.admin-actions') : null;
  const wizardNav = modal ? modal.querySelector('.wizard-nav') : null;

  const step1Btn = document.getElementById('campusWizardStep1Btn');
  const step2Btn = document.getElementById('campusWizardStep2Btn');
  const step3Btn = document.getElementById('campusWizardStep3Btn');
  const step1Pane = document.getElementById('campusWizardStep1');
  const step2Pane = document.getElementById('campusWizardStep2');
  const step3Pane = document.getElementById('campusWizardStep3');
  const wizardPrevBtn = document.getElementById('campusWizardPrevBtn');
  const wizardNextBtn = document.getElementById('campusWizardNextBtn');

  const campusIdInput = document.getElementById('campusIdInput');
  const codeInput = document.getElementById('campusCodeInput');
  const nameInput = document.getElementById('campusNameInput');
  const campusPrintLabelInput = document.getElementById('campusPrintLabelInput');
  const receiptPrefixInput = document.getElementById('campusReceiptPrefixInput');
  const certificatePrefixInput = document.getElementById('campusCertificatePrefixInput');
  const addressLine1Input = document.getElementById('campusAddressLine1Input');
  const addressLine2Input = document.getElementById('campusAddressLine2Input');
  const cityInput = document.getElementById('campusCityInput');
  const stateInput = document.getElementById('campusStateInput');
  const postalCodeInput = document.getElementById('campusPostalCodeInput');
  const countryInput = document.getElementById('campusCountryInput');
  const contactPhoneInput = document.getElementById('campusContactPhoneInput');
  const contactEmailInput = document.getElementById('campusContactEmailInput');
  const websiteUrlInput = document.getElementById('campusWebsiteUrlInput');
  const latitudeInput = document.getElementById('campusLatitudeInput');
  const longitudeInput = document.getElementById('campusLongitudeInput');
  const activeInput = document.getElementById('campusActiveInput');
  const academicYearInput = document.getElementById('campusAcademicYearInput');
  const enabledCoursesInput = document.getElementById('campusEnabledCoursesInput');
  const courseSectionsInput = document.getElementById('campusCourseSectionsInput');
  const campusMapWrap = document.getElementById('campusMapWrap');
  const centerFromCoordsBtn = document.getElementById('campusCenterFromCoordsBtn');
  const useCurrentLocationBtn = document.getElementById('campusUseCurrentLocationBtn');

  let page = 1;
  let pageSize = 10;
  let totalPages = 1;
  let rows = [];
  let institutions = [];
  let courseOptions = [];
  let academicYearOptions = [];
  let countryOptions = [];
  let stateOptions = [];
  let campusesViewMode = 'table';
  let preferredResponsiveMode = '';
  let canManage = false;
  let wizardStep = 1;
  let campusMap = null;
  let campusMapMarker = null;
  let courseSectionDraft = {};
  let activeModalCampusId = '';

  const readOnlyReason = 'View-only access. You can view campuses but cannot add or modify.';
  const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/;
  const PREFIX_PATTERN = /^[A-Za-z0-9_-]{1,20}$/;

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? '#b42318' : '';
  }

  function setModalStatus(text, isError) {
    if (!modalStatusEl) return;
    modalStatusEl.textContent = String(text || '');
    modalStatusEl.style.color = isError ? '#b42318' : '';
  }

  function pageText(total) {
    return `Page ${page} of ${Math.max(1, totalPages)} • ${total} record(s)`;
  }

  function updatePager(total) {
    pageMetaEl.textContent = pageText(total);
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = page >= totalPages;
  }

  function setViewMode(nextMode) {
    campusesViewMode = nextMode === 'card' ? 'card' : 'table';
    if (tableWrap) tableWrap.classList.toggle('hidden', campusesViewMode !== 'table');
    if (cardWrap) cardWrap.classList.toggle('hidden', campusesViewMode !== 'card');
    if (tableViewBtn) tableViewBtn.classList.toggle('active', campusesViewMode === 'table');
    if (cardViewBtn) cardViewBtn.classList.toggle('active', campusesViewMode === 'card');
  }

  function applyResponsiveViewMode() {
    const isDesktop = window.innerWidth > 1100;
    if (!isDesktop) {
      setViewMode('card');
      return;
    }
    const target = preferredResponsiveMode === 'card' ? 'card' : 'table';
    setViewMode(target);
  }

  function renderCards() {
    if (!cardList) return;
    if (!rows.length) {
      cardList.innerHTML = '<div class="responsive-card-empty">No campuses found.</div>';
      return;
    }
    cardList.innerHTML = rows.map((row) => {
      const toggleLabel = row.isActive ? 'Deactivate' : 'Activate';
      const actionHtml = canManage
        ? `<button type="button" class="pill responsive-card-btn campus-edit" data-id="${escapeHtml(row.campusId)}">Edit</button>
           <button type="button" class="pill responsive-card-btn campus-toggle" data-id="${escapeHtml(row.campusId)}" data-active="${String(!row.isActive)}">${toggleLabel}</button>`
        : `<button type="button" class="pill responsive-card-btn readonly-dither" disabled aria-disabled="true" title="View-only access. You cannot modify campuses.">Edit</button>
           <button type="button" class="pill responsive-card-btn readonly-dither" disabled aria-disabled="true" title="View-only access. You cannot modify campuses.">${toggleLabel}</button>`;
      return (
        '<article class="responsive-card-item">' +
          `<div class="responsive-card-head"><h4>${escapeHtml(row.name || '-')}</h4><span class="pill">${row.isActive ? 'Active' : 'Inactive'}</span></div>` +
          '<div class="responsive-card-meta">' +
            `<span>Code: ${escapeHtml(row.code || '-')}</span>` +
            `<span>City: ${escapeHtml(row.city || '-')}</span>` +
            `<span>Contact: ${escapeHtml(row.contactPhone || row.contactEmail || '-')}</span>` +
          '</div>' +
          `<div class="responsive-card-actions">${actionHtml}</div>` +
        '</article>'
      );
    }).join('');
  }

  function selectedInstitutionId() {
    return String(institutionSelect.value || '').trim();
  }

  function selectedAcademicYearId() {
    return String(academicYearInput && academicYearInput.value ? academicYearInput.value : '').trim();
  }

  function setWizardStep(nextStep) {
    const numeric = Number(nextStep);
    wizardStep = numeric < 1 ? 1 : numeric > 3 ? 3 : numeric;
    step1Pane.classList.toggle('hidden', wizardStep !== 1);
    step2Pane.classList.toggle('hidden', wizardStep !== 2);
    step3Pane.classList.toggle('hidden', wizardStep !== 3);
    step1Btn.classList.toggle('active', wizardStep === 1);
    step2Btn.classList.toggle('active', wizardStep === 2);
    step3Btn.classList.toggle('active', wizardStep === 3);
    step1Btn.setAttribute('aria-selected', wizardStep === 1 ? 'true' : 'false');
    step2Btn.setAttribute('aria-selected', wizardStep === 2 ? 'true' : 'false');
    step3Btn.setAttribute('aria-selected', wizardStep === 3 ? 'true' : 'false');
    window.GGShell.applyReadOnlyState(wizardPrevBtn, wizardStep === 1, 'Already at first step');
    window.GGShell.applyReadOnlyState(wizardNextBtn, wizardStep === 3, 'Already at last step');
    saveBtn.classList.toggle('hidden', wizardStep !== 3);
    if (wizardStep === 2) {
      setTimeout(() => {
        ensureCampusMap().then(() => centerCampusMapFromInputs());
      }, 0);
    }
    if (wizardStep !== 2) setModalStatus('', false);
  }

  function moveWizardNavToFooter() {
    if (!modalActions || !wizardPrevBtn || !wizardNextBtn || !saveBtn) return;
    modalActions.insertBefore(wizardPrevBtn, saveBtn);
    modalActions.insertBefore(wizardNextBtn, saveBtn);
    if (wizardNav && wizardNav.parentNode) wizardNav.parentNode.removeChild(wizardNav);
  }

  function decorateCreateButton() {
    if (!addBtn) return;
    addBtn.classList.add('cta-create-inst');
    addBtn.innerHTML = `
      <span class="cta-create-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M11 5h2v14h-2zM5 11h14v2H5z"></path>
        </svg>
      </span>
      <span>Add Campus</span>
      <span class="cta-create-sheen" aria-hidden="true"></span>
    `;
  }

  function clearValidationUI() {
    [
      codeInput, nameInput, campusPrintLabelInput, receiptPrefixInput, certificatePrefixInput,
      addressLine1Input, addressLine2Input, cityInput, stateInput, postalCodeInput, countryInput,
      contactPhoneInput, contactEmailInput, websiteUrlInput, latitudeInput, longitudeInput, academicYearInput
    ].forEach((el) => el && el.classList.remove('input-invalid'));
  }

  function markInvalid(el) {
    if (el) el.classList.add('input-invalid');
  }

  function bindValidationCleanup(el, eventName) {
    if (!el) return;
    el.addEventListener(eventName || 'input', () => el.classList.remove('input-invalid'));
  }

  function isValidEmail(value) {
    if (!value) return true;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ''));
  }

  function isValidUrl(value) {
    if (!value) return true;
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch (_err) {
      return false;
    }
  }

  function parseCoords() {
    const latRaw = String(latitudeInput.value || '').trim();
    const lngRaw = String(longitudeInput.value || '').trim();
    if (!latRaw && !lngRaw) return null;
    const lat = Number(latRaw);
    const lng = Number(lngRaw);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { latitude: Number(lat.toFixed(7)), longitude: Number(lng.toFixed(7)) };
  }

  function validateStep1() {
    clearValidationUI();
    const code = String(codeInput.value || '').trim();
    const name = String(nameInput.value || '').trim();
    const receiptPrefix = String(receiptPrefixInput.value || '').trim();
    const certificatePrefix = String(certificatePrefixInput.value || '').trim();
    if (!code || !name) {
      if (!code) markInvalid(codeInput);
      if (!name) markInvalid(nameInput);
      return { ok: false, message: 'Campus code and name are required.' };
    }
    if (!CODE_PATTERN.test(code)) {
      markInvalid(codeInput);
      return { ok: false, message: 'Campus code must be 2-40 chars: letters, numbers, underscore or hyphen.' };
    }
    if (receiptPrefix && !PREFIX_PATTERN.test(receiptPrefix)) {
      markInvalid(receiptPrefixInput);
      return { ok: false, message: 'Receipt Prefix allows letters, numbers, underscore, hyphen (max 20).' };
    }
    if (certificatePrefix && !PREFIX_PATTERN.test(certificatePrefix)) {
      markInvalid(certificatePrefixInput);
      return { ok: false, message: 'Certificate Prefix allows letters, numbers, underscore, hyphen (max 20).' };
    }
    return { ok: true };
  }

  function validateStep2() {
    const email = String(contactEmailInput.value || '').trim();
    const website = String(websiteUrlInput.value || '').trim();
    if (!isValidEmail(email)) {
      markInvalid(contactEmailInput);
      return { ok: false, message: 'Contact Email format is invalid.' };
    }
    if (!isValidUrl(website)) {
      markInvalid(websiteUrlInput);
      return { ok: false, message: 'Website URL must be a valid http(s) URL.' };
    }
    if (countryOptions.length && !selectedCountryCode()) {
      markInvalid(countryInput);
      return { ok: false, message: 'Select a country.' };
    }
    if (stateOptions.length && !String(stateInput.value || '').trim()) {
      markInvalid(stateInput);
      return { ok: false, message: 'Select a state.' };
    }
    const latRaw = String(latitudeInput.value || '').trim();
    const lngRaw = String(longitudeInput.value || '').trim();
    if ((latRaw || lngRaw) && !parseCoords()) {
      markInvalid(latitudeInput);
      markInvalid(longitudeInput);
      return { ok: false, message: 'Latitude/Longitude must be valid coordinates.' };
    }
    return { ok: true };
  }

  function validateStep3() {
    if (!selectedAcademicYearId()) {
      if (academicYearInput) markInvalid(academicYearInput);
      return { ok: false, message: 'Select an academic year.' };
    }
    return { ok: true };
  }

  function renderInstitutionOptions() {
    const opts = (institutions || [])
      .map((x) => `<option value="${x.institutionId}">${x.code} • ${x.name}</option>`)
      .join('');
    institutionSelect.innerHTML = opts || '<option value="">No institutions</option>';
  }

  function renderAcademicYearOptions() {
    if (!academicYearInput) return;
    if (!academicYearOptions.length) {
      academicYearInput.innerHTML = '<option value="">No academic years configured</option>';
      return;
    }
    academicYearInput.innerHTML = academicYearOptions
      .map((item) => `<option value="${item.academicYearId}">${item.displayName}</option>`)
      .join('');
    const current = academicYearOptions.find((x) => x.isCurrent) || academicYearOptions[0];
    if (current) academicYearInput.value = current.academicYearId;
  }

  function renderCourseOptions() {
    if (!enabledCoursesInput) return;
    if (!courseOptions.length) {
      enabledCoursesInput.innerHTML = '<div class="board-empty">No institution courses configured</div>';
      return;
    }
    enabledCoursesInput.innerHTML = courseOptions.map((item) => {
      const code = String(item.code || '').trim();
      const name = String(item.name || '').trim();
      const label = code ? `${code} • ${name}` : name;
      return `
        <label class="board-check-item">
          <input type="checkbox" data-course-id="${item.id}" />
          <span>${label}</span>
        </label>
      `;
    }).join('');
  }

  function renderCountryOptions() {
    if (!countryInput) return;
    if (!countryOptions.length) {
      countryInput.innerHTML = '<option value="">No countries configured</option>';
      return;
    }
    countryInput.innerHTML = countryOptions
      .map((row) => `<option value="${row.code}">${row.code ? row.code + ' • ' : ''}${row.name}</option>`)
      .join('');
    if (!countryInput.value) {
      const india = countryOptions.find((x) => String(x.code || '').toUpperCase() === 'IN' || String(x.name || '').toUpperCase() === 'INDIA');
      countryInput.value = india ? india.code : countryOptions[0].code;
    }
  }

  function selectedCountryCode() {
    return String(countryInput.value || '').trim().toUpperCase();
  }

  function selectedCountryName() {
    const code = selectedCountryCode();
    const row = countryOptions.find((x) => String(x.code || '').toUpperCase() === code);
    return row ? row.name : '';
  }

  function renderStateOptions() {
    if (!stateInput) return;
    if (!stateOptions.length) {
      stateInput.innerHTML = '<option value="">No states configured</option>';
      return;
    }
    stateInput.innerHTML = stateOptions
      .map((row) => `<option value="${row.name}">${row.code ? row.code + ' • ' : ''}${row.name}</option>`)
      .join('');
  }

  function selectedEnabledCourseIds() {
    if (!enabledCoursesInput) return [];
    const checked = enabledCoursesInput.querySelectorAll('input[type="checkbox"][data-course-id]:checked');
    return Array.from(checked).map((el) => String(el.getAttribute('data-course-id') || '').trim()).filter(Boolean);
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseSectionNames(raw) {
    if (Array.isArray(raw)) {
      const uniqFromArray = new Set(
        raw
          .map((v) => String(v || '').trim())
          .filter(Boolean)
      );
      return Array.from(uniqFromArray).slice(0, 50);
    }
    const text = String(raw || '');
    if (!text) return [];
    const uniq = new Set();
    text
      .split(/[\n,]/g)
      .map((v) => String(v || '').trim())
      .filter(Boolean)
      .forEach((name) => uniq.add(name));
    return Array.from(uniq).slice(0, 50);
  }

  function formatSectionNames(names) {
    if (!Array.isArray(names) || !names.length) return '';
    return names.map((name) => String(name || '').trim()).filter(Boolean).join(', ');
  }

  function buildCourseLabel(courseId) {
    const row = courseOptions.find((item) => String(item.id || '') === String(courseId || ''));
    if (!row) return 'Course';
    const code = String(row.code || '').trim();
    const name = String(row.name || '').trim();
    return code ? `${code} • ${name}` : name || 'Course';
  }

  function syncCourseSectionDraftFromInputs() {
    if (!courseSectionsInput) return;
    const next = {};
    Array.from(courseSectionsInput.querySelectorAll('textarea[data-course-id]')).forEach((el) => {
      const courseId = String(el.getAttribute('data-course-id') || '').trim();
      if (!courseId) return;
      const names = parseSectionNames(el.value);
      if (names.length) next[courseId] = names;
    });
    courseSectionDraft = next;
  }

  function renderCourseSectionsEditor() {
    if (!courseSectionsInput) return;
    const selectedIds = selectedEnabledCourseIds();
    if (!selectedIds.length) {
      courseSectionsInput.innerHTML = '<div class="board-empty">Select one or more courses to define sections.</div>';
      return;
    }
    courseSectionsInput.innerHTML = selectedIds.map((courseId) => {
      const value = formatSectionNames(courseSectionDraft[courseId] || []);
      const label = buildCourseLabel(courseId);
      return `
        <label class="course-section-item">
          <span>${escapeHtml(label)}</span>
          <textarea data-course-id="${courseId}" rows="2" placeholder="A, B, C">${escapeHtml(value)}</textarea>
        </label>
      `;
    }).join('');
  }

  function selectedCourseSections() {
    const selectedSet = new Set(selectedEnabledCourseIds());
    const out = [];
    Object.keys(courseSectionDraft || {}).forEach((courseId) => {
      if (!selectedSet.has(courseId)) return;
      const sectionNames = parseSectionNames((courseSectionDraft || {})[courseId] || '');
      if (!sectionNames.length) return;
      out.push({ courseId, sectionNames });
    });
    return out;
  }

  function applyCourseStructure(enabledCourseIds, courseSections) {
    const selectedCourses = new Set(Array.isArray(enabledCourseIds) ? enabledCourseIds.map((x) => String(x || '')) : []);
    const sectionsByCourse = {};
    if (Array.isArray(courseSections)) {
      courseSections.forEach((item) => {
        const courseId = String(item && item.courseId ? item.courseId : '').trim();
        const sectionName = String(item && item.sectionName ? item.sectionName : '').trim();
        if (!courseId || !sectionName) return;
        if (!sectionsByCourse[courseId]) sectionsByCourse[courseId] = [];
        sectionsByCourse[courseId].push(sectionName);
      });
      Object.keys(sectionsByCourse).forEach((courseId) => {
        sectionsByCourse[courseId] = Array.from(new Set(sectionsByCourse[courseId]));
      });
    }
    courseSectionDraft = sectionsByCourse;
    if (enabledCoursesInput) {
      Array.from(enabledCoursesInput.querySelectorAll('input[type="checkbox"][data-course-id]')).forEach((cb) => {
        cb.checked = selectedCourses.has(String(cb.getAttribute('data-course-id') || ''));
      });
    }
    renderCourseSectionsEditor();
  }

  function setMapMarker(lat, lng, center) {
    if (!campusMap || !window.L) return;
    const point = [lat, lng];
    if (center) campusMap.setView(point, Math.max(campusMap.getZoom(), 16));
    if (campusMapMarker) {
      campusMapMarker.setLatLng(point);
    } else {
      campusMapMarker = window.L.marker(point).addTo(campusMap);
    }
  }

  function setLatLngInputs(lat, lng) {
    latitudeInput.value = String(Number(lat).toFixed(7));
    longitudeInput.value = String(Number(lng).toFixed(7));
    latitudeInput.classList.remove('input-invalid');
    longitudeInput.classList.remove('input-invalid');
  }

  function loadLeafletAssets() {
    return new Promise((resolve) => {
      if (window.L && window.L.map) return resolve(true);

      const cssHref = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      const jsSrc = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';

      if (!document.querySelector('link[data-campus-leaflet="1"]')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = cssHref;
        link.setAttribute('data-campus-leaflet', '1');
        document.head.appendChild(link);
      }

      const existingScript = document.querySelector('script[data-campus-leaflet="1"]');
      if (existingScript) {
        const wait = () => {
          if (window.L && window.L.map) return resolve(true);
          setTimeout(wait, 80);
        };
        wait();
        return;
      }

      const script = document.createElement('script');
      script.src = jsSrc;
      script.async = true;
      script.setAttribute('data-campus-leaflet', '1');
      script.onload = () => resolve(Boolean(window.L && window.L.map));
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  }

  async function ensureCampusMap() {
    if (!campusMapWrap) return;
    const ok = await loadLeafletAssets();
    if (!ok || !window.L) {
      campusMapWrap.innerHTML = '<div class="map-fallback">Map is unavailable. Enter latitude/longitude manually.</div>';
      return;
    }

    if (!campusMap) {
      campusMap = window.L.map(campusMapWrap).setView([12.971599, 77.594566], 11);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(campusMap);

      campusMap.on('click', (event) => {
        const lat = Number(event.latlng.lat || 0);
        const lng = Number(event.latlng.lng || 0);
        setLatLngInputs(lat, lng);
        setMapMarker(lat, lng, false);
      });
    }

    setTimeout(() => campusMap && campusMap.invalidateSize(), 30);
  }

  function centerCampusMapFromInputs() {
    const point = parseCoords();
    if (!point || !campusMap) return;
    campusMap.setView([point.latitude, point.longitude], 16);
    setMapMarker(point.latitude, point.longitude, false);
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setModalStatus('Geolocation is not supported by your browser.', true);
      return;
    }
    setModalStatus('Fetching current location...');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude || 0);
        const lng = Number(position.coords.longitude || 0);
        setLatLngInputs(lat, lng);
        if (campusMap) {
          campusMap.setView([lat, lng], 16);
          setMapMarker(lat, lng, false);
        }
        setModalStatus('');
      },
      () => {
        setModalStatus('Unable to fetch current location.', true);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  async function openModal(row) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    const isEdit = Boolean(row && row.campusId);
    activeModalCampusId = isEdit ? String(row.campusId || '') : '';
    modalTitle.textContent = isEdit ? 'Edit Campus' : 'Add Campus';
    campusIdInput.value = isEdit ? String(row.campusId) : '';
    codeInput.value = isEdit ? String(row.code || '') : '';
    nameInput.value = isEdit ? String(row.name || '') : '';
    campusPrintLabelInput.value = isEdit ? String(row.campusPrintLabel || '') : '';
    receiptPrefixInput.value = isEdit ? String(row.receiptPrefix || '') : '';
    certificatePrefixInput.value = isEdit ? String(row.certificatePrefix || '') : '';
    addressLine1Input.value = isEdit ? String(row.addressLine1 || '') : '';
    addressLine2Input.value = isEdit ? String(row.addressLine2 || '') : '';
    cityInput.value = isEdit ? String(row.city || '') : '';
    const currentStateName = isEdit ? String(row.state || '') : '';
    postalCodeInput.value = isEdit ? String(row.postalCode || '') : '';
    const existingCountry = isEdit ? String(row.country || '') : '';
    if (existingCountry) {
      const matchedCountry = countryOptions.find((x) =>
        String(x.name || '').toLowerCase() === existingCountry.toLowerCase() ||
        String(x.code || '').toUpperCase() === existingCountry.toUpperCase()
      );
      countryInput.value = matchedCountry ? matchedCountry.code : '';
    } else {
      countryInput.value = '';
    }
    if (!countryInput.value && countryOptions.length) {
      const india = countryOptions.find((x) => String(x.code || '').toUpperCase() === 'IN' || String(x.name || '').toUpperCase() === 'INDIA');
      countryInput.value = india ? india.code : countryOptions[0].code;
    }
    await loadStateOptions(selectedCountryCode(), currentStateName);
    contactPhoneInput.value = isEdit ? String(row.contactPhone || '') : '';
    contactEmailInput.value = isEdit ? String(row.contactEmail || '') : '';
    websiteUrlInput.value = isEdit ? String(row.websiteUrl || '') : '';
    latitudeInput.value = isEdit && row.latitude != null ? String(row.latitude) : '';
    longitudeInput.value = isEdit && row.longitude != null ? String(row.longitude) : '';
    activeInput.value = isEdit ? String(Boolean(row.isActive)) : 'true';
    applyCourseStructure(isEdit ? row.enabledCourseIds : [], isEdit ? row.courseSections : []);
    if (isEdit && selectedAcademicYearId()) await loadCampusCourseStructure(activeModalCampusId);

    clearValidationUI();
    setModalStatus('', false);
    setWizardStep(1);
    modal.classList.remove('hidden');
  }

  function closeModal() {
    modal.classList.add('hidden');
    setModalStatus('', false);
    activeModalCampusId = '';
  }

  function renderTable(total) {
    tableBody.innerHTML = '';
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="6">No campuses found.</td></tr>';
      renderCards();
      updatePager(total);
      return;
    }

    rows.forEach((row) => {
      const tr = document.createElement('tr');
      const disabledAttrs = canManage ? '' : 'disabled aria-disabled="true" title="View-only access. You cannot modify campuses." class="pill table-action readonly-dither"';
      const actionBtn = canManage
        ? `<button type="button" class="pill table-action campus-edit" data-id="${row.campusId}">Edit</button>
           <button type="button" class="pill table-action campus-toggle" data-id="${row.campusId}" data-active="${String(!row.isActive)}">${row.isActive ? 'Deactivate' : 'Activate'}</button>`
        : `<button type="button" ${disabledAttrs}>Edit</button>
           <button type="button" ${disabledAttrs}>${row.isActive ? 'Deactivate' : 'Activate'}</button>`;

      tr.innerHTML = `
        <td>${row.code}</td>
        <td>${row.name}</td>
        <td>${row.city || '-'}</td>
        <td>${row.contactPhone || row.contactEmail || '-'}</td>
        <td>${row.isActive ? 'true' : 'false'}</td>
        <td>${actionBtn}</td>
      `;
      tableBody.appendChild(tr);
    });

    renderCards();
    updatePager(total);
  }

  async function loadInstitutions() {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken(), page: '1', pageSize: '100' });
    const out = await window.GGShell.getJson(window.GGShell.api('/institution/institutions?' + params.toString()));
    if (!out.ok) {
      setStatus(out.error || 'Failed to load institutions', true);
      institutions = [];
      renderInstitutionOptions();
      return false;
    }
    institutions = Array.isArray(out.institutions) ? out.institutions : [];
    renderInstitutionOptions();
    return institutions.length > 0;
  }

  async function loadCourseOptions() {
    const institutionId = selectedInstitutionId();
    if (!institutionId) {
      courseOptions = [];
      renderCourseOptions();
      return;
    }
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      type: 'courses',
      institutionId,
      page: '1',
      pageSize: '100',
      isActive: 'true'
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/masters/catalog?' + params.toString()));
    if (!out.ok) {
      courseOptions = [];
      renderCourseOptions();
      setStatus(out.error || 'Failed to load course options', true);
      return;
    }
    courseOptions = (Array.isArray(out.rows) ? out.rows : [])
      .map((row) => ({ id: String(row.id || ''), code: String(row.code || ''), name: String(row.name || '') }))
      .filter((row) => row.id);
    renderCourseOptions();
  }

  async function loadAcademicYearOptions() {
    const institutionId = selectedInstitutionId();
    if (!institutionId) {
      academicYearOptions = [];
      renderAcademicYearOptions();
      return;
    }
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/institution/academic-years?' + params.toString()));
    if (!out.ok) {
      academicYearOptions = [];
      renderAcademicYearOptions();
      setStatus(out.error || 'Failed to load academic years', true);
      return;
    }
    academicYearOptions = Array.isArray(out.academicYears) ? out.academicYears : [];
    renderAcademicYearOptions();
  }

  async function loadCampusCourseStructure(campusId) {
    const institutionId = selectedInstitutionId();
    const academicYearId = selectedAcademicYearId();
    if (!campusId || !institutionId || !academicYearId) return;
    setModalStatus('Loading course structure...');
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId,
      campusId,
      academicYearId
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/institution/campuses/course-structure?' + params.toString()));
    if (!out.ok) {
      setModalStatus(out.error || 'Failed to load course structure', true);
      return;
    }
    applyCourseStructure(out.enabledCourseIds, out.courseSections);
    setModalStatus('');
  }

  async function loadCountryOptions() {
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      type: 'countries',
      page: '1',
      pageSize: '100',
      isActive: 'true'
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/masters/catalog?' + params.toString()));
    if (!out.ok) {
      countryOptions = [];
      renderCountryOptions();
      setStatus(out.error || 'Failed to load countries', true);
      return;
    }
    countryOptions = (Array.isArray(out.rows) ? out.rows : [])
      .map((row) => ({
        code: String(row.code || '').trim().toUpperCase(),
        name: String(row.name || '').trim()
      }))
      .filter((row) => row.name);
    renderCountryOptions();
  }

  async function loadStateOptions(countryCode, selectedStateName) {
    const code = String(countryCode || '').trim().toUpperCase();
    if (!code) {
      stateOptions = [];
      renderStateOptions();
      return;
    }
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      type: 'states',
      countryCode: code,
      page: '1',
      pageSize: '100',
      isActive: 'true'
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/masters/catalog?' + params.toString()));
    if (!out.ok) {
      stateOptions = [];
      renderStateOptions();
      setStatus(out.error || 'Failed to load states', true);
      return;
    }
    stateOptions = (Array.isArray(out.rows) ? out.rows : [])
      .map((row) => ({
        code: String(row.code || '').trim().toUpperCase(),
        name: String(row.name || '').trim()
      }))
      .filter((row) => row.name);
    renderStateOptions();
    if (selectedStateName) {
      const matched = stateOptions.find((x) => String(x.name || '').toLowerCase() === String(selectedStateName).toLowerCase());
      stateInput.value = matched ? matched.name : '';
    } else if (stateOptions.length) {
      stateInput.value = stateOptions[0].name;
    }
  }

  async function loadCampuses() {
    const institutionId = selectedInstitutionId();
    if (!institutionId) {
      rows = [];
      totalPages = 1;
      renderTable(0);
      setStatus('Select institution to load campuses', true);
      return;
    }

    setStatus('Loading campuses...');
    pageSize = Number(pageSizeSelect.value || 10);
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId,
      page: String(page),
      pageSize: String(pageSize)
    });
    const selectedYear = selectedAcademicYearId();
    if (selectedYear) params.set('academicYearId', selectedYear);
    const search = String(searchInput.value || '').trim();
    if (search) params.set('search', search);

    const out = await window.GGShell.getJson(window.GGShell.api('/institution/campuses?' + params.toString()));
    if (!out.ok) {
      setStatus(out.error || 'Failed to load campuses', true);
      rows = [];
      totalPages = 1;
      renderTable(0);
      return;
    }

    canManage = Boolean(out.canManage);
    window.GGShell.applyReadOnlyState(addBtn, !canManage, readOnlyReason);
    window.GGShell.applyReadOnlyState(saveBtn, !canManage, readOnlyReason);
    rows = Array.isArray(out.campuses) ? out.campuses : [];
    totalPages = Math.max(1, Number(out.totalPages || 1));
    renderTable(Number(out.total || rows.length || 0));
    setStatus(canManage ? 'Ready.' : 'View-only access.');
  }

  async function saveCampus() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setModalStatus(msg, true), readOnlyReason)) return;
    clearValidationUI();

    const step1 = validateStep1();
    if (!step1.ok) {
      setWizardStep(1);
      return setModalStatus(step1.message, true);
    }
    const step2 = validateStep2();
    if (!step2.ok) {
      setWizardStep(2);
      return setModalStatus(step2.message, true);
    }
    const step3 = validateStep3();
    if (!step3.ok) {
      setWizardStep(3);
      return setModalStatus(step3.message, true);
    }
    syncCourseSectionDraftFromInputs();

    const point = parseCoords();
    const payload = {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      academicYearId: selectedAcademicYearId() || undefined,
      campusId: String(campusIdInput.value || '').trim() || undefined,
      code: String(codeInput.value || '').trim().toUpperCase(),
      name: String(nameInput.value || '').trim(),
      campusPrintLabel: String(campusPrintLabelInput.value || '').trim() || undefined,
      receiptPrefix: String(receiptPrefixInput.value || '').trim().toUpperCase() || undefined,
      certificatePrefix: String(certificatePrefixInput.value || '').trim().toUpperCase() || undefined,
      addressLine1: String(addressLine1Input.value || '').trim() || undefined,
      addressLine2: String(addressLine2Input.value || '').trim() || undefined,
      city: String(cityInput.value || '').trim() || undefined,
      state: String(stateInput.value || '').trim() || undefined,
      postalCode: String(postalCodeInput.value || '').trim() || undefined,
      country: selectedCountryName() || undefined,
      contactPhone: String(contactPhoneInput.value || '').trim() || undefined,
      contactEmail: String(contactEmailInput.value || '').trim() || undefined,
      websiteUrl: String(websiteUrlInput.value || '').trim() || undefined,
      latitude: point ? point.latitude : undefined,
      longitude: point ? point.longitude : undefined,
      isActive: activeInput.value === 'true',
      enabledCourseIds: selectedEnabledCourseIds(),
      courseSections: selectedCourseSections()
    };

    if (!payload.institutionId) return setModalStatus('Institution is required', true);

    setModalStatus('Saving campus...');
    const out = await window.GGShell.postJson(window.GGShell.api('/institution/campuses/upsert'), payload);
    if (!out.ok) return setModalStatus(out.error || 'Failed to save campus', true);

    closeModal();
    setStatus('Campus saved.');
    await loadCampuses();
  }

  async function toggleCampus(campusId, isActive) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    setStatus('Updating campus status...');
    const out = await window.GGShell.patchJson(window.GGShell.api('/institution/campuses/status'), {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      campusId,
      isActive
    });
    if (!out.ok) return setStatus(out.error || 'Failed to update status', true);
    setStatus('Campus status updated.');
    await loadCampuses();
  }

  tableBody.addEventListener('click', async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.classList.contains('campus-edit')) {
      const id = String(target.getAttribute('data-id') || '');
      const row = rows.find((x) => String(x.campusId) === id);
      if (row) await openModal(row);
      return;
    }

    if (target.classList.contains('campus-toggle')) {
      const id = String(target.getAttribute('data-id') || '');
      const isActive = String(target.getAttribute('data-active') || 'false') === 'true';
      await toggleCampus(id, isActive);
    }
  });

  if (cardList) {
    cardList.addEventListener('click', async (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.classList.contains('campus-edit')) {
        const id = String(target.getAttribute('data-id') || '');
        const row = rows.find((x) => String(x.campusId) === id);
        if (row) await openModal(row);
        return;
      }
      if (target.classList.contains('campus-toggle')) {
        const id = String(target.getAttribute('data-id') || '');
        const isActive = String(target.getAttribute('data-active') || 'false') === 'true';
        await toggleCampus(id, isActive);
      }
    });
  }

  loadBtn.addEventListener('click', async () => {
    page = 1;
    await loadCampuses();
  });

  institutionSelect.addEventListener('change', async () => {
    page = 1;
    await loadAcademicYearOptions();
    await loadCourseOptions();
    await loadCampuses();
  });

  searchInput.addEventListener('change', async () => {
    page = 1;
    await loadCampuses();
  });

  pageSizeSelect.addEventListener('change', async () => {
    page = 1;
    await loadCampuses();
  });

  prevBtn.addEventListener('click', async () => {
    if (page <= 1) return;
    page -= 1;
    await loadCampuses();
  });

  nextBtn.addEventListener('click', async () => {
    if (page >= totalPages) return;
    page += 1;
    await loadCampuses();
  });

  addBtn.addEventListener('click', () => {
    void openModal(null);
  });
  if (tableViewBtn) tableViewBtn.addEventListener('click', () => {
    preferredResponsiveMode = 'table';
    applyResponsiveViewMode();
  });
  if (cardViewBtn) cardViewBtn.addEventListener('click', () => {
    preferredResponsiveMode = 'card';
    applyResponsiveViewMode();
  });
  closeModalBtn.addEventListener('click', closeModal);
  saveBtn.addEventListener('click', saveCampus);

  step1Btn.addEventListener('click', () => setWizardStep(1));
  step2Btn.addEventListener('click', () => setWizardStep(2));
  step3Btn.addEventListener('click', () => setWizardStep(3));

  wizardPrevBtn.addEventListener('click', () => setWizardStep(wizardStep - 1));
  wizardNextBtn.addEventListener('click', async () => {
    if (wizardStep === 1) {
      const validation = validateStep1();
      if (!validation.ok) return setModalStatus(validation.message, true);
      setModalStatus('', false);
      return setWizardStep(2);
    }
    if (wizardStep === 2) {
      const validation = validateStep2();
      if (!validation.ok) return setModalStatus(validation.message, true);
      setModalStatus('', false);
      return setWizardStep(3);
    }
    setWizardStep(3);
  });

  centerFromCoordsBtn.addEventListener('click', () => {
    centerCampusMapFromInputs();
    setModalStatus('', false);
  });

  useCurrentLocationBtn.addEventListener('click', useCurrentLocation);

  if (enabledCoursesInput) {
    enabledCoursesInput.addEventListener('change', () => {
      syncCourseSectionDraftFromInputs();
      renderCourseSectionsEditor();
      setModalStatus('', false);
    });
  }
  if (courseSectionsInput) {
    courseSectionsInput.addEventListener('input', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLTextAreaElement)) return;
      syncCourseSectionDraftFromInputs();
      setModalStatus('', false);
    });
  }
  if (academicYearInput) {
    academicYearInput.addEventListener('change', async () => {
      academicYearInput.classList.remove('input-invalid');
      if (activeModalCampusId) {
        await loadCampusCourseStructure(activeModalCampusId);
      } else {
        applyCourseStructure([], []);
      }
      setModalStatus('', false);
    });
  }
  if (countryInput) {
    countryInput.addEventListener('change', async () => {
      countryInput.classList.remove('input-invalid');
      await loadStateOptions(selectedCountryCode(), '');
    });
  }

  [codeInput, nameInput, campusPrintLabelInput, receiptPrefixInput, certificatePrefixInput,
    addressLine1Input, addressLine2Input, cityInput, postalCodeInput,
    contactPhoneInput, contactEmailInput, websiteUrlInput, latitudeInput, longitudeInput]
    .forEach((el) => bindValidationCleanup(el, 'input'));
  if (countryInput) countryInput.addEventListener('change', () => countryInput.classList.remove('input-invalid'));
  if (stateInput) stateInput.addEventListener('change', () => stateInput.classList.remove('input-invalid'));

  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });
  window.addEventListener('resize', applyResponsiveViewMode);

  (async () => {
    await window.GGShell.boot();
    decorateCreateButton();
    moveWizardNavToFooter();
    await loadCountryOptions();
    await loadStateOptions(selectedCountryCode(), '');
    const hasInstitutions = await loadInstitutions();
    if (hasInstitutions) {
      await loadAcademicYearOptions();
      await loadCourseOptions();
      await loadCampuses();
    } else {
      renderAcademicYearOptions();
      renderCourseOptions();
    }
    applyResponsiveViewMode();
  })();
})();
