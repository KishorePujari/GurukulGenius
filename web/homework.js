(function () {
  'use strict';

  const READ_ONLY_REASON = 'View-only access. You cannot create or modify homework.';

  window.GGShell.mountPage({
    title: 'Homework',
    activeNav: 'homework',
    includeContextPanel: false,
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Homework Feed',
        addBtnId: 'hwOpenCreateBtn',
        addBtnLabel: 'Add Homework',
        filtersHtml:
          '<label class="masters-field"><span>Institution</span><select id="hwInstitution"></select></label>' +
          '<label id="hwWardField" class="masters-field hidden"><span>Ward</span><select id="hwWard"></select></label>' +
          '<label class="masters-field"><span>Campus</span><select id="hwCampus"></select></label>' +
          '<label class="masters-field"><span>Course</span><select id="hwCourse"></select></label>' +
          '<label class="masters-field"><span>Section</span><select id="hwSection"></select></label>' +
          '<label class="masters-field"><span>Subject</span><select id="hwSubject"></select></label>' +
          '<label class="masters-field"><span>Status</span><select id="hwStatus"><option value="">All</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="CLOSED">Closed</option><option value="ARCHIVED">Archived</option></select></label>' +
          '<label class="masters-field"><span>Due From</span><input id="hwDueFrom" type="date" /></label>' +
          '<label class="masters-field"><span>Due To</span><input id="hwDueTo" type="date" /></label>' +
          '<label class="masters-field"><span>Search</span><input id="hwSearch" placeholder="Search title/description" /></label>' +
          '<button id="hwLoadBtn" type="button" class="pill">Load</button>' +
          '<label class="masters-field"><span>Page Size</span><select id="hwPageSize"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select></label>' +
          '<button id="hwPrevBtn" type="button" class="pill">Prev</button>' +
          '<button id="hwNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'hwPageMeta',
        tableHeadHtml:
          '<tr>' +
            '<th>Due</th><th>Title</th><th>Course</th><th>Section</th><th>Subject</th><th>Type</th><th>Difficulty</th><th>Status</th><th>Submissions</th><th>Assigned By</th><th>Actions</th>' +
          '</tr>',
        tableBodyId: 'hwBody',
        statusId: 'hwStatusMsg'
      }) +
      window.GGShell.templates.adminModal({
        id: 'hwModal',
        titleId: 'hwModalTitle',
        title: 'Add Homework',
        bodyHtml:
          '<input id="hwHomeworkId" type="hidden" />' +
          '<div class="admin-form-grid masters-form-grid">' +
            '<label><span>Campus *</span><select id="hwModalCampus"></select></label>' +
            '<label><span>Course *</span><select id="hwModalCourse"></select></label>' +
            '<label><span>Section *</span><select id="hwModalSection"></select></label>' +
            '<label><span>Subject</span><select id="hwModalSubject"></select></label>' +
            '<label><span>Academic Year</span><select id="hwModalAcademicYear"></select></label>' +
            '<label><span>Type</span><select id="hwModalType"><option value="WRITTEN">Written</option><option value="WORKSHEET">Worksheet</option><option value="PROJECT">Project</option><option value="QUIZ">Quiz</option><option value="PRACTICAL">Practical</option><option value="READING">Reading</option><option value="CUSTOM">Custom</option></select></label>' +
            '<label><span>Difficulty</span><select id="hwModalDifficulty"><option value="LOW">Low</option><option value="MEDIUM" selected>Medium</option><option value="HIGH">High</option></select></label>' +
            '<label><span>Status</span><select id="hwModalStatusField"><option value="DRAFT">Draft</option><option value="PUBLISHED" selected>Published</option><option value="CLOSED">Closed</option><option value="ARCHIVED">Archived</option></select></label>' +
            '<label><span>Estimated Minutes</span><input id="hwModalEstimated" type="number" min="0" max="1440" value="30" /></label>' +
            '<label><span>Max Marks</span><input id="hwModalMaxMarks" type="number" min="0" max="1000" step="0.01" /></label>' +
            '<label><span>Due Date & Time *</span><input id="hwModalDueAt" type="datetime-local" /></label>' +
            '<label><span>Allow Resubmission</span><select id="hwModalAllowResubmission"><option value="false" selected>false</option><option value="true">true</option></select></label>' +
            '<label class="full-width"><span>Title *</span><input id="hwModalTitleField" maxlength="200" placeholder="Homework title" /></label>' +
            '<label class="full-width"><span>Description</span><textarea id="hwModalDescription" rows="4" maxlength="2000" placeholder="Homework description"></textarea></label>' +
          '</div>' +
          '<p id="hwModalMsg" class="msg"></p>',
        saveBtnId: 'hwSaveBtn',
        closeBtnId: 'hwCloseBtn'
      })
  });

  document.body.classList.add('masters-page');

  const el = {
    institution: document.getElementById('hwInstitution'),
    wardField: document.getElementById('hwWardField'),
    ward: document.getElementById('hwWard'),
    campus: document.getElementById('hwCampus'),
    course: document.getElementById('hwCourse'),
    section: document.getElementById('hwSection'),
    subject: document.getElementById('hwSubject'),
    status: document.getElementById('hwStatus'),
    dueFrom: document.getElementById('hwDueFrom'),
    dueTo: document.getElementById('hwDueTo'),
    search: document.getElementById('hwSearch'),
    loadBtn: document.getElementById('hwLoadBtn'),
    pageSize: document.getElementById('hwPageSize'),
    prevBtn: document.getElementById('hwPrevBtn'),
    nextBtn: document.getElementById('hwNextBtn'),
    addBtn: document.getElementById('hwOpenCreateBtn'),
    pageMeta: document.getElementById('hwPageMeta'),
    body: document.getElementById('hwBody'),
    statusMsg: document.getElementById('hwStatusMsg'),
    modal: document.getElementById('hwModal'),
    modalTitle: document.getElementById('hwModalTitle'),
    modalMsg: document.getElementById('hwModalMsg'),
    saveBtn: document.getElementById('hwSaveBtn'),
    closeBtn: document.getElementById('hwCloseBtn'),
    homeworkId: document.getElementById('hwHomeworkId'),
    modalCampus: document.getElementById('hwModalCampus'),
    modalCourse: document.getElementById('hwModalCourse'),
    modalSection: document.getElementById('hwModalSection'),
    modalSubject: document.getElementById('hwModalSubject'),
    modalAcademicYear: document.getElementById('hwModalAcademicYear'),
    modalType: document.getElementById('hwModalType'),
    modalDifficulty: document.getElementById('hwModalDifficulty'),
    modalStatusField: document.getElementById('hwModalStatusField'),
    modalEstimated: document.getElementById('hwModalEstimated'),
    modalMaxMarks: document.getElementById('hwModalMaxMarks'),
    modalDueAt: document.getElementById('hwModalDueAt'),
    modalAllowResubmission: document.getElementById('hwModalAllowResubmission'),
    modalTitleField: document.getElementById('hwModalTitleField'),
    modalDescription: document.getElementById('hwModalDescription')
  };

  const state = {
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
    rows: [],
    institutions: [],
    campuses: [],
    courses: [],
    sections: [],
    subjects: [],
    academicYears: [],
    canManage: false,
    viewerType: 'GENERAL',
    scopedToWards: false,
    wards: []
  };

  function token() {
    return window.GGShell.getSessionToken();
  }

  function setStatus(text, isError) {
    if (!(el.statusMsg instanceof HTMLElement)) return;
    el.statusMsg.textContent = String(text || '');
    el.statusMsg.style.color = isError ? '#b42318' : '';
  }

  function setModalStatus(text, isError) {
    if (!(el.modalMsg instanceof HTMLElement)) return;
    el.modalMsg.textContent = String(text || '');
    el.modalMsg.style.color = isError ? '#b42318' : '';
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
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || String(v).trim() === '') return;
      out.set(k, String(v));
    });
    return out.toString();
  }

  function fillSelect(select, rows, getValue, getLabel, includeAll) {
    if (!(select instanceof HTMLSelectElement)) return;
    const list = Array.isArray(rows) ? rows : [];
    const opts = [];
    if (includeAll) opts.push('<option value="">All</option>');
    list.forEach((row) => {
      const value = escapeHtml(getValue(row));
      const label = escapeHtml(getLabel(row));
      opts.push(`<option value="${value}">${label}</option>`);
    });
    select.innerHTML = opts.join('');
  }

  function institutionId() {
    return String((el.institution && el.institution.value) || '').trim();
  }

  function campusId() {
    return String((el.campus && el.campus.value) || '').trim();
  }

  function courseId() {
    return String((el.course && el.course.value) || '').trim();
  }

  function activeInstitutionId() {
    const profile = window.GGShell.getActiveProfile() || {};
    return String(profile.institutionId || profile.institution_id || '').trim();
  }

  function toDateTimeLocal(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  }

  function updatePager() {
    if (el.prevBtn) el.prevBtn.disabled = state.page <= 1;
    if (el.nextBtn) el.nextBtn.disabled = state.page >= state.totalPages;
  }

  function updateMeta() {
    if (!(el.pageMeta instanceof HTMLElement)) return;
    if (!state.total) {
      el.pageMeta.textContent = 'No homework found';
      return;
    }
    const start = ((state.page - 1) * state.pageSize) + 1;
    const end = Math.min(state.total, start + state.rows.length - 1);
    el.pageMeta.textContent = `Showing ${start}-${end} of ${state.total} • Page ${state.page} of ${state.totalPages}`;
  }

  function refreshSectionFilters() {
    const selectedCampus = campusId();
    const selectedCourse = courseId();
    const filtered = state.sections.filter((s) => {
      const campusOk = !selectedCampus || String(s.campusId || '') === selectedCampus;
      const courseOk = !selectedCourse || String(s.courseId || '') === selectedCourse;
      return campusOk && courseOk;
    });
    fillSelect(el.section, filtered, (x) => x.id, (x) => x.name, true);
  }

  function refreshWardFieldVisibility() {
    if (!(el.wardField instanceof HTMLElement)) return;
    const show = state.scopedToWards && state.wards.length > 0;
    el.wardField.classList.toggle('hidden', !show);
  }

  function refreshTableHeader() {
    const headRow = document.querySelector('.entity-table thead tr');
    if (!(headRow instanceof HTMLElement)) return;
    const progressHeader = state.scopedToWards ? 'My Ward Progress' : 'Submissions';
    headRow.innerHTML =
      '<th>Due</th><th>Title</th><th>Course</th><th>Section</th><th>Subject</th><th>Type</th><th>Difficulty</th><th>Status</th>' +
      `<th>${progressHeader}</th><th>Assigned By</th><th>Actions</th>`;
  }

  function refreshModalSections() {
    const selectedCampus = String((el.modalCampus && el.modalCampus.value) || '').trim();
    const selectedCourse = String((el.modalCourse && el.modalCourse.value) || '').trim();
    const filtered = state.sections.filter((s) => {
      const campusOk = !selectedCampus || String(s.campusId || '') === selectedCampus;
      const courseOk = !selectedCourse || String(s.courseId || '') === selectedCourse;
      return campusOk && courseOk;
    });
    fillSelect(el.modalSection, filtered, (x) => x.id, (x) => x.name, false);
  }

  function renderRows() {
    if (!(el.body instanceof HTMLElement)) return;
    if (!state.rows.length) {
      el.body.innerHTML = '<tr><td colspan="11">No homework found for selected filters.</td></tr>';
      updateMeta();
      updatePager();
      return;
    }
    el.body.innerHTML = state.rows.map((row) => {
      const due = toDateTimeLocal(row.dueAt).replace('T', ' ') || '-';
      const sub = state.scopedToWards
        ? `${Number(row.evaluatedWards || 0)}/${Number(row.submittedWards || 0)}/${Number(row.applicableWards || 0)}`
        : `${Number(row.evaluatedCount || 0)} / ${Number(row.submissionCount || 0)}`;
      const editBtn = state.canManage
        ? `<button type="button" class="pill table-action hw-edit" data-id="${escapeHtml(row.homeworkId)}">Modify</button>`
        : `<button type="button" class="pill table-action readonly-dither" disabled aria-disabled="true" title="${escapeHtml(READ_ONLY_REASON)}">Modify</button>`;
      const viewBtn = `<button type="button" class="pill table-action hw-view" data-id="${escapeHtml(row.homeworkId)}">View</button>`;
      return (
        '<tr>' +
          `<td>${escapeHtml(due)}</td>` +
          `<td>${escapeHtml(row.title || '-')}</td>` +
          `<td>${escapeHtml(row.courseName || '-')}</td>` +
          `<td>${escapeHtml(row.sectionName || '-')}</td>` +
          `<td>${escapeHtml(row.subjectName || '-')}</td>` +
          `<td>${escapeHtml(row.assignmentType || 'WRITTEN')}</td>` +
          `<td>${escapeHtml(row.difficultyLevel || 'MEDIUM')}</td>` +
          `<td>${escapeHtml(row.status || 'DRAFT')}</td>` +
          `<td>${escapeHtml(sub)}</td>` +
          `<td>${escapeHtml(row.assignedBy || '-')}</td>` +
          `<td>${viewBtn} ${editBtn}</td>` +
        '</tr>'
      );
    }).join('');
    updateMeta();
    updatePager();
  }

  async function loadLookups() {
    const requested = institutionId() || activeInstitutionId();
    const out = await window.GGShell.getJson(window.GGShell.api(`/homework/lookups?${buildQuery({
      token: token(),
      institutionId: requested || undefined
    })}`));

    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to load homework context', true);
      return false;
    }

    state.canManage = Boolean(out.canManage);
    state.viewerType = String(out.viewerType || 'GENERAL').toUpperCase();
    state.scopedToWards = Boolean(out.viewerType === 'PARENT' || out.viewerType === 'STUDENT');
    state.institutions = Array.isArray(out.institutions) ? out.institutions : [];
    state.campuses = Array.isArray(out.campuses) ? out.campuses : [];
    state.courses = Array.isArray(out.courses) ? out.courses : [];
    state.sections = Array.isArray(out.sections) ? out.sections : [];
    state.subjects = Array.isArray(out.subjects) ? out.subjects : [];
    state.academicYears = Array.isArray(out.academicYears) ? out.academicYears : [];
    state.wards = Array.isArray(out.wards) ? out.wards : [];

    fillSelect(el.institution, state.institutions, (x) => x.id, (x) => x.name, false);
    if (el.institution && requested && state.institutions.some((x) => String(x.id) === requested)) {
      el.institution.value = requested;
    }
    fillSelect(el.campus, state.campuses, (x) => x.id, (x) => x.name, true);
    fillSelect(el.course, state.courses, (x) => x.id, (x) => x.name, true);
    fillSelect(el.subject, state.subjects, (x) => x.id, (x) => x.name, true);
    fillSelect(el.ward, state.wards, (x) => x.studentId, (x) => `${x.fullName} (${x.admissionNumber || '-'})`, true);
    if (el.ward instanceof HTMLSelectElement && state.scopedToWards && state.wards.length === 1) {
      el.ward.value = String(state.wards[0].studentId || '');
    }
    refreshSectionFilters();
    refreshWardFieldVisibility();
    refreshTableHeader();

    fillSelect(el.modalCampus, state.campuses, (x) => x.id, (x) => x.name, false);
    fillSelect(el.modalCourse, state.courses, (x) => x.id, (x) => x.name, false);
    fillSelect(el.modalSection, state.sections, (x) => x.id, (x) => x.name, false);
    fillSelect(el.modalSubject, state.subjects, (x) => x.id, (x) => x.name, true);
    fillSelect(el.modalAcademicYear, state.academicYears, (x) => x.id, (x) => x.name, true);

    window.GGShell.applyReadOnlyState(el.addBtn, !state.canManage, READ_ONLY_REASON);
    window.GGShell.applyReadOnlyState(el.saveBtn, !state.canManage, READ_ONLY_REASON);
    return true;
  }

  async function loadRows() {
    setStatus('Loading...');
    state.pageSize = Number((el.pageSize && el.pageSize.value) || 10);
    const out = await window.GGShell.getJson(window.GGShell.api(`/homework?${buildQuery({
      token: token(),
      institutionId: institutionId() || undefined,
      campusId: campusId() || undefined,
      courseId: courseId() || undefined,
      sectionId: (el.section && el.section.value) || undefined,
      subjectId: (el.subject && el.subject.value) || undefined,
      studentId: (el.ward && el.ward.value) || undefined,
      status: (el.status && el.status.value) || undefined,
      dueFrom: (el.dueFrom && el.dueFrom.value) || undefined,
      dueTo: (el.dueTo && el.dueTo.value) || undefined,
      search: (el.search && el.search.value) || undefined,
      page: state.page,
      pageSize: state.pageSize
    })}`));

    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to load homework', true);
      return;
    }

    state.rows = Array.isArray(out.rows) ? out.rows : [];
    state.total = Number(out.total || 0);
    state.totalPages = Math.max(1, Number(out.totalPages || 1));
    state.page = Math.max(1, Number(out.page || state.page));
    state.canManage = Boolean(out.canManage);
    state.viewerType = String(out.viewerType || state.viewerType || 'GENERAL').toUpperCase();
    state.scopedToWards = Boolean(out.scopedToWards);

    renderRows();
    if (state.scopedToWards) {
      setStatus('Showing homework for your linked ward(s).');
      return;
    }
    setStatus(state.canManage ? 'Ready.' : 'View-only access.');
  }

  function openModal(row) {
    if (window.GGShell.denyIfReadOnly(!state.canManage, (msg) => setStatus(msg, true), READ_ONLY_REASON)) return;
    const isEdit = Boolean(row);
    if (el.modalTitle) el.modalTitle.textContent = isEdit ? 'Modify Homework' : 'Add Homework';
    if (el.homeworkId) el.homeworkId.value = isEdit ? String(row.homeworkId || '') : '';
    if (el.modalCampus) el.modalCampus.value = isEdit ? String(row.campusId || '') : String((state.campuses[0] && state.campuses[0].id) || '');
    if (el.modalCourse) el.modalCourse.value = isEdit ? String(row.courseId || '') : String((state.courses[0] && state.courses[0].id) || '');
    refreshModalSections();
    if (el.modalSection) el.modalSection.value = isEdit ? String(row.sectionId || '') : String((el.modalSection.options[0] && el.modalSection.options[0].value) || '');
    if (el.modalSubject) el.modalSubject.value = isEdit ? String(row.subjectId || '') : '';
    if (el.modalAcademicYear) {
      const defaultYear = state.academicYears.find((y) => y.isCurrent);
      el.modalAcademicYear.value = isEdit ? String(row.academicYearId || '') : String((defaultYear && defaultYear.id) || '');
    }
    if (el.modalType) el.modalType.value = String(row?.assignmentType || 'WRITTEN');
    if (el.modalDifficulty) el.modalDifficulty.value = String(row?.difficultyLevel || 'MEDIUM');
    if (el.modalStatusField) el.modalStatusField.value = String(row?.status || 'PUBLISHED');
    if (el.modalEstimated) el.modalEstimated.value = String(Number(row?.estimatedTimeMinutes || 30));
    if (el.modalMaxMarks) el.modalMaxMarks.value = row && row.maxMarks != null ? String(row.maxMarks) : '';
    if (el.modalDueAt) el.modalDueAt.value = isEdit ? toDateTimeLocal(row.dueAt) : '';
    if (el.modalAllowResubmission) el.modalAllowResubmission.value = String(Boolean(row?.allowResubmission));
    if (el.modalTitleField) el.modalTitleField.value = isEdit ? String(row.title || '') : '';
    if (el.modalDescription) el.modalDescription.value = isEdit ? String(row.description || '') : '';

    if (el.modal) el.modal.classList.remove('hidden');
    if (window.GGShell.clearFieldErrors && el.modal instanceof HTMLElement) window.GGShell.clearFieldErrors(el.modal);
    setModalStatus('');
  }

  function closeModal() {
    if (el.modal) el.modal.classList.add('hidden');
    setModalStatus('');
  }

  function getRowById(homeworkId) {
    const wanted = String(homeworkId || '').trim();
    return state.rows.find((x) => String(x.homeworkId || '') === wanted) || null;
  }

  async function saveModal() {
    if (window.GGShell.denyIfReadOnly(!state.canManage, (msg) => setStatus(msg, true), READ_ONLY_REASON)) return;
    if (!(el.modalCampus && el.modalCourse && el.modalSection && el.modalTitleField && el.modalDueAt)) return;

    const payload = {
      token: token(),
      homeworkId: el.homeworkId && el.homeworkId.value ? String(el.homeworkId.value) : undefined,
      institutionId: institutionId() || undefined,
      campusId: String(el.modalCampus.value || '').trim(),
      courseId: String(el.modalCourse.value || '').trim(),
      sectionId: String(el.modalSection.value || '').trim(),
      subjectId: el.modalSubject && el.modalSubject.value ? String(el.modalSubject.value || '').trim() : undefined,
      academicYearId: el.modalAcademicYear && el.modalAcademicYear.value ? String(el.modalAcademicYear.value || '').trim() : undefined,
      title: String(el.modalTitleField.value || '').trim(),
      description: el.modalDescription ? String(el.modalDescription.value || '').trim() : '',
      assignmentType: el.modalType ? String(el.modalType.value || 'WRITTEN') : 'WRITTEN',
      difficultyLevel: el.modalDifficulty ? String(el.modalDifficulty.value || 'MEDIUM') : 'MEDIUM',
      estimatedTimeMinutes: el.modalEstimated ? Number(el.modalEstimated.value || 0) : 0,
      maxMarks: el.modalMaxMarks && String(el.modalMaxMarks.value || '').trim() !== ''
        ? Number(el.modalMaxMarks.value || 0)
        : null,
      dueAt: String(el.modalDueAt.value || '').trim(),
      allowResubmission: el.modalAllowResubmission ? String(el.modalAllowResubmission.value || 'false') === 'true' : false,
      status: el.modalStatusField ? String(el.modalStatusField.value || 'PUBLISHED') : 'PUBLISHED'
    };

    setModalStatus('Saving...');
    const out = await window.GGShell.postJson(window.GGShell.api('/homework/upsert'), payload);
    if (!out || out.ok === false) {
      if (window.GGShell.applyFieldErrors && el.modal instanceof HTMLElement && out && Array.isArray(out.errors)) {
        window.GGShell.applyFieldErrors(el.modal, out.errors);
      }
      setModalStatus((out && out.error) || 'Unable to save homework', true);
      return;
    }

    setStatus('Homework saved.');
    closeModal();
    await loadRows();
  }

  function bind() {
    if (el.institution) {
      el.institution.addEventListener('change', async () => {
        const ok = await loadLookups();
        if (!ok) return;
        state.page = 1;
        await loadRows();
      });
    }
    if (el.campus) el.campus.addEventListener('change', refreshSectionFilters);
    if (el.course) el.course.addEventListener('change', refreshSectionFilters);
    if (el.ward) {
      el.ward.addEventListener('change', async () => {
        state.page = 1;
        await loadRows();
      });
    }
    if (el.modalCampus) el.modalCampus.addEventListener('change', refreshModalSections);
    if (el.modalCourse) el.modalCourse.addEventListener('change', refreshModalSections);

    if (el.loadBtn) {
      el.loadBtn.addEventListener('click', async () => {
        state.page = 1;
        await loadRows();
      });
    }
    if (el.prevBtn) {
      el.prevBtn.addEventListener('click', async () => {
        if (state.page <= 1) return;
        state.page -= 1;
        await loadRows();
      });
    }
    if (el.nextBtn) {
      el.nextBtn.addEventListener('click', async () => {
        if (state.page >= state.totalPages) return;
        state.page += 1;
        await loadRows();
      });
    }

    if (el.addBtn) el.addBtn.addEventListener('click', () => openModal(null));
    if (el.closeBtn) el.closeBtn.addEventListener('click', closeModal);
    if (el.saveBtn) el.saveBtn.addEventListener('click', saveModal);

    if (el.body) {
      el.body.addEventListener('click', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest('.hw-edit');
        const view = target.closest('.hw-view');
        if (view instanceof HTMLElement) {
          const id = String(view.dataset.id || '').trim();
          if (id) window.location.href = `./homework_detail.html?id=${encodeURIComponent(id)}`;
          return;
        }
        if (btn instanceof HTMLElement) {
          const row = getRowById(btn.dataset.id);
          if (row) openModal(row);
        }
      });
    }

    if (el.search) {
      el.search.addEventListener('keydown', async (event) => {
        if (event.key !== 'Enter') return;
        state.page = 1;
        await loadRows();
      });
    }
  }

  async function boot() {
    window.GGShell.setupTableControls({
      tableWrap: document.querySelector('.table-wrap'),
      pageMeta: el.pageMeta,
      pageSize: el.pageSize,
      prevBtn: el.prevBtn,
      nextBtn: el.nextBtn
    });
    bind();
    const ok = await loadLookups();
    if (!ok) return;
    await loadRows();
  }

  window.GGShell.boot().then(boot);
})();
