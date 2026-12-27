(function () {
  'use strict';

  const C = window.GGAttendanceCommon;
  const READ_ONLY_REASON = 'View-only access. You cannot modify attendance policies.';

  window.GGShell.mountPage({
    title: 'Attendance Policy',
    activeNav: 'attendance_policy',
    includeContextPanel: false,
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Attendance Policies',
        addBtnId: 'apOpenCreateBtn',
        addBtnLabel: 'Add Policy',
        filtersHtml:
          '<label class="masters-field"><span>Institution</span><select id="apInstitution"></select></label>' +
          '<label class="masters-field"><span>Search</span><input id="apSearch" placeholder="Search code/name/mode" /></label>' +
          '<label class="masters-field"><span>Status</span><select id="apStatusFilter"><option value="">All</option><option value="true">Active</option><option value="false">Inactive</option></select></label>' +
          '<label class="masters-field"><span>Page Size</span><select id="apPageSize"><option value="5">5</option><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select></label>' +
          '<button id="apLoadBtn" type="button" class="pill">Load</button>' +
          '<button id="apPrevBtn" type="button" class="pill">Prev</button>' +
          '<button id="apNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'apPageMeta',
        tableHeadHtml:
          '<tr>' +
            '<th>Code</th><th>Name</th><th>Mode</th><th>Sources</th><th>Statuses</th><th>Edit Window</th><th>Mobile View</th><th>Periods</th><th>Cutoff</th><th>Leave</th><th>Auto Absent</th><th>Parent Notify</th><th>Sort</th><th>Active</th><th>Actions</th>' +
          '</tr>',
        tableBodyId: 'apBody',
        statusId: 'apStatus'
      }) +
      window.GGShell.templates.adminModal({
        id: 'apModal',
        titleId: 'apModalTitle',
        title: 'Add Attendance Policy',
        bodyHtml:
          '<input id="apPolicyId" type="hidden" />' +
          '<div class="admin-form-grid masters-form-grid">' +
            '<label><span>Applies to</span><select id="apPolicyCampus"></select></label>' +
            '<label><span>Policy Code *</span><input id="apPolicyCode" name="policyCode" maxlength="40" placeholder="e.g. DAILY_CLASSIC" /></label>' +
            '<label><span>Policy Name *</span><input id="apPolicyName" name="policyName" maxlength="140" placeholder="e.g. Daily Attendance" /></label>' +
            '<label><span>Capture Mode</span><select id="apMode" name="attendanceMode"><option value="ONCE_DAILY">Once Daily</option><option value="TWICE_DAILY">Twice Daily</option><option value="EVERY_PERIOD">Every period (timetable subject)</option><option value="EVENT_BASED">Once an Event</option><option value="MIXED">Mixed</option></select></label>' +
            '<label><span>Attendance Sources</span><input id="apSources" name="attendanceSources" placeholder="MANUAL, RFID, BIOMETRIC, QR, MIXED" /></label>' +
            '<label><span>Allowed Statuses</span><input id="apAllowedStatuses" name="allowedStatuses" placeholder="PRESENT, ABSENT, LATE, LEAVE, HALF_DAY" /></label>' +
            '<label><span>Teacher edit hours (0 = correction only)</span><input id="apTeacherEditHours" name="teacherEditWindowHours" type="number" min="0" max="168" value="0" /></label>' +
            '<label><span>Admin can edit after teacher window</span><select id="apAdminEditAfterLock" name="adminEditAfterLock"><option value="true">Yes</option><option value="false">No</option></select></label>' +
            '<label><span>Require Reason For Edit</span><select id="apRequireReasonForEdit" name="requireReasonForEdit"><option value="true">Yes</option><option value="false">No</option></select></label>' +
            '<label><span>Mobile View Mode</span><select id="apMobileViewMode" name="mobileViewMode"><option value="TABLE">Table</option><option value="GALLERY">Gallery</option><option value="FOCUS_CAROUSEL">Focus Carousel</option></select></label>' +
            '<label class="hidden"><span>Afternoon starts</span><input id="apAfternoon" type="time" value="12:00" /></label>' +
            '<label><span>Required Periods/Day</span><input id="apPeriods" name="requiredPeriodsPerDay" type="number" min="1" max="20" value="1" /></label>' +
            '<label><span>Cutoff Time</span><input id="apCutoff" name="cutoffTime" type="time" /></label>' +
            '<label><span>Remind teachers</span><select id="apTeacherReminder"><option value="false">No</option><option value="true">Yes</option></select></label>' +
            '<label><span>Sort Order</span><input id="apSort" name="sortOrder" type="number" min="1" max="9999" value="100" /></label>' +
            '<label><span>Allow Leave</span><select id="apAllowLeave" name="allowLeaveMarking"><option value="true">Yes</option><option value="false">No</option></select></label>' +
            '<label><span>Auto Absent After Cutoff</span><select id="apAutoAbsent" name="autoAbsentAfterCutoff"><option value="false">No</option><option value="true">Yes</option></select></label>' +
            '<label><span>Late if arrival is after (optional)</span><input id="apLateAfter" type="time" /></label>' +
            '<label><span>Notify parents of late arrivals</span><select id="apLateNotify"><option value="false">No</option><option value="true">Yes</option></select></label>' +
            '<label><span>Notify Parent On Absent</span><select id="apParentNotify" name="notifyParentOnAbsent"><option value="true">Yes</option><option value="false">No</option></select></label>' +
            '<label><span>Active</span><select id="apActive" name="isActive"><option value="true">Yes</option><option value="false">No</option></select></label>' +
          '</div>' +
          '<p id="apModalStatus" class="msg"></p>',
        saveBtnId: 'apSaveBtn',
        closeBtnId: 'apCloseBtn'
      })
  });

  document.body.classList.add('attendance-page', 'masters-page');

  const el = {
    institution: document.getElementById('apInstitution'),
    search: document.getElementById('apSearch'),
    statusFilter: document.getElementById('apStatusFilter'),
    pageSize: document.getElementById('apPageSize'),
    loadBtn: document.getElementById('apLoadBtn'),
    prevBtn: document.getElementById('apPrevBtn'),
    nextBtn: document.getElementById('apNextBtn'),
    addBtn: document.getElementById('apOpenCreateBtn'),
    pageMeta: document.getElementById('apPageMeta'),
    body: document.getElementById('apBody'),
    status: document.getElementById('apStatus'),
    modal: document.getElementById('apModal'),
    modalTitle: document.getElementById('apModalTitle'),
    modalStatus: document.getElementById('apModalStatus'),
    saveBtn: document.getElementById('apSaveBtn'),
    closeBtn: document.getElementById('apCloseBtn'),
    policyId: document.getElementById('apPolicyId'),
    scope: document.getElementById('apPolicyCampus'),
    code: document.getElementById('apPolicyCode'),
    name: document.getElementById('apPolicyName'),
    mode: document.getElementById('apMode'),
    sources: document.getElementById('apSources'),
    allowedStatuses: document.getElementById('apAllowedStatuses'),
    teacherEditHours: document.getElementById('apTeacherEditHours'),
    adminEditAfterLock: document.getElementById('apAdminEditAfterLock'),
    requireReasonForEdit: document.getElementById('apRequireReasonForEdit'),
    mobileViewMode: document.getElementById('apMobileViewMode'),
    periods: document.getElementById('apPeriods'),
    lateAfter: document.getElementById('apLateAfter'),
    lateNotify: document.getElementById('apLateNotify'),
    cutoff: document.getElementById('apCutoff'),
    teacherReminder: document.getElementById('apTeacherReminder'),
    sort: document.getElementById('apSort'),
    allowLeave: document.getElementById('apAllowLeave'),
    autoAbsent: document.getElementById('apAutoAbsent'),
    parentNotify: document.getElementById('apParentNotify'),
    active: document.getElementById('apActive')
  };

  const state = {
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
    rows: [],
    canManage: false,
    searchTimer: null
  };

  function institutionId() { return String(el.institution.value || '').trim(); }
  function setPageStatus(text, isError) { C.setStatus(el.status, text, isError); }
  function setModalStatus(text, isError) { C.setStatus(el.modalStatus, text, isError); }
  function clearModalErrors() {
    if (window.GGShell.clearFieldErrors && el.modal) window.GGShell.clearFieldErrors(el.modal);
  }
  function applyModalApiErrors(out) {
    if (window.GGShell.applyFieldErrors && el.modal && out && Array.isArray(out.errors)) {
      window.GGShell.applyFieldErrors(el.modal, out.errors);
    }
  }
  function toBool(text, fallback) {
    const value = String(text || '').trim().toLowerCase();
    if (value === 'true') return true;
    if (value === 'false') return false;
    return fallback;
  }
  function modeLabel(mode) {
    const key = String(mode || '').trim().toUpperCase();
    if (key === 'DAILY' || key === 'ONCE_DAILY') return 'Once Daily';
    if (key === 'TWICE_DAILY') return 'Twice Daily';
    if (key === 'PERIODIC' || key === 'EVERY_PERIOD') return 'Every Period';
    if (key === 'MIXED') return 'Mixed';
    return 'Once an Event';
  }
  const afternoon=document.getElementById('apAfternoon');
  function updateSessions(){
    const twice=el.mode.value==='TWICE_DAILY';
    afternoon.closest('label').classList.toggle('hidden',!twice);
    el.periods.disabled=twice;
    if(twice)el.periods.value='2';
  }
  el.mode.addEventListener('change',updateSessions);

  function modeValue(mode) {
    const key = String(mode || '').trim().toUpperCase();
    if (key === 'DAILY' || key === 'ONCE_DAILY') return 'ONCE_DAILY';
    if (key === 'TWICE_DAILY') return 'TWICE_DAILY';
    if (key === 'PERIODIC' || key === 'EVERY_PERIOD') return 'EVERY_PERIOD';
    if (key === 'MIXED') return 'MIXED';
    return 'EVENT_BASED';
  }
  function normalizeCsv(value) {
    return Array.from(new Set(String(value || '')
      .split(',')
      .map((x) => String(x || '').trim().toUpperCase())
      .filter(Boolean)));
  }
  function csvFromArray(value) {
    if (!Array.isArray(value)) return '';
    return value.map((x) => String(x || '').trim().toUpperCase()).filter(Boolean).join(', ');
  }

  function updatePager() {
    el.prevBtn.disabled = state.page <= 1;
    el.nextBtn.disabled = state.page >= state.totalPages;
  }

  function updateMeta() {
    if (!state.total) {
      el.pageMeta.textContent = 'No records';
      return;
    }
    const start = ((state.page - 1) * state.pageSize) + 1;
    const end = Math.min(state.total, start + state.rows.length - 1);
    el.pageMeta.textContent = `Showing ${start}-${end} of ${state.total} • Page ${state.page} of ${state.totalPages}`;
  }

  function renderRows() {
    if (!state.rows.length) {
      el.body.innerHTML = '<tr><td colspan="15">No policies found.</td></tr>';
      updatePager();
      updateMeta();
      return;
    }
    el.body.innerHTML = state.rows.map((row) => {
      const id = C.escapeHtml(row.policy_id || '');
      const modify = state.canManage
        ? `<button type="button" class="pill table-action ap-edit" data-id="${id}">Modify</button>`
        : `<button type="button" class="pill table-action readonly-dither" disabled aria-disabled="true" title="${C.escapeHtml(READ_ONLY_REASON)}">Modify</button>`;
      return (
        '<tr>' +
          `<td>${C.escapeHtml(row.policy_code || '-')}</td>` +
          `<td>${C.escapeHtml(row.policy_name || '-')}<br><small>${C.escapeHtml(row.campus_id?state.campuses.get(row.campus_id)||'Campus':'All campuses')}</small></td>` +
          `<td>${C.escapeHtml(modeLabel(row.attendance_mode))}</td>` +
          `<td>${C.escapeHtml(Array.isArray(row.attendance_sources) ? row.attendance_sources.join(', ') : '-')}</td>` +
          `<td>${C.escapeHtml(Array.isArray(row.allowed_statuses) ? row.allowed_statuses.join(', ') : '-')}</td>` +
          `<td>${C.escapeHtml(`${Number(row.teacher_edit_window_hours || 0)}h`)}</td>` +
          `<td>${C.escapeHtml(row.mobile_view_mode || 'GALLERY')}</td>` +
          `<td>${C.escapeHtml(row.required_periods_per_day || 1)}</td>` +
          `<td>${C.escapeHtml(row.cutoff_time || '-')}</td>` +
          `<td>${Boolean(row.allow_leave_marking) ? 'Yes' : 'No'}</td>` +
          `<td>${Boolean(row.auto_absent_after_cutoff) ? 'Yes' : 'No'}</td>` +
          `<td>${Boolean(row.notify_parent_on_absent) ? 'Yes' : 'No'}</td>` +
          `<td>${C.escapeHtml(row.sort_order || 100)}</td>` +
          `<td>${Boolean(row.is_active) ? 'true' : 'false'}</td>` +
          `<td>${modify}</td>` +
        '</tr>'
      );
    }).join('');
    updatePager();
    updateMeta();
  }

  async function loadContext() {
    const requestedInstitutionId = institutionId();
    const activeInstitutionId = C.getActiveInstitutionId();
    const out = await C.loadLookups({ institutionId: requestedInstitutionId || activeInstitutionId });
    if (!out.ok) return setPageStatus(out.error || 'Unable to load context', true);
    C.fillSelect(el.institution, out.data.institutions, (x) => x.id, (x) => x.name, false);
    state.campuses=new Map(out.data.campuses.map(c=>[c.id,c.name]));
    el.scope.replaceChildren(new Option('All campuses',''),...out.data.campuses.map(c=>new Option(c.name,c.id)));
    if (requestedInstitutionId && out.data.institutions.some((x) => String(x.id) === requestedInstitutionId)) {
      el.institution.value = requestedInstitutionId;
    } else if (activeInstitutionId && out.data.institutions.some((x) => String(x.id) === activeInstitutionId)) {
      el.institution.value = activeInstitutionId;
    }
    await loadPolicies();
  }

  async function loadPolicies() {
    setPageStatus('Loading...');
    state.pageSize = Number(el.pageSize.value || 10);
    const out = await window.GGShell.getJson(window.GGShell.api(`/attendance/policies?${C.buildQuery({
      token: C.token(),
      institutionId: institutionId() || undefined,
      search: String(el.search.value || '').trim() || undefined,
      isActive: String(el.statusFilter.value || '').trim() || undefined,
      page: state.page,
      pageSize: state.pageSize
    })}`));
    if (!out || out.ok === false) return setPageStatus((out && out.error) || 'Unable to load policies', true);

    state.canManage = Boolean(out.canManage);
    state.rows = Array.isArray(out.rows) ? out.rows : [];
    state.total = Number(out.total || 0);
    state.totalPages = Math.max(1, Number(out.totalPages || 1));
    state.page = Math.max(1, Number(out.page || state.page));
    renderRows();

    window.GGShell.applyReadOnlyState(el.addBtn, !state.canManage, READ_ONLY_REASON);
    window.GGShell.applyReadOnlyState(el.saveBtn, !state.canManage, READ_ONLY_REASON);
    setPageStatus(state.canManage ? 'Ready.' : 'View-only access.');
  }

  function openModal(row) {
    if (window.GGShell.denyIfReadOnly(!state.canManage, (msg) => setPageStatus(msg, true), READ_ONLY_REASON)) return;
    const isEdit = Boolean(row);
    el.modalTitle.textContent = isEdit ? 'Modify Attendance Policy' : 'Add Attendance Policy';
    el.policyId.value = isEdit ? String(row.policy_id || '') : '';
    el.scope.value=isEdit?row.campus_id||'':'';
    el.scope.disabled=isEdit;
    el.scope.parentElement.hidden=!isEdit&&state.campuses.size<2;
    el.code.value = isEdit ? String(row.policy_code || '') : '';
    el.name.value = isEdit ? String(row.policy_name || '') : '';
    el.mode.value = isEdit ? modeValue(row.attendance_mode) : 'ONCE_DAILY';
    el.sources.value = isEdit ? csvFromArray(row.attendance_sources) : 'MANUAL';
    el.allowedStatuses.value = isEdit ? csvFromArray(row.allowed_statuses) : 'PRESENT, ABSENT, LATE, LEAVE, HALF_DAY';
    el.teacherEditHours.value = String(isEdit ? Number(row.teacher_edit_window_hours || 0) : 0);
    el.adminEditAfterLock.value = String(isEdit ? Boolean(row.admin_edit_after_lock) : true);
    el.requireReasonForEdit.value = String(isEdit ? Boolean(row.require_reason_for_edit) : true);
    el.mobileViewMode.value = String(isEdit ? (row.mobile_view_mode || 'GALLERY') : 'GALLERY');
    el.periods.value = String(isEdit ? Number(row.required_periods_per_day || 1) : 1);
    afternoon.value = isEdit ? row.afternoon_start || '12:00' : '12:00';
    updateSessions();
    el.lateAfter.value=isEdit?String(row.late_after||'').slice(0,5):'';
    el.lateNotify.value=String(isEdit&&!!row.notify_parent_on_late);
    el.teacherReminder.value=String(isEdit&&!!row.notify_teacher_reminder);
    state.reminderMinutes=isEdit?row.reminder_minutes_before??undefined:undefined;
    el.cutoff.value = isEdit ? String(row.cutoff_time || '') : '';
    el.sort.value = String(isEdit ? Number(row.sort_order || 100) : 100);
    el.allowLeave.value = String(isEdit ? Boolean(row.allow_leave_marking) : true);
    el.autoAbsent.value = String(isEdit ? Boolean(row.auto_absent_after_cutoff) : false);
    el.parentNotify.value = String(isEdit ? Boolean(row.notify_parent_on_absent) : true);
    el.active.value = String(isEdit ? Boolean(row.is_active) : true);
    clearModalErrors();
    setModalStatus('');
    el.modal.classList.remove('hidden');
  }

  function closeModal() {
    el.modal.classList.add('hidden');
    clearModalErrors();
    setModalStatus('');
  }

  function validateModal() {
    const code = String(el.code.value || '').trim().toUpperCase();
    const name = String(el.name.value || '').trim();
    if (!code) return 'Policy code is required.';
    if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code)) return 'Policy code must be 2-40 chars with letters, numbers, underscore or hyphen.';
    if (!name) return 'Policy name is required.';
    return '';
  }

  async function savePolicy() {
    if (window.GGShell.denyIfReadOnly(!state.canManage, (msg) => setModalStatus(msg, true), READ_ONLY_REASON)) return;
    clearModalErrors();
    const validationError = validateModal();
    if (validationError) return setModalStatus(validationError, true);

    setModalStatus('Saving...');
    const out = await window.GGShell.postJson(window.GGShell.api('/attendance/policies/upsert'), {
      token: C.token(),
      policyId: String(el.policyId.value || '').trim() || undefined,
      policyCampusId: el.scope.value||undefined,
      institutionId: institutionId() || undefined,
      policyCode: String(el.code.value || '').trim().toUpperCase(),
      policyName: String(el.name.value || '').trim(),
      attendanceMode: String(el.mode.value || 'ONCE_DAILY').trim(),
      attendanceSources: normalizeCsv(el.sources.value),
      allowedStatuses: normalizeCsv(el.allowedStatuses.value),
      teacherEditWindowHours: Number(el.teacherEditHours.value || 0),
      adminEditAfterLock: toBool(el.adminEditAfterLock.value, true),
      requireReasonForEdit: toBool(el.requireReasonForEdit.value, true),
      mobileViewMode: String(el.mobileViewMode.value || 'GALLERY').trim().toUpperCase(),
      requiredPeriodsPerDay: Number(el.periods.value || 1),
      afternoonStart: el.mode.value==='TWICE_DAILY' ? afternoon.value || '12:00' : undefined,
      lateAfter: el.lateAfter.value||undefined,
      notifyParentOnLate: el.lateNotify.value==='true',
      notifyTeacherReminder: el.teacherReminder.value==='true',
      reminderMinutesBefore: state.reminderMinutes,
      cutoffTime: String(el.cutoff.value || '').trim() || undefined,
      allowLeaveMarking: toBool(el.allowLeave.value, true),
      autoAbsentAfterCutoff: toBool(el.autoAbsent.value, false),
      notifyParentOnAbsent: toBool(el.parentNotify.value, true),
      sortOrder: Number(el.sort.value || 100),
      isActive: toBool(el.active.value, true)
    });
    if (!out || out.ok === false) {
      applyModalApiErrors(out);
      return setModalStatus((out && out.error) || 'Unable to save policy', true);
    }

    closeModal();
    setPageStatus('Policy saved.');
    await loadPolicies();
  }

  function bind() {
    el.loadBtn.addEventListener('click', async () => {
      state.page = 1;
      await loadPolicies();
    });
    el.pageSize.addEventListener('change', async () => {
      state.page = 1;
      await loadPolicies();
    });
    el.statusFilter.addEventListener('change', async () => {
      state.page = 1;
      await loadPolicies();
    });
    el.search.addEventListener('input', () => {
      if (state.searchTimer) window.clearTimeout(state.searchTimer);
      state.searchTimer = window.setTimeout(async () => {
        state.page = 1;
        await loadPolicies();
      }, 250);
    });
    el.institution.addEventListener('change', async () => {
      state.page = 1;
      await loadContext();
    });
    el.prevBtn.addEventListener('click', async () => {
      if (state.page <= 1) return;
      state.page -= 1;
      await loadPolicies();
    });
    el.nextBtn.addEventListener('click', async () => {
      if (state.page >= state.totalPages) return;
      state.page += 1;
      await loadPolicies();
    });
    el.addBtn.addEventListener('click', () => openModal(null));
    el.body.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!target.classList.contains('ap-edit')) return;
      const id = String(target.getAttribute('data-id') || '');
      const row = state.rows.find((x) => String(x.policy_id || '') === id);
      if (row) openModal(row);
    });
    el.saveBtn.addEventListener('click', savePolicy);
    el.closeBtn.addEventListener('click', closeModal);
    el.modal.addEventListener('click', (event) => {
      if (event.target === el.modal) closeModal();
    });
  }

  (async function boot() {
    await window.GGShell.boot();
    bind();
    await loadContext();
  })();
})();
