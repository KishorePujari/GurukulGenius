(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Attendance',
    activeNav: 'attendance',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card">' +
        '<div class="dash-card-head table-actions-head"><button id="attendanceLoadLookupsBtn" type="button" class="pill">Load Context</button></div>' +
        '<div class="admin-filters">' +
          '<select id="attendanceInstitutionSelect"></select>' +
          '<select id="attendanceCampusSelect"></select>' +
          '<select id="attendanceAcademicYearSelect" aria-label="Academic year"></select>' +
          '<select id="attendanceCourseSelect" aria-label="Course"></select>' +
          '<select id="attendanceSectionSelect" aria-label="Section"></select>' +
          '<input id="attendanceDateInput" aria-label="Date" type="date" />' +
          '<input id="attendancePeriodInput" type="number" min="1" max="20" value="1" placeholder="Period" />' +
          '<button id="attendanceLoadStudentsBtn" type="button" class="pill">Load Students</button>' +
          '<button id="attendanceSaveSessionBtn" type="button" class="pill">Save Attendance</button>' +
        '</div>' +
        '<p id="attendancePageMeta" class="msg"></p>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Student</th><th>Admission</th><th>Status</th><th>In</th><th>Out</th><th>Remarks</th></tr></thead><tbody id="attendanceMarkBody"></tbody></table></div>' +
        '<p id="attendanceStatus" class="msg"></p>' +
      '</section>' +

      '<section class="dash-card">' +
        '<div class="dash-card-head table-actions-head"><button id="attendancePolicyLoadBtn" type="button" class="pill">Load Policies</button></div>' +
        '<div class="admin-filters">' +
          '<input id="attendancePolicyNameInput" placeholder="Policy name (optional)" />' +
          '<select id="attendancePolicyModeInput" aria-label="Attendance policy"><option value="PERIODIC">Periodic</option><option value="DAILY">Daily</option></select>' +
          '<input id="attendancePolicyPeriodsInput" type="number" min="1" max="20" value="1" placeholder="Required periods/day" />' +
          '<input id="attendancePolicyCutoffInput" aria-label="Attendance cutoff time" type="time" />' +
          '<label><input id="attendancePolicyLeaveInput" type="checkbox" checked />Allow leave marking</label>' +
          '<label><input id="attendancePolicyAutoAbsentInput" type="checkbox" />Auto absent after cutoff</label>' +
          '<label><input id="attendancePolicyParentNotifyInput" type="checkbox" checked />Notify parent on absent</label>' +
          '<button id="attendancePolicySaveBtn" type="button" class="pill">Save Policy</button>' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Policy</th><th>Campus</th><th>Course</th><th>Mode</th><th>Periods</th><th>Cutoff</th><th>Leave</th><th>Auto Absent</th><th>Parent Notify</th></tr></thead><tbody id="attendancePolicyBody"></tbody></table></div>' +
        '<p id="attendancePolicyStatus" class="msg"></p>' +
      '</section>' +

      '<section class="dash-card">' +
        '<div class="dash-card-head table-actions-head"><button id="attendanceComplianceLoadBtn" type="button" class="pill">Load Compliance</button></div>' +
        '<div class="admin-filters">' +
          '<input id="attendanceComplianceMonthInput" aria-label="Compliance month" type="month" />' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Teacher</th><th>Code</th><th>Expected</th><th>Actual</th><th>Marked Days</th><th>Compliance %</th></tr></thead><tbody id="attendanceComplianceBody"></tbody></table></div>' +
        '<p id="attendanceComplianceStatus" class="msg"></p>' +
      '</section>' +

      '<section class="dash-card">' +
        '<div class="dash-card-head table-actions-head"><button id="attendanceLeaveLoadBtn" type="button" class="pill">Load Leaves</button></div>' +
        '<div class="admin-filters">' +
          '<select id="attendanceLeaveStudentSelect" aria-label="Student requesting leave"></select>' +
          '<input id="attendanceLeaveFromInput" aria-label="From" type="date" />' +
          '<input id="attendanceLeaveToInput" aria-label="To" type="date" />' +
          '<input id="attendanceLeaveReasonInput" placeholder="Leave reason" />' +
          '<select id="attendanceLeaveFilterStatus" aria-label="Leave status"><option value="">All Status</option><option value="PENDING">PENDING</option><option value="APPROVED">APPROVED</option><option value="REJECTED">REJECTED</option><option value="CANCELLED">CANCELLED</option></select>' +
          '<button id="attendanceLeaveRequestBtn" type="button" class="pill">Request Leave</button>' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Student</th><th>Section</th><th>From</th><th>To</th><th>Days</th><th>Status</th><th>Reason</th><th>Action</th></tr></thead><tbody id="attendanceLeaveBody"></tbody></table></div>' +
        '<p id="attendanceLeaveStatus" class="msg"></p>' +
      '</section>' +

      '<section class="dash-card">' +
        '<div class="dash-card-head table-actions-head"><button id="attendanceWardLoadBtn" type="button" class="pill">Load Ward Summary</button></div>' +
        '<div class="admin-filters">' +
          '<select id="attendanceWardStudentSelect" aria-label="Student"></select>' +
          '<input id="attendanceWardMonthInput" aria-label="Attendance month" type="month" />' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody id="attendanceWardMetaBody"></tbody></table></div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Date</th><th>Present</th><th>Absent</th><th>Leave</th><th>Late</th><th>Half Day</th></tr></thead><tbody id="attendanceWardDailyBody"></tbody></table></div>' +
        '<p id="attendanceWardStatus" class="msg"></p>' +
      '</section>'
  });

  document.body.classList.add('attendance-page');

  const el = {
    institution: document.getElementById('attendanceInstitutionSelect'),
    campus: document.getElementById('attendanceCampusSelect'),
    academicYear: document.getElementById('attendanceAcademicYearSelect'),
    course: document.getElementById('attendanceCourseSelect'),
    section: document.getElementById('attendanceSectionSelect'),
    date: document.getElementById('attendanceDateInput'),
    period: document.getElementById('attendancePeriodInput'),
    loadLookupsBtn: document.getElementById('attendanceLoadLookupsBtn'),
    loadStudentsBtn: document.getElementById('attendanceLoadStudentsBtn'),
    saveSessionBtn: document.getElementById('attendanceSaveSessionBtn'),
    markBody: document.getElementById('attendanceMarkBody'),
    pageMeta: document.getElementById('attendancePageMeta'),
    status: document.getElementById('attendanceStatus'),

    policyName: document.getElementById('attendancePolicyNameInput'),
    policyMode: document.getElementById('attendancePolicyModeInput'),
    policyPeriods: document.getElementById('attendancePolicyPeriodsInput'),
    policyCutoff: document.getElementById('attendancePolicyCutoffInput'),
    policyLeave: document.getElementById('attendancePolicyLeaveInput'),
    policyAutoAbsent: document.getElementById('attendancePolicyAutoAbsentInput'),
    policyParentNotify: document.getElementById('attendancePolicyParentNotifyInput'),
    policyLoadBtn: document.getElementById('attendancePolicyLoadBtn'),
    policySaveBtn: document.getElementById('attendancePolicySaveBtn'),
    policyBody: document.getElementById('attendancePolicyBody'),
    policyStatus: document.getElementById('attendancePolicyStatus'),

    complianceMonth: document.getElementById('attendanceComplianceMonthInput'),
    complianceLoadBtn: document.getElementById('attendanceComplianceLoadBtn'),
    complianceBody: document.getElementById('attendanceComplianceBody'),
    complianceStatus: document.getElementById('attendanceComplianceStatus'),

    leaveStudent: document.getElementById('attendanceLeaveStudentSelect'),
    leaveFrom: document.getElementById('attendanceLeaveFromInput'),
    leaveTo: document.getElementById('attendanceLeaveToInput'),
    leaveReason: document.getElementById('attendanceLeaveReasonInput'),
    leaveFilterStatus: document.getElementById('attendanceLeaveFilterStatus'),
    leaveLoadBtn: document.getElementById('attendanceLeaveLoadBtn'),
    leaveRequestBtn: document.getElementById('attendanceLeaveRequestBtn'),
    leaveBody: document.getElementById('attendanceLeaveBody'),
    leaveStatus: document.getElementById('attendanceLeaveStatus'),

    wardStudent: document.getElementById('attendanceWardStudentSelect'),
    wardMonth: document.getElementById('attendanceWardMonthInput'),
    wardLoadBtn: document.getElementById('attendanceWardLoadBtn'),
    wardMetaBody: document.getElementById('attendanceWardMetaBody'),
    wardDailyBody: document.getElementById('attendanceWardDailyBody'),
    wardStatus: document.getElementById('attendanceWardStatus')
  };

  let lookups = {
    institutions: [],
    campuses: [],
    courses: [],
    academicYears: [],
    sections: []
  };
  let markRows = [];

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

  function getTodayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getMonthIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  function setStatus(node, text, isError) {
    if (!node) return;
    node.textContent = String(text || '');
    node.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function selectedInstitutionId() {
    return String(el.institution?.value || '').trim();
  }

  function selectedCampusId() {
    return String(el.campus?.value || '').trim();
  }

  function selectedAcademicYearId() {
    return String(el.academicYear?.value || '').trim();
  }

  function selectedCourseId() {
    return String(el.course?.value || '').trim();
  }

  function selectedSectionId() {
    return String(el.section?.value || '').trim();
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

  function fillSelect(node, items, toValue, toLabel, includeEmpty, emptyLabel) {
    if (!node) return;
    const options = [];
    if (includeEmpty) options.push(`<option value="">${escapeHtml(emptyLabel || 'All')}</option>`);
    (items || []).forEach((item) => {
      options.push(`<option value="${escapeHtml(toValue(item))}">${escapeHtml(toLabel(item))}</option>`);
    });
    node.innerHTML = options.join('');
  }

  function filterSections() {
    const campusId = selectedCampusId();
    const courseId = selectedCourseId();
    const academicYearId = selectedAcademicYearId();
    return (lookups.sections || []).filter((row) => {
      if (campusId && String(row.campusId || '') !== campusId) return false;
      if (courseId && String(row.courseId || '') !== courseId) return false;
      if (academicYearId && String(row.academicYearId || '') !== academicYearId) return false;
      return true;
    });
  }

  function renderSectionOptions() {
    const rows = filterSections();
    fillSelect(el.section, rows, (x) => x.id, (x) => x.name || '-', true, 'Select Section');
  }

  async function loadLookups() {
    const tk = token();
    if (!tk) return;

    setStatus(el.status, 'Loading attendance context...');
    const out = await window.GGShell.getJson(
      window.GGShell.api(
        `/attendance/lookups?${buildQuery({
          token: tk,
          institutionId: selectedInstitutionId() || undefined
        })}`
      )
    );

    if (!out || out.ok === false) {
      setStatus(el.status, (out && out.error) || 'Unable to load context', true);
      return;
    }

    lookups = {
      institutions: Array.isArray(out.institutions) ? out.institutions : [],
      campuses: Array.isArray(out.campuses) ? out.campuses : [],
      courses: Array.isArray(out.courses) ? out.courses : [],
      academicYears: Array.isArray(out.academicYears) ? out.academicYears : [],
      sections: Array.isArray(out.sections) ? out.sections : []
    };

    fillSelect(el.institution, lookups.institutions, (x) => x.id, (x) => x.name, false);
    const active = window.GGShell.getActiveProfile ? (window.GGShell.getActiveProfile() || {}) : {};
    const activeTenantId = String(active.tenantId || '').trim();
    if (activeTenantId && (lookups.institutions || []).some((x) => String(x.id || '') === activeTenantId)) {
      el.institution.value = activeTenantId;
    } else if (!selectedInstitutionId() && lookups.institutions.length) {
      el.institution.value = String(lookups.institutions[0].id || '');
    }

    fillSelect(el.campus, lookups.campuses, (x) => x.id, (x) => x.name, true, 'All Campuses');
    window.GGShell.selectContext(el.institution);
    window.GGShell.selectContext(el.campus);
    fillSelect(el.course, lookups.courses, (x) => x.id, (x) => x.name, true, 'All Courses');
    fillSelect(el.academicYear, lookups.academicYears, (x) => x.id, (x) => x.name, true, 'All Academic Years');
    const currentYear = (lookups.academicYears || []).find((x) => x.isCurrent);
    if (currentYear && el.academicYear) el.academicYear.value = String(currentYear.id || '');

    renderSectionOptions();
    fillLeaveStudentOptions();
    fillWardStudentOptions();

    setStatus(el.status, 'Context loaded. Choose section/date and click Load Students.');
    await loadPolicies();
    await loadCompliance();
    await loadLeaves();
    await loadWardSummary();
  }

  async function loadStudentsForMarking() {
    const tk = token();
    const sectionId = selectedSectionId();
    if (!tk || !sectionId) {
      setStatus(el.status, 'Select section first.', true);
      return;
    }

    setStatus(el.status, 'Loading section attendance...');
    const out = await window.GGShell.getJson(
      window.GGShell.api(
        `/students/list?${buildQuery({
          token: tk,
          institutionId: selectedInstitutionId() || undefined,
          campusId: selectedCampusId() || undefined,
          page: 1,
          pageSize: 500,
          isActive: true
        })}`
      )
    );

    if (!out || out.ok === false) {
      setStatus(el.status, (out && out.error) || 'Unable to load students', true);
      return;
    }

    const rows = Array.isArray(out.rows) ? out.rows : [];
    const currentSectionRows = rows.filter((row) => String(row.sectionId || '') === sectionId);
    markRows = currentSectionRows;

    const date = String(el.date?.value || '').trim();
    const periodNo = Number(el.period?.value || 1);
    const existingOut = await window.GGShell.getJson(
      window.GGShell.api(
        `/attendance/sessions?${buildQuery({
          token: tk,
          institutionId: selectedInstitutionId() || undefined,
          campusCourseSectionId: sectionId,
          fromDate: date || undefined,
          toDate: date || undefined,
          page: 1,
          pageSize: 1
        })}`
      )
    );

    const existingSession = existingOut && existingOut.ok && Array.isArray(existingOut.rows)
      ? existingOut.rows.find((x) => Number(x.period_no || 0) === periodNo)
      : null;

    let existingEntriesByStudent = new Map();
    if (existingSession && existingSession.session_id) {
      const entriesOut = await window.GGShell.getJson(
        window.GGShell.api(
          `/attendance/sessions/entries?${buildQuery({
            token: tk,
            institutionId: selectedInstitutionId() || undefined,
            sessionId: existingSession.session_id
          })}`
        )
      );
      if (entriesOut && entriesOut.ok && Array.isArray(entriesOut.rows)) {
        existingEntriesByStudent = new Map(entriesOut.rows.map((row) => [String(row.student_id || ''), row]));
      }
    }

    if (!markRows.length) {
      el.markBody.innerHTML = '<tr><td colspan="6">No active students in selected section.</td></tr>';
      el.pageMeta.textContent = '0 student(s) in section.';
      setStatus(el.status, 'No students available in selected section.', true);
      return;
    }

    el.markBody.innerHTML = markRows
      .map((row) => {
        const studentId = String(row.studentId || '');
        const existing = existingEntriesByStudent.get(studentId) || {};
        const status = String(existing.status || 'ABSENT');
        return (
          '<tr>' +
            `<td>${escapeHtml(row.fullName || '-')}</td>` +
            `<td>${escapeHtml(row.admissionNumber || row.studentUniqueId || '-')}</td>` +
            '<td>' +
              `<select data-student-id="${escapeHtml(studentId)}" class="attendance-status-select">` +
                `<option value="PRESENT"${status === 'PRESENT' ? ' selected' : ''}>PRESENT</option>` +
                `<option value="ABSENT"${status === 'ABSENT' ? ' selected' : ''}>ABSENT</option>` +
                `<option value="LEAVE"${status === 'LEAVE' ? ' selected' : ''}>LEAVE</option>` +
                `<option value="LATE"${status === 'LATE' ? ' selected' : ''}>LATE</option>` +
                `<option value="HALF_DAY"${status === 'HALF_DAY' ? ' selected' : ''}>HALF_DAY</option>` +
              '</select>' +
            '</td>' +
            `<td><input data-student-id="${escapeHtml(studentId)}" class="attendance-in-time" type="time" value="${escapeHtml(existing.in_time || '')}" /></td>` +
            `<td><input data-student-id="${escapeHtml(studentId)}" class="attendance-out-time" type="time" value="${escapeHtml(existing.out_time || '')}" /></td>` +
            `<td><input data-student-id="${escapeHtml(studentId)}" class="attendance-remarks" value="${escapeHtml(existing.remarks || '')}" placeholder="Optional" /></td>` +
          '</tr>'
        );
      })
      .join('');

    el.pageMeta.textContent = `${markRows.length} student(s) ready for marking.`;
    setStatus(el.status, existingSession ? 'Loaded existing session. Edit and save if needed.' : 'Students loaded. Mark and save attendance.');
  }

  async function saveAttendanceSession() {
    const tk = token();
    const sectionId = selectedSectionId();
    const date = String(el.date?.value || '').trim();
    const periodNo = Number(el.period?.value || 1);

    if (!tk || !sectionId || !date) {
      setStatus(el.status, 'Section and date are required.', true);
      return;
    }

    const statuses = Array.from(document.querySelectorAll('.attendance-status-select')).map((node) => ({
      studentId: String(node.getAttribute('data-student-id') || ''),
      status: String(node.value || 'ABSENT')
    }));

    const inTimes = new Map(
      Array.from(document.querySelectorAll('.attendance-in-time')).map((node) => [
        String(node.getAttribute('data-student-id') || ''),
        String(node.value || '')
      ])
    );
    const outTimes = new Map(
      Array.from(document.querySelectorAll('.attendance-out-time')).map((node) => [
        String(node.getAttribute('data-student-id') || ''),
        String(node.value || '')
      ])
    );
    const remarks = new Map(
      Array.from(document.querySelectorAll('.attendance-remarks')).map((node) => [
        String(node.getAttribute('data-student-id') || ''),
        String(node.value || '')
      ])
    );

    const entries = statuses
      .filter((x) => x.studentId)
      .map((x) => ({
        studentId: x.studentId,
        status: x.status,
        inTime: inTimes.get(x.studentId) || '',
        outTime: outTimes.get(x.studentId) || '',
        remarks: remarks.get(x.studentId) || ''
      }));

    setStatus(el.status, 'Saving attendance session...');
    const out = await window.GGShell.postJson(window.GGShell.api('/attendance/sessions/upsert'), {
      token: tk,
      institutionId: selectedInstitutionId() || undefined,
      campusCourseSectionId: sectionId,
      attendanceDate: date,
      periodNo,
      entries
    });

    if (!out || out.ok === false) {
      setStatus(el.status, (out && out.error) || 'Unable to save attendance session', true);
      return;
    }

    const counts = out.counts || {};
    setStatus(
      el.status,
      `Saved. Present: ${Number(counts.presentCount || 0)}, Absent: ${Number(counts.absentCount || 0)}, Leave: ${Number(counts.leaveCount || 0)}, Late: ${Number(counts.lateCount || 0)}, Half Day: ${Number(counts.halfDayCount || 0)}.`
    );
    await loadCompliance();
    await loadWardSummary();
  }

  async function loadPolicies() {
    const tk = token();
    if (!tk) return;

    setStatus(el.policyStatus, 'Loading policies...');
    const out = await window.GGShell.getJson(
      window.GGShell.api(
        `/attendance/policies?${buildQuery({
          token: tk,
          institutionId: selectedInstitutionId() || undefined,
          campusId: selectedCampusId() || undefined,
          courseId: selectedCourseId() || undefined,
          isActive: true
        })}`
      )
    );

    if (!out || out.ok === false) {
      setStatus(el.policyStatus, (out && out.error) || 'Unable to load policies', true);
      return;
    }

    const rows = Array.isArray(out.rows) ? out.rows : [];
    el.policyBody.innerHTML = rows
      .map((row) => (
        '<tr>' +
          `<td>${escapeHtml(row.policy_name || '-')}</td>` +
          `<td>${escapeHtml(row.campus_name || 'All')}</td>` +
          `<td>${escapeHtml(row.course_name || 'All')}</td>` +
          `<td>${escapeHtml(row.attendance_mode || '-')}</td>` +
          `<td>${escapeHtml(row.required_periods_per_day || 1)}</td>` +
          `<td>${escapeHtml(row.cutoff_time || '-')}</td>` +
          `<td>${Boolean(row.allow_leave_marking) ? 'Yes' : 'No'}</td>` +
          `<td>${Boolean(row.auto_absent_after_cutoff) ? 'Yes' : 'No'}</td>` +
          `<td>${Boolean(row.notify_parent_on_absent) ? 'Yes' : 'No'}</td>` +
        '</tr>'
      ))
      .join('') || '<tr><td colspan="9">No policies found.</td></tr>';

    setStatus(el.policyStatus, 'Policies loaded.');
  }

  async function savePolicy() {
    const tk = token();
    if (!tk) return;

    setStatus(el.policyStatus, 'Saving policy...');
    const out = await window.GGShell.postJson(window.GGShell.api('/attendance/policies/upsert'), {
      token: tk,
      institutionId: selectedInstitutionId() || undefined,
      campusId: selectedCampusId() || undefined,
      courseId: selectedCourseId() || undefined,
      policyName: String(el.policyName?.value || '').trim(),
      attendanceMode: String(el.policyMode?.value || 'PERIODIC').trim(),
      requiredPeriodsPerDay: Number(el.policyPeriods?.value || 1),
      cutoffTime: String(el.policyCutoff?.value || '').trim() || undefined,
      allowLeaveMarking: Boolean(el.policyLeave?.checked),
      autoAbsentAfterCutoff: Boolean(el.policyAutoAbsent?.checked),
      notifyParentOnAbsent: Boolean(el.policyParentNotify?.checked)
    });

    if (!out || out.ok === false) {
      setStatus(el.policyStatus, (out && out.error) || 'Unable to save policy', true);
      return;
    }

    setStatus(el.policyStatus, 'Policy saved.');
    await loadPolicies();
  }

  async function loadCompliance() {
    const tk = token();
    if (!tk) return;

    setStatus(el.complianceStatus, 'Loading compliance...');
    const out = await window.GGShell.getJson(
      window.GGShell.api(
        `/attendance/compliance?${buildQuery({
          token: tk,
          institutionId: selectedInstitutionId() || undefined,
          campusId: selectedCampusId() || undefined,
          month: String(el.complianceMonth?.value || '').trim() || undefined
        })}`
      )
    );

    if (!out || out.ok === false) {
      setStatus(el.complianceStatus, (out && out.error) || 'Unable to load compliance', true);
      return;
    }

    const rows = Array.isArray(out.rows) ? out.rows : [];
    el.complianceBody.innerHTML = rows
      .map((row) => (
        '<tr>' +
          `<td>${escapeHtml(row.full_name || '-')}</td>` +
          `<td>${escapeHtml(row.employee_code || '-')}</td>` +
          `<td>${escapeHtml(row.expected_periods || 0)}</td>` +
          `<td>${escapeHtml(row.actual_periods || 0)}</td>` +
          `<td>${escapeHtml(row.marked_days || 0)}</td>` +
          `<td>${escapeHtml(row.compliance_percent || 0)}</td>` +
        '</tr>'
      ))
      .join('') || '<tr><td colspan="6">No compliance data found.</td></tr>';

    setStatus(el.complianceStatus, `Compliance loaded for ${escapeHtml(out.month || '')}.`);
  }

  async function loadStudentList() {
    const tk = token();
    if (!tk) return [];

    const out = await window.GGShell.getJson(
      window.GGShell.api(
        `/students/list?${buildQuery({
          token: tk,
          institutionId: selectedInstitutionId() || undefined,
          campusId: selectedCampusId() || undefined,
          page: 1,
          pageSize: 500,
          isActive: true
        })}`
      )
    );

    if (!out || out.ok === false) return [];
    return Array.isArray(out.rows) ? out.rows : [];
  }

  function fillLeaveStudentOptions() {
    if (!el.leaveStudent) return;
    fillSelect(el.leaveStudent, markRows, (x) => x.studentId, (x) => `${x.fullName || '-'} • ${x.admissionNumber || x.studentUniqueId || '-'}`, true, 'Select Student');
  }

  function fillWardStudentOptions() {
    if (!el.wardStudent) return;
    fillSelect(el.wardStudent, markRows, (x) => x.studentId, (x) => `${x.fullName || '-'} • ${x.admissionNumber || x.studentUniqueId || '-'}`, true, 'My Ward');
  }

  async function ensureStudentOptions() {
    if (markRows.length) {
      fillLeaveStudentOptions();
      fillWardStudentOptions();
      return;
    }
    const rows = await loadStudentList();
    markRows = rows.filter((row) => {
      const sectionId = selectedSectionId();
      return !sectionId || String(row.sectionId || '') === sectionId;
    });
    fillLeaveStudentOptions();
    fillWardStudentOptions();
  }

  async function requestLeave() {
    const tk = token();
    if (!tk) return;

    const studentId = String(el.leaveStudent?.value || '').trim();
    const fromDate = String(el.leaveFrom?.value || '').trim();
    const toDate = String(el.leaveTo?.value || '').trim();
    if (!studentId || !fromDate || !toDate) {
      setStatus(el.leaveStatus, 'Student, from date and to date are required.', true);
      return;
    }

    setStatus(el.leaveStatus, 'Submitting leave request...');
    const out = await window.GGShell.postJson(window.GGShell.api('/attendance/leaves/request'), {
      token: tk,
      institutionId: selectedInstitutionId() || undefined,
      studentId,
      fromDate,
      toDate,
      reason: String(el.leaveReason?.value || '').trim() || undefined
    });

    if (!out || out.ok === false) {
      setStatus(el.leaveStatus, (out && out.error) || 'Unable to request leave', true);
      return;
    }

    setStatus(el.leaveStatus, 'Leave request submitted.');
    await loadLeaves();
  }

  async function reviewLeave(leaveRequestId, decision) {
    const tk = token();
    if (!tk || !leaveRequestId) return;

    let note = '';
    if (decision === 'REJECT') {
      note = window.prompt('Reason for rejection') || '';
    }

    setStatus(el.leaveStatus, `${decision === 'APPROVE' ? 'Approving' : 'Rejecting'} leave...`);
    const out = await window.GGShell.postJson(window.GGShell.api('/attendance/leaves/review'), {
      token: tk,
      institutionId: selectedInstitutionId() || undefined,
      leaveRequestId,
      decision,
      note: note || undefined
    });

    if (!out || out.ok === false) {
      setStatus(el.leaveStatus, (out && out.error) || 'Unable to review leave', true);
      return;
    }

    setStatus(el.leaveStatus, `Leave ${decision === 'APPROVE' ? 'approved' : decision === 'REJECT' ? 'rejected' : 'updated'}.`);
    await loadLeaves();
    await loadStudentsForMarking();
    await loadWardSummary();
  }

  async function loadLeaves() {
    const tk = token();
    if (!tk) return;

    await ensureStudentOptions();

    setStatus(el.leaveStatus, 'Loading leave requests...');
    const out = await window.GGShell.getJson(
      window.GGShell.api(
        `/attendance/leaves?${buildQuery({
          token: tk,
          institutionId: selectedInstitutionId() || undefined,
          campusId: selectedCampusId() || undefined,
          status: String(el.leaveFilterStatus?.value || '').trim() || undefined,
          page: 1,
          pageSize: 100
        })}`
      )
    );

    if (!out || out.ok === false) {
      setStatus(el.leaveStatus, (out && out.error) || 'Unable to load leaves', true);
      return;
    }

    const rows = Array.isArray(out.rows) ? out.rows : [];
    el.leaveBody.innerHTML = rows
      .map((row) => {
        const canReview = Boolean(out.canReview) && String(row.status || '') === 'PENDING';
        const actions = canReview
          ? `<button type="button" class="pill attendance-leave-approve" data-id="${escapeHtml(row.leave_request_id)}">Approve</button><button type="button" class="pill attendance-leave-reject" data-id="${escapeHtml(row.leave_request_id)}">Reject</button>`
          : '-';
        return (
          '<tr>' +
            `<td>${escapeHtml(row.student_name || '-')}</td>` +
            `<td>${escapeHtml(row.section_name || '-')}</td>` +
            `<td>${escapeHtml(row.from_date || '-')}</td>` +
            `<td>${escapeHtml(row.to_date || '-')}</td>` +
            `<td>${escapeHtml(row.total_days || 0)}</td>` +
            `<td>${escapeHtml(row.status || '-')}</td>` +
            `<td>${escapeHtml(row.reason || '-')}</td>` +
            `<td>${actions}</td>` +
          '</tr>'
        );
      })
      .join('') || '<tr><td colspan="8">No leave requests found.</td></tr>';

    Array.from(document.querySelectorAll('.attendance-leave-approve')).forEach((btn) => {
      btn.addEventListener('click', () => reviewLeave(String(btn.getAttribute('data-id') || ''), 'APPROVE'));
    });
    Array.from(document.querySelectorAll('.attendance-leave-reject')).forEach((btn) => {
      btn.addEventListener('click', () => reviewLeave(String(btn.getAttribute('data-id') || ''), 'REJECT'));
    });

    setStatus(el.leaveStatus, `Loaded ${rows.length} leave request(s).`);
  }

  async function loadWardSummary() {
    const tk = token();
    if (!tk) return;

    await ensureStudentOptions();

    setStatus(el.wardStatus, 'Loading ward summary...');
    const out = await window.GGShell.getJson(
      window.GGShell.api(
        `/attendance/ward-summary?${buildQuery({
          token: tk,
          institutionId: selectedInstitutionId() || undefined,
          studentId: String(el.wardStudent?.value || '').trim() || undefined,
          month: String(el.wardMonth?.value || '').trim() || undefined
        })}`
      )
    );

    if (!out || out.ok === false) {
      setStatus(el.wardStatus, (out && out.error) || 'Unable to load ward summary', true);
      el.wardMetaBody.innerHTML = '<tr><td colspan="2">No data</td></tr>';
      el.wardDailyBody.innerHTML = '<tr><td colspan="6">No data</td></tr>';
      return;
    }

    const totals = out.totals || {};
    const peer = out.peer || {};

    el.wardMetaBody.innerHTML = [
      ['Student', `${out.student?.fullName || '-'}${out.student?.sectionName ? ` • ${out.student.sectionName}` : ''}`],
      ['Month', out.month || '-'],
      ['Present', totals.present || 0],
      ['Absent', totals.absent || 0],
      ['Leave', totals.leave || 0],
      ['Late', totals.late || 0],
      ['Half Day', totals.halfDay || 0],
      ['Attendance %', totals.attendancePercent || 0],
      ['Section Strength', peer.sectionStrength || 0],
      ['Section Median %', peer.medianPercent || 0],
      ['My Percentile', peer.myPercentile || 0]
    ].map((row) => `<tr><td>${escapeHtml(row[0])}</td><td>${escapeHtml(row[1])}</td></tr>`).join('');

    const dailyRows = Array.isArray(out.daily) ? out.daily : [];
    el.wardDailyBody.innerHTML = dailyRows
      .map((row) => (
        '<tr>' +
          `<td>${escapeHtml(row.date || '-')}</td>` +
          `<td>${escapeHtml(row.present || 0)}</td>` +
          `<td>${escapeHtml(row.absent || 0)}</td>` +
          `<td>${escapeHtml(row.leave || 0)}</td>` +
          `<td>${escapeHtml(row.late || 0)}</td>` +
          `<td>${escapeHtml(row.halfDay || 0)}</td>` +
        '</tr>'
      ))
      .join('') || '<tr><td colspan="6">No daily attendance records in selected month.</td></tr>';

    setStatus(el.wardStatus, 'Ward summary loaded.');
  }

  function bindEvents() {
    el.loadLookupsBtn?.addEventListener('click', loadLookups);
    el.institution?.addEventListener('change', loadLookups);
    el.campus?.addEventListener('change', renderSectionOptions);
    el.course?.addEventListener('change', renderSectionOptions);
    el.academicYear?.addEventListener('change', renderSectionOptions);

    el.loadStudentsBtn?.addEventListener('click', loadStudentsForMarking);
    el.saveSessionBtn?.addEventListener('click', saveAttendanceSession);

    el.policyLoadBtn?.addEventListener('click', loadPolicies);
    el.policySaveBtn?.addEventListener('click', savePolicy);

    el.complianceLoadBtn?.addEventListener('click', loadCompliance);

    el.leaveLoadBtn?.addEventListener('click', loadLeaves);
    el.leaveRequestBtn?.addEventListener('click', requestLeave);
    el.leaveFilterStatus?.addEventListener('change', loadLeaves);

    el.wardLoadBtn?.addEventListener('click', loadWardSummary);
  }

  async function boot() {
    await window.GGShell.boot();

    if (el.date) el.date.value = getTodayIso();
    if (el.complianceMonth) el.complianceMonth.value = getMonthIso();
    if (el.wardMonth) el.wardMonth.value = getMonthIso();

    bindEvents();
    await loadLookups();
    await loadStudentsForMarking();
  }

  boot();
})();
