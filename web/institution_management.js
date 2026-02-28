(function () {
  'use strict';
  const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const NO_ACCESS_REDIRECT = './dashboard.html';

  window.GGShell.mountPage({
    title: 'Institution Management',
    activeNav: 'institution_management',
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Institutions',
        addBtnId: 'openInstitutionCreateBtn',
        addBtnLabel: 'Add Institution',
        filtersHtml: '<input id="institutionSearchInput" placeholder="Search tenant/name/title/timezone" /><select id="institutionPageSizeInput"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select><button id="loadInstitutionsBtn" type="button" class="pill">Load</button><button id="institutionPrevBtn" type="button" class="pill">Prev</button><button id="institutionNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'institutionsPageMeta',
        tableHeadHtml: '<tr><th>Tenant ID</th><th>Institution Name</th><th>Title</th><th>Short Title</th><th>Timezone</th><th>Currency</th><th>OTP Login</th><th>Active</th><th>ID</th><th>Actions</th></tr>',
        tableBodyId: 'institutionsTableBody',
        statusId: 'institutionsStatus'
      }) +
      window.GGShell.templates.adminModal({
        id: 'institutionModal',
        titleId: 'institutionModalTitle',
        title: 'Add Institution',
        bodyHtml:
          '<input id="instInstitutionIdInput" type="hidden" />' +
          '<section class="form-section">' +
            '<div class="form-section-title">Identity and Localization</div>' +
            '<div class="admin-form-grid">' +
              '<label>Tenant ID (immutable after create)<input id="instCodeInput" placeholder="e.g. T_123" /></label>' +
              '<label>Institution Name<input id="instNameInput" placeholder="Gurukul Genius Demo School" /></label>' +
              '<label>Display Title<input id="instTitleInput" placeholder="e.g. Gurukul Campus A" /></label>' +
              '<label>Short Title<input id="instShortTitleInput" placeholder="e.g. GCA" /></label>' +
              '<label>Legal Name<input id="instLegalNameInput" placeholder="Legal entity name" /></label>' +
              '<label>Tagline<input id="instTaglineInput" placeholder="Learning for the future" /></label>' +
              '<label>Currency<select id="instCurrencyCodeInput"><option value="INR">INR - Indian Rupee (Rs)</option><option value="USD">USD - US Dollar ($)</option><option value="EUR">EUR - Euro (EUR)</option><option value="GBP">GBP - British Pound (GBP)</option><option value="AED">AED - UAE Dirham</option></select></label>' +
              '<label>Default Language<select id="instDefaultLanguageInput"><option value="en">EN - English</option><option value="hi">HI - Hindi</option><option value="kn">KN - Kannada</option><option value="ta">TA - Tamil</option><option value="te">TE - Telugu</option></select></label>' +
              '<label>Timezone<select id="instTimezoneInput"><option value="Asia/Kolkata">Asia/Kolkata (IST)</option><option value="Asia/Dubai">Asia/Dubai (GST)</option><option value="Asia/Singapore">Asia/Singapore (SGT)</option><option value="Europe/London">Europe/London (GMT/BST)</option><option value="America/New_York">America/New_York (ET)</option><option value="UTC">UTC</option></select></label>' +
              '<label>OTP Login Enabled<select id="instOtpEnabledInput"><option value="true">true</option><option value="false">false</option></select></label>' +
              '<label>Active<select id="instActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
              '<label>PDF Watermark<input id="instPdfWatermarkInput" placeholder="e.g. Gurukul Genius" /></label>' +
            '</div>' +
          '</section>' +
          '<section class="form-section">' +
            '<div class="form-section-title">Branding and Theme</div>' +
            '<div class="admin-form-grid">' +
              '<label>Logo URL<input id="instLogoUrlInput" placeholder="https://..." /></label>' +
              '<label>Favicon URL<input id="instFaviconUrlInput" placeholder="https://..." /></label>' +
              '<label>Primary Color<div class="color-input-row"><input id="instPrimaryColorInput" value="#2B9348" /><input id="instPrimaryColorPicker" type="color" value="#2b9348" aria-label="Pick primary color" /></div></label>' +
              '<label>Secondary Color<div class="color-input-row"><input id="instSecondaryColorInput" value="#55A630" /><input id="instSecondaryColorPicker" type="color" value="#55a630" aria-label="Pick secondary color" /></div></label>' +
              '<label>Accent Color<div class="color-input-row"><input id="instAccentColorInput" value="#1A2C17" /><input id="instAccentColorPicker" type="color" value="#1a2c17" aria-label="Pick accent color" /></div></label>' +
              '<label>Theme JSON<textarea id="instThemeJsonInput" rows="4" class="code-textarea">{}</textarea></label>' +
            '</div>' +
          '</section>',
        saveBtnId: 'saveInstitutionBtn',
        closeBtnId: 'closeInstitutionModalBtn'
      })
  });

  const tableBody = document.getElementById('institutionsTableBody');
  const statusEl = document.getElementById('institutionsStatus');
  const pageMetaEl = document.getElementById('institutionsPageMeta');
  const searchInput = document.getElementById('institutionSearchInput');
  const pageSizeSelect = document.getElementById('institutionPageSizeInput');
  const prevBtn = document.getElementById('institutionPrevBtn');
  const nextBtn = document.getElementById('institutionNextBtn');
  const loadBtn = document.getElementById('loadInstitutionsBtn');
  const addBtn = document.getElementById('openInstitutionCreateBtn');

  const modal = document.getElementById('institutionModal');
  const modalTitle = document.getElementById('institutionModalTitle');
  const closeModalBtn = document.getElementById('closeInstitutionModalBtn');
  const saveBtn = document.getElementById('saveInstitutionBtn');

  const institutionIdInput = document.getElementById('instInstitutionIdInput');
  const codeInput = document.getElementById('instCodeInput');
  const nameInput = document.getElementById('instNameInput');
  const titleInput = document.getElementById('instTitleInput');
  const shortTitleInput = document.getElementById('instShortTitleInput');
  const legalNameInput = document.getElementById('instLegalNameInput');
  const taglineInput = document.getElementById('instTaglineInput');
  const logoUrlInput = document.getElementById('instLogoUrlInput');
  const faviconUrlInput = document.getElementById('instFaviconUrlInput');
  const primaryColorInput = document.getElementById('instPrimaryColorInput');
  const secondaryColorInput = document.getElementById('instSecondaryColorInput');
  const accentColorInput = document.getElementById('instAccentColorInput');
  const defaultLanguageInput = document.getElementById('instDefaultLanguageInput');
  const timezoneInput = document.getElementById('instTimezoneInput');
  const currencyCodeInput = document.getElementById('instCurrencyCodeInput');
  const pdfWatermarkInput = document.getElementById('instPdfWatermarkInput');
  const themeJsonInput = document.getElementById('instThemeJsonInput');
  const otpLoginInput = document.getElementById('instOtpEnabledInput');
  const activeInput = document.getElementById('instActiveInput');
  const primaryColorPicker = document.getElementById('instPrimaryColorPicker');
  const secondaryColorPicker = document.getElementById('instSecondaryColorPicker');
  const accentColorPicker = document.getElementById('instAccentColorPicker');

  let page = 1;
  let pageSize = 10;
  let totalPages = 1;
  let rows = [];
  let canManage = false;
  const readOnlyReason = 'View-only access. You can view institutions but cannot add or modify.';

  function isCompanyRole() {
    return COMPANY_ROLES.has(String(window.GGShell.getRoleCode() || '').trim().toUpperCase());
  }

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? '#b42318' : '';
  }

  function pageText(total) {
    return `Page ${page} of ${Math.max(1, totalPages)} • ${total} record(s)`;
  }

  function updatePager(total) {
    pageMetaEl.textContent = pageText(total);
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = page >= totalPages;
  }

  function openModal(row) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    const isEdit = Boolean(row && row.institutionId);
    modalTitle.textContent = isEdit ? 'Edit Institution' : 'Add Institution';
    institutionIdInput.value = isEdit ? String(row.institutionId) : '';
    codeInput.value = isEdit ? String(row.code || '') : '';
    codeInput.disabled = isEdit;
    codeInput.title = isEdit ? 'Tenant ID is immutable after create' : '';
    nameInput.value = isEdit ? String(row.name || '') : '';
    titleInput.value = isEdit ? String(row.title || row.name || '') : '';
    shortTitleInput.value = isEdit ? String(row.shortTitle || '') : '';
    legalNameInput.value = isEdit ? String(row.legalName || '') : '';
    taglineInput.value = isEdit ? String(row.tagline || '') : '';
    logoUrlInput.value = isEdit ? String(row.logoUrl || '') : '';
    faviconUrlInput.value = isEdit ? String(row.faviconUrl || '') : '';
    primaryColorInput.value = isEdit ? String(row.primaryColor || '#2B9348') : '#2B9348';
    secondaryColorInput.value = isEdit ? String(row.secondaryColor || '#55A630') : '#55A630';
    accentColorInput.value = isEdit ? String(row.accentColor || '#1A2C17') : '#1A2C17';
    themeJsonInput.value = isEdit ? JSON.stringify(row.themeJson || {}, null, 2) : '{}';
    pdfWatermarkInput.value = isEdit ? String(row.pdfWatermarkText || '') : '';
    defaultLanguageInput.value = isEdit ? String(row.defaultLanguage || 'en') : 'en';
    timezoneInput.value = isEdit ? String(row.timezone || 'Asia/Kolkata') : 'Asia/Kolkata';
    currencyCodeInput.value = isEdit ? String(row.currencyCode || 'INR') : 'INR';
    otpLoginInput.value = isEdit ? String(Boolean(row.otpLoginEnabled)) : 'true';
    activeInput.value = isEdit ? String(Boolean(row.isActive)) : 'true';
    primaryColorPicker.value = String(primaryColorInput.value || '#2B9348');
    secondaryColorPicker.value = String(secondaryColorInput.value || '#55A630');
    accentColorPicker.value = String(accentColorInput.value || '#1A2C17');
    modal.classList.remove('hidden');
  }

  function closeModal() {
    modal.classList.add('hidden');
  }

  function renderTable(total) {
    tableBody.innerHTML = '';
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="10">No institutions found.</td></tr>';
      updatePager(total);
      return;
    }

    rows.forEach((row) => {
      const tr = document.createElement('tr');
      const disabledAttrs = canManage ? '' : 'disabled aria-disabled="true" title="View-only access. You cannot modify institutions." class="pill table-action readonly-dither"';
      const actionBtn = canManage
        ? `<button type="button" class="pill table-action inst-edit" data-id="${row.institutionId}">Edit</button>
           <button type="button" class="pill table-action inst-toggle" data-id="${row.institutionId}" data-active="${String(!row.isActive)}">${row.isActive ? 'Deactivate' : 'Activate'}</button>`
        : `<button type="button" ${disabledAttrs}>Edit</button>
           <button type="button" ${disabledAttrs}>${row.isActive ? 'Deactivate' : 'Activate'}</button>`;
      tr.innerHTML = `
        <td>${row.code}</td>
        <td>${row.name}</td>
        <td>${row.title || '-'}</td>
        <td>${row.shortTitle || '-'}</td>
        <td>${row.timezone}</td>
        <td>${row.currencyCode || 'INR'}</td>
        <td>${row.otpLoginEnabled ? 'Yes' : 'No'}</td>
        <td>${row.isActive ? 'true' : 'false'}</td>
        <td>${row.institutionId}</td>
        <td>${actionBtn}</td>
      `;
      tableBody.appendChild(tr);
    });

    updatePager(total);
  }

  async function loadInstitutions() {
    if (!isCompanyRole()) {
      window.location.href = NO_ACCESS_REDIRECT;
      return;
    }
    setStatus('Loading institutions...');
    pageSize = Number(pageSizeSelect.value || 10);
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      page: String(page),
      pageSize: String(pageSize)
    });
    const search = String(searchInput.value || '').trim();
    if (search) params.set('search', search);

    const out = await window.GGShell.getJson(window.GGShell.api('/institution/institutions?' + params.toString()));
    if (!out.ok) {
      if (String(out.error || '').toLowerCase().includes('not allowed') || String(out.error || '').toLowerCase().includes('not authorized')) {
        window.location.href = NO_ACCESS_REDIRECT;
        return;
      }
      setStatus(out.error || 'Failed to load institutions', true);
      rows = [];
      totalPages = 1;
      renderTable(0);
      return;
    }

    canManage = Boolean(out.canManage);
    if (!canManage) {
      window.location.href = NO_ACCESS_REDIRECT;
      return;
    }
    window.GGShell.applyReadOnlyState(addBtn, !canManage, readOnlyReason);
    window.GGShell.applyReadOnlyState(saveBtn, !canManage, readOnlyReason);
    rows = Array.isArray(out.institutions) ? out.institutions : [];
    totalPages = Math.max(1, Number(out.totalPages || 1));
    renderTable(Number(out.total || rows.length || 0));
    setStatus(canManage ? 'Ready.' : 'View-only access.');
  }

  async function saveInstitution() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    let themeJson = {};
    try {
      themeJson = JSON.parse(String(themeJsonInput.value || '{}').trim() || '{}');
    } catch (_err) {
      return setStatus('Theme JSON must be valid JSON object.', true);
    }
    if (Array.isArray(themeJson) || typeof themeJson !== 'object') return setStatus('Theme JSON must be a JSON object.', true);

    const payload = {
      token: window.GGShell.getSessionToken(),
      institutionId: String(institutionIdInput.value || '').trim() || undefined,
      code: String(codeInput.value || '').trim(),
      name: String(nameInput.value || '').trim(),
      title: String(titleInput.value || '').trim(),
      shortTitle: String(shortTitleInput.value || '').trim() || undefined,
      legalName: String(legalNameInput.value || '').trim() || undefined,
      tagline: String(taglineInput.value || '').trim() || undefined,
      logoUrl: String(logoUrlInput.value || '').trim() || undefined,
      faviconUrl: String(faviconUrlInput.value || '').trim() || undefined,
      primaryColor: String(primaryColorInput.value || '').trim() || undefined,
      secondaryColor: String(secondaryColorInput.value || '').trim() || undefined,
      accentColor: String(accentColorInput.value || '').trim() || undefined,
      themeJson,
      pdfWatermarkText: String(pdfWatermarkInput.value || '').trim() || undefined,
      defaultLanguage: String(defaultLanguageInput.value || '').trim() || undefined,
      timezone: String(timezoneInput.value || '').trim(),
      currencyCode: String(currencyCodeInput.value || '').trim() || undefined,
      otpLoginEnabled: otpLoginInput.value === 'true',
      isActive: activeInput.value === 'true'
    };

    if (!payload.code || !payload.name) return setStatus('Tenant ID and Institution Name are required', true);

    setStatus('Saving institution...');
    const out = await window.GGShell.postJson(window.GGShell.api('/institution/institutions/upsert'), payload);
    if (!out.ok) return setStatus(out.error || 'Failed to save institution', true);

    closeModal();
    setStatus('Institution saved.');
    await loadInstitutions();
  }

  async function toggleInstitution(institutionId, isActive) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    setStatus('Updating institution status...');
    const out = await window.GGShell.patchJson(window.GGShell.api('/institution/institutions/status'), {
      token: window.GGShell.getSessionToken(),
      institutionId,
      isActive
    });
    if (!out.ok) return setStatus(out.error || 'Failed to update status', true);
    setStatus('Institution status updated.');
    await loadInstitutions();
  }

  tableBody.addEventListener('click', async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.classList.contains('inst-edit')) {
      const id = String(target.getAttribute('data-id') || '');
      const row = rows.find((x) => String(x.institutionId) === id);
      if (row) openModal(row);
      return;
    }

    if (target.classList.contains('inst-toggle')) {
      const id = String(target.getAttribute('data-id') || '');
      const isActive = String(target.getAttribute('data-active') || 'false') === 'true';
      await toggleInstitution(id, isActive);
    }
  });

  loadBtn.addEventListener('click', async () => {
    page = 1;
    await loadInstitutions();
  });
  searchInput.addEventListener('change', async () => {
    page = 1;
    await loadInstitutions();
  });
  pageSizeSelect.addEventListener('change', async () => {
    page = 1;
    await loadInstitutions();
  });
  prevBtn.addEventListener('click', async () => {
    if (page <= 1) return;
    page -= 1;
    await loadInstitutions();
  });
  nextBtn.addEventListener('click', async () => {
    if (page >= totalPages) return;
    page += 1;
    await loadInstitutions();
  });

  addBtn.addEventListener('click', () => openModal(null));
  closeModalBtn.addEventListener('click', closeModal);
  saveBtn.addEventListener('click', saveInstitution);
  primaryColorPicker.addEventListener('input', () => { primaryColorInput.value = String(primaryColorPicker.value || '').toUpperCase(); });
  secondaryColorPicker.addEventListener('input', () => { secondaryColorInput.value = String(secondaryColorPicker.value || '').toUpperCase(); });
  accentColorPicker.addEventListener('input', () => { accentColorInput.value = String(accentColorPicker.value || '').toUpperCase(); });
  primaryColorInput.addEventListener('change', () => { if (/^#[0-9A-Fa-f]{6}$/.test(String(primaryColorInput.value || '').trim())) primaryColorPicker.value = String(primaryColorInput.value).toLowerCase(); });
  secondaryColorInput.addEventListener('change', () => { if (/^#[0-9A-Fa-f]{6}$/.test(String(secondaryColorInput.value || '').trim())) secondaryColorPicker.value = String(secondaryColorInput.value).toLowerCase(); });
  accentColorInput.addEventListener('change', () => { if (/^#[0-9A-Fa-f]{6}$/.test(String(accentColorInput.value || '').trim())) accentColorPicker.value = String(accentColorInput.value).toLowerCase(); });
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });

  (async () => {
    await window.GGShell.boot();
    await loadInstitutions();
  })();
})();
