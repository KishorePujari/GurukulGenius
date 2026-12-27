(function () {
  'use strict';

  const C = window.GGAttendanceCommon;
  const REQUIRED_CAPABILITY = 'ATTENDANCE_REVIEW';
  const NO_ACCESS_REDIRECT = './dashboard.html';
  const READ_ONLY_REASON = 'Read-only access. You can review attendance but cannot save changes.';

  const STATUS_ORDER = ['PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY', 'NOT_MARKED'];
  const STATUS_SHORT = {
    PRESENT: 'P',
    ABSENT: 'A',
    LATE: 'L',
    LEAVE: 'LV',
    HALF_DAY: 'HD',
    NOT_MARKED: '-'
  };

  window.GGShell.mountPage({
    title: 'Attendance Review',
    activeNav: 'attendance_review',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card at-shell ar-shell">' +
        '<div class="dash-card-head table-actions-head at-head"><h3>Attendance Review Matrix</h3></div>' +
        '<div class="admin-filters at-filters ar-filters">' +
          '<select id="arInstitution" aria-label="Institution"></select>' +
          '<select id="arCampus" aria-label="Campus"></select>' +
          '<select id="arCourse" aria-label="Course"></select>' +
          '<select id="arSection" aria-label="Section"></select>' +
          '<select id="arAcademicYear" aria-label="Academic year"></select>' +
          '<select id="arPeriod" hidden aria-label="Attendance session"></select>' +
          '<input id="arMonth" aria-label="Month" type="month" />' +
        '</div>' +
        '<div class="at-filters-actions ar-actions">' +
          '<button id="arPrevMonthBtn" type="button" class="pill">Prev Month</button>' +
          '<button id="arNextMonthBtn" type="button" class="pill">Next Month</button>' +
          '<button id="arLoadBtn" type="button" class="pill">Load Matrix</button>' +
          '<button id="arExportBtn" type="button" class="pill">Export CSV</button>' +
          '<button id="arCorrectionsBtn" type="button" class="pill">Corrections</button>' +
          '<label hidden id="arReasonWrap">Reason for changes<input id="arReason" maxlength="500" /></label>' +
          '<button id="arSaveBtn" type="button" class="pill">Save Changes</button>' +
        '</div>' +
        '<div class="ar-summary">' +
          '<span id="arChipPresent" class="pill ar-chip ar-present">Present 0</span>' +
          '<span id="arChipAbsent" class="pill ar-chip ar-absent">Absent 0</span>' +
          '<span id="arChipLate" class="pill ar-chip ar-late">Late 0</span>' +
          '<span id="arChipLeave" class="pill ar-chip ar-leave">Leave 0</span>' +
          '<span id="arChipHalfDay" class="pill ar-chip ar-half">Half Day 0</span>' +
          '<span id="arChipMarked" class="pill ar-chip">Marked 0 / 0</span>' +
          '<span id="arChipPending" class="pill ar-chip">Pending Days 0</span>' +
        '</div>' +
        '<p id="arMeta" class="msg">Current month matrix is shown by default.</p>' +
        '<div class="ar-legend">' +
          '<span><i class="ar-dot ar-present"></i> Present</span>' +
          '<span><i class="ar-dot ar-absent"></i> Absent</span>' +
          '<span><i class="ar-dot ar-late"></i> Late</span>' +
          '<span><i class="ar-dot ar-leave"></i> Leave</span>' +
          '<span><i class="ar-dot ar-half"></i> Half Day</span>' +
          '<span><i class="ar-dot ar-unmarked"></i> Not Marked</span>' +
        '</div>' +
        '<div class="ar-matrix-shell">' +
          '<div id="arLeftWrap" class="table-wrap ar-left-wrap">' +
            '<table class="entity-table ar-left-table">' +
              '<thead id="arLeftHead"></thead>' +
              '<tbody id="arLeftBody"></tbody>' +
            '</table>' +
          '</div>' +
          '<div id="arRightWrap" class="table-wrap ar-matrix-wrap">' +
            '<table class="entity-table ar-matrix-table">' +
              '<thead id="arHead"></thead>' +
              '<tbody id="arBody"></tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +
        '<p id="arStatus" class="msg"></p>' +
      '</section>'
  });

  const el = {
    institution: document.getElementById('arInstitution'),
    campus: document.getElementById('arCampus'),
    course: document.getElementById('arCourse'),
    section: document.getElementById('arSection'),
    academicYear: document.getElementById('arAcademicYear'),
    month: document.getElementById('arMonth'),
    prevMonthBtn: document.getElementById('arPrevMonthBtn'),
    nextMonthBtn: document.getElementById('arNextMonthBtn'),
    loadBtn: document.getElementById('arLoadBtn'),
    exportBtn: document.getElementById('arExportBtn'),
    correctionsBtn: document.getElementById('arCorrectionsBtn'),
    period: document.getElementById('arPeriod'),
    reason: document.getElementById('arReason'),
    saveBtn: document.getElementById('arSaveBtn'),
    leftWrap: document.getElementById('arLeftWrap'),
    rightWrap: document.getElementById('arRightWrap'),
    leftHead: document.getElementById('arLeftHead'),
    leftBody: document.getElementById('arLeftBody'),
    head: document.getElementById('arHead'),
    body: document.getElementById('arBody'),
    status: document.getElementById('arStatus'),
    meta: document.getElementById('arMeta'),
    chipPresent: document.getElementById('arChipPresent'),
    chipAbsent: document.getElementById('arChipAbsent'),
    chipLate: document.getElementById('arChipLate'),
    chipLeave: document.getElementById('arChipLeave'),
    chipHalfDay: document.getElementById('arChipHalfDay'),
    chipMarked: document.getElementById('arChipMarked'),
    chipPending: document.getElementById('arChipPending')
  };

  const state = {
    lookups: { institutions: [], campuses: [], courses: [], academicYears: [], sections: [] },
    students: [],
    studentById: new Map(),
    sessionsByDate: new Map(),
    matrix: new Map(),
    originalMatrix: new Map(),
    changedKeys: new Set(),
    canManage: false,
    days: [],
    todayIso: C.getTodayIso()
  };

  function institutionId() { return String(el.institution.value || '').trim(); }
  function campusId() { return String(el.campus.value || '').trim(); }
  function courseId() { return String(el.course.value || '').trim(); }
  function sectionId() { return String(el.section.value || '').trim(); }
  function academicYearId() { return String(el.academicYear.value || '').trim(); }

  function setStatus(text, isError) { C.setStatus(el.status, text, isError); }
  function setMeta(text, isError) { C.setStatus(el.meta, text, isError); }

  function parseMonth(monthIso) {
    const raw = String(monthIso || '').trim();
    if (!/^\d{4}-\d{2}$/.test(raw)) return null;
    const y = Number(raw.slice(0, 4));
    const m = Number(raw.slice(5, 7));
    if (y < 2000 || y > 2100 || m < 1 || m > 12) return null;
    return { year: y, month: m };
  }

  function monthRange(monthIso) {
    const parsed = parseMonth(monthIso);
    if (!parsed) return null;
    const first = `${parsed.year}-${String(parsed.month).padStart(2, '0')}-01`;
    const lastDate = new Date(parsed.year, parsed.month, 0).getDate();
    const last = `${parsed.year}-${String(parsed.month).padStart(2, '0')}-${String(lastDate).padStart(2, '0')}`;
    return { first, last, totalDays: lastDate };
  }

  function monthShift(delta) {
    const parsed = parseMonth(el.month.value || C.getMonthIso());
    if (!parsed) return;
    const d = new Date(parsed.year, parsed.month - 1 + Number(delta || 0), 1);
    el.month.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function renderSections() {
    const rows = (state.lookups.sections || []).filter((row) => {
      if (campusId() && String(row.campusId || '') !== campusId()) return false;
      if (courseId() && String(row.courseId || '') !== courseId()) return false;
      if (academicYearId() && String(row.academicYearId || '') !== academicYearId()) return false;
      return true;
    });
    C.fillSelect(el.section, rows, (x) => x.id, (x) => x.name, true, 'Select Section');
  }

  function buildDays(monthIso) {
    const range = monthRange(monthIso);
    if (!range) return [];
    const days = [];
    for (let day = 1; day <= range.totalDays; day += 1) {
      const iso = `${String(range.first).slice(0, 8)}${String(day).padStart(2, '0')}`;
      const d = new Date(`${iso}T00:00:00`);
      const label = Number.isNaN(d.getTime()) ? String(day) : d.toLocaleDateString('en-IN', { day: '2-digit', weekday: 'short' });
      days.push({ iso, label });
    }
    return days;
  }

  function keyFor(studentId, date) { return `${String(studentId)}|${String(date)}`; }

  function getMapStatus(store, studentId, date) {
    const row = store.get(String(studentId));
    if (!row) return 'NOT_MARKED';
    return String(row.get(String(date)) || 'NOT_MARKED');
  }

  function setMapStatus(store, studentId, date, status) {
    const sid = String(studentId);
    const day = String(date);
    if (!store.has(sid)) store.set(sid, new Map());
    store.get(sid).set(day, String(status || 'NOT_MARKED'));
  }

  function nextStatus(current) {
    const now = String(current || 'NOT_MARKED');
    const idx = STATUS_ORDER.indexOf(now);
    return STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];
  }

  function statusCellClass(status) {
    const s = String(status || 'NOT_MARKED');
    if (s === 'PRESENT') return 'ar-cell-present';
    if (s === 'ABSENT') return 'ar-cell-absent';
    if (s === 'LATE') return 'ar-cell-late';
    if (s === 'LEAVE') return 'ar-cell-leave';
    if (s === 'HALF_DAY') return 'ar-cell-half-day';
    return 'ar-cell-unmarked';
  }

  function updateChangedKey(studentId, date) {
    const current = getMapStatus(state.matrix, studentId, date);
    const original = getMapStatus(state.originalMatrix, studentId, date);
    const key = keyFor(studentId, date);
    if (current === original) state.changedKeys.delete(key);
    else state.changedKeys.add(key);
  }

  function csvEscape(value) {
    const raw = String(value == null ? '' : value);
    if (!/[",\n]/.test(raw)) return raw;
    return `"${raw.replace(/"/g, '""')}"`;
  }

  function exportCsv() {
    if (!state.students.length || !state.days.length) {
      setStatus('No attendance matrix loaded to export.', true);
      return;
    }
    const head = ['Student Name', 'Roll Number'].concat(state.days.map((d) => d.iso)).concat(['Total Marked']);
    const rows = state.students.map((stu) => {
      const sid = String(stu.studentId || '');
      let marked = 0;
      const dayCols = state.days.map((day) => {
        const s = getMapStatus(state.matrix, sid, day.iso);
        if (s !== 'NOT_MARKED') marked += 1;
        return STATUS_SHORT[s] || '-';
      });
      return [String(stu.fullName || '-'), String(stu.rollNumber || stu.admissionNumber || '-')].concat(dayCols).concat([`${marked}/${state.days.length}`]);
    });
    const csv = [head].concat(rows).map((line) => line.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const month = String(el.month.value || C.getMonthIso());
    const sectionLabel = String(el.section.selectedOptions?.[0]?.textContent || 'section').trim().replace(/\s+/g, '_');
    a.href = url;
    a.download = `attendance_matrix_${sectionLabel}_${month}_session_${el.period.value}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatus('CSV exported.');
  }

  function recomputeSummary() {
    let present = 0;
    let absent = 0;
    let late = 0;
    let leave = 0;
    let halfDay = 0;
    let marked = 0;
    const total = state.students.length * state.days.length;

    state.students.forEach((stu) => {
      const sid = String(stu.studentId || '');
      state.days.forEach((day) => {
        const s = getMapStatus(state.matrix, sid, day.iso);
        if (s === 'PRESENT') { present += 1; marked += 1; }
        else if (s === 'ABSENT') { absent += 1; marked += 1; }
        else if (s === 'LATE') { late += 1; marked += 1; }
        else if (s === 'LEAVE') { leave += 1; marked += 1; }
        else if (s === 'HALF_DAY') { halfDay += 1; marked += 1; }
      });
    });

    el.chipPresent.textContent = `Present ${present}`;
    el.chipAbsent.textContent = `Absent ${absent}`;
    el.chipLate.textContent = `Late ${late}`;
    el.chipLeave.textContent = `Leave ${leave}`;
    el.chipHalfDay.textContent = `Half Day ${halfDay}`;
    el.chipMarked.textContent = `Marked ${marked} / ${total}`;

    const pendingDays = new Set(Array.from(state.changedKeys).map((k) => k.split('|')[1]));
    el.reason.parentElement.hidden=![...pendingDays].some(date=>state.sessionsByDate.has(date));
    el.chipPending.textContent = `Pending Days ${pendingDays.size}`;
  }

  function syncRowHeights() {
    const leftRows = Array.from(el.leftBody.querySelectorAll('tr'));
    const rightRows = Array.from(el.body.querySelectorAll('tr'));
    leftRows.forEach((row) => { row.style.height = ''; });
    rightRows.forEach((row) => { row.style.height = ''; });

    const maxRows = Math.min(leftRows.length, rightRows.length);
    for (let i = 0; i < maxRows; i += 1) {
      const h = Math.max(leftRows[i].offsetHeight, rightRows[i].offsetHeight);
      leftRows[i].style.height = `${h}px`;
      rightRows[i].style.height = `${h}px`;
    }
  }

  function syncHeaderHeight() {
    const leftHeadRow = el.leftHead.querySelector('tr');
    const rightHeadRow = el.head.querySelector('tr');
    if (!(leftHeadRow instanceof HTMLElement) || !(rightHeadRow instanceof HTMLElement)) return;
    leftHeadRow.style.height = '';
    rightHeadRow.style.height = '';
    const h = Math.max(leftHeadRow.offsetHeight, rightHeadRow.offsetHeight);
    leftHeadRow.style.height = `${h}px`;
    rightHeadRow.style.height = `${h}px`;
  }

  function renderMatrix() {
    if (!state.students.length || !state.days.length) {
      el.leftHead.innerHTML = '<tr><th>Student</th></tr>';
      el.leftBody.innerHTML = '<tr><td>No students found.</td></tr>';
      el.head.innerHTML = '<tr><th>No days</th></tr>';
      el.body.innerHTML = '<tr><td>No attendance days found.</td></tr>';
      recomputeSummary();
      syncHeaderHeight();
      syncRowHeights();
      return;
    }

    el.leftHead.innerHTML = '<tr><th>Student</th></tr>';
    el.head.innerHTML = '<tr>' +
      state.days.map((day) => {
        const todayCls = day.iso === state.todayIso ? ' class="ar-today-col"' : '';
        return `<th${todayCls}>${C.escapeHtml(day.label)}</th>`;
      }).join('') +
      '<th>Total</th>' +
      '</tr>';

    el.leftBody.innerHTML = state.students.map((stu) => {
      const roll = String(stu.rollNumber || stu.admissionNumber || '-');
      const name = String(stu.fullName || '-');
      return '<tr>' +
        `<td><div class="ar-student"><strong>${C.escapeHtml(name)}</strong><span>${C.escapeHtml(roll)}</span></div></td>` +
      '</tr>';
    }).join('');

    el.body.innerHTML = state.students.map((stu) => {
      const sid = String(stu.studentId || '');
      let rowMarked = 0;
      const cells = state.days.map((day) => {
        const status = getMapStatus(state.matrix, sid, day.iso);
        if (status !== 'NOT_MARKED') rowMarked += 1;
        const cls = statusCellClass(status);
        const changed = state.changedKeys.has(keyFor(sid, day.iso)) ? ' is-changed' : '';
        const todayCls = day.iso === state.todayIso ? ' ar-today-col' : '';
        return `<td class="${todayCls.trim()}">` +
          `<button type="button" class="ar-cell ${cls}${changed}" data-student-id="${C.escapeHtml(sid)}" data-date="${C.escapeHtml(day.iso)}" title="${C.escapeHtml(status)}">${C.escapeHtml(STATUS_SHORT[status] || '-')}</button>` +
        '</td>';
      }).join('');

      return '<tr>' +
        cells +
        `<td>${rowMarked}/${state.days.length}</td>` +
      '</tr>';
    }).join('');

    recomputeSummary();
    requestAnimationFrame(() => {
      syncHeaderHeight();
      syncRowHeights();
    });
  }

  async function ensureCapabilityEnabled(institutionInputId) {
    const q = new URLSearchParams({ token: C.token(), featureCode: REQUIRED_CAPABILITY });
    const inst = String(institutionInputId || institutionId() || '').trim();
    if (inst) q.set('institutionId', inst);
    const out = await window.GGShell.getJson(window.GGShell.api('/attendance/capability-status?' + q.toString()));
    if (!out || out.ok === false || !out.isEnabled) {
      setStatus((out && out.error) || 'Attendance Review capability is disabled for current context', true);
      const reason = encodeURIComponent('capability_attendance_review_disabled');
      window.setTimeout(() => {
        window.location.href = `${NO_ACCESS_REDIRECT}?reason=${reason}`;
      }, 900);
      return false;
    }
    return true;
  }

  async function loadContext(preferredInstitutionId) {
    setStatus('Loading context...');
    const out = await C.loadLookups({ institutionId: preferredInstitutionId || institutionId() || C.getActiveInstitutionId() });
    if (!out.ok) return setStatus(out.error || 'Unable to load context', true);

    state.lookups = out.data;
    state.canManage = Boolean(out.canManage);
    C.fillSelect(el.institution, state.lookups.institutions, (x) => x.id, (x) => x.name, false);

    const activeId = C.getActiveInstitutionId();
    const targetInstitutionId =
      (preferredInstitutionId && state.lookups.institutions.some((x) => String(x.id) === String(preferredInstitutionId)))
        ? String(preferredInstitutionId)
        : ((activeId && state.lookups.institutions.some((x) => String(x.id) === activeId)) ? activeId : '');
    if (targetInstitutionId) el.institution.value = targetInstitutionId;

    C.fillSelect(el.campus, state.lookups.campuses, (x) => x.id, (x) => x.name, true, 'All Campuses');
    C.fillSelect(el.course, state.lookups.courses, (x) => x.id, (x) => x.name, true, 'All Courses');
    C.fillSelect(el.academicYear, state.lookups.academicYears, (x) => x.id, (x) => x.name, true, 'All Academic Years');

    const currentYear = (state.lookups.academicYears || []).find((x) => x.isCurrent);
    if (currentYear) el.academicYear.value = String(currentYear.id || '');

    renderSections();
    window.GGShell.applyReadOnlyState(el.saveBtn, !state.canManage, READ_ONLY_REASON);
    setStatus(state.canManage ? 'Context loaded.' : READ_ONLY_REASON, !state.canManage);
  }

  async function loadStudentsForSection() {
    state.students = [];
    state.studentById = new Map();
    if (!sectionId()) return;

    let page = 1;
    let totalPages = 1;
    do {
      const out = await window.GGShell.getJson(
        window.GGShell.api(`/students/list?${C.buildQuery({
          token: C.token(),
          institutionId: institutionId() || undefined,
          campusId: campusId() || undefined,
          sectionId:sectionId(),page,
          pageSize: 100,
          isActive: true
        })}`)
      );
      if (!out || out.ok === false) break;

      const rows = Array.isArray(out.rows) ? out.rows : [];
      rows.forEach((row) => {
        if (String(row.sectionId || '') !== sectionId()||state.studentById.has(row.studentId)) return;
        const item = {
          studentId: String(row.studentId || ''),
          fullName: String(row.fullName || '-'),
          rollNumber: String(row.rollNumber || ''),
          admissionNumber: String(row.admissionNumber || '')
        };
        state.students.push(item);
        state.studentById.set(item.studentId, item);
      });
      totalPages = Math.max(1, Number(out.totalPages || 1));
      page += 1;
    } while (page <= totalPages && page <= 30);

    state.students.sort((a, b) => {
      const ar = String(a.rollNumber || a.admissionNumber || '').toLowerCase();
      const br = String(b.rollNumber || b.admissionNumber || '').toLowerCase();
      return ar.localeCompare(br) || String(a.fullName || '').localeCompare(String(b.fullName || ''));
    });
  }

  async function loadSessionEntries(sessionId) {
    const out = await window.GGShell.getJson(
      window.GGShell.api(`/attendance/sessions/entries?${C.buildQuery({
        token: C.token(),
        institutionId: institutionId() || undefined,
        sessionId
      })}`)
    );
    if (!out || out.ok === false) return [];
    return Array.isArray(out.rows) ? out.rows : [];
  }

  function normalizeStatus(value) {
    const s = String(value || '').toUpperCase();
    if (STATUS_ORDER.includes(s)) return s;
    return 'NOT_MARKED';
  }

  const matrixKey=()=>[institutionId(),campusId(),sectionId(),el.month.value,el.period.value].join('|');
  let loadedKey='';
  async function loadMatrix() {
    loadedKey='';
    el.reason.value='';
    if (!sectionId()) return setStatus('Select section first.', true);

    const range = monthRange(el.month.value || C.getMonthIso());
    if (!range) return setStatus('Select a valid month.', true);

    setStatus('Loading students and sessions...');
    await loadStudentsForSection();
    state.days = buildDays(el.month.value);

    state.matrix = new Map();
    state.originalMatrix = new Map();
    state.changedKeys = new Set();
    state.sessionsByDate = new Map();

    state.students.forEach((stu) => {
      state.days.forEach((day) => {
        setMapStatus(state.matrix, stu.studentId, day.iso, 'NOT_MARKED');
        setMapStatus(state.originalMatrix, stu.studentId, day.iso, 'NOT_MARKED');
      });
    });

    const sessions=[];
    for(let page=1;page<=7;page++){
      const out=await window.GGShell.getJson(window.GGShell.api('/attendance/sessions?'+C.buildQuery({
        token:C.token(),institutionId:institutionId()||undefined,campusCourseSectionId:sectionId(),
        fromDate:range.first,toDate:range.last,page,pageSize:100
      })));
      if(!out?.ok)return setStatus(out?.error||'Unable to load attendance sessions',true);
      sessions.push(...out.rows);
      if(page>=out.totalPages)break;
    }
    const preferred=Number(el.period.value)||1;
    const numbers=[...new Set([1,...sessions.map(r=>Number(r.period_no||1))])].sort((a,b)=>a-b);
    el.period.replaceChildren(...numbers.map(n=>new Option('Session '+n,n)));
    el.period.value=String(numbers.includes(preferred)?preferred:1);
    el.period.hidden=numbers.length===1;
    for(const row of sessions)if(Number(row.period_no||1)===Number(el.period.value))
      state.sessionsByDate.set(row.attendance_date,row);

    const sessionsToLoad = Array.from(state.sessionsByDate.values());
    await Promise.all(sessionsToLoad.map(async (session) => {
      const sid = String(session.session_id || session.sessionId || '').trim();
      const date = String(session.attendance_date || session.attendanceDate || '').trim();
      if (!sid || !date) return;
      const entries = await loadSessionEntries(sid);
      session.entries=new Map(entries.map(r=>[r.student_id,r]));
      entries.forEach((row) => {
        const sid2 = String(row.student_id || row.studentId || '').trim();
        if (!sid2 || !state.studentById.has(sid2)) return;
        const status = normalizeStatus(row.status);
        setMapStatus(state.matrix, sid2, date, status);
        setMapStatus(state.originalMatrix, sid2, date, status);
      });
    }));

    renderMatrix();
    loadedKey=matrixKey();
    setMeta(`${state.students.length} student(s), ${state.days.length} day(s), month ${el.month.value}`);
    setStatus('Attendance matrix loaded. Click cells to modify status.');
  }

  async function saveChanges() {
    if (window.GGShell.denyIfReadOnly(!state.canManage, (msg) => setStatus(msg, true), READ_ONLY_REASON)) return;
    if (!sectionId()) return setStatus('Select section first.', true);
    if (!state.changedKeys.size) return setStatus('No changes to save.');
    if(loadedKey!==matrixKey())return setStatus('Reload this class before saving.',true);
    if(!el.reason.parentElement.hidden&&!el.reason.value.trim()){
      el.reason.focus();
      return setStatus('Enter a reason for the changes.',true);
    }

    const changedDates = new Set(Array.from(state.changedKeys).map((k) => k.split('|')[1]));
    const dates = Array.from(changedDates).sort();

    if(dates.some(d=>state.students.some(s=>getMapStatus(state.matrix,s.studentId,d)==='NOT_MARKED')))
      return setStatus('Complete each changed session first. Blank marks are not absences.',true);
    setStatus(`Saving ${dates.length} day(s)...`);
    for (const date of dates) {
      const session = state.sessionsByDate.get(date) || null;
      const periodNo=Number(el.period.value);
      const entries = state.students.map((stu) => {
        const status = getMapStatus(state.matrix, stu.studentId, date);
        return {
          studentId: stu.studentId,
          status,
          remarks:session?.entries.get(stu.studentId)?.remarks||undefined,
          inTime:session?.entries.get(stu.studentId)?.in_time||undefined,
          outTime:session?.entries.get(stu.studentId)?.out_time||undefined
        };
      });

      const out = await window.GGShell.postJson(window.GGShell.api('/attendance/sessions/upsert'), {
        token: C.token(),
        institutionId: institutionId() || undefined,
        campusCourseSectionId: sectionId(),
        attendanceDate: date,
        requestId:crypto.randomUUID(),expectedVersion:session?.version||'0',
        notes:el.reason.value.trim()||undefined,
        periodNo,
        entries
      });

      if (!out || out.ok === false) return setStatus((out && out.error) || `Unable to save ${date}`, true);
    }

    await loadMatrix();
    setStatus('Attendance matrix updated successfully.');
  }

  function bind() {
    el.institution.addEventListener('change', async () => {
      const ok = await ensureCapabilityEnabled(institutionId());
      if (!ok) return;
      await loadContext(institutionId());
      renderMatrix();
    });
    el.campus.addEventListener('change', renderSections);
    el.course.addEventListener('change', renderSections);
    el.academicYear.addEventListener('change', renderSections);

    el.prevMonthBtn.addEventListener('click', () => monthShift(-1));
    el.nextMonthBtn.addEventListener('click', () => monthShift(1));
    el.loadBtn.addEventListener('click', () => { void loadMatrix(); });
    el.exportBtn.addEventListener('click', exportCsv);
    el.correctionsBtn.addEventListener('click', () => {
      const query = C.buildQuery({
        institutionId: institutionId() || undefined,
        campusId: campusId() || undefined,
        sectionId: sectionId() || undefined
      });
      window.location.href = `./attendance_corrections.html${query ? `?${query}` : ''}`;
    });
    el.period.addEventListener('change',()=>{
      if(state.changedKeys.size){
        el.period.value=loadedKey.split('|').pop();
        return setStatus('Save your changes or reload the matrix before switching sessions.',true);
      }
      void loadMatrix();
    });
    el.saveBtn.addEventListener('click',async()=>{
      el.saveBtn.disabled=true;
      try{await saveChanges();}finally{el.saveBtn.disabled=!state.canManage;}
    });

    el.rightWrap.addEventListener('scroll', () => {
      el.leftWrap.scrollTop = el.rightWrap.scrollTop;
    });
    el.leftWrap.addEventListener('scroll', () => {
      el.rightWrap.scrollTop = el.leftWrap.scrollTop;
    });
    window.addEventListener('resize', () => requestAnimationFrame(() => {
      syncHeaderHeight();
      syncRowHeights();
    }));

    el.body.addEventListener('click', (event) => {
      const btn = event.target instanceof HTMLElement ? event.target.closest('.ar-cell[data-student-id][data-date]') : null;
      if (!btn) return;
      const sid = String(btn.getAttribute('data-student-id') || '').trim();
      const date = String(btn.getAttribute('data-date') || '').trim();
      if (!sid || !date) return;
      if (!state.canManage) return setStatus(READ_ONLY_REASON, true);

      if(state.sessionsByDate.get(date)?.status==='LOCKED')return setStatus('This session is locked. Use Corrections.',true);
      const current = getMapStatus(state.matrix, sid, date);
      const next = nextStatus(current);
      setMapStatus(state.matrix, sid, date, next);
      updateChangedKey(sid, date);
      renderMatrix();
    });
  }

  (async function boot() {
    await window.GGShell.boot();
    el.month.value = C.getMonthIso();

    bind();
    const activeInstitutionId = String((window.GGShell.getActiveProfile() || {}).tenantId || '').trim();
    const capabilityOk = await ensureCapabilityEnabled(activeInstitutionId);
    if (!capabilityOk) return;
    await loadContext();
    renderMatrix();
    await loadMatrix();
  })();
})();
