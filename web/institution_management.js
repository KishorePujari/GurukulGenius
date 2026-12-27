(function () {
  'use strict';
  const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const NO_ACCESS_REDIRECT = './dashboard.html';

  window.GGShell.mountPage({
    title: 'Institution Management',
    activeNav: 'institution_management',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card">' +
        '<div class="dash-card-head table-actions-head page-title-actions-head">' +
          '<h3>Institution Management</h3>' +
          '<button id="openInstitutionCreateBtn" type="button" class="pill cta-create-inst"><span class="cta-create-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M11 5h2v14h-2zM5 11h14v2H5z"/></svg></span><span>Add Institution</span><span class="cta-create-sheen" aria-hidden="true"></span></button>' +
        '</div>' +
        '<div class="admin-filters"><input id="institutionSearchInput" placeholder="Search tenant/name/title/timezone" /><select id="institutionPageSizeInput" aria-label="Institutions per page"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select><button id="loadInstitutionsBtn" type="button" class="pill">Load</button><button id="institutionPrevBtn" type="button" class="pill">Prev</button><button id="institutionNextBtn" type="button" class="pill">Next</button></div>' +
        '<p id="institutionsPageMeta" class="msg"></p>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Institution code</th><th>Institution Name</th><th>Title</th><th>Short Title</th><th>Timezone</th><th>Currency</th><th>Active</th><th>Actions</th></tr></thead><tbody id="institutionsTableBody"></tbody></table></div>' +
        '<p id="institutionsStatus" class="msg"></p>' +
      '</article>' +
      '<div id="readinessHost" hidden></div>' +
      window.GGShell.templates.adminModal({
        id: 'institutionModal',
        titleId: 'institutionModalTitle',
        title: 'Add Institution',
        bodyHtml:
          '<input id="instInstitutionIdInput" type="hidden" />' +
          '<div class="inst-modal-content">' +
          '<div id="setupHost" hidden></div>' +
          '<div class="wizard-steps wizard-steps-tabs">' +
            '<button id="institutionWizardStep1Btn" type="button" class="pill wizard-step-btn wizard-step-tab active" aria-selected="true">' +
              '<span class="wizard-step-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.8v-5.3a2.2 2.2 0 0 0-4.4 0V21H5a1 1 0 0 1-1-1z"/></svg></span>' +
              '<span class="wizard-step-label">Identity</span>' +
            '</button>' +
            '<button id="institutionWizardStep2Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false">' +
              '<span class="wizard-step-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5zm2.5.5v1h13V8zm0 3v5h13v-5z"/></svg></span>' +
              '<span class="wizard-step-label">Branding</span>' +
            '</button>' +
            '<button id="institutionWizardStep3Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false">' +
              '<span class="wizard-step-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 4h16v4H4zm0 6h16v10H4zm3 2v6h2v-6zm4 0v6h2v-6zm4 0v6h2v-6z"/></svg></span>' +
              '<span class="wizard-step-label">Academics</span>' +
            '</button>' +
          '</div>' +
          '<section id="institutionWizardStep1" class="form-section inst-wizard-step">' +
            '<div class="form-section-title">Identity and Localization</div>' +
            '<div class="admin-form-grid">' +
              '<label>Institution code<input id="instCodeInput" placeholder="e.g. T_123" /></label>' +
              '<label>Institution Name<input id="instNameInput" name="name" minlength="2" maxlength="120" required placeholder="Gurukul Genius Demo School" /></label>' +
              '<label>Display Title<input id="instTitleInput" placeholder="e.g. Gurukul Campus A" /></label>' +
              '<label>Short Title<input id="instShortTitleInput" name="shortName" maxlength="60" placeholder="e.g. GCA" /></label>' +
              '<label>Institution type<select id="instType" name="template"><option value="">Choose type</option></select></label>' +
              '<label>Account activation after Excel import<select id="instActivation" name="importActivation"><option value="NONE">Import records only</option><option value="MANUAL">Prepare private activation links</option></select></label>' +
              '<label>OTP login<select id="instOtp"><option value="true">Enabled</option><option value="false">Disabled</option></select></label>' +
              '<label>Legal Name<input id="instLegalNameInput" placeholder="Legal entity name" /></label>' +
              '<label>Tagline<input id="instTaglineInput" placeholder="Learning for the future" /></label>' +
              '<label>Currency<select id="instCurrencyCodeInput"><option value="INR">INR - Indian Rupee (Rs)</option><option value="USD">USD - US Dollar ($)</option><option value="EUR">EUR - Euro (EUR)</option><option value="GBP">GBP - British Pound (GBP)</option><option value="AED">AED - UAE Dirham</option></select></label>' +
              '<label>Default Language<select id="instDefaultLanguageInput"><option value="en">EN - English</option><option value="hi">HI - Hindi</option><option value="kn">KN - Kannada</option><option value="ta">TA - Tamil</option><option value="te">TE - Telugu</option></select></label>' +
              '<label>Timezone<select id="instTimezoneInput"><option value="Asia/Kolkata">Asia/Kolkata (IST)</option><option value="Asia/Dubai">Asia/Dubai (GST)</option><option value="Asia/Singapore">Asia/Singapore (SGT)</option><option value="Europe/London">Europe/London (GMT/BST)</option><option value="America/New_York">America/New_York (ET)</option><option value="UTC">UTC</option></select></label>' +
              '<label>Active<select id="instActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
              '<label>PDF Watermark<input id="instPdfWatermarkInput" placeholder="e.g. Gurukul Genius" /></label>' +
            '</div>' +
          '</section>' +
          '<section id="institutionWizardStep2" class="form-section inst-wizard-step hidden">' +
            '<div class="form-section-title">Branding and Theme</div>' +
            '<div class="admin-form-grid">' +
              '<input id="instLogoUrlInput" type="hidden" />' +
              '<label class="access-full">Logo Upload' +
                '<div class="inst-logo-upload-row">' +
                  '<input id="instLogoFileInput" type="file" accept="image/png,image/jpeg,image/jpg,image/webp" />' +
                  '<button id="uploadInstitutionLogoBtn" type="button" class="pill">Upload Logo</button>' +
                '</div>' +
                '<div id="instLogoUploadHint" class="context-meta">Supported: PNG/JPG/WEBP, max 2MB.</div>' +
                '<div id="instLogoPreviewPanel" class="inst-logo-preview hidden">' +
                  '<img id="instLogoPreviewImg" alt="Institution logo preview" />' +
                '</div>' +
              '</label>' +
              '<label>Favicon URL<input id="instFaviconUrlInput" placeholder="https://..." /></label>' +
              '<label>Primary Color<div class="color-input-row"><input id="instPrimaryColorInput" value="#2B9348" /><input id="instPrimaryColorPicker" type="color" value="#2b9348" aria-label="Pick primary color" /></div></label>' +
              '<label>Secondary Color<div class="color-input-row"><input id="instSecondaryColorInput" value="#55A630" /><input id="instSecondaryColorPicker" type="color" value="#55a630" aria-label="Pick secondary color" /></div></label>' +
              '<label>Accent Color<div class="color-input-row"><input id="instAccentColorInput" value="#1A2C17" /><input id="instAccentColorPicker" type="color" value="#1a2c17" aria-label="Pick accent color" /></div></label>' +
              '<label>Theme Preset<select id="instThemePresetInput"><option value="CUSTOM">Custom</option><option value="GURUKUL_BLUE">Gurukul Blue</option><option value="OCEAN_BLUE">Ocean Blue</option><option value="ROYAL_NAVY">Royal Navy</option><option value="SKY_CYAN">Sky Cyan</option><option value="GOLD_NAVY">Gold + Navy</option></select></label>' +
              '<label>Theme JSON<textarea id="instThemeJsonInput" rows="4" class="code-textarea">{}</textarea></label>' +
            '</div>' +
            '<div class="context-meta">Theme JSON is optional. Leave as {} to use default theme.</div>' +
          '</section>' +
          '<section id="institutionWizardStep3" class="form-section inst-wizard-step hidden">' +
            '<div class="form-section-title">Academic Setup</div>' +
            '<div id="academicLinks" class="inst-mode" hidden></div>' +
            '<div class="admin-form-grid">' +
              '<label class="access-full">Enabled Boards' +
                '<div id="instEnabledBoardsInput" class="board-checklist" role="group" aria-label="Enabled Boards"></div>' +
              '</label>' +
            '</div>' +
            '<div class="context-meta">Choose the software-level boards that are enabled for this institution.</div>' +
            '<section id="initialSetup" class="hidden">' +
              '<label class="setup-toggle"><input type="checkbox" id="createInitialSetup" aria-controls="initialFields">Create the first campus and current academic year</label>' +
              '<div id="initialFields" class="admin-form-grid hidden">' +
                '<label>Campus name<input name="campusName" required minlength="2" maxlength="120" value="Main Campus"></label>' +
                '<label>Campus code<input name="campusCode" required maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{1,39}" value="MAIN"></label>' +
                '<label>Academic year code<input name="yearCode" required maxlength="20" pattern="\\S+" placeholder="2026-27"></label>' +
                '<label>Start date<input name="startDate" required type="date"></label>' +
                '<label>End date<input name="endDate" required type="date"></label>' +
                '<p class="full-width context-meta">Saving creates all three records together. Assign an administrator separately under Users.</p>' +
              '</div>' +
            '</section>' +
          '</section>' +
          '<div class="wizard-nav">' +
            '<button id="institutionWizardPrevBtn" type="button" class="pill">Back</button>' +
            '<button id="institutionWizardNextBtn" type="button" class="pill">Next</button>' +
          '</div>' +
          '<p id="institutionModalStatus" class="msg"></p>' +
          '</div>',
        saveBtnId: 'saveInstitutionBtn',
        closeBtnId: 'closeInstitutionModalBtn'
      })
  });

  document.body.classList.add('institution-management-page');

  const tableBody = document.getElementById('institutionsTableBody');
  const tableWrap = tableBody ? tableBody.closest('.table-wrap') : null;
  const statusEl = document.getElementById('institutionsStatus');
  const pageMetaEl = document.getElementById('institutionsPageMeta');
  const searchInput = document.getElementById('institutionSearchInput');
  const pageSizeSelect = document.getElementById('institutionPageSizeInput');
  const prevBtn = document.getElementById('institutionPrevBtn');
  const nextBtn = document.getElementById('institutionNextBtn');
  const loadBtn = document.getElementById('loadInstitutionsBtn');
  const addBtn = document.getElementById('openInstitutionCreateBtn');
  const viewSwitchWrap = document.createElement('div');
  viewSwitchWrap.className = 'staff-view-switch responsive-view-switch';
  viewSwitchWrap.innerHTML = '<button id="institutionsTableViewBtn" type="button" class="pill active">Table View</button><button id="institutionsCardViewBtn" type="button" class="pill">Card View</button>';
  const cardWrap = document.createElement('article');
  cardWrap.id = 'institutionsCardWrap';
  cardWrap.className = 'dash-card hidden';
  cardWrap.innerHTML = '<div id="institutionsCardList" class="responsive-card-grid"></div>';
  if (tableWrap && tableWrap.parentNode) {
    tableWrap.parentNode.insertBefore(viewSwitchWrap, tableWrap);
    tableWrap.parentNode.insertBefore(cardWrap, tableWrap.nextSibling);
  }
  window.GGShell.setupTableControls({
    tableWrap,
    pageMeta: pageMetaEl,
    pageSize: pageSizeSelect,
    prevBtn,
    nextBtn,
    viewSwitch: viewSwitchWrap
  });
  const tableViewBtn = document.getElementById('institutionsTableViewBtn');
  const cardViewBtn = document.getElementById('institutionsCardViewBtn');
  const cardList = document.getElementById('institutionsCardList');

  const modal = document.getElementById('institutionModal');
  const modalTitle = document.getElementById('institutionModalTitle');
  const modalStatusEl = document.getElementById('institutionModalStatus');
  const closeModalBtn = document.getElementById('closeInstitutionModalBtn');
  const saveBtn = document.getElementById('saveInstitutionBtn');
  const step1Btn = document.getElementById('institutionWizardStep1Btn');
  const step2Btn = document.getElementById('institutionWizardStep2Btn');
  const step3Btn = document.getElementById('institutionWizardStep3Btn');
  const step1Pane = document.getElementById('institutionWizardStep1');
  const step2Pane = document.getElementById('institutionWizardStep2');
  const step3Pane = document.getElementById('institutionWizardStep3');
  const wizardPrevBtn = document.getElementById('institutionWizardPrevBtn');
  const wizardNextBtn = document.getElementById('institutionWizardNextBtn');
  const wizardNav = modal ? modal.querySelector('.wizard-nav') : null;
  const modalActions = modal ? modal.querySelector('.admin-actions') : null;

  const institutionIdInput = document.getElementById('instInstitutionIdInput');
  const codeInput = document.getElementById('instCodeInput');
  const nameInput = document.getElementById('instNameInput');
  const titleInput = document.getElementById('instTitleInput');
  const shortTitleInput = document.getElementById('instShortTitleInput');
  const legalNameInput = document.getElementById('instLegalNameInput');
  const taglineInput = document.getElementById('instTaglineInput');
  const logoUrlInput = document.getElementById('instLogoUrlInput');
  const logoFileInput = document.getElementById('instLogoFileInput');
  const uploadLogoBtn = document.getElementById('uploadInstitutionLogoBtn');
  const logoPreviewPanel = document.getElementById('instLogoPreviewPanel');
  const logoPreviewImg = document.getElementById('instLogoPreviewImg');
  const faviconUrlInput = document.getElementById('instFaviconUrlInput');
  const primaryColorInput = document.getElementById('instPrimaryColorInput');
  const secondaryColorInput = document.getElementById('instSecondaryColorInput');
  const accentColorInput = document.getElementById('instAccentColorInput');
  const themePresetInput = document.getElementById('instThemePresetInput');
  const defaultLanguageInput = document.getElementById('instDefaultLanguageInput');
  const timezoneInput = document.getElementById('instTimezoneInput');
  const currencyCodeInput = document.getElementById('instCurrencyCodeInput');
  const pdfWatermarkInput = document.getElementById('instPdfWatermarkInput');
  const themeJsonInput = document.getElementById('instThemeJsonInput');
  const activeInput = document.getElementById('instActiveInput');
  const enabledBoardsInput = document.getElementById('instEnabledBoardsInput');
  const primaryColorPicker = document.getElementById('instPrimaryColorPicker');
  const secondaryColorPicker = document.getElementById('instSecondaryColorPicker');
  const accentColorPicker = document.getElementById('instAccentColorPicker');

  let page = 1;
  let pageSize = 10;
  let totalPages = 1;
  let rows = [];
  let boardOptions = [];
  let unlistedBoardIds = [];
  let institutionsViewMode = 'table';
  let preferredResponsiveMode = '';
  let canManage = false;
  let canSetup = false,canOnboard=false,boardsLoaded=false,setup,reviewSchool;
  const byId=id=>document.getElementById(id);
  const typeInput=byId('instType'),activationInput=byId('instActivation'),otpInput=byId('instOtp');
  const setupHost=byId('setupHost'),tabs=modal.querySelector('.wizard-steps');
  let opening=false;
  function advanced(pane,ids,title){
    const details=document.createElement('details'),grid=document.createElement('div');
    const summary=document.createElement('summary');
    summary.textContent=title;grid.className='admin-form-grid';
    details.append(summary,grid);pane.append(details);
    for(const id of ids)grid.append(byId(id).closest('label'));
    return details;
  }
  const extra=advanced(step1Pane,['instTitleInput','instActivation','instOtp','instLegalNameInput','instTaglineInput',
    'instCurrencyCodeInput','instDefaultLanguageInput','instTimezoneInput','instActiveInput','instPdfWatermarkInput'],'Advanced settings');
  const themeExtras=advanced(step2Pane,['instThemeJsonInput'],'Advanced theme settings');
  themeExtras.append(step2Pane.querySelector(':scope > .context-meta'));
  const codeCaption=document.createElement('span');
  codeInput.parentElement.firstChild.replaceWith(codeCaption);
  codeCaption.append('Institution code',window.GGShell.helpButton('institution code',
    'A unique identifier that cannot be changed after creation. Leave it blank to generate one.'));
  codeInput.maxLength=40;
  const profilePanes=[step1Pane,step2Pane];
  const original=profilePanes.map(pane=>{
    const marker=document.createComment('Profile panel');
    pane.before(marker);return marker;
  });
  const setupToggle = document.getElementById('createInitialSetup');
  const setupFields = document.getElementById('initialFields');
  setupToggle.addEventListener('change', () => {
    setupFields.classList.toggle('hidden', !setupToggle.checked);
  });

  function academicActions(row){
    const params=new URLSearchParams({institutionId:row.institutionId,schoolCode:row.code});
    return [['campus_management','Campuses'],['academic_years_master','Academic Years']]
      .filter(([key])=>window.GGShell.canOpen(key))
      .map(([key,label])=>'<a class="pill" href="./'+key+'.html?'+escapeHtml(params.toString())+'">'+label+'</a>').join('');
  }
  function launchButton(row){
    return academicActions(row)+window.GGShell.academicStructure(row.institutionId)+(canOnboard?'<button class="pill inst-ready" type="button" data-id="'+escapeHtml(row.institutionId)+'">'+
      (['DRAFT','ONBOARDING'].includes(row.launchState)?'Continue setup':'Readiness')+'</button>':'');
  }
  function setupSummary(row) {
    const checks = row.setupChecks;
    if (!checks) return '';
    const missing = [];
    if (!checks.campus) missing.push('active campus');
    if (!checks.academicYear) missing.push('current academic year');
    if (!checks.admin) missing.push('active administrator');
    return '<small class="setup-summary">' + (missing.length
      ? 'Missing: ' + missing.join(', ') : 'Campus, year and admin configured') + '</small>';
  }
  let wizardStep = 1;
  const readOnlyReason = 'View-only access. You can view institutions but cannot add or modify.';
  const TENANT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/;
  const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;
  const IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
  const LANGUAGE_CODES = new Set(['en', 'hi', 'kn', 'ta', 'te']);
  const TIMEZONES = new Set(['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'UTC']);
  const CURRENCIES = new Set(['INR', 'USD', 'EUR', 'GBP', 'AED']);
  const THEME_PRESET_MAP = {
    CUSTOM: null,
    GURUKUL_BLUE: { primary: '#2563EB', secondary: '#0EA5E9', accent: '#1E3A8A' },
    OCEAN_BLUE: { primary: '#0077B6', secondary: '#00B4D8', accent: '#023E8A' },
    ROYAL_NAVY: { primary: '#1D4ED8', secondary: '#2563EB', accent: '#0F172A' },
    SKY_CYAN: { primary: '#3B82F6', secondary: '#06B6D4', accent: '#1D4ED8' },
    GOLD_NAVY: { primary: '#1E3A8A', secondary: '#1D4ED8', accent: '#D4AF37' }
  };

  function isCompanyRole() {
    return COMPANY_ROLES.has(String(window.GGShell.getRoleCode() || '').trim().toUpperCase());
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setPageStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setModalStatus(text, isError) {
    if (!modalStatusEl) return;
    modalStatusEl.textContent = String(text || '');
    modalStatusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function clearModalErrors() {
    if (window.GGShell.clearFieldErrors && modal) window.GGShell.clearFieldErrors(modal);
  }

  function applyModalApiErrors(out) {
    if (window.GGShell.applyFieldErrors && modal && out && Array.isArray(out.errors)) {
      window.GGShell.applyFieldErrors(modal, out.errors);
    }
  }

  function isValidLogoValue(value) {
    const clean = String(value || '').trim();
    if (!clean) return true;
    if (clean.startsWith('/uploads/')) return true;
    if (clean.startsWith('uploads/')) return true;
    if (clean.startsWith('/v1/uploads/')) return true;
    return isValidHttpUrl(clean);
  }

  function resolveUploadUrl(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return '';
    if (/^https?:\/\//i.test(clean)) return clean;
    let pathPart = clean;
    if (!pathPart.startsWith('/')) pathPart = '/' + pathPart;
    if (pathPart.startsWith('/v1/uploads/')) pathPart = pathPart.slice(3);
    const root = String((window.GG_CONFIG && window.GG_CONFIG.API_ROOT) || '').replace(/\/+$/, '');
    return `${root}${pathPart}`;
  }

  function setLogoPreview(rawLogoUrl) {
    if (!logoPreviewPanel || !logoPreviewImg || !uploadLogoBtn) return;
    const clean = String(rawLogoUrl || '').trim();
    const resolved = resolveUploadUrl(clean);
    if (!resolved) {
      logoPreviewPanel.classList.add('hidden');
      logoPreviewImg.removeAttribute('src');
      uploadLogoBtn.textContent = 'Upload Logo';
      return;
    }
    logoPreviewPanel.classList.remove('hidden');
    logoPreviewImg.src = resolved;
    uploadLogoBtn.textContent = 'Overwrite Logo';
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read selected file'));
      reader.readAsDataURL(file);
    });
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
      <span>Add Institution</span>
      <span class="cta-create-sheen" aria-hidden="true"></span>
    `;
  }

  function moveWizardNavToFooter() {
    if (!modalActions || !saveBtn || !wizardPrevBtn || !wizardNextBtn) return;
    modalActions.insertBefore(wizardPrevBtn, saveBtn);
    modalActions.insertBefore(wizardNextBtn, saveBtn);
    if (wizardNav && wizardNav.parentNode) wizardNav.parentNode.removeChild(wizardNav);
  }

  function renderBoardOptions() {
    if (!enabledBoardsInput) return;
    if (!boardOptions.length) {
      enabledBoardsInput.innerHTML = '<div class="board-empty">No boards configured</div>';
      return;
    }
    enabledBoardsInput.innerHTML = boardOptions.map((item) => {
      const code = String(item.code || '').trim();
      const name = String(item.name || '').trim();
      const label = code ? `${code} • ${name}` : name;
      return `
        <label class="board-check-item">
          <input type="checkbox" data-board-id="${item.id}" />
          <span>${escapeHtml(label)}</span>
        </label>
      `;
    }).join('');
  }

  function selectedEnabledBoardIds() {
    if (!enabledBoardsInput) return [];
    const checked = enabledBoardsInput.querySelectorAll('input[type="checkbox"][data-board-id]:checked');
    return Array.from(checked).map((el) => String(el.getAttribute('data-board-id') || '').trim()).filter(Boolean);
  }

  function pageText(total) {
    return `Page ${page} of ${Math.max(1, totalPages)} • ${total} record(s)`;
  }

  function setViewMode(nextMode) {
    institutionsViewMode = nextMode === 'card' ? 'card' : 'table';
    if (tableWrap) tableWrap.classList.toggle('hidden', institutionsViewMode !== 'table');
    if (cardWrap) cardWrap.classList.toggle('hidden', institutionsViewMode !== 'card');
    if (tableViewBtn) tableViewBtn.classList.toggle('active', institutionsViewMode === 'table');
    if (cardViewBtn) cardViewBtn.classList.toggle('active', institutionsViewMode === 'card');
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
      cardList.innerHTML = '<div class="responsive-card-empty">No institutions found.</div>';
      return;
    }
    cardList.innerHTML = rows.map((row) => {
      const toggleLabel = row.isActive ? 'Deactivate' : 'Activate';
      const actionHtml = canManage
        ? `<button type="button" class="pill responsive-card-btn inst-edit" data-id="${escapeHtml(row.institutionId)}">Edit</button>
           <button type="button" class="pill responsive-card-btn inst-toggle" data-id="${escapeHtml(row.institutionId)}" data-active="${String(!row.isActive)}">${toggleLabel}</button>`
        : `<button type="button" class="pill responsive-card-btn readonly-dither" disabled aria-disabled="true" title="View-only access. You cannot modify institutions.">Edit</button>
           <button type="button" class="pill responsive-card-btn readonly-dither" disabled aria-disabled="true" title="View-only access. You cannot modify institutions.">${toggleLabel}</button>`;
      return (
        '<article class="responsive-card-item">' +
          `<div class="responsive-card-head"><h4>${escapeHtml(row.name || '-')}</h4><span class="pill">${row.isActive ? 'Active' : 'Inactive'}</span></div>` +
          '<div class="responsive-card-meta">' +
            `<span>Tenant: ${escapeHtml(row.code || '-')}</span>` +
            setupSummary(row) +
            `<span>Title: ${escapeHtml(row.title || '-')}</span>` +
            `<span>Timezone: ${escapeHtml(row.timezone || '-')}</span>` +
            `<span>Currency: ${escapeHtml(row.currencyCode || 'INR')}</span>` +
          '</div>' +
          `<div class="responsive-card-actions">${actionHtml}${launchButton(row)}</div>` +
        '</article>'
      );
    }).join('');
  }

  function updatePager(total) {
    pageMetaEl.textContent = pageText(total);
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = page >= totalPages;
  }

  function openModal(row) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setPageStatus(msg, true), readOnlyReason)) return;
    const isEdit = Boolean(row && row.institutionId);
    const links=byId('academicLinks');
    links.innerHTML=isEdit?academicActions(row):'';
    links.hidden=!links.childElementCount;
    extra.open=themeExtras.open=false;
    basicMode();
    typeInput.value=row?.institutionType||'';
    activationInput.value=row?.importActivation||'NONE';
    otpInput.value=String(row?.otpLoginEnabled??false);
    document.getElementById('initialSetup').classList.toggle('hidden', isEdit || !canSetup);
    setupToggle.checked = false;
    setupFields.classList.add('hidden');
    setupFields.querySelectorAll('input').forEach(field => { field.value = field.defaultValue; });
    modalTitle.textContent = isEdit ? 'Edit Institution' : 'Add Institution';
    institutionIdInput.value = isEdit ? String(row.institutionId) : '';
    codeInput.value = isEdit ? String(row.code || '') : '';
    codeInput.disabled = isEdit;
    codeInput.title = isEdit ? 'Institution code is immutable after create' : '';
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
    const sourceThemeJson = isEdit ? (row.themeJson || {}) : {};
    const parsedThemeJson = sourceThemeJson && typeof sourceThemeJson === 'object' && !Array.isArray(sourceThemeJson) ? sourceThemeJson : {};
    themeJsonInput.value = JSON.stringify(parsedThemeJson, null, 2);
    pdfWatermarkInput.value = isEdit ? String(row.pdfWatermarkText || '') : '';
    defaultLanguageInput.value = isEdit ? String(row.defaultLanguage || 'en') : 'en';
    timezoneInput.value = isEdit ? String(row.timezone || 'Asia/Kolkata') : 'Asia/Kolkata';
    currencyCodeInput.value = isEdit ? String(row.currencyCode || 'INR') : 'INR';
    activeInput.value = isEdit ? String(Boolean(row.isActive)) : 'true';
    const selectedBoards = new Set(isEdit && Array.isArray(row.enabledBoardIds) ? row.enabledBoardIds.map((x) => String(x || '')) : []);
    unlistedBoardIds = [...selectedBoards].filter(id => id && !boardOptions.some(board => board.id === id));
    Array.from(enabledBoardsInput.querySelectorAll('input[type="checkbox"][data-board-id]')).forEach((cb) => {
      cb.checked = selectedBoards.has(String(cb.getAttribute('data-board-id') || ''));
    });
    primaryColorPicker.value = String(primaryColorInput.value || '#2B9348');
    secondaryColorPicker.value = String(secondaryColorInput.value || '#55A630');
    accentColorPicker.value = String(accentColorInput.value || '#1A2C17');
    const presetFromThemeJson = String((parsedThemeJson && parsedThemeJson._themePreset) || '').trim().toUpperCase();
    if (presetFromThemeJson && THEME_PRESET_MAP[presetFromThemeJson]) {
      applyThemePreset(presetFromThemeJson, false);
    } else {
      inferPresetFromColors();
      setThemeJsonPreset(themePresetInput ? themePresetInput.value : 'CUSTOM');
    }
    if (logoFileInput) logoFileInput.value = '';
    setLogoPreview(logoUrlInput.value);
    clearValidationUI();
    clearModalErrors();
    setModalStatus('', false);
    setWizardStep(1);
    modal.classList.remove('hidden');
    if(!isEdit&&canOnboard)return fullMode();
  }

  async function closeModal(created=false) {
    if(opening||setupHost.querySelector('fieldset')?.disabled)return;
    if(!setupHost.hidden&&setup&&created!==true&&!await setup.leave())return;
    setup?.clear();
    if(setup){
      byId('setupIdentity').append(step1Pane);
      byId('setupBranding').append(step2Pane);
      setup.reset();
    }
    basicMode();
    modal.classList.add('hidden');
    clearModalErrors();
    setModalStatus('', false);
    if (logoFileInput) logoFileInput.value = '';
  }

  function parseThemeJsonSafe(raw) {
    try {
      const parsed = JSON.parse(String(raw || '{}').trim() || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_err) {
      return {};
    }
  }

  function setThemeJsonPreset(presetCode) {
    if (!themeJsonInput) return;
    const current = parseThemeJsonSafe(themeJsonInput.value);
    if (presetCode && presetCode !== 'CUSTOM') current._themePreset = presetCode;
    else delete current._themePreset;
    themeJsonInput.value = JSON.stringify(current, null, 2);
  }

  function applyThemePreset(presetCode, fromUser) {
    const code = String(presetCode || 'CUSTOM').trim().toUpperCase();
    const preset = THEME_PRESET_MAP[code] || null;
    if (!preset) {
      if (themePresetInput) themePresetInput.value = 'CUSTOM';
      if (fromUser) setThemeJsonPreset('CUSTOM');
      return;
    }
    primaryColorInput.value = preset.primary;
    secondaryColorInput.value = preset.secondary;
    accentColorInput.value = preset.accent;
    primaryColorPicker.value = preset.primary.toLowerCase();
    secondaryColorPicker.value = preset.secondary.toLowerCase();
    accentColorPicker.value = preset.accent.toLowerCase();
    if (themePresetInput) themePresetInput.value = code;
    if (fromUser) setThemeJsonPreset(code);
  }

  function inferPresetFromColors() {
    const p = String(primaryColorInput.value || '').trim().toUpperCase();
    const s = String(secondaryColorInput.value || '').trim().toUpperCase();
    const a = String(accentColorInput.value || '').trim().toUpperCase();
    const match = Object.entries(THEME_PRESET_MAP).find(([key, val]) => {
      if (!val || key === 'CUSTOM') return false;
      return val.primary === p && val.secondary === s && val.accent === a;
    });
    if (themePresetInput) themePresetInput.value = match ? match[0] : 'CUSTOM';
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
  }

  function markInvalid(el) {
    if (!el) return;
    if(el.closest('details'))el.closest('details').open=true;
    el.classList.add('input-invalid');
  }

  function clearValidationUI() {
    [codeInput, nameInput, titleInput, shortTitleInput, legalNameInput, taglineInput, logoUrlInput, faviconUrlInput, primaryColorInput, secondaryColorInput, accentColorInput, pdfWatermarkInput, themeJsonInput, defaultLanguageInput, timezoneInput, currencyCodeInput]
      .forEach((el) => el && el.classList.remove('input-invalid'));
  }

  function bindValidationCleanup(inputEl, eventName) {
    if (!inputEl) return;
    inputEl.addEventListener(eventName || 'input', () => inputEl.classList.remove('input-invalid'));
  }

  function isValidHttpUrl(value) {
    if (!value) return true;
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch (_err) {
      return false;
    }
  }

  function normalizeHexColor(inputEl, pickerEl) {
    const normalized = String(inputEl?.value || '').trim().toUpperCase();
    if (!HEX_COLOR_PATTERN.test(normalized)) {
      return false;
    }
    inputEl.value = normalized;
    if (pickerEl) pickerEl.value = normalized.toLowerCase();
    return true;
  }

  function validateStep1(automatic=false) {
    clearValidationUI();
    const code = String(codeInput.value || '').trim();
    const name = String(nameInput.value || '').trim();
    const title = String(titleInput.value || '').trim();
    const shortTitle = String(shortTitleInput.value || '').trim();
    const legalName = String(legalNameInput.value || '').trim();
    const tagline = String(taglineInput.value || '').trim();
    const watermark = String(pdfWatermarkInput.value || '').trim();

    if ((!code&&!automatic) || !name) {
      if (!code&&!automatic) markInvalid(codeInput);
      if (!name) markInvalid(nameInput);
      return { ok: false, message: 'Enter the institution name.' };
    }
    if (code&&!TENANT_CODE_PATTERN.test(code)) {
      markInvalid(codeInput);
      return { ok: false, message: 'Institution code must be 2-40 chars: letters, numbers, underscore or hyphen.' };
    }
    if (name.length < 2 || name.length > 120) {
      markInvalid(nameInput);
      return { ok: false, message: 'Institution Name must be between 2 and 120 characters.' };
    }
    if (title.length > 120) {
      markInvalid(titleInput);
      return { ok: false, message: 'Display Title cannot exceed 120 characters.' };
    }
    if (shortTitle.length > 60) {
      markInvalid(shortTitleInput);
      return { ok: false, message: 'Short Title cannot exceed 60 characters.' };
    }
    if (legalName.length > 200) {
      markInvalid(legalNameInput);
      return { ok: false, message: 'Legal Name cannot exceed 200 characters.' };
    }
    if (tagline.length > 200) {
      markInvalid(taglineInput);
      return { ok: false, message: 'Tagline cannot exceed 200 characters.' };
    }
    if (watermark.length > 200) {
      markInvalid(pdfWatermarkInput);
      return { ok: false, message: 'PDF Watermark cannot exceed 200 characters.' };
    }
    if (!LANGUAGE_CODES.has(String(defaultLanguageInput.value || '').trim())) {
      markInvalid(defaultLanguageInput);
      return { ok: false, message: 'Select a valid default language.' };
    }
    if (!TIMEZONES.has(String(timezoneInput.value || '').trim())) {
      markInvalid(timezoneInput);
      return { ok: false, message: 'Select a valid timezone.' };
    }
    if (!CURRENCIES.has(String(currencyCodeInput.value || '').trim())) {
      markInvalid(currencyCodeInput);
      return { ok: false, message: 'Select a valid currency.' };
    }
    return { ok: true };
  }

  function validateStep2() {
    const logoUrl = String(logoUrlInput.value || '').trim();
    const faviconUrl = String(faviconUrlInput.value || '').trim();
    if (!isValidLogoValue(logoUrl)) {
      markInvalid(logoUrlInput);
      return { ok: false, message: 'Logo URL must be a valid http(s) URL or uploaded /uploads path.' };
    }
    if (!isValidHttpUrl(faviconUrl)) {
      markInvalid(faviconUrlInput);
      return { ok: false, message: 'Favicon URL must be a valid http(s) URL.' };
    }

    const colorChecks = [
      [primaryColorInput, primaryColorPicker, 'Primary Color must be a valid hex color (#RRGGBB).'],
      [secondaryColorInput, secondaryColorPicker, 'Secondary Color must be a valid hex color (#RRGGBB).'],
      [accentColorInput, accentColorPicker, 'Accent Color must be a valid hex color (#RRGGBB).']
    ];
    for (const [textEl, pickerEl, msg] of colorChecks) {
      if (!normalizeHexColor(textEl, pickerEl)) {
        markInvalid(textEl);
        return { ok: false, message: msg };
      }
    }

    try {
      const parsed = JSON.parse(String(themeJsonInput.value || '{}').trim() || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        markInvalid(themeJsonInput);
        return { ok: false, message: 'Theme JSON must be a JSON object.' };
      }
    } catch (_err) {
      markInvalid(themeJsonInput);
      return { ok: false, message: 'Theme JSON must be valid JSON.' };
    }
    return { ok: true };
  }

  function renderTable(total) {
    tableBody.innerHTML = '';
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="8">No institutions found.</td></tr>';
      renderCards();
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
        <td>${escapeHtml(row.code)}</td>
        <td>${escapeHtml(row.name)}${setupSummary(row)}</td>
        <td>${escapeHtml(row.title || '-')}</td>
        <td>${escapeHtml(row.shortTitle || '-')}</td>
        <td>${escapeHtml(row.timezone)}</td>
        <td>${escapeHtml(row.currencyCode || 'INR')}</td>
        <td>${row.isActive ? 'true' : 'false'}</td>
        <td>${actionBtn}${launchButton(row)}</td>
      `;
      tableBody.appendChild(tr);
    });

    renderCards();
    updatePager(total);
  }

  async function loadBoardOptions() {
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      type: 'boards',
      page: '1',
      pageSize: '100'
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/masters/catalog?' + params.toString()));
    if (!out.ok) {
      boardOptions = [];
      renderBoardOptions();
      setPageStatus(out.error || 'Failed to load board options', true);
      return;
    }
    boardsLoaded=true;
    boardOptions = (Array.isArray(out.rows) ? out.rows : [])
      .map((row) => ({
        id: String(row.id || ''),
        code: String(row.code || ''),
        name: String(row.name || '')
      }))
      .filter((row) => row.id);
    renderBoardOptions();
  }

  async function loadInstitutions() {
    if (!isCompanyRole()) {
      window.location.href = NO_ACCESS_REDIRECT;
      return;
    }
    setPageStatus('Loading institutions...');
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
      setPageStatus(out.error || 'Failed to load institutions', true);
      rows = [];
      totalPages = 1;
      renderTable(0);
      return;
    }

    canManage = Boolean(out.canManage);
    canSetup = Boolean(out.canCreateInitialSetup);
    canOnboard=!!out.canOnboard&&window.GGShell.canOpen('onboarding');
    if(typeInput.options.length===1)for(const t of out.types||[])typeInput.add(new Option(t.name,t.code));
    if(activationInput.options.length===2){
      const sms=new Option('Send activation links by SMS','SMS');
      sms.disabled=!out.sms;activationInput.add(sms);
    }
    if (!canManage) {
      window.location.href = NO_ACCESS_REDIRECT;
      return;
    }
    window.GGShell.applyReadOnlyState(addBtn, !canManage, readOnlyReason);
    window.GGShell.applyReadOnlyState(saveBtn, !canManage, readOnlyReason);
    rows = Array.isArray(out.institutions) ? out.institutions : [];
    totalPages = Math.max(1, Number(out.totalPages || 1));
    renderTable(Number(out.total || rows.length || 0));
    setPageStatus(canManage ? 'Ready.' : 'View-only access.');
  }

  async function uploadInstitutionLogo() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setModalStatus(msg, true), readOnlyReason)) return;
    if (!logoFileInput || !uploadLogoBtn) return;
    const file = logoFileInput.files && logoFileInput.files[0];
    if (!file) {
      setModalStatus('Select a logo file first.', true);
      return;
    }
    if (!IMAGE_MIME_TYPES.has(String(file.type || '').toLowerCase())) {
      setModalStatus('Only PNG, JPG, JPEG and WEBP are allowed.', true);
      return;
    }
    const maxBytes = 2 * 1024 * 1024;
    if (Number(file.size || 0) > maxBytes) {
      setModalStatus('Image must be <= 2MB.', true);
      return;
    }

    setModalStatus('Uploading logo...');
    uploadLogoBtn.disabled = true;
    try {
      const dataBase64 = await readFileAsDataUrl(file);
      const payload = {
        token: window.GGShell.getSessionToken(),
        institutionId: String(institutionIdInput.value || '').trim() || undefined,
        fileName: String(file.name || 'logo'),
        mimeType: String(file.type || ''),
        dataBase64
      };
      const out = await window.GGShell.postJson(window.GGShell.api('/institution/institutions/logo/upload'), payload);
      if (!out.ok) {
        setModalStatus(out.error || 'Failed to upload logo', true);
        return;
      }
      const logoPath = String(out.logoPath || out.logoUrl || '').trim();
      if (!logoPath) {
        setModalStatus('Logo uploaded but no URL returned.', true);
        return;
      }
      logoUrlInput.value = logoPath;
      logoUrlInput.dispatchEvent(new Event('input',{bubbles:true}));
      setLogoPreview(logoPath);
      setModalStatus('Logo uploaded. Save institution to persist this logo URL.', false);
    } catch (err) {
      setModalStatus(err instanceof Error ? err.message : 'Failed to upload logo', true);
    } finally {
      uploadLogoBtn.disabled = false;
      if (logoFileInput) logoFileInput.value = '';
    }
  }

  function readProfile(draft=false){
    let themeJson,unfinishedTheme;
    try{
      themeJson=JSON.parse(themeJsonInput.value.trim()||'{}');
      if(!themeJson||typeof themeJson!=='object'||Array.isArray(themeJson))throw new SyntaxError();
    }catch(error){
      if(!draft)throw error;
      unfinishedTheme=themeJsonInput.value;
      themeJson={};
    }
    if (themePresetInput && String(themePresetInput.value || '').trim().toUpperCase() !== 'CUSTOM') {
      themeJson._themePreset = String(themePresetInput.value || '').trim().toUpperCase();
    } else {
      delete themeJson._themePreset;
    }

    return {
      code: String(codeInput.value || '').trim().toUpperCase()||undefined,
      title: String(titleInput.value || '').trim(),
      legalName: String(legalNameInput.value || '').trim() || undefined,
      tagline: String(taglineInput.value || '').trim() || undefined,
      logoUrl: String(logoUrlInput.value || '').trim() || undefined,
      faviconUrl: String(faviconUrlInput.value || '').trim() || undefined,
      primaryColor: String(primaryColorInput.value || '').trim().toUpperCase() || undefined,
      secondaryColor: String(secondaryColorInput.value || '').trim().toUpperCase() || undefined,
      accentColor: String(accentColorInput.value || '').trim().toUpperCase() || undefined,
      themeJson,unfinishedTheme,
      pdfWatermarkText: String(pdfWatermarkInput.value || '').trim() || undefined,
      defaultLanguage: String(defaultLanguageInput.value || '').trim() || undefined,
      timezone: String(timezoneInput.value || '').trim(),
      currencyCode: String(currencyCodeInput.value || '').trim() || undefined,
      isActive: activeInput.value === 'true',
      otpLoginEnabled: otpInput.value==='true'
    };

  }

  function basicMode(){
    setupHost.hidden=true;
    tabs.hidden=false;
    profilePanes.forEach((pane,i)=>original[i].after(pane));
    shortTitleInput.required=typeInput.required=false;
    codeInput.placeholder='Leave blank to generate';
    wizardPrevBtn.hidden=wizardNextBtn.hidden=false;
    setWizardStep(1);
  }
  function restoreProfile(values){
    const inputs={code:codeInput,title:titleInput,legalName:legalNameInput,tagline:taglineInput,logoUrl:logoUrlInput,
      faviconUrl:faviconUrlInput,primaryColor:primaryColorInput,secondaryColor:secondaryColorInput,accentColor:accentColorInput,
      defaultLanguage:defaultLanguageInput,timezone:timezoneInput,currencyCode:currencyCodeInput,pdfWatermarkText:pdfWatermarkInput};
    for(const [key,el] of Object.entries(inputs))if(values[key]!=null)el.value=values[key];
    otpInput.value=String(values.otpLoginEnabled??false);
    activeInput.value=String(values.isActive??true);
    themeJsonInput.value=values.unfinishedTheme??JSON.stringify(values.themeJson||{},null,2);
    for(const [input,picker] of [[primaryColorInput,primaryColorPicker],[secondaryColorInput,secondaryColorPicker],[accentColorInput,accentColorPicker]])picker.value=input.value;
    inferPresetFromColors();
    setLogoPreview(logoUrlInput.value);
  }
  async function fullMode(){
    if(!canOnboard||institutionIdInput.value||!setupHost.hidden)return;
    opening=true;
    function mount(){
      byId('setupIdentity').append(step1Pane);
      byId('setupBranding').append(step2Pane);
      for(const pane of profilePanes)pane.classList.remove('hidden');
    }
    setupHost.hidden=false;tabs.hidden=true;step3Pane.classList.add('hidden');
    saveBtn.classList.add('hidden');wizardPrevBtn.hidden=wizardNextBtn.hidden=true;
    shortTitleInput.required=typeInput.required=true;
    codeInput.placeholder='Leave blank to generate';
    try{
      if(!setup)setup=await window.attachInstitutionSetup(setupHost,{
        mount,read:readProfile,restore:restoreProfile,saved:loadInstitutions,
        validate:i=>i===0?validateStep1(true):validateStep2(),
        canSetup:()=>canSetup,
        created:()=>closeModal(true)
      });
      else mount();
      setup.open();
    }catch(err){basicMode();setModalStatus(err.message,true);}
    finally{opening=false;}
  }
  async function saveInstitution() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setModalStatus(msg, true), readOnlyReason)) return;
    clearValidationUI();
    clearModalErrors();
    if(!institutionIdInput.value&&!codeInput.value.trim())codeInput.value='INST-'+crypto.randomUUID().slice(0,12).toUpperCase();
    const step1Validation = validateStep1();
    if (!step1Validation.ok) {
      setWizardStep(1);
      return setModalStatus(step1Validation.message, true);
    }
    const step2Validation = validateStep2();
    if (!step2Validation.ok) {
      setWizardStep(2);
      return setModalStatus(step2Validation.message, true);
    }
    const payload = {
      ...readProfile(),token:window.GGShell.getSessionToken(),
      institutionId:institutionIdInput.value||undefined,name:nameInput.value.trim(),
      shortTitle:shortTitleInput.value.trim()||undefined,institutionType:typeInput.value||undefined,
      importActivation:activationInput.selectedOptions[0]?.disabled?undefined:activationInput.value,
      enabledBoardIds:boardsLoaded?[...unlistedBoardIds,...selectedEnabledBoardIds()]:undefined
    };

    if (!payload.institutionId && canSetup && setupToggle.checked) {
      const fields = Array.from(setupFields.querySelectorAll('input'));
      const invalid = fields.find(field => !field.checkValidity() || !field.value.trim());
      const setup = Object.fromEntries(fields.map(field => [field.name, field.value.trim()]));
      if (invalid || setup.startDate >= setup.endDate) {
        setWizardStep(3);
        (invalid || fields.find(field => field.name === 'endDate')).focus();
        return setModalStatus(invalid ? invalid.validationMessage || 'Complete all setup fields.' : 'End date must be after start date.', true);
      }
      payload.initialSetup = setup;
    }
    setModalStatus('Saving institution...');
    saveBtn.disabled = true;
    let out;
    try {
      out = await window.GGShell.postJson(window.GGShell.api('/institution/institutions/upsert'), payload);
    } catch {
      return setModalStatus('Could not confirm the save. Refresh the institution list before retrying.', true);
    } finally {
      saveBtn.disabled = false;
    }
    if (!out.ok) {
      applyModalApiErrors(out);
      return setModalStatus(out.error || 'Failed to save institution', true);
    }

    closeModal();
    await loadInstitutions();
    if (payload.initialSetup) setPageStatus('Institution, campus and academic year created. Next, assign an administrator under Users.');
  }

  async function toggleInstitution(institutionId, isActive) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setPageStatus(msg, true), readOnlyReason)) return;
    setPageStatus('Updating institution status...');
    const out = await window.GGShell.patchJson(window.GGShell.api('/institution/institutions/status'), {
      token: window.GGShell.getSessionToken(),
      institutionId,
      isActive
    });
    if (!out.ok) return setPageStatus(out.error || 'Failed to update status', true);
    setPageStatus('Institution status updated.');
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

  if (cardList) {
    cardList.addEventListener('click', async (event) => {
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
  }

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

  document.addEventListener('click',event=>{
    const button=event.target.closest('.inst-ready');
    if(button&&canOnboard)reviewSchool(button.dataset.id);
  });
  addBtn.addEventListener('click', () => openModal(null));
  closeModalBtn.addEventListener('click', closeModal);
  step1Btn.addEventListener('click', () => setWizardStep(1));
  step2Btn.addEventListener('click', () => setWizardStep(2));
  step3Btn.addEventListener('click', () => setWizardStep(3));
  wizardPrevBtn.addEventListener('click', () => setWizardStep(wizardStep - 1));
  wizardNextBtn.addEventListener('click', () => {
    if (wizardStep === 1) {
      const validation = validateStep1();
      if (!validation.ok) {
        setModalStatus(validation.message, true);
        return;
      }
      setModalStatus('', false);
      setWizardStep(2);
      return;
    }
    if (wizardStep === 2) {
      const validation = validateStep2();
      if (!validation.ok) {
        setModalStatus(validation.message, true);
        return;
      }
      setModalStatus('', false);
      setWizardStep(3);
      return;
    }
    setWizardStep(3);
  });
  enabledBoardsInput.addEventListener('change', () => {
    setModalStatus('', false);
  });
  logoUrlInput.addEventListener('input', () => {
    logoUrlInput.classList.remove('input-invalid');
    setLogoPreview(String(logoUrlInput.value || ''));
  });
  if (uploadLogoBtn) uploadLogoBtn.addEventListener('click', uploadInstitutionLogo);
  if (tableViewBtn) tableViewBtn.addEventListener('click', () => {
    preferredResponsiveMode = 'table';
    applyResponsiveViewMode();
  });
  if (cardViewBtn) cardViewBtn.addEventListener('click', () => {
    preferredResponsiveMode = 'card';
    applyResponsiveViewMode();
  });
  saveBtn.addEventListener('click', saveInstitution);
  [codeInput, nameInput, titleInput, shortTitleInput, legalNameInput, taglineInput, logoUrlInput, faviconUrlInput, primaryColorInput, secondaryColorInput, accentColorInput, pdfWatermarkInput, themeJsonInput]
    .forEach((el) => bindValidationCleanup(el, 'input'));
  [defaultLanguageInput, timezoneInput, currencyCodeInput].forEach((el) => bindValidationCleanup(el, 'change'));
  primaryColorPicker.addEventListener('input', () => {
    primaryColorInput.value = String(primaryColorPicker.value || '').toUpperCase();
    inferPresetFromColors();
    setThemeJsonPreset(themePresetInput ? themePresetInput.value : 'CUSTOM');
  });
  secondaryColorPicker.addEventListener('input', () => {
    secondaryColorInput.value = String(secondaryColorPicker.value || '').toUpperCase();
    inferPresetFromColors();
    setThemeJsonPreset(themePresetInput ? themePresetInput.value : 'CUSTOM');
  });
  accentColorPicker.addEventListener('input', () => {
    accentColorInput.value = String(accentColorPicker.value || '').toUpperCase();
    inferPresetFromColors();
    setThemeJsonPreset(themePresetInput ? themePresetInput.value : 'CUSTOM');
  });
  primaryColorInput.addEventListener('change', () => {
    if (/^#[0-9A-Fa-f]{6}$/.test(String(primaryColorInput.value || '').trim())) primaryColorPicker.value = String(primaryColorInput.value).toLowerCase();
    inferPresetFromColors();
    setThemeJsonPreset(themePresetInput ? themePresetInput.value : 'CUSTOM');
  });
  secondaryColorInput.addEventListener('change', () => {
    if (/^#[0-9A-Fa-f]{6}$/.test(String(secondaryColorInput.value || '').trim())) secondaryColorPicker.value = String(secondaryColorInput.value).toLowerCase();
    inferPresetFromColors();
    setThemeJsonPreset(themePresetInput ? themePresetInput.value : 'CUSTOM');
  });
  accentColorInput.addEventListener('change', () => {
    if (/^#[0-9A-Fa-f]{6}$/.test(String(accentColorInput.value || '').trim())) accentColorPicker.value = String(accentColorInput.value).toLowerCase();
    inferPresetFromColors();
    setThemeJsonPreset(themePresetInput ? themePresetInput.value : 'CUSTOM');
  });
  if (themePresetInput) themePresetInput.addEventListener('change', () => applyThemePreset(themePresetInput.value, true));
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });
  window.addEventListener('resize', applyResponsiveViewMode);

  (async () => {
    await window.GGShell.boot();
    decorateCreateButton();
    moveWizardNavToFooter();
    const params=new URLSearchParams(location.search);
    if(params.get('schoolCode'))searchInput.value=params.get('schoolCode');
    await loadBoardOptions();
    await loadInstitutions();
    applyResponsiveViewMode();
    if(canOnboard){
      reviewSchool=window.attachReadiness(byId('readinessHost'),loadInstitutions);
      if(params.has('setup')||params.has('job'))await openModal(null);
      else if(params.has('readiness')&&params.get('institutionId'))await reviewSchool(params.get('institutionId'));
    }
    const edit=rows.find(row=>row.institutionId===params.get('institutionId'));
    if(edit&&params.has('edit'))openModal(edit);
  })();
})();
