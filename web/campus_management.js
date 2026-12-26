(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Campus Management',
    activeNav: 'campus_management',
    includeContextPanel: false,
    contentHtml:
      '<div id="campusSetup"></div>' +
      '<a id="campusInstitutionLink" class="pill hidden" href="./institution_management.html">Back to Institution Management</a>' +
      window.GGShell.templates.adminTableCard({
        heading: 'Campuses',
        addBtnId: 'openCampusCreateBtn',
        addBtnLabel: 'Add Campus',
        filtersHtml: '<select id="campusInstitutionSelect" aria-label="Institution"></select><input id="campusSearchInput" placeholder="Search code/name" /><select id="campusPageSizeInput" aria-label="Records per page"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select><button id="loadCampusesBtn" type="button" class="pill">Load</button><button id="campusPrevBtn" type="button" class="pill">Prev</button><button id="campusNextBtn" type="button" class="pill">Next</button>',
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
                '<label>Campus name *<input id="campusNameInput" required maxlength="120" placeholder="Main Campus" /></label>' +
                '<label><span id="codeCaption">Campus code</span><input id="campusCodeInput" maxlength="40" placeholder="Generated when saved" /></label>' +
                '<label>Status<select id="campusActiveInput"><option value="true">Active</option><option value="false">Inactive</option></select></label>' +
                '<label id="stageCampusLabel"><input type="checkbox" id="stageCampus"> Limit sign-in to setup administrators until campus launch</label>' +
              '</div>' +
              '<details id="campusAdvanced"><summary>Advanced settings</summary><div class="admin-form-grid">' +
                '<label>Campus Print Label<input id="campusPrintLabelInput" placeholder="Main Campus" /></label>' +
                '<label>Receipt Prefix<input id="campusReceiptPrefixInput" placeholder="RCPT_MAIN" /></label>' +
                '<label>Certificate Prefix<input id="campusCertificatePrefixInput" placeholder="CERT_MAIN" /></label>' +
              '</div></details>' +
            '</section>' +

            '<section id="campusWizardStep2" class="form-section campus-wizard-step hidden">' +
              '<div class="form-section-title">Address, Contact and Location</div>' +
              '<button id="copyMain" class="pill" type="button" hidden></button>' +
              '<p id="copyResult" role="status"></p>' +
              '<div class="admin-form-grid">' +
                '<label>Country<select id="campusCountryInput"></select></label>' +
                '<label><span id="postalCaption">Postal code</span><input id="campusPostalCodeInput" autocomplete="postal-code" maxlength="20" placeholder="560001" /></label>' +
                '<div id="pinResults" class="access-full" role="status"></div>' +
                '<label>Address Line 1<input id="campusAddressLine1Input" placeholder="Street / Building" /></label>' +
                '<label>Address Line 2<input id="campusAddressLine2Input" placeholder="Area / Landmark" /></label>' +
                '<label>City<input id="campusCityInput" placeholder="Bengaluru" /></label>' +
                '<label>District<input id="campusDistrictInput" maxlength="100" /></label>' +
                '<label>State<select id="campusStateInput"></select></label>' +
                '<label>Contact Phone<input id="campusContactPhoneInput" placeholder="+919999999999" /></label>' +
                '<label>Contact Email<input id="campusContactEmailInput" placeholder="campus@example.com" /></label>' +
                '<label class="access-full">Website URL<input id="campusWebsiteUrlInput" placeholder="https://campus.example.com" /></label>' +
                '<div class="access-full"><span id="mapCaption">Campus location</span>' +
                  '<div class="campus-map-toolbar">' +
                    '<button id="campusCenterFromCoordsBtn" type="button" class="pill">Show map</button>' +
                    '<a id="campusExternalMap" class="pill" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/">Open OpenStreetMap</a>' +
                    '<button id="campusUseCurrentLocationBtn" type="button" class="pill">Use Current Location</button>' +
                  '</div>' +
                  '<div id="campusMapWrap" class="campus-map-wrap" hidden></div>' +
                  '<div id="campusMapHint" class="context-meta" role="status"></div>' +
                  '<details id="manualLocation"><summary>View or enter coordinates</summary><div class="admin-form-grid">' +
                    '<label>Latitude<input id="campusLatitudeInput" type="number" step="0.0000001" /></label>' +
                    '<label>Longitude<input id="campusLongitudeInput" type="number" step="0.0000001" /></label>' +
                  '</div></details>' +
                '</div>' +
              '</div>' +
            '</section>' +

            '<section id="campusWizardStep3" class="form-section campus-wizard-step hidden">' +
              '<div class="form-section-title">Course Enablement</div>' +
              '<div class="admin-form-grid">' +
                '<label class="access-full"><span id="yearCaption">Academic year</span><select id="campusAcademicYearInput"></select></label>' +
                '<div class="access-full"><label>Boards<select id="boardMode"><option value="inherit">Use institution boards</option><option value="choose">Choose campus boards</option></select></label>' +
                  '<div id="campusBoards" class="board-checklist" role="group" aria-label="Campus boards"></div></div>' +
                '<div class="access-full">Courses and sections' +
                  '<div id="campusCourseSectionsInput" class="course-sections-grid" role="group" aria-label="Sections by Course"></div>' +
                  '<div class="context-meta">Sections are optional. Save new courses before adding sections or assigning staff.</div>' +
                '</div>' +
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
      }) +
      window.GGShell.templates.adminModal({
        id: 'campusSectionsModal',
        titleId: 'campusSectionsModalTitle',
        title: 'Campus Sections',
        bodyHtml:
          '<input id="campusSectionsCampusIdInput" type="hidden" />' +
          '<div class="form-section"><div class="form-section-title">Class Sections & Staff Assignment</div>' +
            '<div class="admin-filters">' +
              '<select id="campusSectionsYearFilter"></select>' +
              '<select id="campusSectionsCourseFilter"></select>' +
              '<input id="campusSectionsSearchFilter" placeholder="Search course/section" />' +
              '<button id="campusSectionsLoadBtn" type="button" class="pill">Load</button>' +
              '<button id="campusSectionsAddBtn" type="button" class="pill">Add Section</button>' +
            '</div>' +
            '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Course</th><th>Section</th><th>Class Teacher</th><th>Class Coordinator</th><th>Active</th><th>Actions</th></tr></thead><tbody id="campusSectionsTableBody"></tbody></table></div>' +
          '</div>' +
          '<p id="campusSectionsStatus" class="msg"></p>',
        saveBtnId: 'noopCampusSectionsSaveBtn',
        closeBtnId: 'closeCampusSectionsModalBtn',
        actionsHtml: '<button id="closeCampusSectionsModalBtn" type="button" class="pill">Close</button>'
      }) +
      window.GGShell.templates.adminModal({
        id: 'campusSectionEditorModal',
        titleId: 'campusSectionEditorTitle',
        title: 'Add Section',
        bodyHtml:
          '<input id="campusSectionEditorIdInput" type="hidden" />' +
          '<div class="form-section"><div class="form-section-title">Section Details</div>' +
            '<div class="admin-form-grid">' +
              '<label>Academic Year<select id="campusSectionEditorAcademicYearInput"></select></label>' +
              '<label>Course<select id="campusSectionEditorCourseInput"></select></label>' +
              '<label>Section code<input id="sectionCode" maxlength="20" placeholder="C"></label>' +
              '<label>Section name<input id="sectionTitle" maxlength="80" placeholder="Sunflower"></label>' +
              '<label>Display name<input id="campusSectionEditorNameInput" maxlength="80" placeholder="2C - 2nd Sunflower"></label>' +
              '<label>Capacity<input id="sectionSeats" type="number" min="1" max="10000" placeholder="No limit"></label>' +
              '<label>Sort Order<input id="campusSectionEditorSortInput" type="number" min="1" max="9999" value="100" /></label>' +
              '<label>Active<select id="campusSectionEditorActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
            '</div>' +
          '</div>' +
          '<p id="campusSectionEditorStatus" class="msg"></p>',
        saveBtnId: 'saveCampusSectionEditorBtn',
        closeBtnId: 'closeCampusSectionEditorBtn'
      }) +
      window.GGShell.templates.adminModal({
        id: 'campusSectionAssignModal',
        titleId: 'campusSectionAssignTitle',
        title: 'Assign Class Staff',
        bodyHtml:
          '<input id="campusSectionAssignIdInput" type="hidden" />' +
          '<div class="form-section"><div class="form-section-title">Assignment Context</div>' +
            '<p id="campusSectionAssignSummary" class="context-meta"></p>' +
            '<div class="admin-form-grid">' +
              '<label class="access-full">Section Staff Assignment' +
                '<div id="campusSectionAssignmentRows" class="section-assignment-rows"></div>' +
              '</label>' +
              '<label>Valid From<input id="campusSectionAssignValidFromInput" type="date" /></label>' +
              '<label>Valid To<input id="campusSectionAssignValidToInput" type="date" /></label>' +
              '<label class="access-full">Remarks<input id="campusSectionAssignRemarksInput" placeholder="Optional notes" /></label>' +
            '</div>' +
          '</div>' +
          '<p id="campusSectionAssignStatus" class="msg"></p>',
        saveBtnId: 'saveCampusSectionAssignBtn',
        closeBtnId: 'closeCampusSectionAssignBtn'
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
  cardWrap.innerHTML = '<div id="campusesCardList" class="responsive-card-grid"></div>';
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
  const districtInput=document.getElementById('campusDistrictInput');
  const copyMain=document.getElementById('copyMain');
  const copyResult=document.getElementById('copyResult');
  const pinResults=document.getElementById('pinResults');
  let primary,lookupVersion=0,pinTimer,stateVersion=0;
  for(const [id,hint] of [
    ['codeCaption','Leave blank for an automatic code, or enter a unique code for this institution.'],
    ['postalCaption','For India, enter six digits to see suggested locations. Confirm the city and district before saving.'],
    ['mapCaption','Choose a point on the map. Use current location only when you are at the campus.'],
    ['yearCaption','Courses and sections apply to the selected academic year. Other years are unchanged.']
  ]){
    const caption=document.getElementById(id);
    caption.append(window.GGShell.helpButton(caption.textContent,hint));
  }
  const boardMode=document.getElementById('boardMode');
  const campusBoards=document.getElementById('campusBoards');
  let boardsChanged=false, coursesChanged=false, structureReady=false;
  function showBoardOptions(ids){
    boardsChanged=false;
    boardMode.value=Array.isArray(ids)?'choose':'inherit';
    const school=institutions.find(i=>i.institutionId===selectedInstitutionId());
    campusBoards.innerHTML=(school?.enabledBoardIds||[]).map((id,i)=>
      `<label class="board-check-item"><input type="checkbox" value="${escapeHtml(id)}" ${ids?.includes(id)?'checked':''}><span>${escapeHtml(school.enabledBoardNames[i])}</span></label>`).join('') ||
      'No boards enabled for this institution.';
    campusBoards.hidden=boardMode.value==='inherit';
  }
  boardMode.onchange=()=>{boardsChanged=true;campusBoards.hidden=boardMode.value==='inherit';};
  campusBoards.onchange=()=>{boardsChanged=true;};
  const courseSectionsInput = document.getElementById('campusCourseSectionsInput');
  const campusMapWrap = document.getElementById('campusMapWrap');
  const centerFromCoordsBtn = document.getElementById('campusCenterFromCoordsBtn');
  const useCurrentLocationBtn = document.getElementById('campusUseCurrentLocationBtn');

  const sectionsModal = document.getElementById('campusSectionsModal');
  const sectionsModalTitle = document.getElementById('campusSectionsModalTitle');
  const sectionsModalCloseBtn = document.getElementById('closeCampusSectionsModalBtn');
  const sectionsCampusIdInput = document.getElementById('campusSectionsCampusIdInput');
  const sectionsYearFilter = document.getElementById('campusSectionsYearFilter');
  const sectionsCourseFilter = document.getElementById('campusSectionsCourseFilter');
  const sectionsSearchFilter = document.getElementById('campusSectionsSearchFilter');
  const sectionsLoadBtn = document.getElementById('campusSectionsLoadBtn');
  const sectionsAddBtn = document.getElementById('campusSectionsAddBtn');
  const sectionsTableBody = document.getElementById('campusSectionsTableBody');
  const sectionsStatusEl = document.getElementById('campusSectionsStatus');

  const sectionEditorModal = document.getElementById('campusSectionEditorModal');
  const sectionEditorTitle = document.getElementById('campusSectionEditorTitle');
  const sectionEditorCloseBtn = document.getElementById('closeCampusSectionEditorBtn');
  const sectionEditorSaveBtn = document.getElementById('saveCampusSectionEditorBtn');
  const sectionEditorIdInput = document.getElementById('campusSectionEditorIdInput');
  const sectionEditorAcademicYearInput = document.getElementById('campusSectionEditorAcademicYearInput');
  const sectionEditorCourseInput = document.getElementById('campusSectionEditorCourseInput');
  const sectionEditorNameInput = document.getElementById('campusSectionEditorNameInput');
  const sectionEditorSortInput = document.getElementById('campusSectionEditorSortInput');
  const sectionEditorActiveInput = document.getElementById('campusSectionEditorActiveInput');
  const sectionEditorStatusEl = document.getElementById('campusSectionEditorStatus');

  const sectionAssignModal = document.getElementById('campusSectionAssignModal');
  const sectionAssignCloseBtn = document.getElementById('closeCampusSectionAssignBtn');
  const sectionAssignSaveBtn = document.getElementById('saveCampusSectionAssignBtn');
  const sectionAssignIdInput = document.getElementById('campusSectionAssignIdInput');
  const sectionAssignSummary = document.getElementById('campusSectionAssignSummary');
  const sectionAssignmentRows = document.getElementById('campusSectionAssignmentRows');
  const sectionAssignValidFromInput = document.getElementById('campusSectionAssignValidFromInput');
  const sectionAssignValidToInput = document.getElementById('campusSectionAssignValidToInput');
  const sectionAssignRemarksInput = document.getElementById('campusSectionAssignRemarksInput');
  const sectionAssignStatusEl = document.getElementById('campusSectionAssignStatus');

  let page = 1;
  let pageSize = 10;
  let totalPages = 1;
  let rows = [];
  let institutions = [];
  let courseOptions = [];
  let academicYearOptions = [];
  let countryOptions = [];
  let stateOptions = [];
  let enabledCourseDraftSet = new Set();
  let campusesViewMode = 'table';
  let preferredResponsiveMode = '';
  let canManage = false;
  let wizardStep = 1;
  let campusMap = null;
  let campusMapMarker = null;
  let courseSectionDraft = {};
  let activeModalCampusId = '';
  let sectionRows = [];
  let teacherRows = [];
  let assignmentComposer = null;

  const readOnlyReason = 'View-only access. You can view campuses but cannot add or modify.';
  const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/;
  const PREFIX_PATTERN = /^[A-Za-z0-9_-]{1,20}$/;

  function setStatus(text, isError) {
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

  function setSectionsStatus(text, isError) {
    if (!sectionsStatusEl) return;
    sectionsStatusEl.textContent = String(text || '');
    sectionsStatusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setSectionEditorStatus(text, isError) {
    if (!sectionEditorStatusEl) return;
    sectionEditorStatusEl.textContent = String(text || '');
    sectionEditorStatusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setSectionAssignStatus(text, isError) {
    if (!sectionAssignStatusEl) return;
    sectionAssignStatusEl.textContent = String(text || '');
    sectionAssignStatusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function token() {
    return String(window.GGShell.getSessionToken() || '').trim();
  }

  function buildQuery(params) {
    const q = new URLSearchParams();
    Object.keys(params || {}).forEach((key) => {
      const value = params[key];
      if (value === undefined || value === null || value === '') return;
      q.set(key, String(value));
    });
    return q.toString();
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
          `<div class="responsive-card-actions">${actionHtml}${window.GGShell.academicStructure(selectedInstitutionId(),row.campusId)}</div>` +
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
    if(wizardStep===2){
      updateMapLink();
      if(campusMap)campusMap.invalidateSize();
      else if(!mapFrame)void showMap();
    }
    else resetMap();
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
    if(el?.closest('details'))el.closest('details').open=true;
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
    if (!latRaw || !lngRaw) return null;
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
    if (name.length<2) {
      markInvalid(nameInput);
      return { ok: false, message: 'Enter a campus name with at least two characters.' };
    }
    if ((code||activeModalCampusId)&&!CODE_PATTERN.test(code)) {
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
    if(selectedCountryCode()==='IN'&&postalCodeInput.value.trim()&&!/^[1-9]\d{5}$/.test(postalCodeInput.value.trim())){
      markInvalid(postalCodeInput);
      return {ok:false,message:'Enter a six-digit PIN code.'};
    }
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
    if (coursesChanged && !selectedAcademicYearId()) {
      if (academicYearInput) markInvalid(academicYearInput);
      return { ok: false, message: 'Select an academic year.' };
    }
    return { ok: true };
  }


  function renderAcademicYearOptions() {
    if (!academicYearInput) return;
    if (!academicYearOptions.length) {
      academicYearInput.innerHTML = '<option value="">No academic years configured</option>';
      return;
    }
    academicYearInput.innerHTML = academicYearOptions
      .map((item) => `<option value="${item.academicYearId}">${escapeHtml(item.displayName)}</option>`)
      .join('');
    const params=new URLSearchParams(location.search);
    const requested=params.get('institutionId')===selectedInstitutionId()?params.get('academicYearId'):null;
    const now=new Date();
    const today=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
    const matching=academicYearOptions.filter(y=>y.startDate&&y.endDate&&y.startDate.slice(0,10)<=today&&today<=y.endDate.slice(0,10));
    const current=academicYearOptions.find(y=>y.academicYearId===requested)||academicYearOptions.find(y=>y.isCurrent)||
      (matching.length===1?matching[0]:academicYearOptions.length===1?academicYearOptions[0]:null);
    if(current)academicYearInput.value=current.academicYearId;
    else {academicYearInput.add(new Option('Choose academic year',''),0);academicYearInput.value='';}
  }

  function renderCourseOptions() {
    if (!courseSectionsInput) return;
    if(!selectedAcademicYearId()){
      courseSectionsInput.textContent=academicYearOptions.length?'Choose an academic year to see courses and sections.':'Set up an academic year before adding courses and sections.';
      return;
    }
    if (!courseOptions.length) {
      courseSectionsInput.innerHTML = '<div class="board-empty">No institution courses configured</div>';
      return;
    }

    courseSectionsInput.innerHTML =
      '<div class="course-setup-table">' +
      '<div class="course-setup-head"><span>Course</span><span>Enabled</span><span>Sections</span><span>Section Level</span></div>' +
      courseOptions.map((item) => {
      const code = String(item.code || '').trim();
      const name = String(item.name || '').trim();
      const label = code ? `${code} • ${name}` : name;
      const courseId = String(item.id || '');
      const names = parseSectionNames(courseSectionDraft[courseId] || []);
      const count = names.length;
      const value = count ? `${count} section(s): ${formatSectionNames(names)}` : 'No sections defined';
      const isEnabled = enabledCourseDraftSet.has(courseId);
      const canOpenSections = isEnabled && Boolean(activeModalCampusId);
      const actionDisabledAttr = canOpenSections ? '' : 'disabled';
      const actionClass = canOpenSections ? '' : ' disabled';
      const actionTitle = !isEnabled
        ? 'Enable this course first'
        : (!activeModalCampusId ? 'Save campus first, then configure section-level assignments' : 'Open section-level setup');
      return `
        <div class="course-setup-row" data-course-id="${escapeHtml(courseId)}">
          <div class="course-setup-name">${escapeHtml(label)}</div>
          <label class="course-setup-toggle">
            <input type="checkbox" data-course-id="${escapeHtml(courseId)}" ${isEnabled ? 'checked' : ''} />
            <span>Enabled</span>
          </label>
          <div class="course-setup-sections-readonly" data-course-id="${escapeHtml(courseId)}" title="${escapeHtml(value)}">${escapeHtml(value)}</div>
          <button type="button" class="pill course-setup-action${actionClass}" data-course-action="manage-sections" data-course-id="${escapeHtml(courseId)}" ${actionDisabledAttr} title="${escapeHtml(actionTitle)}">Manage Sections & Staff</button>
        </div>
      `;
      }).join('') +
      '</div>';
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
    stateInput.replaceChildren(new Option('Select state',''));
    for(const row of stateOptions)stateInput.add(new Option(row.code?row.code+' • '+row.name:row.name,row.name));
  }

  function selectedEnabledCourseIds() {
    const fromSections = Object.keys(courseSectionDraft || {}).filter((courseId) => {
      const names = parseSectionNames((courseSectionDraft || {})[courseId] || '');
      return names.length > 0;
    });
    return Array.from(new Set(Array.from(enabledCourseDraftSet.values()).concat(fromSections)));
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
    const nextSections = {};
    const nextEnabled = new Set();
    Array.from(courseSectionsInput.querySelectorAll('.course-setup-row[data-course-id]')).forEach((rowEl) => {
      const courseId = String(rowEl.getAttribute('data-course-id') || '').trim();
      if (!courseId) return;
      const checkbox = rowEl.querySelector('input[type="checkbox"][data-course-id]');
      const isEnabled = Boolean(checkbox && checkbox.checked);
      if (isEnabled) nextEnabled.add(courseId);
      const names = isEnabled ? parseSectionNames((courseSectionDraft || {})[courseId] || []) : [];
      nextSections[courseId] = names;
    });
    courseSectionDraft = nextSections;
    enabledCourseDraftSet = nextEnabled;
  }

  function renderCourseSectionsEditor() {
    if (!courseSectionsInput) return;
    renderCourseOptions();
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
    selectedCourses.forEach((courseId) => {
      if (!sectionsByCourse[courseId]) sectionsByCourse[courseId] = [];
    });
    enabledCourseDraftSet = selectedCourses;
    courseSectionDraft = sectionsByCourse;
    renderCourseSectionsEditor();
  }

  async function openSectionsFromCourseRow(courseId) {
    const cleanCourseId = String(courseId || '').trim();
    if (!cleanCourseId) return;
    if (!activeModalCampusId) {
      setModalStatus('Save campus first, then configure section-level staff assignments.', true);
      return;
    }
    sectionsCampusIdInput.value = String(activeModalCampusId);
    sectionsModalTitle.textContent = `Sections • ${String(nameInput.value || 'Campus')}`;
    renderSectionsFilters();
    if (sectionsCourseFilter) sectionsCourseFilter.value = cleanCourseId;
    if (sectionsYearFilter && selectedAcademicYearId()) sectionsYearFilter.value = selectedAcademicYearId();
    setSectionsStatus('');
    sectionsModal.classList.remove('hidden');
    await loadSections();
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
    updateMapLink();
  }

  function loadLeafletAssets() {
    return new Promise((resolve) => {
      if (window.L && window.L.map) return resolve(true);

      let cssHref = './leaflet.css';
      let jsSrc = './leaflet.js';
      // DEV_ONLY
      if (!window.GG_CONFIG?.nativeApp) {
        cssHref='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        jsSrc='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      }
      // END_DEV_ONLY

      if (!document.querySelector('link[data-campus-leaflet="1"]')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = window.GGAsset?.(cssHref)||cssHref;
        link.setAttribute('data-campus-leaflet', '1');
        document.head.appendChild(link);
      }

      const existingScript = document.querySelector('script[data-campus-leaflet="1"]');
      if(existingScript)return resolve(false);

      const script = document.createElement('script');
      script.src = window.GGAsset?.(jsSrc)||jsSrc;
      script.async = true;
      script.setAttribute('data-campus-leaflet', '1');
      script.onload = () => resolve(Boolean(window.L && window.L.map));
      script.onerror = () => {script.remove();resolve(false);};
      document.body.appendChild(script);
    });
  }

  const externalMap=document.getElementById('campusExternalMap');
  const mapHint=document.getElementById('campusMapHint');
  let mapFrame,frameTimer;
  // DEV_ONLY
  const mapOrigin=new URL(window.GG_CONFIG.API_ROOT,location.href).origin;
  function sendCenter(){
    mapFrame?.contentWindow?.postMessage({type:'center',...parseCoords()},mapOrigin);
  }
  window.addEventListener('message',event=>{
    if(!mapFrame||event.source!==mapFrame.contentWindow||event.origin!==mapOrigin)return;
    const {type,latitude,longitude}=event.data||{};
    if(type==='ready'){
      clearTimeout(frameTimer);
      sendCenter();
      centerFromCoordsBtn.disabled=false;
      mapHint.textContent='Select a point on the map to set the coordinates.';
    }else if(type==='unavailable')resetMap(true);
    else if(type==='selected'&&Number.isFinite(latitude)&&Number.isFinite(longitude)&&
      Math.abs(latitude)<=90&&Math.abs(longitude)<=180)setLatLngInputs(latitude,longitude);
  });
  // END_DEV_ONLY
  let mapVersion=0;
  function updateMapLink(){
    const point=parseCoords();
    externalMap.href='https://www.openstreetmap.org/'+(point?
      '?mlat='+point.latitude+'&mlon='+point.longitude+'#map=16/'+point.latitude+'/'+point.longitude:'');
    externalMap.textContent=point?'View location on OpenStreetMap':'Open OpenStreetMap';
  }
  function resetMap(unavailable=false){
    mapVersion++;
    clearTimeout(frameTimer);
    mapFrame?.remove();
    mapFrame=null;
    campusMap?.remove();
    campusMap=campusMapMarker=null;
    campusMapWrap.hidden=true;
    centerFromCoordsBtn.hidden=false;
    centerFromCoordsBtn.disabled=false;
    centerFromCoordsBtn.textContent=unavailable?'Retry map':'Center from coordinates';
    mapHint.textContent=(unavailable?'Map unavailable. ':'')+'Enter coordinates or use your current location while on campus.';
    updateMapLink();
  }
  async function showMap(){
    const point=parseCoords();
    if((campusMap||mapFrame)&&!point&&(latitudeInput.value||longitudeInput.value)){
      mapHint.textContent='Enter both a valid latitude and longitude.';
      return;
    }
    if(campusMap){
      if(point)setMapMarker(point.latitude,point.longitude,true);
      else mapHint.textContent='Select a point on the map or enter coordinates.';
      return;
    }
    const version=mapVersion;
    centerFromCoordsBtn.disabled=true;
    centerFromCoordsBtn.textContent='Center from coordinates';
    mapHint.textContent='Loading map…';
    // DEV_ONLY
    if(location.protocol==='file:'&&!window.GG_CONFIG.nativeApp){
      if(mapFrame){sendCenter();centerFromCoordsBtn.disabled=false;mapHint.textContent='Select a point on the map.';return;}
      if(!/^https?:$/.test(new URL(mapOrigin).protocol))return resetMap(true);
      mapFrame=document.createElement('iframe');
      mapFrame.title='Choose campus location';
      mapFrame.src=mapOrigin+'/campus-map/';
      campusMapWrap.hidden=false;
      campusMapWrap.replaceChildren(mapFrame);
      frameTimer=setTimeout(()=>resetMap(true),8000);
      return;
    }
    // END_DEV_ONLY
    try{
      const loaded=await Promise.race([loadLeafletAssets(),new Promise(resolve=>setTimeout(()=>resolve(false),8000))]);
      if(version!==mapVersion)return;
      if(!loaded)return resetMap(true);
      campusMapWrap.hidden=false;
      const map=campusMap=window.L.map(campusMapWrap).setView(point?[point.latitude,point.longitude]:[22,79],point?16:4);
      const tiles=window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        maxZoom:19,referrerPolicy:'origin',
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'
      });
      tiles.once('tileerror',()=>{if(version===mapVersion)resetMap(true);});
      tiles.addTo(map);
      if(point)setMapMarker(point.latitude,point.longitude,false);
      map.on('click',event=>{
        const {lat,lng}=event.latlng.wrap();
        setLatLngInputs(lat,lng);
        setMapMarker(lat,lng,false);
      });
      centerFromCoordsBtn.disabled=false;
      centerFromCoordsBtn.textContent='Center from coordinates';
      mapHint.textContent='Select a point on the map to set the coordinates.';
    }catch{if(version===mapVersion)resetMap(true);}
  }

  function useCurrentLocation() {
    const version=mapVersion;
    if (!navigator.geolocation) {
      setModalStatus('Geolocation is not supported by your browser.', true);
      return;
    }
    setModalStatus('Fetching current location...');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if(version!==mapVersion)return;
        const lat = Number(position.coords.latitude || 0);
        const lng = Number(position.coords.longitude || 0);
        setLatLngInputs(lat, lng);
        // DEV_ONLY
        if(mapFrame)sendCenter();
        // END_DEV_ONLY
        if (campusMap) {
          campusMap.setView([lat, lng], 16);
          setMapMarker(lat, lng, false);
        }
        setModalStatus('');
      },
      () => {
        if(version===mapVersion)setModalStatus('Unable to fetch current location.', true);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  async function openModal(row) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    const isEdit = Boolean(row && row.campusId);
    activeModalCampusId = isEdit ? String(row.campusId || '') : '';
    clearSuggestions();
    copyResult.textContent='';
    document.getElementById('campusAdvanced').open=false;
    document.getElementById('manualLocation').open=false;
    copyMain.hidden=!primary||primary.id===activeModalCampusId;
    if(!copyMain.hidden)copyMain.textContent='Fill blank address and contacts from '+primary.name;
    districtInput.value=row?.district||'';
    renderAcademicYearOptions();
    modalTitle.textContent = isEdit ? 'Edit Campus' : 'Add Campus';
    campusIdInput.value = isEdit ? String(row.campusId) : '';
    document.getElementById('stageCampusLabel').hidden=isEdit;
    document.getElementById('stageCampus').checked=false;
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
    showBoardOptions(row?.boardIds);
    structureReady=!isEdit;
    coursesChanged=false;
    applyCourseStructure(isEdit ? row.enabledCourseIds : [], isEdit ? row.courseSections : []);
    if (isEdit && selectedAcademicYearId()) await loadCampusCourseStructure(activeModalCampusId);

    clearValidationUI();
    clearModalErrors();
    setModalStatus('', false);
    setWizardStep(1);
    modal.classList.remove('hidden');
  }

  function closeModal() {
    clearSuggestions();
    resetMap();
    modal.classList.add('hidden');
    clearModalErrors();
    setModalStatus('', false);
    activeModalCampusId = '';
  }

  function selectedSectionsCampusId() {
    return String(sectionsCampusIdInput && sectionsCampusIdInput.value ? sectionsCampusIdInput.value : '').trim();
  }

  function selectedSectionsAcademicYearId() {
    return String(sectionsYearFilter && sectionsYearFilter.value ? sectionsYearFilter.value : '').trim();
  }

  function selectedSectionsCourseId() {
    return String(sectionsCourseFilter && sectionsCourseFilter.value ? sectionsCourseFilter.value : '').trim();
  }

  function renderSectionsFilters() {
    if (sectionsYearFilter) {
      const yearOptions = ['<option value="">All Academic Years</option>']
        .concat(academicYearOptions.map((item) => `<option value="${item.academicYearId}">${escapeHtml(item.displayName || item.yearCode || '')}</option>`));
      sectionsYearFilter.innerHTML = yearOptions.join('');
      const current = academicYearOptions.find((x) => x.isCurrent);
      if (current) sectionsYearFilter.value = String(current.academicYearId || '');
    }
    if (sectionsCourseFilter) {
      const courseOpts = ['<option value="">All Courses</option>']
        .concat(courseOptions.map((item) => {
          const label = item.code ? `${item.code} • ${item.name}` : item.name;
          return `<option value="${item.id}">${escapeHtml(label)}</option>`;
        }));
      sectionsCourseFilter.innerHTML = courseOpts.join('');
    }
    if (sectionEditorAcademicYearInput) {
      sectionEditorAcademicYearInput.innerHTML = academicYearOptions
        .map((item) => `<option value="${item.academicYearId}">${escapeHtml(item.displayName || item.yearCode || '')}</option>`)
        .join('');
    }
    if (sectionEditorCourseInput) {
      sectionEditorCourseInput.innerHTML = courseOptions
        .map((item) => {
          const label = item.code ? `${item.code} • ${item.name}` : item.name;
          return `<option value="${item.id}">${escapeHtml(label)}</option>`;
        })
        .join('');
    }
  }

  function findSectionRow(sectionId) {
    return sectionRows.find((row) => String(row.sectionId || '') === String(sectionId || '')) || null;
  }

  function renderSectionsTable() {
    if (!sectionsTableBody) return;
    sectionsTableBody.innerHTML = '';
    if (!sectionRows.length) {
      sectionsTableBody.innerHTML = '<tr><td colspan="6">No sections found for this campus.</td></tr>';
      return;
    }
    sectionRows.forEach((row) => {
      const courseLabel = row.courseCode ? `${row.courseCode} • ${row.courseName}` : row.courseName;
      const actions = canManage
        ? `<button type="button" class="pill table-action campus-section-edit-btn" data-section-id="${escapeHtml(row.sectionId)}">Edit</button>
           <button type="button" class="pill table-action campus-section-assign-btn" data-section-id="${escapeHtml(row.sectionId)}">Assign Staff</button>`
        : `<button type="button" class="pill table-action readonly-dither" disabled aria-disabled="true">Edit</button>
           <button type="button" class="pill table-action readonly-dither" disabled aria-disabled="true">Assign Staff</button>`;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(courseLabel || '-')}</td>
        <td>${escapeHtml(row.sectionName || '-')}<div class="context-meta">${Number(row.occupied||0)} occupied${row.capacity==null?' · No limit':' · '+Math.max(0,row.capacity-row.occupied)+' of '+Number(row.capacity)+' available'}</div></td>
        <td>${escapeHtml(row.classTeacherName || '-')}</td>
        <td>${escapeHtml(row.classCoordinatorName || '-')}</td>
        <td>${row.isActive ? 'true' : 'false'}</td>
        <td>${actions}</td>
      `;
      sectionsTableBody.appendChild(tr);
    });
  }

  async function loadSections() {
    const tk = token();
    const institutionId = selectedInstitutionId();
    const campusId = selectedSectionsCampusId();
    if (!tk || !institutionId || !campusId) {
      sectionRows = [];
      renderSectionsTable();
      return;
    }
    setSectionsStatus('Loading sections...');
    const out = await window.GGShell.getJson(window.GGShell.api('/academics/sections?' + buildQuery({
      token: tk,
      institutionId,
      campusId,
      academicYearId: selectedSectionsAcademicYearId(),
      courseId: selectedSectionsCourseId(),
      search: String(sectionsSearchFilter && sectionsSearchFilter.value ? sectionsSearchFilter.value : '').trim(),
      page: 1,
      pageSize: 100
    })));
    if (!out || out.ok === false) {
      sectionRows = [];
      renderSectionsTable();
      setSectionsStatus((out && out.error) || 'Failed to load sections', true);
      return;
    }
    sectionRows = Array.isArray(out.rows) ? out.rows : [];
    renderSectionsTable();
    setSectionsStatus('Loaded.');
  }

  async function openSectionsModal(row) {
    if (!row) return;
    sectionsCampusIdInput.value = String(row.campusId || '');
    sectionsModalTitle.textContent = `Sections • ${String(row.name || 'Campus')}`;
    renderSectionsFilters();
    setSectionsStatus('');
    sectionsModal.classList.remove('hidden');
    await loadSections();
  }

  function closeSectionsModal() {
    const shouldRefresh = Boolean(activeModalCampusId && modal && !modal.classList.contains('hidden'));
    const refreshCampusId = activeModalCampusId;
    sectionsModal.classList.add('hidden');
    sectionsCampusIdInput.value = '';
    sectionRows = [];
    renderSectionsTable();
    setSectionsStatus('');
    if (shouldRefresh && refreshCampusId) {
      void loadCampusCourseStructure(refreshCampusId);
    }
  }

  async function loadTeacherRows(force) {
    if (!force && teacherRows.length) return;
    const tk = token();
    const institutionId = selectedInstitutionId();
    const campusId = selectedSectionsCampusId();
    if (!tk || !institutionId || !campusId) return;
    const out = await window.GGShell.getJson(window.GGShell.api('/academics/teacher-candidates?' + buildQuery({
      token: tk,
      institutionId,
      campusId,
      page: 1,
      pageSize: 100
    })));
    if (!out || out.ok === false) {
      teacherRows = [];
      return;
    }
    teacherRows = Array.isArray(out.rows) ? out.rows : [];
  }

  function renderTeacherSelect(selectEl, selectedValue) {
    if (!selectEl) return;
    const options = ['<option value="">Not assigned</option>'];
    teacherRows.forEach((row) => {
      const label = `${row.staffCode || ''} • ${row.fullName || ''}${row.mobileNumber ? ` (${row.mobileNumber})` : ''}`.trim();
      options.push(`<option value="${escapeHtml(row.staffId)}">${escapeHtml(label)}</option>`);
    });
    selectEl.innerHTML = options.join('');
    if (selectedValue) selectEl.value = String(selectedValue);
  }

  function renderDynamicTeacherSelect(selectedValue) {
    const options = ['<option value="">Not assigned</option>'];
    teacherRows.forEach((row) => {
      const label = `${row.staffCode || ''} • ${row.fullName || ''}${row.mobileNumber ? ` (${row.mobileNumber})` : ''}`.trim();
      options.push(`<option value="${escapeHtml(row.staffId)}">${escapeHtml(label)}</option>`);
    });
    return `<select class="section-assignment-staff-select">${options.join('')}</select>`.replace(
      '<select class="section-assignment-staff-select">',
      `<select class="section-assignment-staff-select" data-selected="${escapeHtml(selectedValue || '')}">`
    );
  }

  function setSelectValueFromDataSelected(rootEl) {
    if (!rootEl) return;
    Array.from(rootEl.querySelectorAll('select.section-assignment-staff-select[data-selected]')).forEach((select) => {
      const selected = String(select.getAttribute('data-selected') || '').trim();
      if (selected) select.value = selected;
      select.removeAttribute('data-selected');
    });
  }

  function assignmentKey(softwareRoleId, subjectId) {
    return `${String(softwareRoleId || '').trim()}::${String(subjectId || '').trim() || '-'}`;
  }

  function renderSectionAssignmentRows() {
    if (!sectionAssignmentRows) return;
    if (!assignmentComposer || !Array.isArray(assignmentComposer.roles)) {
      sectionAssignmentRows.innerHTML = '<div class="board-empty">No assignment policy configured.</div>';
      return;
    }

    const assignedByKey = new Map();
    (assignmentComposer.assignments || []).forEach((row) => {
      assignedByKey.set(assignmentKey(row.softwareRoleId, row.institutionSubjectId), row);
    });
    const subjects = Array.isArray(assignmentComposer.subjects) ? assignmentComposer.subjects : [];
    const rowsHtml = [];

    assignmentComposer.roles.forEach((role) => {
      if (role.roleType === 'SUBJECT') {
        if (!subjects.length) {
          rowsHtml.push(
            `<div class="section-assignment-row muted">
              <div class="section-assignment-label">${escapeHtml(role.displayName)} • No subjects mapped to this course</div>
              <div></div>
            </div>`
          );
          return;
        }
        subjects.forEach((subject) => {
          const assigned = assignedByKey.get(assignmentKey(role.softwareRoleId, subject.subjectId));
          rowsHtml.push(
            `<div class="section-assignment-row">
              <div class="section-assignment-label">${escapeHtml(role.displayName)} • ${escapeHtml(subject.subjectName)}</div>
              <div class="section-assignment-input" data-software-role-id="${escapeHtml(role.softwareRoleId)}" data-subject-id="${escapeHtml(subject.subjectId)}">
                ${renderDynamicTeacherSelect(assigned && assigned.staffId ? assigned.staffId : '')}
              </div>
            </div>`
          );
        });
        return;
      }
      const assigned = assignedByKey.get(assignmentKey(role.softwareRoleId, null));
      rowsHtml.push(
        `<div class="section-assignment-row">
          <div class="section-assignment-label">${escapeHtml(role.displayName)}</div>
          <div class="section-assignment-input" data-software-role-id="${escapeHtml(role.softwareRoleId)}" data-subject-id="">
            ${renderDynamicTeacherSelect(assigned && assigned.staffId ? assigned.staffId : '')}
          </div>
        </div>`
      );
    });

    sectionAssignmentRows.innerHTML = rowsHtml.join('') || '<div class="board-empty">No assignment roles enabled for this institution.</div>';
    setSelectValueFromDataSelected(sectionAssignmentRows);
  }

  function collectSectionAssignmentsPayload() {
    if (!sectionAssignmentRows) return [];
    const payload = [];
    Array.from(sectionAssignmentRows.querySelectorAll('.section-assignment-input[data-software-role-id]')).forEach((node) => {
      const softwareRoleId = String(node.getAttribute('data-software-role-id') || '').trim();
      const institutionSubjectId = String(node.getAttribute('data-subject-id') || '').trim();
      const select = node.querySelector('select.section-assignment-staff-select');
      const staffId = String(select && select.value ? select.value : '').trim();
      if (!softwareRoleId) return;
      payload.push({
        softwareRoleId,
        institutionSubjectId: institutionSubjectId || undefined,
        staffId: staffId || undefined
      });
    });
    return payload;
  }

  async function openSectionEditor(sectionId) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setSectionsStatus(msg, true), readOnlyReason)) return;
    const row = sectionId ? findSectionRow(sectionId) : null;
    sectionEditorTitle.textContent = row ? 'Modify Section' : 'Add Section';
    sectionEditorIdInput.value = row ? String(row.sectionId || '') : '';
    renderSectionsFilters();
    sectionEditorAcademicYearInput.value = row ? String(row.academicYearId || '') : selectedSectionsAcademicYearId();
    sectionEditorCourseInput.value = row ? String(row.courseId || '') : selectedSectionsCourseId();
    sectionEditorNameInput.value = row ? String(row.sectionName || '') : '';
    document.getElementById('sectionCode').value=row?.sectionCode||'';
    document.getElementById('sectionTitle').value=row?.sectionTitle||'';
    document.getElementById('sectionSeats').value=row?.capacity??'';
    sectionEditorAcademicYearInput.disabled=sectionEditorCourseInput.disabled=!!row;
    sectionEditorSortInput.value = row ? String(row.sortOrder || 100) : '100';
    sectionEditorActiveInput.value = row && !row.isActive ? 'false' : 'true';
    setSectionEditorStatus('');
    sectionEditorModal.classList.remove('hidden');
  }

  function closeSectionEditor() {
    sectionEditorModal.classList.add('hidden');
    sectionEditorIdInput.value = '';
    setSectionEditorStatus('');
  }

  async function saveSectionEditor() {
    if (!canManage) return setSectionEditorStatus(readOnlyReason, true);
    const institutionId = selectedInstitutionId();
    const campusId = selectedSectionsCampusId();
    const academicYearId = String(sectionEditorAcademicYearInput.value || '').trim();
    const courseId = String(sectionEditorCourseInput.value || '').trim();
    const code=document.getElementById('sectionCode').value.trim();
    const name=document.getElementById('sectionTitle').value.trim();
    const displayName=sectionEditorNameInput.value.trim();
    const seats=document.getElementById('sectionSeats');
    if(!seats.checkValidity())return setSectionEditorStatus('Enter a capacity from 1 to 10,000.',true);
    const sectionName=displayName||name||code;
    if(!name&&!code&&(!sectionId||!displayName))return setSectionEditorStatus('Enter a section code or name.',true);
    const sectionId = String(sectionEditorIdInput.value || '').trim();
    const sortOrder = Number(sectionEditorSortInput.value || 100);
    const isActive = String(sectionEditorActiveInput.value || 'true') === 'true';
    if (!institutionId || !campusId || !academicYearId || !courseId || !sectionName) {
      return setSectionEditorStatus('Academic year, course and section name are required.', true);
    }
    setSectionEditorStatus('Saving section...');
    const out = await window.GGShell.postJson(window.GGShell.api('/academics/sections/upsert'), {
      token: token(),
      institutionId,
      sectionId: sectionId || undefined,
      campusId,
      academicYearId,
      courseId,
      sectionName,
      details:{code,name:name||(!code?displayName:''),displayName,capacity:seats.value?Number(seats.value):undefined},
      sortOrder,
      isActive
    });
    if (!out || out.ok === false) return setSectionEditorStatus((out && out.error) || 'Failed to save section', true);
    closeSectionEditor();
    await loadSections();
  }

  async function openSectionAssign(sectionId) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setSectionsStatus(msg, true), readOnlyReason)) return;
    const row = findSectionRow(sectionId);
    if (!row) return;
    sectionAssignIdInput.value = String(row.sectionId || '');
    sectionAssignSummary.textContent = `${row.courseCode || ''} ${row.courseName || ''} • Section ${row.sectionName || ''} • ${row.academicYearName || ''}`.trim();
    sectionAssignValidFromInput.value = '';
    sectionAssignValidToInput.value = '';
    sectionAssignRemarksInput.value = '';
    if (sectionAssignmentRows) sectionAssignmentRows.innerHTML = '<div class="board-empty">Loading assignment policy...</div>';
    setSectionAssignStatus('Loading assignment policy...');
    const out = await window.GGShell.getJson(window.GGShell.api('/academics/section-assignments/composer?' + buildQuery({
      token: token(),
      institutionId: selectedInstitutionId(),
      sectionId: row.sectionId
    })));
    if (!out || out.ok === false) {
      setSectionAssignStatus((out && out.error) || 'Failed to load assignment', true);
      sectionAssignModal.classList.remove('hidden');
      return;
    }
    teacherRows = Array.isArray(out.teacherCandidates) ? out.teacherCandidates : [];
    assignmentComposer = {
      roles: Array.isArray(out.roles) ? out.roles : [],
      subjects: Array.isArray(out.subjects) ? out.subjects : [],
      assignments: Array.isArray(out.assignments) ? out.assignments : []
    };
    renderSectionAssignmentRows();
    const anyAssignment = (assignmentComposer.assignments || [])[0] || null;
    sectionAssignValidFromInput.value = anyAssignment && anyAssignment.validFrom ? anyAssignment.validFrom : '';
    sectionAssignValidToInput.value = anyAssignment && anyAssignment.validTo ? anyAssignment.validTo : '';
    sectionAssignRemarksInput.value = anyAssignment && anyAssignment.remarks ? anyAssignment.remarks : '';
    setSectionAssignStatus('Loaded.');
    sectionAssignModal.classList.remove('hidden');
  }

  function closeSectionAssign() {
    sectionAssignModal.classList.add('hidden');
    sectionAssignIdInput.value = '';
    assignmentComposer = null;
    if (sectionAssignmentRows) sectionAssignmentRows.innerHTML = '';
    setSectionAssignStatus('');
  }

  async function saveSectionAssign() {
    if (!canManage) return setSectionAssignStatus(readOnlyReason, true);
    const sectionId = String(sectionAssignIdInput.value || '').trim();
    if (!sectionId) return setSectionAssignStatus('Section context is missing', true);
    const assignments = collectSectionAssignmentsPayload();
    setSectionAssignStatus('Saving assignment...');
    const out = await window.GGShell.postJson(window.GGShell.api('/academics/section-assignments/composer/upsert'), {
      token: token(),
      institutionId: selectedInstitutionId(),
      sectionId,
      assignments,
      validFrom: String(sectionAssignValidFromInput.value || '').trim() || undefined,
      validTo: String(sectionAssignValidToInput.value || '').trim() || undefined,
      remarks: String(sectionAssignRemarksInput.value || '').trim() || undefined
    });
    if (!out || out.ok === false) return setSectionAssignStatus((out && out.error) || 'Failed to save assignment', true);
    closeSectionAssign();
    await loadSections();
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
        <td>${escapeHtml(row.code)}</td>
        <td>${escapeHtml(row.name)}</td>
        <td>${escapeHtml(row.city || '-')}</td>
        <td>${escapeHtml(row.contactPhone || row.contactEmail || '-')}</td>
        <td>${row.isActive ? 'true' : 'false'}</td>
        <td>${actionBtn}${window.GGShell.academicStructure(selectedInstitutionId(),row.campusId)}</td>
      `;
      tableBody.appendChild(tr);
    });

    renderCards();
    updatePager(total);
  }

  async function loadInstitutions() {
    institutions=await window.GGShell.loadInstitutionContext(institutionSelect,setStatus);
    if(!institutions.length)addBtn.disabled=true;
    return institutions.length>0;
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
    const validIds = new Set(courseOptions.map((row) => String(row.id || '')));
    const nextDraft = {};
    Object.keys(courseSectionDraft || {}).forEach((courseId) => {
      if (validIds.has(courseId)) nextDraft[courseId] = parseSectionNames(courseSectionDraft[courseId] || '');
    });
    const nextEnabled = new Set();
    enabledCourseDraftSet.forEach((courseId) => {
      if (validIds.has(courseId)) nextEnabled.add(courseId);
    });
    enabledCourseDraftSet = nextEnabled;
    courseSectionDraft = nextDraft;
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
    if(institutionId!==selectedInstitutionId())return;
    academicYearOptions = (out.academicYears||[]).filter(y=>y.isActive!==false);
    renderAcademicYearOptions();
  }

  async function loadCampusCourseStructure(campusId) {
    const institutionId = selectedInstitutionId();
    const academicYearId = selectedAcademicYearId();
    if (!campusId || !institutionId || !academicYearId) return;
    structureReady=false;
    coursesChanged=false;
    setModalStatus('Loading course structure...');
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId,
      campusId,
      academicYearId
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/institution/campuses/course-structure?' + params.toString()));
    if(academicYearId!==selectedAcademicYearId()||campusId!==activeModalCampusId)return;
    structureReady=!!out.ok;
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

  function clearSuggestions(){
    lookupVersion++;
    clearTimeout(pinTimer);
    pinResults.replaceChildren();
  }
  function fillPlace(place){
    if(!cityInput.value.trim())cityInput.value=place.city||'';
    if(!districtInput.value.trim())districtInput.value=place.district||'';
    if(!stateInput.value&&place.state){
      const state=stateOptions.find(s=>s.name.toLowerCase()===place.state.toLowerCase());
      if(state)stateInput.value=state.name;
    }
  }
  postalCodeInput.addEventListener('input',()=>{
    clearSuggestions();
    const pin=postalCodeInput.value.trim(),institutionId=selectedInstitutionId(),version=lookupVersion;
    if(!canManage||selectedCountryCode()!=='IN'||!/^[1-9]\d{5}$/.test(pin))return;
    pinTimer=setTimeout(async()=>{
      const out=await window.GGShell.postJson(window.GGShell.api('/institution/campuses/postal'),
        {token:window.GGShell.getSessionToken(),institutionId,pin});
      if(version!==lookupVersion||institutionId!==selectedInstitutionId())return;
      pinResults.textContent=out.places?.length?'Fill blank fields: ':'No suggestion available. Enter the location manually.';
      for(const place of out.places||[]){
        const button=document.createElement('button');
        button.type='button';button.className='pill';
        button.textContent=[...new Set([place.city,place.district,place.state])].join(', ');
        button.onclick=()=>{fillPlace(place);clearSuggestions();pinResults.textContent='Review the city, district and state before saving.';};
        pinResults.append(button);
      }
    },300);
  });
  copyMain.onclick=()=>{
    if(!canManage||!primary||primary.id===activeModalCampusId)return;
    const country=primary.country?.toLowerCase();
    if(country&&![selectedCountryName().toLowerCase(),selectedCountryCode().toLowerCase()].includes(country)){
      copyResult.textContent='Select '+primary.country+' before copying the address.';
      return;
    }
    clearSuggestions();
    fillPlace(primary);
    for(const [key,input] of Object.entries({addressLine1:addressLine1Input,addressLine2:addressLine2Input,
      postalCode:postalCodeInput,contactPhone:contactPhoneInput,contactEmail:contactEmailInput,websiteUrl:websiteUrlInput})){
      if(!input.value.trim()&&primary[key])input.value=primary[key];
    }
    copyResult.textContent='Review the address and contacts. Existing values and map coordinates were kept.';
  };
  async function loadStateOptions(countryCode, selectedStateName) {
    const ticket=++stateVersion;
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
    if(ticket!==stateVersion)return;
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
    }
  }

  async function loadCampuses() {
    clearSuggestions();
    primary=null;
    const setupHost=document.getElementById('campusSetup');
    setupHost.replaceChildren();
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
    if(institutionId!==selectedInstitutionId())return;
    if (!out.ok) {
      setStatus(out.error || 'Failed to load campuses', true);
      rows = [];
      totalPages = 1;
      renderTable(0);
      return;
    }

    canManage = Boolean(out.canManage);
    primary=canManage?out.primaryCampus:null;
    if(institutionId===selectedInstitutionId())window.mountCampusSetup?.(setupHost,institutionId);
    const school=institutions.find(i=>i.institutionId===institutionId);
    if(school&&Array.isArray(out.boardOptions)){
      school.enabledBoardIds=out.boardOptions.map(b=>b.id);
      school.enabledBoardNames=out.boardOptions.map(b=>b.name);
    }
    window.GGShell.applyReadOnlyState(addBtn, !canManage, readOnlyReason);
    window.GGShell.applyReadOnlyState(saveBtn, !canManage, readOnlyReason);
    window.GGShell.applyReadOnlyState(sectionsAddBtn, !canManage, readOnlyReason);
    rows = Array.isArray(out.campuses) ? out.campuses : [];
    totalPages = Math.max(1, Number(out.totalPages || 1));
    renderTable(Number(out.total || rows.length || 0));
    setStatus(canManage ? 'Ready.' : 'View-only access.');
  }

  async function saveCampus() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setModalStatus(msg, true), readOnlyReason)) return;
    clearValidationUI();
    clearModalErrors();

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
      code: String(codeInput.value || '').trim().toUpperCase()||undefined,
      name: String(nameInput.value || '').trim(),
      campusPrintLabel: String(campusPrintLabelInput.value || '').trim() || undefined,
      receiptPrefix: String(receiptPrefixInput.value || '').trim().toUpperCase() || undefined,
      certificatePrefix: String(certificatePrefixInput.value || '').trim().toUpperCase() || undefined,
      addressLine1: String(addressLine1Input.value || '').trim() || undefined,
      addressLine2: String(addressLine2Input.value || '').trim() || undefined,
      city: String(cityInput.value || '').trim() || undefined,
      district:districtInput.value.trim(),
      state: String(stateInput.value || '').trim() || undefined,
      postalCode: String(postalCodeInput.value || '').trim() || undefined,
      country: selectedCountryName() || undefined,
      contactPhone: String(contactPhoneInput.value || '').trim() || undefined,
      contactEmail: String(contactEmailInput.value || '').trim() || undefined,
      websiteUrl: String(websiteUrlInput.value || '').trim() || undefined,
      latitude: point ? point.latitude : undefined,
      longitude: point ? point.longitude : undefined,
      isActive: activeInput.value === 'true',
      staged:document.getElementById('stageCampus').checked,
      enabledCourseIds: coursesChanged && structureReady ? selectedEnabledCourseIds() : undefined,
      boardIds: !boardsChanged ? undefined : boardMode.value==='inherit' ? null :
        [...campusBoards.querySelectorAll('input:checked')].map(input=>input.value)
    };

    if (!payload.institutionId) return setModalStatus('Institution is required', true);

    setModalStatus('Saving campus...');
    const out = await window.GGShell.postJson(window.GGShell.api('/institution/campuses/upsert'), payload);
    if (!out.ok) {
      applyModalApiErrors(out);
      return setModalStatus(out.error || 'Failed to save campus', true);
    }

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

  centerFromCoordsBtn.addEventListener('click',showMap);
  for(const field of [latitudeInput,longitudeInput])field.addEventListener('input',updateMapLink);

  useCurrentLocationBtn.addEventListener('click', useCurrentLocation);

  if (courseSectionsInput) {
    courseSectionsInput.addEventListener('change', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) return;
      if (target.type !== 'checkbox' || !target.hasAttribute('data-course-id')) return;
      if(!structureReady){
        target.checked=!target.checked;
        return setModalStatus('Reload the course list before changing courses.',true);
      }
      coursesChanged=true;
      syncCourseSectionDraftFromInputs();
      renderCourseSectionsEditor();
      setModalStatus('', false);
    });
    courseSectionsInput.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const btn = target.closest('[data-course-action="manage-sections"]');
      if (!btn) return;
      const courseId = String(btn.getAttribute('data-course-id') || '').trim();
      if (!courseId) return;
      if (!enabledCourseDraftSet.has(courseId)) {
        setModalStatus('Enable this course first before managing section-level staff assignments.', true);
        return;
      }
      if(coursesChanged)return setModalStatus('Save course changes before managing sections.',true);
      void openSectionsFromCourseRow(courseId);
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
      clearSuggestions();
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

  if (sectionsTableBody) {
    sectionsTableBody.addEventListener('click', async (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const editBtn = target.closest('.campus-section-edit-btn');
      if (editBtn) {
        const sectionId = String(editBtn.getAttribute('data-section-id') || '').trim();
        if (sectionId) await openSectionEditor(sectionId);
        return;
      }
      const assignBtn = target.closest('.campus-section-assign-btn');
      if (assignBtn) {
        const sectionId = String(assignBtn.getAttribute('data-section-id') || '').trim();
        if (sectionId) await openSectionAssign(sectionId);
      }
    });
  }

  if (sectionsModalCloseBtn) sectionsModalCloseBtn.addEventListener('click', closeSectionsModal);
  if (sectionsLoadBtn) sectionsLoadBtn.addEventListener('click', () => { void loadSections(); });
  if (sectionsAddBtn) sectionsAddBtn.addEventListener('click', () => { void openSectionEditor(''); });
  if (sectionsYearFilter) sectionsYearFilter.addEventListener('change', () => { void loadSections(); });
  if (sectionsCourseFilter) sectionsCourseFilter.addEventListener('change', () => { void loadSections(); });
  if (sectionsSearchFilter) {
    sectionsSearchFilter.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') void loadSections();
    });
  }
  if (sectionsModal) {
    sectionsModal.addEventListener('click', (event) => {
      if (event.target === sectionsModal) closeSectionsModal();
    });
  }

  if (sectionEditorSaveBtn) sectionEditorSaveBtn.addEventListener('click', () => { void saveSectionEditor(); });
  if (sectionEditorCloseBtn) sectionEditorCloseBtn.addEventListener('click', closeSectionEditor);
  if (sectionEditorModal) {
    sectionEditorModal.addEventListener('click', (event) => {
      if (event.target === sectionEditorModal) closeSectionEditor();
    });
  }

  if (sectionAssignSaveBtn) sectionAssignSaveBtn.addEventListener('click', () => { void saveSectionAssign(); });
  if (sectionAssignCloseBtn) sectionAssignCloseBtn.addEventListener('click', closeSectionAssign);
  if (sectionAssignModal) {
    sectionAssignModal.addEventListener('click', (event) => {
      if (event.target === sectionAssignModal) closeSectionAssign();
    });
  }

  window.addEventListener('resize', applyResponsiveViewMode);

  (async () => {
    await window.GGShell.boot();
    if(!window.GGShell.canOpen('campus_management'))return;
    const institutionLink=document.getElementById('campusInstitutionLink');
    if(window.GGShell.canOpen('institution_management'))institutionLink.classList.remove('hidden');
    else institutionLink.remove();
    institutionSelect.hidden=['SUPER_ADMIN','CAMPUS_ADMIN'].includes(window.GGShell.getRoleCode());
    decorateCreateButton();
    moveWizardNavToFooter();
    if(window.GGShell.getRoleCode()!=='CAMPUS_ADMIN'){
      await loadCountryOptions();
      await loadStateOptions(selectedCountryCode(), '');
    }else addBtn.classList.add('hidden');
    const hasInstitutions = await loadInstitutions();
    if (hasInstitutions) {
      await loadAcademicYearOptions();
      await loadCourseOptions();
      await loadCampuses();
      const guide=new URLSearchParams(location.search);
      const target=rows.find(r=>r.campusId===guide.get('setupSite'));
      if(canManage&&guide.get('setupStep')==='classes'&&target)await openModal(target);
    } else {
      renderAcademicYearOptions();
      renderCourseOptions();
    }
    applyResponsiveViewMode();
  })();
})();
