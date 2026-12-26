(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Class Sections',
    activeNav: 'class_sections',
    includeContextPanel: false,
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Class & Section Management',
        addBtnId: 'openSectionCreateBtn',
        addBtnLabel: 'Add Section',
        filtersHtml:
          '<select id="classInstitutionSelect" aria-label="Institution"></select>' +
          '<select id="classCampusSelect" aria-label="Campus"></select>' +
          '<select id="classAcademicYearSelect" aria-label="Academic year"></select>' +
          '<select id="classCourseSelect" aria-label="Course"></select>' +
          '<input id="classSearchInput" placeholder="Search course/section" />' +
          '<select id="classPageSizeInput" aria-label="Records per page"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select>' +
          '<button id="loadClassSectionsBtn" type="button" class="pill">Load</button>' +
          '<button id="setupOpen" type="button" class="pill hidden">Set up year</button>' +
          '<button id="classSectionsPrevBtn" type="button" class="pill">Prev</button>' +
          '<button id="classSectionsNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'classSectionsPageMeta',
        tableHeadHtml: '<tr><th>Course</th><th>Section</th><th>Class Teacher</th><th>Class Coordinator</th><th>Active</th><th>Actions</th></tr>',
        tableBodyId: 'classSectionsTableBody',
        statusId: 'classSectionsStatus'
      }) +
      '<div class="staff-view-switch responsive-view-switch">' +
        '<button id="classSectionsTableViewBtn" type="button" class="pill active">Table View</button>' +
        '<button id="classSectionsCardViewBtn" type="button" class="pill">Card View</button>' +
      '</div>' +
      '<article id="classSectionsCardWrap" class="dash-card hidden">' +
        '<div id="classSectionsCardList" class="responsive-card-grid"></div>' +
      '</article>' +
      window.GGYearSetup.modal() +
      window.GGShell.templates.adminModal({
        id: 'sectionEditorModal',
        titleId: 'sectionEditorTitle',
        title: 'Add Section',
        bodyHtml:
          '<input id="sectionEditorIdInput" type="hidden" />' +
          '<div class="form-section"><div class="form-section-title">Section Details</div>' +
            '<div class="admin-form-grid">' +
              '<label>Institution<select id="sectionEditorInstitutionInput"></select></label>' +
              '<label>Campus<select id="sectionEditorCampusInput"></select></label>' +
              '<label>Academic Year<select id="sectionEditorAcademicYearInput"></select></label>' +
              '<label>Course<select id="sectionEditorCourseInput"></select></label>' +
              '<label>Section Name<input id="sectionEditorNameInput" placeholder="A / B / Red / Blue" /></label>' +
              '<label>Sort Order<input id="sectionEditorSortInput" type="number" min="1" max="9999" value="100" /></label>' +
              '<label>Active<select id="sectionEditorActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
            '</div>' +
          '</div>' +
          '<p id="sectionEditorStatus" class="msg"></p>',
        saveBtnId: 'saveSectionEditorBtn',
        closeBtnId: 'closeSectionEditorBtn'
      }) +
      window.GGShell.templates.adminModal({
        id: 'sectionAssignModal',
        titleId: 'sectionAssignTitle',
        title: 'Assign Class Staff',
        bodyHtml:
          '<input id="sectionAssignIdInput" type="hidden" />' +
          '<div class="form-section"><div class="form-section-title">Assignment Context</div>' +
            '<p id="sectionAssignSummary" class="context-meta"></p>' +
            '<div class="admin-form-grid">' +
              '<label>Class Teacher<select id="sectionClassTeacherInput"></select></label>' +
              '<label>Class Coordinator<select id="sectionClassCoordinatorInput"></select></label>' +
              '<label>Valid From<input id="sectionAssignValidFromInput" type="date" /></label>' +
              '<label>Valid To<input id="sectionAssignValidToInput" type="date" /></label>' +
              '<label class="access-full">Remarks<input id="sectionAssignRemarksInput" placeholder="Optional notes" /></label>' +
            '</div>' +
          '</div>' +
          '<p id="sectionAssignStatus" class="msg"></p>',
        saveBtnId: 'saveSectionAssignBtn',
        closeBtnId: 'closeSectionAssignBtn'
      }) +
      window.GGShell.templates.adminModal({
        id: 'sectionPolicyModal',
        titleId: 'sectionPolicyTitle',
        title: 'Section Attendance Policy',
        bodyHtml:
          '<input id="sectionPolicySectionIdInput" type="hidden" />' +
          '<div class="form-section"><div class="form-section-title">Policy Mapping</div>' +
            '<p id="sectionPolicySummary" class="context-meta"></p>' +
            '<div class="admin-form-grid">' +
              '<label>Attendance Policy<select id="sectionPolicyPolicyInput"></select></label>' +
              '<label>Effective From<input id="sectionPolicyEffectiveFromInput" type="date" /></label>' +
              '<label>Active<select id="sectionPolicyActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
            '</div>' +
            '<div class="table-wrap" style="margin-top:12px;">' +
              '<table class="entity-table">' +
                '<thead><tr><th>Effective From</th><th>Policy</th><th>Mode</th><th>Active</th></tr></thead>' +
                '<tbody id="sectionPolicyHistoryBody"><tr><td colspan="4">No history.</td></tr></tbody>' +
              '</table>' +
            '</div>' +
          '</div>' +
          '<p id="sectionPolicyStatus" class="msg"></p>',
        saveBtnId: 'saveSectionPolicyBtn',
        closeBtnId: 'closeSectionPolicyBtn'
      })
  });

  const institutionSelect = document.getElementById('classInstitutionSelect');
  const campusSelect = document.getElementById('classCampusSelect');
  const academicYearSelect = document.getElementById('classAcademicYearSelect');
  const courseSelect = document.getElementById('classCourseSelect');
  const searchInput = document.getElementById('classSearchInput');
  const pageSizeSelect = document.getElementById('classPageSizeInput');
  const loadBtn = document.getElementById('loadClassSectionsBtn');
  const prevBtn = document.getElementById('classSectionsPrevBtn');
  const nextBtn = document.getElementById('classSectionsNextBtn');
  const addBtn = document.getElementById('openSectionCreateBtn');
  const pageMetaEl = document.getElementById('classSectionsPageMeta');
  const statusEl = document.getElementById('classSectionsStatus');
  const tableBody = document.getElementById('classSectionsTableBody');
  const tableWrap = tableBody ? tableBody.closest('.table-wrap') : null;
  const cardWrap = document.getElementById('classSectionsCardWrap');
  const cardList = document.getElementById('classSectionsCardList');
  const tableViewBtn = document.getElementById('classSectionsTableViewBtn');
  const cardViewBtn = document.getElementById('classSectionsCardViewBtn');
  const viewSwitchWrap = document.querySelector('.staff-view-switch.responsive-view-switch');

  window.GGShell.setupTableControls({
    tableWrap,
    pageMeta: pageMetaEl,
    pageSize: pageSizeSelect,
    prevBtn,
    nextBtn,
    viewSwitch: viewSwitchWrap
  });

  const sectionModal = document.getElementById('sectionEditorModal');
  const sectionModalTitle = document.getElementById('sectionEditorTitle');
  const sectionModalStatus = document.getElementById('sectionEditorStatus');
  const sectionModalSaveBtn = document.getElementById('saveSectionEditorBtn');
  const sectionModalCloseBtn = document.getElementById('closeSectionEditorBtn');
  const sectionEditorIdInput = document.getElementById('sectionEditorIdInput');
  const sectionEditorInstitutionInput = document.getElementById('sectionEditorInstitutionInput');
  const sectionEditorCampusInput = document.getElementById('sectionEditorCampusInput');
  const sectionEditorAcademicYearInput = document.getElementById('sectionEditorAcademicYearInput');
  const sectionEditorCourseInput = document.getElementById('sectionEditorCourseInput');
  const sectionEditorNameInput = document.getElementById('sectionEditorNameInput');
  const sectionEditorSortInput = document.getElementById('sectionEditorSortInput');
  const sectionEditorActiveInput = document.getElementById('sectionEditorActiveInput');

  const assignModal = document.getElementById('sectionAssignModal');
  const assignModalStatus = document.getElementById('sectionAssignStatus');
  const assignModalSaveBtn = document.getElementById('saveSectionAssignBtn');
  const assignModalCloseBtn = document.getElementById('closeSectionAssignBtn');
  const sectionAssignIdInput = document.getElementById('sectionAssignIdInput');
  const sectionAssignSummary = document.getElementById('sectionAssignSummary');
  const sectionClassTeacherInput = document.getElementById('sectionClassTeacherInput');
  const sectionClassCoordinatorInput = document.getElementById('sectionClassCoordinatorInput');
  const sectionAssignValidFromInput = document.getElementById('sectionAssignValidFromInput');
  const sectionAssignValidToInput = document.getElementById('sectionAssignValidToInput');
  const sectionAssignRemarksInput = document.getElementById('sectionAssignRemarksInput');
  const policyModal = document.getElementById('sectionPolicyModal');
  const policyModalStatus = document.getElementById('sectionPolicyStatus');
  const policyModalSaveBtn = document.getElementById('saveSectionPolicyBtn');
  const policyModalCloseBtn = document.getElementById('closeSectionPolicyBtn');
  const sectionPolicySectionIdInput = document.getElementById('sectionPolicySectionIdInput');
  const sectionPolicySummary = document.getElementById('sectionPolicySummary');
  const sectionPolicyPolicyInput = document.getElementById('sectionPolicyPolicyInput');
  const sectionPolicyEffectiveFromInput = document.getElementById('sectionPolicyEffectiveFromInput');
  const sectionPolicyActiveInput = document.getElementById('sectionPolicyActiveInput');
  const sectionPolicyHistoryBody = document.getElementById('sectionPolicyHistoryBody');

  let page = 1;
  let pageSize = 10;
  let totalPages = 1;
  let institutions = [];
  let campuses = [];
  let academicYears = [];
  let courses = [];
  let rows = [];
  let teacherRows = [];
  let policyRows = [];
  let canManage = false;
  let viewMode = 'table';
  let preferredResponsiveMode = '';

  function token() {
    return String(window.GGShell.getSessionToken() || '').trim();
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setSectionModalStatus(text, isError) {
    if (!sectionModalStatus) return;
    sectionModalStatus.textContent = String(text || '');
    sectionModalStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setAssignModalStatus(text, isError) {
    if (!assignModalStatus) return;
    assignModalStatus.textContent = String(text || '');
    assignModalStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setPolicyModalStatus(text, isError) {
    if (!policyModalStatus) return;
    policyModalStatus.textContent = String(text || '');
    policyModalStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function selectedInstitutionId() {
    return String(institutionSelect.value || '').trim();
  }

  function selectedCampusId() {
    return String(campusSelect.value || '').trim();
  }

  function selectedAcademicYearId() {
    return String(academicYearSelect.value || '').trim();
  }

  function selectedCourseId() {
    return String(courseSelect.value || '').trim();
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

  async function loadInstitutions() {
    const ownSchool = ['SUPER_ADMIN','CAMPUS_ADMIN'].includes(window.GGShell.getRoleCode());
    if (ownSchool || new URLSearchParams(location.search).has('institutionId')) {
      if (ownSchool) {
        institutionSelect.classList.add('hidden');
        sectionEditorInstitutionInput.closest('label').classList.add('hidden');
      }
      institutions=await window.GGShell.loadInstitutionContext(institutionSelect,setStatus);
      return;
    }
    const tk = token();
    if (!tk) return;
    const out = await window.GGShell.getJson(window.GGShell.api(`/institution/institutions?${buildQuery({ token: tk, page: 1, pageSize: 100, isActive: true })}`));
    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Failed to load institutions', true);
      return;
    }
    institutions = Array.isArray(out.institutions) ? out.institutions : [];
    institutionSelect.innerHTML = institutions.map((row) => `<option value="${escapeHtml(row.institutionId)}">${escapeHtml(`${row.code} • ${row.name}`)}</option>`).join('');
    if (!institutionSelect.value && institutions.length) institutionSelect.value = String(institutions[0].institutionId || '');
  }

  const refreshSetup=window.GGYearSetup.bind(selectedInstitutionId,setStatus);
  async function loadCampuses() {
    refreshSetup();
    const tk = token();
    if (!tk) return;
    const institutionId = selectedInstitutionId();
    if (!institutionId) {
      campuses = [];
      campusSelect.innerHTML = '<option value="">No campuses</option>';
      return;
    }
    const out = await window.GGShell.getJson(window.GGShell.api(`/institution/campuses?${buildQuery({ token: tk, institutionId, page: 1, pageSize: 100 })}`));
    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Failed to load campuses', true);
      return;
    }
    const requested=new URLSearchParams(location.search).get('campusId');
    campuses = (out.campuses||out.rows||[]).filter(row=>!requested||requested===row.campusId);
    campusSelect.disabled=!!requested || campuses.length===1;
    campusSelect.classList.toggle('hidden',campuses.length===1);
    sectionEditorCampusInput.closest('label').classList.toggle('hidden',campuses.length===1);
    campusSelect.innerHTML = campuses.map((row) => `<option value="${escapeHtml(row.campusId)}">${escapeHtml(`${row.code} • ${row.name}`)}</option>`).join('');
    if (!campusSelect.value && campuses.length) campusSelect.value = String(campuses[0].campusId || '');
  }

  async function loadAcademicYears() {
    const tk = token();
    if (!tk) return;
    const institutionId = selectedInstitutionId();
    if (!institutionId) {
      academicYears = [];
      academicYearSelect.innerHTML = '<option value="">No academic years</option>';
      return;
    }
    const out = await window.GGShell.getJson(window.GGShell.api(`/institution/academic-years?${buildQuery({ token: tk, institutionId })}`));
    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Failed to load academic years', true);
      return;
    }
    academicYears = out.academicYears||out.rows||[];
    academicYearSelect.innerHTML = academicYears.map((row) => `<option value="${escapeHtml(row.academicYearId)}">${escapeHtml(row.displayName || row.yearCode || '')}</option>`).join('');
    const current = academicYears.find((x) => x.isCurrent) || academicYears[0];
    if (current) academicYearSelect.value = String(current.academicYearId || '');
  }

  async function loadCourses() {
    const tk = token();
    if (!tk) return;
    const institutionId = selectedInstitutionId();
    if (!institutionId) {
      courses = [];
      courseSelect.innerHTML = '<option value="">All Courses</option>';
      return;
    }
    const out = await window.GGShell.getJson(window.GGShell.api(`/masters/catalog?${buildQuery({ token: tk, type: 'courses', institutionId, page: 1, pageSize: 100, isActive: true })}`));
    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Failed to load courses', true);
      return;
    }
    courses = Array.isArray(out.rows) ? out.rows : [];
    const options = ['<option value="">All Courses</option>'];
    courses.forEach((row) => {
      options.push(`<option value="${escapeHtml(row.id)}">${escapeHtml(`${row.code} • ${row.name}`)}</option>`);
    });
    courseSelect.innerHTML = options.join('');
  }

  function updatePager(total) {
    pageMetaEl.textContent = `Page ${page} of ${Math.max(1, totalPages)} • ${Number(total || 0)} record(s)`;
    window.GGShell.applyReadOnlyState(prevBtn, page <= 1, 'No previous page');
    window.GGShell.applyReadOnlyState(nextBtn, page >= totalPages, 'No next page');
  }

  function applyManageState() {
    window.GGShell.applyReadOnlyState(addBtn, !canManage, 'View-only access');
    if (!canManage) addBtn.classList.add('readonly-dither');
    else addBtn.classList.remove('readonly-dither');
  }

  function setViewMode(nextMode) {
    viewMode = nextMode === 'card' ? 'card' : 'table';
    if (tableWrap) tableWrap.classList.toggle('hidden', viewMode !== 'table');
    if (cardWrap) cardWrap.classList.toggle('hidden', viewMode !== 'card');
    if (tableViewBtn) tableViewBtn.classList.toggle('active', viewMode === 'table');
    if (cardViewBtn) cardViewBtn.classList.toggle('active', viewMode === 'card');
  }

  function applyResponsiveViewMode() {
    const isDesktop = window.innerWidth > 1100;
    if (!isDesktop) {
      setViewMode('card');
      return;
    }
    setViewMode(preferredResponsiveMode === 'card' ? 'card' : 'table');
  }

  function findRowBySectionId(sectionId) {
    return rows.find((row) => String(row.sectionId || '') === String(sectionId || '')) || null;
  }

  function renderCards() {
    if (!cardList) return;
    if (!rows.length) {
      cardList.innerHTML = '<div class="responsive-card-empty">No class sections found.</div>';
      return;
    }
    cardList.innerHTML = rows.map((row) => {
      const courseLabel = row.courseCode ? `${row.courseCode} • ${row.courseName}` : row.courseName;
      const classTeacher = row.classTeacherName || 'Not assigned';
      const coordinator = row.classCoordinatorName || 'Not assigned';
      const editBtn = canManage
        ? `<button type="button" class="pill responsive-card-btn section-edit-btn" data-section-id="${escapeHtml(row.sectionId)}">Edit Section</button>`
        : '<button type="button" class="pill responsive-card-btn readonly-dither" disabled aria-disabled="true">Edit Section</button>';
      const assignBtn = canManage
        ? `<button type="button" class="pill responsive-card-btn section-assign-btn" data-section-id="${escapeHtml(row.sectionId)}">Assign Staff</button>`
        : '<button type="button" class="pill responsive-card-btn readonly-dither" disabled aria-disabled="true">Assign Staff</button>';
      const policyBtn = canManage
        ? `<button type="button" class="pill responsive-card-btn section-policy-btn" data-section-id="${escapeHtml(row.sectionId)}">Map Policy</button>`
        : '<button type="button" class="pill responsive-card-btn readonly-dither" disabled aria-disabled="true">Map Policy</button>';
      return (
        '<article class="responsive-card-item">' +
          `<div class="responsive-card-head"><h4>${escapeHtml(courseLabel || '-')}</h4><span class="pill">${row.isActive ? 'Active' : 'Inactive'}</span></div>` +
          '<div class="responsive-card-meta">' +
            `<span>Section: ${escapeHtml(row.sectionName || '-')}</span>` +
            `<span>Class Teacher: ${escapeHtml(classTeacher)}</span>` +
            `<span>Coordinator: ${escapeHtml(coordinator)}</span>` +
          '</div>' +
          `<div class="responsive-card-actions">${editBtn}${assignBtn}${policyBtn}</div>` +
        '</article>'
      );
    }).join('');
  }

  function renderTable() {
    tableBody.innerHTML = '';
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="6">No class sections found.</td></tr>';
      return;
    }

    rows.forEach((row) => {
      const tr = document.createElement('tr');
      const courseLabel = row.courseCode ? `${row.courseCode} • ${row.courseName}` : row.courseName;
      const editAction = canManage
        ? `<button type="button" class="pill section-edit-btn" data-section-id="${escapeHtml(row.sectionId)}">Edit</button>`
        : '<button type="button" class="pill readonly-dither" disabled aria-disabled="true">Edit</button>';
      const assignAction = canManage
        ? `<button type="button" class="pill section-assign-btn" data-section-id="${escapeHtml(row.sectionId)}">Assign</button>`
        : '<button type="button" class="pill readonly-dither" disabled aria-disabled="true">Assign</button>';
      const policyAction = canManage
        ? `<button type="button" class="pill section-policy-btn" data-section-id="${escapeHtml(row.sectionId)}">Policy</button>`
        : '<button type="button" class="pill readonly-dither" disabled aria-disabled="true">Policy</button>';
      tr.innerHTML =
        `<td>${escapeHtml(courseLabel || '-')}</td>` +
        `<td>${escapeHtml(row.sectionName || '-')}</td>` +
        `<td>${escapeHtml(row.classTeacherName || '-')}</td>` +
        `<td>${escapeHtml(row.classCoordinatorName || '-')}</td>` +
        `<td>${row.isActive ? 'true' : 'false'}</td>` +
        `<td>${editAction} ${assignAction} ${policyAction}</td>`;
      tableBody.appendChild(tr);
    });
  }

  async function loadRows() {
    const tk = token();
    if (!tk) {
      setStatus('Session token missing. Please login again.', true);
      return;
    }
    const institutionId = selectedInstitutionId();
    const campusId = selectedCampusId();
    const academicYearId = selectedAcademicYearId();
    if (!institutionId || !campusId || !academicYearId) {
      rows = [];
      renderTable();
      renderCards();
      updatePager(0);
      setStatus('Select institution, campus and academic year.', true);
      return;
    }
    const query = buildQuery({
      token: tk,
      institutionId,
      campusId,
      academicYearId,
      courseId: selectedCourseId(),
      search: String(searchInput.value || '').trim(),
      page,
      pageSize
    });
    setStatus('Loading class sections...');
    const out = await window.GGShell.getJson(window.GGShell.api(`/academics/sections?${query}`));
    if (!out || out.ok === false) {
      rows = [];
      renderTable();
      renderCards();
      updatePager(0);
      setStatus((out && out.error) || 'Failed to load class sections', true);
      return;
    }
    canManage = Boolean(out.canManage);
    rows = Array.isArray(out.rows) ? out.rows : [];
    totalPages = Math.max(1, Number(out.totalPages || 1));
    if (page > totalPages) page = totalPages;
    renderTable();
    renderCards();
    applyManageState();
    updatePager(out.total || 0);
    setStatus('Loaded.');
  }

  async function loadTeacherRows(force) {
    if (!force && teacherRows.length) return;
    const tk = token();
    const institutionId = selectedInstitutionId();
    const campusId = selectedCampusId();
    if (!tk || !institutionId || !campusId) return;
    const query = buildQuery({ token: tk, institutionId, campusId, page: 1, pageSize: 100 });
    const out = await window.GGShell.getJson(window.GGShell.api(`/academics/teacher-candidates?${query}`));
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

  async function openAssignModal(sectionId) {
    const row = findRowBySectionId(sectionId);
    if (!row) return;

    await loadTeacherRows(false);
    renderTeacherSelect(sectionClassTeacherInput);
    renderTeacherSelect(sectionClassCoordinatorInput);

    sectionAssignIdInput.value = String(row.sectionId || '');
    sectionAssignSummary.textContent = `${row.courseCode || ''} ${row.courseName || ''} • Section ${row.sectionName || ''} • ${row.academicYearName || ''}`.trim();
    sectionAssignValidFromInput.value = '';
    sectionAssignValidToInput.value = '';
    sectionAssignRemarksInput.value = '';
    setAssignModalStatus('Loading existing assignment...');

    const tk = token();
    const institutionId = selectedInstitutionId();
    const out = await window.GGShell.getJson(window.GGShell.api(`/academics/section-assignments?${buildQuery({ token: tk, institutionId, sectionId: row.sectionId })}`));
    if (!out || out.ok === false) {
      setAssignModalStatus((out && out.error) || 'Failed to load assignment', true);
      assignModal.classList.remove('hidden');
      return;
    }

    renderTeacherSelect(sectionClassTeacherInput, out.classTeacher && out.classTeacher.staffId ? out.classTeacher.staffId : '');
    renderTeacherSelect(sectionClassCoordinatorInput, out.classCoordinator && out.classCoordinator.staffId ? out.classCoordinator.staffId : '');
    sectionAssignValidFromInput.value = out.classTeacher && out.classTeacher.validFrom ? out.classTeacher.validFrom : '';
    sectionAssignValidToInput.value = out.classTeacher && out.classTeacher.validTo ? out.classTeacher.validTo : '';
    sectionAssignRemarksInput.value = out.classTeacher && out.classTeacher.remarks ? out.classTeacher.remarks : '';
    setAssignModalStatus('Loaded.');
    assignModal.classList.remove('hidden');
  }

  function closeAssignModal() {
    assignModal.classList.add('hidden');
    sectionAssignIdInput.value = '';
    setAssignModalStatus('', false);
  }

  function closePolicyModal() {
    policyModal.classList.add('hidden');
    sectionPolicySectionIdInput.value = '';
    setPolicyModalStatus('', false);
  }

  function renderPolicySelect(selectedPolicyId) {
    const options = ['<option value="">No override (use course/default)</option>'];
    policyRows.forEach((row) => {
      options.push(`<option value="${escapeHtml(row.policyId)}">${escapeHtml(row.policyName)}</option>`);
    });
    sectionPolicyPolicyInput.innerHTML = options.join('');
    if (selectedPolicyId) sectionPolicyPolicyInput.value = String(selectedPolicyId);
  }

  function renderPolicyHistory(historyRows) {
    const rowsLocal = Array.isArray(historyRows) ? historyRows : [];
    if (!rowsLocal.length) {
      sectionPolicyHistoryBody.innerHTML = '<tr><td colspan="4">No history.</td></tr>';
      return;
    }
    sectionPolicyHistoryBody.innerHTML = rowsLocal.map((row) =>
      '<tr>' +
      `<td>${escapeHtml(row.effectiveFrom || '-')}</td>` +
      `<td>${escapeHtml(row.policyName || '-')}</td>` +
      `<td>${escapeHtml(row.attendanceMode || '-')}</td>` +
      `<td>${row.isActive ? 'true' : 'false'}</td>` +
      '</tr>'
    ).join('');
  }

  async function openPolicyModal(sectionId) {
    const row = findRowBySectionId(sectionId);
    if (!row) return;
    sectionPolicySectionIdInput.value = String(row.sectionId || '');
    sectionPolicySummary.textContent = `${row.courseCode || ''} ${row.courseName || ''} • Section ${row.sectionName || ''} • ${row.academicYearName || ''}`.trim();
    sectionPolicyEffectiveFromInput.value = new Date().toISOString().slice(0, 10);
    sectionPolicyActiveInput.value = 'true';
    setPolicyModalStatus('Loading policy mappings...');
    policyModal.classList.remove('hidden');

    const tk = token();
    const institutionId = selectedInstitutionId();
    const out = await window.GGShell.getJson(window.GGShell.api('/academics/section-attendance-policy-mappings?' + buildQuery({
      token: tk,
      institutionId,
      sectionId
    })));
    if (!out || out.ok === false) {
      setPolicyModalStatus((out && out.error) || 'Failed to load mappings', true);
      return;
    }
    policyRows = Array.isArray(out.policyRows) ? out.policyRows : [];
    renderPolicySelect(out.selectedPolicyId || '');
    renderPolicyHistory(out.historyRows || []);
    if (out.effectiveFrom) sectionPolicyEffectiveFromInput.value = String(out.effectiveFrom);
    setPolicyModalStatus('Loaded.');
  }

  async function saveSectionPolicyMapping() {
    const tk = token();
    const institutionId = selectedInstitutionId();
    const sectionId = String(sectionPolicySectionIdInput.value || '').trim();
    const policyId = String(sectionPolicyPolicyInput.value || '').trim();
    const effectiveFrom = String(sectionPolicyEffectiveFromInput.value || '').trim();
    const isActive = String(sectionPolicyActiveInput.value || '').trim() !== 'false';

    if (!sectionId) return setPolicyModalStatus('Section context is missing', true);
    if (!effectiveFrom) return setPolicyModalStatus('Effective From is required', true);
    if (!canManage) return setPolicyModalStatus('You do not have permission to modify policy mappings', true);

    setPolicyModalStatus('Saving policy mapping...');
    const out = await window.GGShell.postJson(window.GGShell.api('/academics/section-attendance-policy-mappings/upsert'), {
      token: tk,
      institutionId,
      sectionId,
      policyId: policyId || null,
      effectiveFrom,
      isActive
    });
    if (!out || out.ok === false) return setPolicyModalStatus((out && out.error) || 'Failed to save mapping', true);

    setPolicyModalStatus('Saved successfully.');
    await openPolicyModal(sectionId);
  }

  async function saveAssignments() {
    const tk = token();
    const institutionId = selectedInstitutionId();
    const sectionId = String(sectionAssignIdInput.value || '').trim();
    if (!sectionId) {
      setAssignModalStatus('Section context is missing', true);
      return;
    }
    if (!canManage) {
      setAssignModalStatus('You do not have permission to modify assignments', true);
      return;
    }

    const classTeacherStaffId = String(sectionClassTeacherInput.value || '').trim();
    const classCoordinatorStaffId = String(sectionClassCoordinatorInput.value || '').trim();
    if (classTeacherStaffId && classCoordinatorStaffId && classTeacherStaffId === classCoordinatorStaffId) {
      setAssignModalStatus('Class Teacher and Coordinator must be different.', true);
      return;
    }

    setAssignModalStatus('Saving assignment...');
    const out = await window.GGShell.postJson(window.GGShell.api('/academics/section-assignments/upsert'), {
      token: tk,
      institutionId,
      sectionId,
      classTeacherStaffId: classTeacherStaffId || undefined,
      classCoordinatorStaffId: classCoordinatorStaffId || undefined,
      validFrom: String(sectionAssignValidFromInput.value || '').trim() || undefined,
      validTo: String(sectionAssignValidToInput.value || '').trim() || undefined,
      remarks: String(sectionAssignRemarksInput.value || '').trim() || undefined
    });
    if (!out || out.ok === false) {
      setAssignModalStatus((out && out.error) || 'Failed to save assignment', true);
      return;
    }

    setAssignModalStatus('Saved successfully.');
    await loadRows();
    closeAssignModal();
  }

  async function syncSectionEditorDependentLookups(targetInstitutionId) {
    const tk = token();
    if (!tk || !targetInstitutionId) return;

    const campusOut = await window.GGShell.getJson(window.GGShell.api(`/institution/campuses?${buildQuery({ token: tk, institutionId: targetInstitutionId, page: 1, pageSize: 100 })}`));
    const localCampuses = campusOut?.ok ? (campusOut.campuses||campusOut.rows||[]).filter(row=>!campusSelect.disabled||row.campusId===selectedCampusId()) : [];
    sectionEditorCampusInput.innerHTML = localCampuses.map((row) => `<option value="${escapeHtml(row.campusId)}">${escapeHtml(`${row.code} • ${row.name}`)}</option>`).join('');

    const yearOut = await window.GGShell.getJson(window.GGShell.api(`/institution/academic-years?${buildQuery({ token: tk, institutionId: targetInstitutionId })}`));
    const localYears = yearOut?.ok ? yearOut.academicYears||yearOut.rows||[] : [];
    sectionEditorAcademicYearInput.innerHTML = localYears.map((row) => `<option value="${escapeHtml(row.academicYearId)}">${escapeHtml(row.displayName || row.yearCode || '')}</option>`).join('');

    const coursesOut = await window.GGShell.getJson(window.GGShell.api(`/masters/catalog?${buildQuery({ token: tk, type: 'courses', institutionId: targetInstitutionId, page: 1, pageSize: 100, isActive: true })}`));
    const localCourses = coursesOut && coursesOut.ok !== false && Array.isArray(coursesOut.rows) ? coursesOut.rows : [];
    sectionEditorCourseInput.innerHTML = localCourses.map((row) => `<option value="${escapeHtml(row.id)}">${escapeHtml(`${row.code} • ${row.name}`)}</option>`).join('');

    if (!sectionEditorCampusInput.value && localCampuses.length) sectionEditorCampusInput.value = String(localCampuses[0].campusId || '');
    const currentYear = localYears.find((x) => x.isCurrent) || localYears[0];
    if (currentYear) sectionEditorAcademicYearInput.value = String(currentYear.academicYearId || '');
    if (!sectionEditorCourseInput.value && localCourses.length) sectionEditorCourseInput.value = String(localCourses[0].id || '');
  }

  async function openSectionModal(sectionId) {
    setSectionModalStatus('', false);
    const editing = Boolean(sectionId);
    sectionModalTitle.textContent = editing ? 'Modify Section' : 'Add Section';

    await syncSectionEditorDependentLookups(selectedInstitutionId());
    sectionEditorInstitutionInput.innerHTML = institutions.map((row) => `<option value="${escapeHtml(row.institutionId)}">${escapeHtml(`${row.code} • ${row.name}`)}</option>`).join('');
    sectionEditorInstitutionInput.value = selectedInstitutionId();
    sectionEditorInstitutionInput.disabled=institutionSelect.disabled;
    sectionEditorCampusInput.disabled=campusSelect.disabled;

    sectionEditorIdInput.value = '';
    sectionEditorNameInput.value = '';
    sectionEditorSortInput.value = '100';
    sectionEditorActiveInput.value = 'true';

    if (editing) {
      const row = findRowBySectionId(sectionId);
      if (!row) return;
      sectionEditorIdInput.value = String(row.sectionId || '');
      sectionEditorCampusInput.value = String(row.campusId || '');
      sectionEditorAcademicYearInput.value = String(row.academicYearId || '');
      sectionEditorCourseInput.value = String(row.courseId || '');
      sectionEditorNameInput.value = String(row.sectionName || '');
      sectionEditorSortInput.value = String(row.sortOrder || 100);
      sectionEditorActiveInput.value = row.isActive ? 'true' : 'false';
    } else {
      sectionEditorCampusInput.value = selectedCampusId();
      sectionEditorAcademicYearInput.value = selectedAcademicYearId();
      sectionEditorCourseInput.value = selectedCourseId();
    }

    sectionModal.classList.remove('hidden');
  }

  function closeSectionModal() {
    sectionModal.classList.add('hidden');
    sectionEditorIdInput.value = '';
    setSectionModalStatus('', false);
  }

  async function saveSection() {
    const tk = token();
    const institutionId = String(sectionEditorInstitutionInput.value || '').trim();
    const campusId = String(sectionEditorCampusInput.value || '').trim();
    const academicYearId = String(sectionEditorAcademicYearInput.value || '').trim();
    const courseId = String(sectionEditorCourseInput.value || '').trim();
    const sectionName = String(sectionEditorNameInput.value || '').trim();
    const sectionId = String(sectionEditorIdInput.value || '').trim();
    const sortOrder = Number(sectionEditorSortInput.value || 100);
    const isActive = String(sectionEditorActiveInput.value || 'true') === 'true';

    if (!canManage) {
      setSectionModalStatus('You do not have permission to modify sections', true);
      return;
    }
    if (!institutionId || !campusId || !academicYearId || !courseId || !sectionName) {
      setSectionModalStatus('Institution, campus, year, course and section name are required.', true);
      return;
    }

    setSectionModalStatus('Saving section...');
    const out = await window.GGShell.postJson(window.GGShell.api('/academics/sections/upsert'), {
      token: tk,
      institutionId,
      sectionId: sectionId || undefined,
      campusId,
      academicYearId,
      courseId,
      sectionName,
      sortOrder,
      isActive
    });
    if (!out || out.ok === false) {
      setSectionModalStatus((out && out.error) || 'Failed to save section', true);
      return;
    }
    setSectionModalStatus('Saved successfully.');
    closeSectionModal();
    await loadRows();
  }

  function bindTableActions() {
    tableBody.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const editBtn = target.closest('.section-edit-btn');
      if (editBtn) {
        const sectionId = String(editBtn.getAttribute('data-section-id') || '').trim();
        if (sectionId) openSectionModal(sectionId);
        return;
      }
      const assignBtn = target.closest('.section-assign-btn');
      if (assignBtn) {
        const sectionId = String(assignBtn.getAttribute('data-section-id') || '').trim();
        if (sectionId) openAssignModal(sectionId);
        return;
      }
      const policyBtn = target.closest('.section-policy-btn');
      if (policyBtn) {
        const sectionId = String(policyBtn.getAttribute('data-section-id') || '').trim();
        if (sectionId) openPolicyModal(sectionId);
      }
    });

    if (!cardList) return;
    cardList.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const editBtn = target.closest('.section-edit-btn');
      if (editBtn) {
        const sectionId = String(editBtn.getAttribute('data-section-id') || '').trim();
        if (sectionId) openSectionModal(sectionId);
        return;
      }
      const assignBtn = target.closest('.section-assign-btn');
      if (assignBtn) {
        const sectionId = String(assignBtn.getAttribute('data-section-id') || '').trim();
        if (sectionId) openAssignModal(sectionId);
        return;
      }
      const policyBtn = target.closest('.section-policy-btn');
      if (policyBtn) {
        const sectionId = String(policyBtn.getAttribute('data-section-id') || '').trim();
        if (sectionId) openPolicyModal(sectionId);
      }
    });
  }

  async function refreshAllLookups() {
    await loadInstitutions();
    await loadCampuses();
    await loadAcademicYears();
    await loadCourses();
  }

  async function init() {
    await window.GGShell.boot();
    pageSize = Number(pageSizeSelect.value || 10);
    await refreshAllLookups();
    await loadRows();

    bindTableActions();

    tableViewBtn.addEventListener('click', () => {
      preferredResponsiveMode = 'table';
      applyResponsiveViewMode();
    });
    cardViewBtn.addEventListener('click', () => {
      preferredResponsiveMode = 'card';
      applyResponsiveViewMode();
    });

    addBtn.addEventListener('click', () => openSectionModal(''));
    loadBtn.addEventListener('click', () => {
      page = 1;
      loadRows();
    });
    prevBtn.addEventListener('click', () => {
      if (page <= 1) return;
      page -= 1;
      loadRows();
    });
    nextBtn.addEventListener('click', () => {
      if (page >= totalPages) return;
      page += 1;
      loadRows();
    });

    pageSizeSelect.addEventListener('change', () => {
      pageSize = Number(pageSizeSelect.value || 10);
      page = 1;
      loadRows();
    });

    institutionSelect.addEventListener('change', async () => {
      await loadCampuses();
      await loadAcademicYears();
      await loadCourses();
      page = 1;
      await loadRows();
    });

    campusSelect.addEventListener('change', async () => {
      page = 1;
      await loadRows();
    });

    academicYearSelect.addEventListener('change', async () => {
      page = 1;
      await loadRows();
    });

    courseSelect.addEventListener('change', async () => {
      page = 1;
      await loadRows();
    });

    searchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        page = 1;
        loadRows();
      }
    });

    sectionModalSaveBtn.addEventListener('click', saveSection);
    sectionModalCloseBtn.addEventListener('click', closeSectionModal);
    sectionModal.addEventListener('click', (event) => {
      if (event.target === sectionModal) closeSectionModal();
    });

    sectionEditorInstitutionInput.addEventListener('change', async () => {
      await syncSectionEditorDependentLookups(String(sectionEditorInstitutionInput.value || '').trim());
    });

    assignModalSaveBtn.addEventListener('click', saveAssignments);
    assignModalCloseBtn.addEventListener('click', closeAssignModal);
    assignModal.addEventListener('click', (event) => {
      if (event.target === assignModal) closeAssignModal();
    });

    policyModalSaveBtn.addEventListener('click', saveSectionPolicyMapping);
    policyModalCloseBtn.addEventListener('click', closePolicyModal);
    policyModal.addEventListener('click', (event) => {
      if (event.target === policyModal) closePolicyModal();
    });

    window.addEventListener('resize', applyResponsiveViewMode);
    applyResponsiveViewMode();
  }

  init().catch((error) => {
    setStatus(error instanceof Error ? error.message : 'Failed to initialize class sections page', true);
  });
})();
