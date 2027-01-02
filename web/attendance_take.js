(function () {
  'use strict';

  const C = window.GGAttendanceCommon;

  const STATUS_ORDER = ['', 'PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'HALF_DAY'];
  const STATUS_LABEL = {
    '': 'Not Marked',
    PRESENT: 'Present',
    ABSENT: 'Absent',
    LATE: 'Late',
    LEAVE: 'Leave',
    HALF_DAY: 'Half Day'
  };

  const DEVICE_BREAKPOINT = {
    mobileMax: 767,
    tabletMax: 1099
  };
  const REQUIRED_CAPABILITY = 'ATTENDANCE_TAKE';
  const NO_ACCESS_REDIRECT = './dashboard.html';
  const READ_ONLY_REASON = 'Read-only access. You can view attendance but cannot save.';

  window.GGShell.mountPage({
    title: 'Take Attendance',
    activeNav: 'attendance_take',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card at-shell">' +
        '<div class="dash-card-head table-actions-head at-head">' +
          '<h3>Attendance Marking</h3>' +
          '<button type="button" id="atHistory" class="pill at-phone" disabled aria-expanded="false" aria-controls="atSessionSelect atLoadSessionBtn">History</button>' +
        '</div>' +
        '<button type="button" id="atContext" class="pill at-phone" aria-controls="atFilters atLoadBtn" aria-expanded="true"></button>' +
        '<div id="atFilters" class="admin-filters at-filters">' +
          '<label class="masters-field">Institution<select id="atInstitution"></select></label>' +
          '<label class="masters-field">Campus<select id="atCampus"></select></label>' +
          '<label class="masters-field">Course<select id="atCourse"></select></label>' +
          '<label class="masters-field">Section<select id="atSection"></select></label>' +
          '<label class="masters-field">Date<input id="atDate" type="date" /></label>' +
          '<label class="masters-field">Session<select id="atPeriod"><option value="1">Period 1</option></select></label>' +
          '<label class="masters-field">Academic year<select id="atAcademicYear"></select></label>' +
        '</div>' +
        '<p class="msg" id="atCalendar" role="status" hidden></p>' +
        '<div class="at-filters-actions">' +
          '<button id="atLoadBtn" type="button" class="pill">Load Students</button>' +
          '<select id="atSessionSelect" title="Previous attendance sessions"></select>' +
          '<button id="atLoadSessionBtn" type="button" class="pill">View/Edit Previous</button>' +
        '</div>' +
        '<div class="at-switch-row">' +
          '<select id="atMobileView" class="at-phone" aria-label="Attendance view"><option value="gallery">Gallery</option><option value="carousel">Carousel</option></select>' +
          '<div id="atViewSwitch" class="at-view-switch" role="group" aria-label="Attendance view selector">' +
            '<button id="atViewTable" type="button" class="pill active" data-view="table">Table</button>' +
            '<button id="atViewGallery" type="button" class="pill" data-view="gallery">Gallery</button>' +
            '<button id="atViewCarousel" type="button" class="pill" data-view="carousel">Carousel</button>' +
            '<button id="atViewSeating" type="button" class="pill" data-view="seating">Seating</button>' +
          '</div>' +
          '<p id="atProgress" class="msg at-progress">Marked 0 / 0 students</p>' +
        '</div>' +
        '<div class="at-summary" id="atSummary">' +
          '<span class="at-chip at-present">Present <strong id="atCountPresent">0</strong></span>' +
          '<span class="at-chip at-absent">Absent <strong id="atCountAbsent">0</strong></span>' +
          '<span class="at-chip at-late">Late <strong id="atCountLate">0</strong></span>' +
          '<span class="at-chip at-leave">Leave <strong id="atCountLeave">0</strong></span>' +
          '<span class="at-chip at-half-day">Half Day <strong id="atCountHalfDay">0</strong></span>' +
          '<span class="at-chip at-unmarked">Not Marked <strong id="atCountUnmarked">0</strong></span>' +
        '</div>' +
        '<div class="at-bulk">' +
          '<button type="button" class="pill at-phone" aria-haspopup="dialog" id="atBulkMenu">Bulk actions</button>' +
          '<button id="atAllPresent" type="button" class="pill">Mark All Present</button>' +
          '<button id="atAllAbsent" type="button" class="pill">Mark All Absent</button>' +
          '<button id="atClearAll" type="button" class="pill">Clear All</button>' +
          '<label hidden id="atReasonWrap">Reason for change<input id="atReason" maxlength="500" /></label>' +
          '<button id="atSaveBtn" type="button" class="pill">Save Attendance</button>' +
        '</div>' +
        '<div class="at-leave-notice" id="atLeaveNoticeWrap">' +
          '<div class="dash-card-head table-actions-head">' +
            '<h4>Approved leave for this date</h4>' +
            '<a id="atLeavesLink" class="pill" href="./attendance_leaves.html">Open Leaves</a>' +
          '</div>' +
          '<div id="atLeaveNotice" class="at-leave-list">No approved leaves for selected day.</div>' +
        '</div>' +
        '<p id="atMeta" class="msg"></p>' +

        '<div id="atViewTablePane" class="at-view-pane">' +
          '<div class="table-wrap at-table-wrap">' +
            '<table class="entity-table">' +
              '<thead><tr><th>Photo</th><th>Roll</th><th>Student</th><th>Status</th><th>In</th><th>Out</th><th>Remarks</th></tr></thead>' +
              '<tbody id="atBody"></tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +

        '<div id="atViewGalleryPane" class="at-view-pane hidden">' +
          '<div id="atGallery" class="at-gallery" role="region" tabindex="0" aria-label="Attendance gallery"></div>' +
        '</div>' +

        '<div id="atViewCarouselPane" class="at-view-pane hidden">' +
          '<div id="atCarousel" class="at-carousel">' +
            '<div id="atCarouselPrev" class="at-carousel-side"></div>' +
            '<div id="atCarouselCurrent" class="at-carousel-main"></div>' +
            '<div id="atCarouselNext" class="at-carousel-side"></div>' +
          '</div>' +
          '<div class="at-carousel-actions">' +
            '<button type="button" class="pill at-action-present" data-status="PRESENT">Present</button>' +
            '<button type="button" class="pill at-action-absent" data-status="ABSENT">Absent</button>' +
            '<button type="button" class="pill at-action-late" data-status="LATE">Late</button>' +
            '<button type="button" class="pill at-action-leave" data-status="LEAVE">Leave</button>' +
            '<button type="button" class="pill at-action-half-day" data-status="HALF_DAY">Half Day</button>' +
          '</div>' +
          '<p class="msg">Swipe: Right=Present, Left=Absent, Up=Late, Down=Leave</p>' +
        '</div>' +

        '<div id="atViewSeatingPane" class="at-view-pane hidden">' +
          '<div class="at-seating-tools">' +
            '<label>Columns' +
              '<select id="atSeatingCols">' +
                '<option value="4">4</option>' +
                '<option value="5">5</option>' +
                '<option value="6" selected>6</option>' +
                '<option value="7">7</option>' +
                '<option value="8">8</option>' +
                '<option value="9">9</option>' +
                '<option value="10">10</option>' +
              '</select>' +
            '</label>' +
            '<label>Rows' +
              '<input id="atSeatingRows" type="number" value="0" readonly />' +
            '</label>' +
            '<button id="atSeatingReset" type="button" class="pill">Reset Layout</button>' +
          '</div>' +
          '<div id="atSeating" class="at-seating" tabindex="0" aria-label="Attendance seating chart"></div>' +
          '<p class="msg">Tap a seat to cycle status. Swipe avatar: Right=Present, Left=Absent, Up=Late, Down=Leave.</p>' +
        '</div>' +

        '<p id="atStatus" class="msg"></p>' +
      '</section>'
  });

  document.body.classList.add('attendance-page', 'attendance-take-page');

  const el = {
    institution: document.getElementById('atInstitution'),
    campus: document.getElementById('atCampus'),
    academicYear: document.getElementById('atAcademicYear'),
    course: document.getElementById('atCourse'),
    section: document.getElementById('atSection'),
    date: document.getElementById('atDate'),
    period: document.getElementById('atPeriod'),
    loadBtn: document.getElementById('atLoadBtn'),
    sessionSelect: document.getElementById('atSessionSelect'),
    loadSessionBtn: document.getElementById('atLoadSessionBtn'),
    reason: document.getElementById('atReason'),
    saveBtn: document.getElementById('atSaveBtn'),
    body: document.getElementById('atBody'),
    meta: document.getElementById('atMeta'),
    status: document.getElementById('atStatus'),
    summaryPresent: document.getElementById('atCountPresent'),
    summaryAbsent: document.getElementById('atCountAbsent'),
    summaryLate: document.getElementById('atCountLate'),
    summaryLeave: document.getElementById('atCountLeave'),
    summaryHalfDay: document.getElementById('atCountHalfDay'),
    summaryUnmarked: document.getElementById('atCountUnmarked'),
    progress: document.getElementById('atProgress'),
    leaveNotice: document.getElementById('atLeaveNotice'),
    leavesLink: document.getElementById('atLeavesLink'),
    viewSwitch: document.getElementById('atViewSwitch'),
    viewButtons: {
      table: document.getElementById('atViewTable'),
      gallery: document.getElementById('atViewGallery'),
      carousel: document.getElementById('atViewCarousel'),
      seating: document.getElementById('atViewSeating')
    },
    panes: {
      table: document.getElementById('atViewTablePane'),
      gallery: document.getElementById('atViewGalleryPane'),
      carousel: document.getElementById('atViewCarouselPane'),
      seating: document.getElementById('atViewSeatingPane')
    },
    bulkPresent: document.getElementById('atAllPresent'),
    bulkAbsent: document.getElementById('atAllAbsent'),
    bulkClear: document.getElementById('atClearAll'),
    gallery: document.getElementById('atGallery'),
    seatingCols: document.getElementById('atSeatingCols'),
    seatingRows: document.getElementById('atSeatingRows'),
    seatingReset: document.getElementById('atSeatingReset'),
    seating: document.getElementById('atSeating'),
    carousel: document.getElementById('atCarousel'),
    carouselPrev: document.getElementById('atCarouselPrev'),
    carouselCurrent: document.getElementById('atCarouselCurrent'),
    carouselNext: document.getElementById('atCarouselNext')
  };

  const state = {
    lookups: { institutions: [], campuses: [], courses: [], academicYears: [], sections: [] },
    students: [],
    studentMap: new Map(),
    entryMap: new Map(),
    leaveSet: new Set(),
    currentView: 'table',
    deviceMode: 'desktop',
    supportedViews: ['table', 'gallery', 'carousel', 'seating'],
    galleryRendered: 0,
    galleryChunk: 60,
    carouselIndex: 0,
    swipeStart: null,
    swipeByPointer: new Map(),
    sessionId: '',
    sessionMap: new Map(),
    effectivePolicy: null,
    seating: {
      cols: 6
    }
  };
  let canManage = false;
  let localRegister=null;
  let initialRoster;
  const phone = matchMedia('(max-width:760px)');
  const shell = document.querySelector('.at-shell');
  const context = document.getElementById('atContext');
  const historyBtn = document.getElementById('atHistory');
  const mobileView = document.getElementById('atMobileView');

  function showHistory(open) {
    historyBtn.setAttribute('aria-expanded', String(open));
    shell.classList.toggle('show-history', open);
  }

  function expandFilters(expanded) {
    context.setAttribute('aria-expanded', String(expanded));
    shell.classList.toggle('compact-class', !expanded);
    if (expanded) {
      context.textContent = 'Back to register';
      return;
    }
    const section = state.lookups.sections.find(s => s.id === sectionId());
    const course = state.lookups.courses.find(c => c.id === section?.courseId);
    const campus = state.lookups.campuses.find(c => c.id === section?.campusId);
    context.textContent = [state.lookups.campuses.length>1 ? campus?.name : '', course?.name, el.section.selectedOptions[0]?.textContent,
      el.date.value, el.period.selectedOptions[0]?.textContent, 'Change'].filter(Boolean).join(' / ');
  }

  function institutionId() { return String(el.institution.value || '').trim(); }
  function campusId() { return String(el.campus.value || '').trim(); }
  function courseId() { return String(el.course.value || '').trim(); }
  function academicYearId() { return String(el.academicYear.value || '').trim(); }
  function sectionId() { return String(el.section.value || '').trim(); }

  function deviceMode() {
    const w = window.innerWidth || 1280;
    if (w <= DEVICE_BREAKPOINT.mobileMax) return 'mobile';
    if (w <= DEVICE_BREAKPOINT.tabletMax) return 'tablet';
    return 'desktop';
  }

  function statusClass(status) {
    const key = String(status || '').toLowerCase();
    if (!key) return 'is-unmarked';
    if (key === 'present') return 'is-present';
    if (key === 'absent') return 'is-absent';
    if (key === 'late') return 'is-late';
    if (key === 'leave') return 'is-leave';
    if (key === 'half_day') return 'is-half-day';
    return 'is-unmarked';
  }

  function seatingPrefKey() {
    const inst = institutionId() || 'NA';
    const sec = sectionId() || 'NA';
    return `gg_attendance_seating::${inst}::${sec}`;
  }

  function leaveRoute(canReviewLeaves) {
    return canReviewLeaves ? './attendance_leaves.html' : './attendance_leaves.html?mode=requester';
  }

  function loadSeatingPreference() {
    const key = seatingPrefKey();
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '{}');
      const cols = Number(parsed.cols || 6);
      state.seating.cols = Math.max(4, Math.min(10, Number.isFinite(cols) ? cols : 6));
    } catch (_err) {
      state.seating.cols = 6;
    }
    if (el.seatingCols) el.seatingCols.value = String(state.seating.cols);
  }

  function saveSeatingPreference() {
    const key = seatingPrefKey();
    try {
      localStorage.setItem(key, JSON.stringify({ cols: state.seating.cols }));
    } catch (_err) {
      // Ignore localStorage errors.
    }
  }

  function studentInitials(name) {
    const clean = String(name || '').trim();
    if (!clean) return 'S';
    const parts = clean.split(/\s+/).slice(0, 2).map((x) => x[0] || '');
    return parts.join('').toUpperCase() || 'S';
  }

  function resolveMediaUrl(raw) {
    const clean = String(raw || '').trim();
    if (!clean) return '';
    if (/^https?:\/\//i.test(clean)) return clean;
    let pathPart = clean;
    if (!pathPart.startsWith('/')) pathPart = '/' + pathPart;
    if (pathPart.startsWith('/v1/uploads/')) pathPart = pathPart.slice(3);
    const root = String((window.GG_CONFIG && window.GG_CONFIG.API_ROOT) || '').replace(/\/+$/, '');
    return root ? `${root}${pathPart}` : pathPart;
  }

  function studentPhoto(student) {
    const srcRaw = String(student.profilePhotoUrl || student.photoUrl || student.profileImageUrl || student.photo || '').trim();
    const src = resolveMediaUrl(srcRaw);
    if (src) return `<img ${window.GGShell.fileAttributes(src,institutionId(),true,student.photoVersion)} alt="${C.escapeHtml(studentInitials(student.fullName))}" loading="lazy" />`;
    return `<span>${C.escapeHtml(studentInitials(student.fullName))}</span>`;
  }

  window.addEventListener('gg:directory-updated',({detail})=>{
    const byId=new Map(detail.flatMap(group=>group.students.map(s=>[s.id,s])));
    const changed=new Map();
    for(const student of state.students){
      const fresh=byId.get(student.studentId);
      if(!fresh||fresh.photoVersion===student.photoVersion)continue;
      Object.assign(student,{profilePhotoUrl:fresh.photo,photo:fresh.photo,photoVersion:fresh.photoVersion});
      changed.set(student.studentId,studentPhoto(student));
    }
    if(!changed.size)return;
    for(const ring of document.querySelectorAll('[data-ring-student]')){
      const html=changed.get(ring.dataset.ringStudent);
      const avatar=ring.querySelector('.at-avatar');
      if(html&&avatar)avatar.innerHTML=html;
    }
  });

  function nextStatus(current) {
    const choices=STATUS_ORDER.filter(s=>window.GGAttendanceChoice.allowed(state.effectivePolicy,s));
    const idx = choices.indexOf(String(current || '').toUpperCase());
    return choices[(idx + 1) % choices.length];
  }

  function normalizeRoll(value, fallback) {
    const raw = String(value || fallback || '').trim();
    if (!raw) return 999999;
    const numeric = Number(raw.replace(/\D+/g, ''));
    return Number.isFinite(numeric) ? numeric : 999999;
  }

  function sortedStudents(rows) {
    return (rows || []).slice().sort((a, b) => {
      const ar = normalizeRoll(a.rollNumber, a.admissionNumber);
      const br = normalizeRoll(b.rollNumber, b.admissionNumber);
      if (ar !== br) return ar - br;
      return String(a.fullName || '').localeCompare(String(b.fullName || ''));
    });
  }

  function uniqueStudents(rows) {
    const out = [];
    const seen = new Set();
    (rows || []).forEach((row) => {
      const studentId = String(row.studentId || '').trim();
      const admissionNumber = String(row.admissionNumber || row.studentUniqueId || '').trim();
      const fullName = String(row.fullName || '').trim().toUpperCase();
      const key = studentId || `${admissionNumber}::${fullName}`;
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push(row);
    });
    return out;
  }


  function getEntry(studentId) {
    const key = String(studentId || '');
    if (!state.entryMap.has(key)) {
      state.entryMap.set(key, { status: state.leaveSet.has(key) ? 'LEAVE' : '', inTime: '', outTime: '', remarks: '' });
    }
    return state.entryMap.get(key);
  }

  function setEntry(studentId, patch) {
    if(state.editClosed)return;
    if(!window.GGAttendanceChoice.allowed(state.effectivePolicy,patch.status))
      return C.setStatus(el.status,'This mark is not available for this class.',true);
    if(state.leaveSet.has(String(studentId))&&'status' in patch)
      return C.setStatus(el.status,'Approved leave is already recorded.');
    if(!localRegister)edited=true;
    const key = String(studentId || '');
    if(localRegister){
      if(busy || !localRegister.valid() || (patch.status && state.leaveSet.has(key)))return;
      localRegister.dirty=true;
    }
    const current = getEntry(key);
    const next = {
      status: Object.prototype.hasOwnProperty.call(patch, 'status') ? String(patch.status || '').toUpperCase() : current.status,
      inTime: Object.prototype.hasOwnProperty.call(patch, 'inTime') ? String(patch.inTime || '') : current.inTime,
      outTime: Object.prototype.hasOwnProperty.call(patch, 'outTime') ? String(patch.outTime || '') : current.outTime,
      remarks: Object.prototype.hasOwnProperty.call(patch, 'remarks') ? String(patch.remarks || '') : current.remarks
    };
    next.status=window.GGAttendanceChoice.mark(state.effectivePolicy,next.status,next.inTime,state.leaveSet.has(key));
    state.entryMap.set(key, next);
    syncStudentUi(key);
    renderSummary();
  }

  function applySupportedViewRules() {
    state.deviceMode = deviceMode();
    if (state.deviceMode === 'desktop') {
      state.supportedViews = ['table', 'gallery', 'carousel', 'seating'];
      if (!state.currentView) state.currentView = 'table';
    } else if (state.deviceMode === 'tablet') {
      state.supportedViews = ['gallery', 'carousel', 'seating'];
      if (state.currentView === 'table' || !state.currentView) state.currentView = 'gallery';
    } else {
      state.supportedViews = ['gallery', 'carousel'];
      if (state.currentView === 'table' || state.currentView === 'seating' || !state.currentView) state.currentView = 'gallery';
    }

    Object.keys(el.viewButtons).forEach((key) => {
      const btn = el.viewButtons[key];
      if (!btn) return;
      btn.classList.toggle('hidden', !state.supportedViews.includes(key));
    });

    const visibleCount = state.supportedViews.length;
    el.viewSwitch.classList.toggle('hidden', visibleCount <= 1);
    setView(state.currentView, true);
  }

  function setView(viewName, silent) {
    const view = state.supportedViews.includes(viewName) ? viewName : state.supportedViews[0];
    state.currentView = view;
    mobileView.value = view;

    Object.keys(el.panes).forEach((name) => {
      el.panes[name].classList.toggle('hidden', name !== view);
    });
    Object.keys(el.viewButtons).forEach((name) => {
      el.viewButtons[name].classList.toggle('active', name === view);
      el.viewButtons[name].setAttribute('aria-pressed',String(name===view));
    });

    if (!silent) C.setStatus(el.status, `Switched to ${view} view.`);
    if (view === 'gallery') renderGallery(true);
    if (view === 'carousel') renderCarousel();
    if (view === 'seating') renderSeating();
  }

  function renderSections() {
    const rows = (state.lookups.sections || []).filter((row) => {
      if (campusId() && String(row.campusId || '') !== campusId()) return false;
      if (courseId() && String(row.courseId || '') !== courseId()) return false;
      if (academicYearId() && String(row.academicYearId || '') !== academicYearId()) return false;
      return true;
    });
    C.fillSelect(el.section, rows, (x) => x.id, (x) => x.name, true, 'Select Section');
    window.GGShell.selectContext(el.section,{hideSingle:false});
    window.GGShell.showFixedChoice(el.section);
  }

  function monthBounds(dateIso) {
    const raw = String(dateIso || '').trim();
    const date = raw ? new Date(raw + 'T00:00:00') : new Date();
    if (!Number.isFinite(date.getTime())) return { fromDate: C.getTodayIso(), toDate: C.getTodayIso() };
    const y = date.getFullYear();
    const m = date.getMonth();
    const fromDate = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const end = new Date(y, m + 1, 0);
    const toDate = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
    return { fromDate, toDate };
  }

  function fillSessionSelect() {
    const options = ['<option value="">Today / Current Session</option>'];
    const rows = Array.from(state.sessionMap.values());
    rows
      .sort((a, b) => {
        const ad = String(a.attendanceDate || '');
        const bd = String(b.attendanceDate || '');
        if (ad !== bd) return ad > bd ? -1 : 1;
        return Number(b.periodNo || 0) - Number(a.periodNo || 0);
      })
      .forEach((row) => {
        const dateText = String(row.attendanceDate || '');
        const periodText = Number(row.periodNo || 1);
        const marker = String(row.takenByStaffName || row.takenByStaffCode || '').trim();
        const name=row.subject?'Period '+periodText+' / '+row.subject:el.period.querySelector('option[value="'+periodText+'"]')?.textContent?.split(' / ')[0]||'Period '+periodText;
        const label = `${dateText} • ${name}${marker ? ` • ${marker}` : ''}`;
        options.push(`<option value="${C.escapeHtml(row.sessionId)}">${C.escapeHtml(label)}</option>`);
      });
    el.sessionSelect.innerHTML = options.join('');
    historyBtn.disabled = !rows.length;
    if (!rows.length) showHistory(false);
    if (state.sessionId && state.sessionMap.has(state.sessionId)) el.sessionSelect.value = state.sessionId;
  }

  function sessionOptions(policy,preferred){
    const options=window.GGAttendanceChoice.sessions(policy);
    el.period.replaceChildren(...options.numbers.map(n=>new Option(options.label(n),n)));
    el.period.value=String(options.numbers.includes(preferred)?preferred:options.period);
    el.period.closest('label').classList.toggle('hidden',policy.daily||policy.attendanceMode==='ONCE_DAILY');
    return options.numbers;
  }

  function syncPeriodFieldByPolicy(preferred,fromTimetable) {
    const effectiveModeRaw = String(state.effectivePolicy && state.effectivePolicy.attendanceMode || '').trim().toUpperCase();
    const twice=effectiveModeRaw==='TWICE_DAILY';
    const periods=state.effectivePolicy?.slots??state.effectivePolicy?.calendar?.periods?.map(period=>({period}));
    sessionOptions({...state.effectivePolicy,periods},twice && fromTimetable?undefined:preferred);
    const effectiveOnceDaily =
      effectiveModeRaw === 'ONCE_DAILY' ||
      effectiveModeRaw === 'ONCE_A_DAY' ||
      effectiveModeRaw === 'DAILY' ||
      effectiveModeRaw === 'DIALY';
    if (effectiveOnceDaily) {
      el.period.value = '1';
      el.period.disabled = true;
      el.period.readOnly = true;
      el.period.title = 'Period is locked for Once Daily attendance policy.';
      return;
    }

    const selectedCourseId = courseId();
    const course = (state.lookups.courses || []).find((row) => String(row.id || '') === selectedCourseId);
    const modeRaw = String(
      (course && (course.attendanceMode || course.attendance_mode || course.attendancePolicyMode || course.policyMode || course.policy_mode)) || ''
    )
      .trim()
      .toUpperCase();
    const isOnceDaily = modeRaw === 'ONCE_DAILY' || modeRaw === 'ONCE_A_DAY' || modeRaw === 'DAILY' || modeRaw === 'DIALY';
    if (!effectiveModeRaw && isOnceDaily) {
      el.period.value = '1';
      el.period.disabled = true;
      el.period.readOnly = true;
      el.period.title = 'Period is locked for Once Daily attendance policy.';
    } else {
      el.period.disabled = false;
      el.period.readOnly = false;
      el.period.title = '';
    }
  }

  function calendarNotice(){
    const day=state.effectivePolicy?.calendar;
    const notice=document.getElementById('atCalendar');
    const reasons=[];
    let blocked=state.editClosed?'This register is closed. Use Attendance Review > Corrections to request a change.':'';
    if(day){
      if(!day.working)blocked='Non-working day. Attendance is closed.';
      else if(day.periods&&!day.periods.includes(Number(el.period.value)))
        blocked=day.periods.length?'Choose a scheduled period and reload.':'No lessons scheduled for this section.';
      if(day.working&&day.pattern!==new Date(el.date.value+'T00:00:00Z').getUTCDay())
        reasons.push(['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][day.pattern]+' timetable');
      if(day.periods?.length)reasons.push('Scheduled periods: '+day.periods.join(', '));
      for(const event of day.events)reasons.push(event.kind+': '+event.title);
    }
    const rules=state.effectivePolicy?.rules;
    if(rules?.cutoff)reasons.push('Cutoff: '+rules.cutoff+(rules.autoAbsent?' (unmarked students will be flagged for review)':''));
    if(rules?.lateAfter)reasons.push('Late after '+rules.lateAfter);
    notice.textContent=[blocked,...reasons].filter(Boolean).join(' | ');
    notice.hidden=!notice.textContent;
    const reason=blocked||(!canManage?READ_ONLY_REASON:!state.students.length?'Load a section with enrolled students.':'');
    if(state.editClosed)disableMarks();
    window.GGShell.applyReadOnlyState(el.saveBtn,!!reason,reason);
    if(!reason)el.saveBtn.removeAttribute('title');
    return blocked;
  }
  let policyRequest=0;
  async function refreshEffectivePolicy(preferred,fromTimetable) {
    const request=++policyRequest;
    state.effectivePolicy = null;
    const inst = institutionId();
    if (!inst) {
      syncPeriodFieldByPolicy();
      calendarNotice();
      return;
    }
    const out = await window.GGShell.getJson(
      window.GGShell.api('/attendance/policies/effective?' + C.buildQuery({
        token: C.token(),
        institutionId: inst,
        campusCourseSectionId: sectionId() || undefined,
        campusId: campusId() || undefined,
        courseId: courseId() || undefined,
        attendanceDate: String(el.date.value || '').trim() || undefined
      }))
    );
    if(request!==policyRequest)return;
    if(!out?.ok){
      window.GGShell.applyReadOnlyState(el.saveBtn,true,'Attendance settings are unavailable.');
      C.setStatus(el.status,'Could not check the attendance schedule. Try again.',true);
      return false;
    }
    if (out && out.ok) {
      state.effectivePolicy = {
        ...out,
        afternoonStart:out.afternoonStart,
        attendanceMode: String(out.attendanceMode || ''),
        policyName: String(out.policyName || ''),
        source: String(out.source || '')
      };
    }
    syncPeriodFieldByPolicy(preferred,fromTimetable);
    calendarNotice();
  }

  async function loadContext(preferredInstitutionId) {
    C.setStatus(el.status, 'Finding your class...');
    const currentSelectedInstitution = String(preferredInstitutionId || institutionId() || '').trim();
    const out = await C.loadLookups({ institutionId: currentSelectedInstitution || C.getActiveInstitutionId(),
      currentLesson: !new URLSearchParams(location.search).has('section') });
    if (!out.ok) return C.setStatus(el.status, out.error || 'Unable to load context', true);
    state.lookups = out.data;
    canManage = Boolean(out.canTakeAttendance || out.canManage);

    C.fillSelect(el.institution, state.lookups.institutions, (x) => x.id, (x) => x.name, false);
    const activeId = C.getActiveInstitutionId();
    const targetInstitutionId =
      (currentSelectedInstitution && state.lookups.institutions.some((x) => String(x.id) === currentSelectedInstitution))
        ? currentSelectedInstitution
        : ((activeId && state.lookups.institutions.some((x) => String(x.id) === activeId)) ? activeId : '');
    if (targetInstitutionId) el.institution.value = targetInstitutionId;
    C.fillSelect(el.campus, state.lookups.campuses, (x) => x.id, (x) => x.name, true, 'All Campuses');
    C.fillSelect(el.course, state.lookups.courses, (x) => x.id, (x) => x.name, true, 'All Courses');
    window.GGShell.selectContext(el.course,{hideSingle:false});
    window.GGShell.showFixedChoice(el.course);
    C.fillSelect(el.academicYear, state.lookups.academicYears, (x) => x.id, (x) => x.name, true, 'All Academic Years');

    const years=state.lookups.academicYears||[];
    const currentYear = years.find((x) => x.isCurrent) || (years.length===1?years[0]:null);
    if (currentYear) el.academicYear.value = String(currentYear.id || '');
    el.academicYear.closest('label').classList.toggle('hidden',!!currentYear &&
      (years.length===1||window.GGShell.getActiveProfile()?.roleCode==='TEACHER'));

    renderSections();
    if(preferredInstitutionId)await chooseRegister(new URLSearchParams());
    return true;
  }

  async function ensureCapabilityEnabled(requestedInstitution) {
    const q = new URLSearchParams({
      token: C.token(),
      featureCode: REQUIRED_CAPABILITY
    });
    const inst = String(requestedInstitution || institutionId() || '').trim();
    if (inst) q.set('institutionId', inst);
    const out = await window.GGShell.getJson(window.GGShell.api('/attendance/capability-status?' + q.toString()));
    if (!out || out.ok === false || !out.isEnabled) {
      C.setStatus(el.status, (out && out.error) || 'Attendance Marking capability is disabled for current context', true);
      const reason = encodeURIComponent('capability_attendance_take_disabled');
      window.setTimeout(() => {
        window.location.href = `${NO_ACCESS_REDIRECT}?reason=${reason}`;
      }, 900);
      return false;
    }
    return true;
  }

  async function loadApprovedLeaves() {
    state.leaveSet = new Set();
    shell.classList.remove('leave-error','has-leave');
    const day = String(el.date.value || '').trim();
    if (!day) return;

    const out = await window.GGShell.getJson(
      window.GGShell.api(`/attendance/leaves?${C.buildQuery({
        token: C.token(),
        institutionId: institutionId() || undefined,
        campusId: campusId() || undefined,
        status: 'APPROVED',
        fromDate: day,
        toDate: day,
        page: 1,
        pageSize: 100
      })}`)
    );

    if (!out || out.ok === false) {
      if (el.leavesLink) el.leavesLink.href = leaveRoute(false);
      el.leaveNotice.textContent = 'Unable to load leave notices for selected day.';
      shell.classList.add('leave-error');
      return;
    }

    if (el.leavesLink) el.leavesLink.href = leaveRoute(Boolean(out.canReview));

    const rows = Array.isArray(out.rows) ? out.rows : [];
    rows.forEach((row) => {
      const sid = String(row.student_id || row.studentId || '');
      if (sid) state.leaveSet.add(sid);
    });

    if (!rows.length) {
      el.leaveNotice.textContent = 'No approved leaves for selected day.';
      return;
    }

    el.leaveNotice.innerHTML = rows
      .map((row) => `<span class="at-leave-pill">${C.escapeHtml(row.student_name || 'Student')} (${C.escapeHtml(row.from_date || day)} to ${C.escapeHtml(row.to_date || day)})</span>`)
      .join('');
  }

  async function loadSessionEntriesById(sessionId) {
    const id = String(sessionId || '').trim();
    if (!id) return false;
    const entryOut = await window.GGShell.getJson(
      window.GGShell.api(`/attendance/sessions/entries?${C.buildQuery({
        token: C.token(),
        institutionId: institutionId() || undefined,
        sessionId: id
      })}`)
    );
    if (!entryOut || entryOut.ok === false) return false;

    state.entryMap = new Map();
    state.students.forEach((student) => {
      const sid = String(student.studentId || '');
      state.entryMap.set(sid, {
        status: state.leaveSet.has(sid) ? 'LEAVE' : '',
        inTime: '',
        outTime: '',
        remarks: ''
      });
    });

    const entries = Array.isArray(entryOut.rows) ? entryOut.rows : [];
    entries.forEach((row) => {
      const sid = String(row.student_id || row.studentId || '').trim();
      if (!sid) return;
      state.entryMap.set(sid, {
        status: state.leaveSet.has(sid)?'LEAVE':String(row.status || '').toUpperCase(),
        inTime: String(row.in_time || row.inTime || ''),
        outTime: String(row.out_time || row.outTime || ''),
        remarks: String(row.remarks || '')
      });
    });
    return true;
  }

  let sessionRequest = 0;
  async function refreshSessionOptions() {
    const request = ++sessionRequest;
    state.sessionMap = new Map();
    fillSessionSelect();
    if (!sectionId()) return;
    const bounds = monthBounds(String(el.date.value || ''));
    const out = await window.GGShell.getJson(
      window.GGShell.api(`/attendance/sessions?${C.buildQuery({
        token: C.token(),
        institutionId: institutionId() || undefined,
        campusCourseSectionId: sectionId(),
        fromDate: bounds.fromDate,
        toDate: bounds.toDate,
        page: 1,
        pageSize: 100
      })}`)
    );
    if (request !== sessionRequest || !out || out.ok === false) return;
    const rows = Array.isArray(out.rows) ? out.rows : [];
    rows.forEach((row) => {
      const id = String(row.session_id || row.sessionId || '').trim();
      if (!id) return;
      state.sessionMap.set(id, {
        sessionId: id,
        subject:row.subject_name,
        attendanceDate: String(row.attendance_date || row.attendanceDate || ''),
        periodNo: Number(row.period_no || row.periodNo || 1),
        takenByStaffName: String(row.taken_by_staff_name || row.takenByStaffName || ''),
        takenByStaffCode: String(row.taken_by_staff_code || row.takenByStaffCode || '')
      });
    });
    fillSessionSelect();
  }

  async function loadSelectedSession() {
    const selectedSessionId = String(el.sessionSelect.value || '').trim();
    if (!selectedSessionId) {
      C.setStatus(el.status, 'Select a previous session first.', true);
      return;
    }
    const selected = state.sessionMap.get(selectedSessionId);
    if (!selected) {
      C.setStatus(el.status, 'Selected session not found in current month list.', true);
      return;
    }
    el.date.value = String(selected.attendanceDate || el.date.value || C.getTodayIso());
    await loadStudents(false,Number(selected.periodNo||1));
  }

  const registerKey=()=>[institutionId(),campusId(),sectionId(),el.date.value,Number(el.period.value||1)].join(':');
  let loadedKey,version,busy=false;
  const sync=window.GGSync;
  let owner;
  const outbox='attendance-pending';
  const notice=document.createElement('div');
  notice.setAttribute('role','status');
  el.status.after(notice);

  async function submit(item){
    if (owner!==sync.identity()) throw new Error('Profile changed. Reload attendance.');
    if (!navigator.onLine) return {offline:true};
    return window.GGShell.postJson(window.GGShell.api('/attendance/sessions/upsert'),{...item.payload,token:C.token()});
  }

  function showPending(item,error){
    const {attendanceDate,periodNo,registers}=item.payload;
    const entries=registers?registers.flatMap(r=>r.entries):item.payload.entries;
    const heading=registers?registers.length+' offline registers to verify':attendanceDate+' P'+periodNo;
    notice.replaceChildren((error||'Waiting for confirmation.')+' '+heading+
      ': '+entries.length+' marks. '+(sync.mobile?
        'Saved on this device for up to 8 hours. Check Sync Center for confirmation. ':
        'Keep this tab open (up to 8 hours). '));
    if (!error) notice.append(window.GGWork.button('Retry',retry));
    const details=document.createElement('details');
    const summary=document.createElement('summary');
    summary.textContent='Review pending marks';
    details.append(summary);
    entries.forEach((entry,i)=>{
      const line=document.createElement('div');
      line.textContent=item.labels[i]+': '+[entry.status,entry.inTime,entry.outTime,entry.remarks].filter(Boolean).join(' ');
      details.append(line);
    });
    const discard=window.GGWork.button('Discard pending marks',async()=>{
      if(busy||owner!==sync.identity()) return;
      if(discard.textContent!=='Confirm discard'){discard.textContent='Confirm discard';return;}
      await window.GGWork.background(null,{item},'cancel');
      await sync.write(outbox,{},0);
      notice.replaceChildren('Pending marks discarded. Reload to verify the server register.');
      loadedKey=null;
    });
    details.append(discard);
    notice.append(details);
  }

  async function retry(){
    if(busy||!canManage||!owner||owner!==sync.identity()) return;
    busy=true;
    try {
      const {item,error}=await sync.read(outbox)||{};
      if(!item) return;
      if(error) return showPending(item,error);
      const result=await window.GGWork.retry();
      if (result?.item) return showPending(result.item,result.error);
      if (!result?.lastSync) return;
      notice.textContent='Queued attendance synced. Reload the class before making further changes.';
      if(loadedKey===item.key) loadedKey=null;
    } catch {notice.textContent='Cannot confirm attendance sync. Keep this tab open and retry.';}
    finally {busy=false;}
  }

  async function deliver(item){
    const out=await submit(item);
    if(owner!==sync.identity()) return;
    if(out?.offline||out?.retryable){
      const prior=await sync.read(outbox);
      if(owner!==sync.identity()) return;
      await sync.write(outbox,{item,failed:!!out.retryable,lastSync:prior?.lastSync},window.GGWork.lifetime);
      const queued=await window.GGWork.background(null,await sync.read(outbox),'queue',true);
      showPending(item);
      if(queued==='pending') notice.append(' Background sync scheduled.');
      C.setStatus(el.status,'We couldn’t confirm that attendance was saved. Check your connection and try again.',true);
      return;
    }
    if(!out?.ok) return C.setStatus(el.status,out?.error||'Unable to save attendance',true);
    await sync.write(outbox,{lastSync:Date.now()},window.GGWork.lifetime).catch(()=>{});
    if(item.key!==registerKey()) return;
    version=out.version;
    if(state.effectivePolicy?.rules?.hours===0&&window.GGShell.getActiveProfile()?.roleCode==='TEACHER'){
      state.editClosed=true;
      calendarNotice();
    }
    editReason();
    return out;
  }

  function editReason(){
    el.reason.value='';
    el.reason.parentElement.hidden=state.editClosed||!(version&&version!=='0'&&state.effectivePolicy?.rules?.reason);
  }

  async function loadExistingEntries() {
    state.sessionId = '';
    const day = String(el.date.value || '').trim();
    if (!sectionId() || !day) return;

    const sessionOut = await window.GGShell.getJson(
      window.GGShell.api(`/attendance/sessions?${C.buildQuery({
        token: C.token(),
        institutionId: institutionId() || undefined,
        campusCourseSectionId: sectionId(),
        fromDate: day,
        toDate: day,
        page: 1,
        pageSize: 20
      })}`)
    );

    if (!sessionOut || sessionOut.ok === false) return;
    const rows = Array.isArray(sessionOut.rows) ? sessionOut.rows : [];
    const session = rows.find(r=>String(r.attendance_date||r.attendanceDate)===day &&
      Number(r.period_no||r.periodNo)===Number(el.period.value||1));
    const sessionId = String((session && (session.session_id || session.sessionId)) || '').trim();
    if (!sessionId) {version='0';return;}

    state.sessionId = sessionId;
    if (!await loadSessionEntriesById(sessionId)) return;
    version=session.version;
    const rules=state.effectivePolicy?.rules;
    const teacher=window.GGShell.getActiveProfile()?.roleCode==='TEACHER';
    state.editClosed=session.status==='LOCKED'||!!(rules&&(teacher||!rules.adminOverride)&&
      Date.now()>=Date.parse(session.created_at)+rules.hours*3600000);
    editReason();
    await refreshSessionOptions();
    if (state.sessionId) el.sessionSelect.value = state.sessionId;
  }

  function renderTable() {
    if (!state.students.length) {
      el.body.innerHTML = '<tr><td colspan="7">No students in selected section.</td></tr>';
      return;
    }

    el.body.innerHTML = state.students
      .map((student, index) => {
        const sid = String(student.studentId || '');
        const entry = getEntry(sid);
        return (
          '<tr data-student-id="' + C.escapeHtml(sid) + '">' +
            '<td><div class="at-avatar-ring ' + statusClass(entry.status) + '" data-ring-student="' + C.escapeHtml(sid) + '"><div class="at-avatar">' + studentPhoto(student) + '</div></div></td>' +
            '<td>' + C.escapeHtml(student.rollNumber || student.admissionNumber || '-') + '</td>' +
            '<td>' + C.escapeHtml(student.fullName || '-') + '</td>' +
            '<td>' +
              '<div class="at-status-buttons" role="group" aria-label="Attendance for ' + C.escapeHtml(student.fullName || sid) + '" data-status-row="' + C.escapeHtml(sid) + '">' +
                STATUS_ORDER.slice(1).filter(s=>window.GGAttendanceChoice.allowed(state.effectivePolicy,s)).map((status, statusIndex) => {
                  const isActive = String(entry.status || '') === status;
                  return '<button type="button" aria-pressed="' + isActive + '" class="pill at-status-btn ' + (isActive ? 'active ' + statusClass(status) : '') + '" data-student-id="' + C.escapeHtml(sid) + '" data-status="' + status + '" data-row-index="' + index + '" data-col-index="' + statusIndex + '">' + STATUS_LABEL[status] + '</button>';
                }).join('') +
              '</div>' +
            '</td>' +
            '<td><input type="time" aria-label="Arrival time for ' + C.escapeHtml(student.fullName || sid) + '" class="at-time" data-kind="in" data-student-id="' + C.escapeHtml(sid) + '" value="' + C.escapeHtml(entry.inTime || '') + '" /></td>' +
            '<td><input type="time" aria-label="Departure time for ' + C.escapeHtml(student.fullName || sid) + '" class="at-time" data-kind="out" data-student-id="' + C.escapeHtml(sid) + '" value="' + C.escapeHtml(entry.outTime || '') + '" /></td>' +
            '<td><input aria-label="Remarks for ' + C.escapeHtml(student.fullName || sid) + '" class="at-remarks" data-student-id="' + C.escapeHtml(sid) + '" value="' + C.escapeHtml(entry.remarks || '') + '" placeholder="Optional" /></td>' +
          '</tr>'
        );
      })
      .join('');
  }

  function createGalleryCard(student) {
    const sid = String(student.studentId || '');
    const entry = getEntry(sid);
    const status = String(entry.status || '');
    return (
      '<button type="button" class="at-student-card ' + statusClass(status) + '" data-gallery-student="' + C.escapeHtml(sid) + '">' +
        '<span class="at-card-bg"></span>' +
        '<span class="at-avatar-ring at-gallery-ring ' + statusClass(status) + '" data-ring-student="' + C.escapeHtml(sid) + '"><span class="at-avatar">' + studentPhoto(student) + '</span></span>' +
        '<span class="at-card-name">' + C.escapeHtml(student.fullName || '-') + '</span>' +
        (state.leaveSet.has(sid) ? '<span class="at-phone at-approved">Approved leave</span>' : '') +
        '<span class="at-card-roll">Roll ' + C.escapeHtml(student.rollNumber || student.admissionNumber || '-') + '</span>' +
        '<span class="at-card-status">' + C.escapeHtml(STATUS_LABEL[status] || STATUS_LABEL['']) + '</span>' +
      '</button>'
    );
  }

  function renderGallery(reset) {
    if (!el.gallery) return;
    if (reset) {
      state.galleryRendered = 0;
      el.gallery.innerHTML = '';
    }

    const start = state.galleryRendered;
    const end = Math.min(state.students.length, start + state.galleryChunk);
    if (start >= end) return;

    const chunk = state.students.slice(start, end).map(createGalleryCard).join('');
    el.gallery.insertAdjacentHTML('beforeend', chunk);
    state.galleryRendered = end;
  }

  function seatCodeForIndex(idx, colCount) {
    const index = Number(idx || 0);
    const cols = Math.max(1, Number(colCount || 6));
    const rowNo = Math.floor(index / cols);
    const colNo = (index % cols) + 1;
    const rowLabel = String.fromCharCode(65 + (rowNo % 26));
    return `${rowLabel}${colNo}`;
  }

  function createSeatingCard(student, idx) {
    const sid = String(student.studentId || '');
    const entry = getEntry(sid);
    const status = String(entry.status || '');
    const seatCode = seatCodeForIndex(idx, state.seating.cols);
    return (
      '<button type="button" class="at-seat-card ' + statusClass(status) + '" data-seat-student="' + C.escapeHtml(sid) + '">' +
        '<span class="at-seat-code">' + C.escapeHtml(seatCode) + '</span>' +
        '<span class="at-avatar-ring at-seat-ring ' + statusClass(status) + '" data-ring-student="' + C.escapeHtml(sid) + '">' +
          '<span class="at-avatar">' + studentPhoto(student) + '</span>' +
        '</span>' +
        '<span class="at-seat-name">' + C.escapeHtml(student.fullName || '-') + '</span>' +
        '<span class="at-seat-roll">' + C.escapeHtml(student.rollNumber || student.admissionNumber || '-') + '</span>' +
      '</button>'
    );
  }

  function renderSeating() {
    if (!el.seating) return;
    if (!state.students.length) {
      el.seating.innerHTML = '<div class="at-seating-empty">No students available.</div>';
      if (el.seatingRows) el.seatingRows.value = '0';
      return;
    }
    if (el.seating) {
      el.seating.style.setProperty('--at-seat-cols', String(state.seating.cols || 6));
    }
    if (el.seatingRows) {
      el.seatingRows.value = String(Math.ceil(state.students.length / Math.max(1, Number(state.seating.cols || 6))));
    }
    el.seating.innerHTML = state.students.map((student, idx) => createSeatingCard(student, idx)).join('');
  }

  function renderCarousel() {
    const total = state.students.length;
    if (!total) {
      el.carouselCurrent.innerHTML = '<div class="at-carousel-empty">No students available.</div>';
      el.carouselPrev.innerHTML = '';
      el.carouselNext.innerHTML = '';
      return;
    }

    const idx = Math.max(0, Math.min(total - 1, state.carouselIndex));
    state.carouselIndex = idx;

    const current = state.students[idx];
    const prev = idx > 0 ? state.students[idx - 1] : null;
    const next = idx < total - 1 ? state.students[idx + 1] : null;

    function smallCard(student) {
      const sid = String(student.studentId || '');
      const entry = getEntry(sid);
      const miniName = String(student.fullName || '').trim() || String(student.rollNumber || student.admissionNumber || '-');
      return (
        '<button type="button" class="at-carousel-mini" data-carousel-jump="' + C.escapeHtml(sid) + '">' +
          '<span class="at-avatar-ring ' + statusClass(entry.status) + '">' +
            '<span class="at-avatar">' + studentPhoto(student) + '</span>' +
          '</span>' +
          '<span class="at-carousel-mini-name" title="' + C.escapeHtml(miniName) + '">' + C.escapeHtml(miniName) + '</span>' +
        '</button>'
      );
    }

    const currentEntry = getEntry(current.studentId);
    el.carouselPrev.innerHTML = prev ? smallCard(prev) : '<div class="at-carousel-edge">Start</div>';
    el.carouselNext.innerHTML = next ? smallCard(next) : '<div class="at-carousel-edge">End</div>';
    el.carouselCurrent.innerHTML =
      '<div class="at-carousel-card" data-carousel-current="' + C.escapeHtml(current.studentId) + '">' +
        '<div class="at-avatar-ring at-carousel-ring ' + statusClass(currentEntry.status) + '" data-ring-student="' + C.escapeHtml(current.studentId) + '">' +
          '<div class="at-avatar">' + studentPhoto(current) + '</div>' +
        '</div>' +
        '<h4>' + C.escapeHtml(current.fullName || '-') + '</h4>' +
        (state.leaveSet.has(String(current.studentId)) ? '<span class="at-phone at-approved">Approved leave</span>' : '') +
        '<p>Roll ' + C.escapeHtml(current.rollNumber || current.admissionNumber || '-') + '</p>' +
        '<span class="at-carousel-status ' + statusClass(currentEntry.status) + '">' + C.escapeHtml(STATUS_LABEL[currentEntry.status] || STATUS_LABEL['']) + '</span>' +
      '</div>';
  }

  function syncStudentUi(studentId) {
    const sid = String(studentId || '');
    if (!sid) return;
    const entry = getEntry(sid);
    const student = state.studentMap.get(sid) || {};

    Array.from(document.querySelectorAll('[data-ring-student="' + sid + '"]')).forEach((node) => {
      node.classList.remove('is-present', 'is-absent', 'is-late', 'is-leave', 'is-half-day', 'is-unmarked', 'at-animate');
      node.classList.add(statusClass(entry.status));
      node.classList.add('at-animate');
      window.setTimeout(() => node.classList.remove('at-animate'), 360);
    });

    const galleryNode = document.querySelector('[data-gallery-student="' + sid + '"]');
    if (galleryNode) {
      galleryNode.classList.remove('is-present', 'is-absent', 'is-late', 'is-leave', 'is-half-day', 'is-unmarked');
      galleryNode.classList.add(statusClass(entry.status));
      const statusNode = galleryNode.querySelector('.at-card-status');
      if (statusNode) statusNode.textContent = STATUS_LABEL[entry.status] || STATUS_LABEL[''];
    }

    const seatNode = document.querySelector('[data-seat-student="' + sid + '"]');
    if (seatNode) {
      seatNode.classList.remove('is-present', 'is-absent', 'is-late', 'is-leave', 'is-half-day', 'is-unmarked');
      seatNode.classList.add(statusClass(entry.status));
    }

    const statusRow = document.querySelector('[data-status-row="' + sid + '"]');
    if (statusRow) {
      Array.from(statusRow.querySelectorAll('.at-status-btn')).forEach((btn) => {
        const isActive = String(btn.getAttribute('data-status') || '') === entry.status;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
        btn.classList.toggle('is-present', isActive && entry.status === 'PRESENT');
        btn.classList.toggle('is-absent', isActive && entry.status === 'ABSENT');
        btn.classList.toggle('is-late', isActive && entry.status === 'LATE');
        btn.classList.toggle('is-leave', isActive && entry.status === 'LEAVE');
        btn.classList.toggle('is-half-day', isActive && entry.status === 'HALF_DAY');
      });
    }

    const inInput = document.querySelector('.at-time[data-kind="in"][data-student-id="' + sid + '"]');
    if (inInput && inInput.value !== entry.inTime) inInput.value = entry.inTime;
    const outInput = document.querySelector('.at-time[data-kind="out"][data-student-id="' + sid + '"]');
    if (outInput && outInput.value !== entry.outTime) outInput.value = entry.outTime;
    const remarksInput = document.querySelector('.at-remarks[data-student-id="' + sid + '"]');
    if (remarksInput && remarksInput.value !== entry.remarks) remarksInput.value = entry.remarks;

    const carouselCurrent = el.carouselCurrent.querySelector('[data-carousel-current]');
    if (carouselCurrent && String(carouselCurrent.getAttribute('data-carousel-current') || '') === sid) {
      renderCarousel();
    }

    if (student && student.fullName) {
      const meta = STATUS_LABEL[entry.status] || STATUS_LABEL[''];
      el.meta.textContent = `Updated ${student.fullName}: ${meta}`;
    }
  }

  function disableMarks(){
    shell.querySelectorAll('button[data-status],input[data-student-id]').forEach(control=>control.disabled=true);
    el.bulkPresent.disabled=el.bulkAbsent.disabled=el.bulkClear.disabled=true;
  }

  function renderSummary() {
    el.bulkClear.disabled=false;
    el.bulkPresent.disabled=!window.GGAttendanceChoice.allowed(state.effectivePolicy,'PRESENT');
    el.bulkAbsent.disabled=!window.GGAttendanceChoice.allowed(state.effectivePolicy,'ABSENT');
    if(state.editClosed)disableMarks();
    const totals = { PRESENT: 0, ABSENT: 0, LATE: 0, LEAVE: 0, HALF_DAY: 0, UNMARKED: 0 };
    state.students.forEach((student) => {
      const entry = getEntry(student.studentId);
      if (!entry.status) totals.UNMARKED += 1;
      else if (Object.prototype.hasOwnProperty.call(totals, entry.status)) totals[entry.status] += 1;
    });

    el.summaryPresent.textContent = String(totals.PRESENT);
    el.summaryAbsent.textContent = String(totals.ABSENT);
    el.summaryLate.textContent = String(totals.LATE);
    el.summaryLeave.textContent = String(totals.LEAVE);
    el.summaryHalfDay.textContent = String(totals.HALF_DAY);
    el.summaryUnmarked.textContent = String(totals.UNMARKED);
    el.progress.textContent = `Marked ${state.students.length - totals.UNMARKED} / ${state.students.length} students`;
  }

  function jumpCarouselByStudent(studentId) {
    const sid = String(studentId || '');
    const idx = state.students.findIndex((s) => String(s.studentId || '') === sid);
    if (idx >= 0) {
      state.carouselIndex = idx;
      renderCarousel();
    }
  }

  function moveCarousel(step) {
    if (!state.students.length) return;
    const maxIdx = Math.max(0, state.students.length - 1);
    const nextIdx = state.carouselIndex + step;
    state.carouselIndex = Math.max(0, Math.min(maxIdx, nextIdx));
    renderCarousel();
  }

  function markBySwipe(studentId, dx, dy) {
    const sid = String(studentId || '');
    if (!sid) return false;
    if (Math.abs(dx) < 40 && Math.abs(dy) < 40) return false;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) setEntry(sid, { status: 'PRESENT' });
      else setEntry(sid, { status: 'ABSENT' });
    } else if (dy < 0) {
      setEntry(sid, { status: 'LATE' });
    } else {
      setEntry(sid, { status: 'LEAVE' });
    }
    return true;
  }

  function bulkApply(status) {
    if(state.editClosed)return;
    if (!state.students.length) return;
    if(!localRegister)edited=true;
    if(localRegister){
      if(busy || !localRegister.valid())return;
      localRegister.dirty=true;
    }
    if(!window.GGAttendanceChoice.allowed(state.effectivePolicy,status))return;
    const nextStatusValue = String(status || '').toUpperCase();
    state.students.forEach((student) => {
      const sid = String(student.studentId || '');
      const current = getEntry(sid);
      state.entryMap.set(sid, {
        status: window.GGAttendanceChoice.mark(state.effectivePolicy,nextStatusValue,current.inTime,state.leaveSet.has(sid)),
        inTime: current.inTime || '',
        outTime: current.outTime || '',
        remarks: current.remarks || ''
      });
    });

    renderTable();
    renderGallery(true);
    renderSeating();
    renderCarousel();
    renderSummary();

    C.setStatus(el.status,'Attendance updated. Approved leave is preserved.');
  }

  function onTableKeydown(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (!target.classList.contains('at-status-btn')) return;

    const row = Number(target.getAttribute('data-row-index') || -1);
    const col = Number(target.getAttribute('data-col-index') || -1);
    if (row < 0 || col < 0) return;

    const key = String(event.key || '').toLowerCase();
    if (key === 'arrowdown' || key === 'arrowup') {
      event.preventDefault();
      const nextRow = key === 'arrowdown' ? row + 1 : row - 1;
      const btn = document.querySelector('.at-status-btn[data-row-index="' + nextRow + '"][data-col-index="' + col + '"]');
      if (btn) btn.focus();
      return;
    }

    const studentId = String(target.getAttribute('data-student-id') || '');
    if (key === 'p') setEntry(studentId, { status: 'PRESENT' });
    if (key === 'a') setEntry(studentId, { status: 'ABSENT' });
    if (key === 't') setEntry(studentId, { status: 'LATE' });
    if (key === 'l') setEntry(studentId, { status: 'LEAVE' });
    if (key === 'h') setEntry(studentId, { status: 'HALF_DAY' });
    if (key === 'backspace' || key === 'delete') setEntry(studentId, { status: '' });
  }

  let loading=false,edited=false;
  const filters=[el.institution,el.campus,el.course,el.academicYear,el.section,el.date,el.period];
  let previous=[];
  function discardChanges(){
    if(edited&&!confirm('Discard unsaved attendance marks?'))return false;
    edited=false;
    return true;
  }
  async function loadStudents(initial=false,preferred=Number(el.period.value),fromTimetable=false) {
    if(loading||busy)return;
    loading=true;
    shell.inert=true;
    try{
      await readRegister(initial,preferred,fromTimetable);
      previous=filters.map(field=>field.value);
    }
    finally{loading=false;shell.inert=false;}
  }
  async function readRegister(initial,preferred,fromTimetable) {
    if(busy) return;
    if(!navigator.onLine) return C.setStatus(el.status,'Reconnect before loading a different class.',true);
    shell.classList.remove('has-roster','compact-class');
    showHistory(false);
    loadedKey=null;
    version=null;
    state.editClosed=false;
    shell.querySelectorAll('button[data-status]').forEach(control=>control.disabled=false);
    editReason();
    if (!sectionId()) return C.setStatus(el.status, 'Select section first.', true);

    if(await refreshEffectivePolicy(preferred,fromTimetable)===false)return;
    C.setStatus(el.status, 'Loading students and leave notices...');
    const key=registerKey();
    const pack=initial===true && initialRoster?await initialRoster:null;
    if(key!==registerKey() || (pack && owner!==sync.identity()))return;
    const assigned=pack && pack.institutionId===institutionId() && pack.day===el.date.value &&
      window.GGRegister.matches(pack,window.GGShell.getActiveProfile()) &&
      pack.classes.find(c=>c.id===sectionId() && (!campusId() || c.campusId===campusId()));
    state.students = [];
    state.studentMap = new Map();
    state.entryMap = new Map();
    state.carouselIndex = 0;

    const allRows = [];
    if(assigned){
      state.leaveSet=new Set(assigned.students.filter(s=>s.leave).map(s=>s.id));
      el.leaveNotice.textContent=state.leaveSet.size+' on approved leave';
      el.leavesLink.href=leaveRoute(false);
      for(const s of assigned.students)allRows.push({studentId:s.id,sectionId:assigned.id,fullName:s.name,rollNumber:s.roll,photo:s.photo,photoVersion:s.photoVersion});
    }else{
      await loadApprovedLeaves();
    let page = 1;
    let totalPages = 1;
    do {
      const out = await window.GGShell.getJson(
        window.GGShell.api(`/students/list?${C.buildQuery({
          token: C.token(),
          institutionId: institutionId() || undefined,
          campusId: campusId() || undefined,
          sectionId: sectionId(),
          page,
          pageSize: 100,
          isActive: true
        })}`)
      );
      if (!out || out.ok === false) {
        C.setStatus(el.status, (out && out.error) || 'Unable to load students', true);
        return;
      }
      const rows = Array.isArray(out.rows) ? out.rows : [];
      allRows.push(...rows);
      totalPages = Math.max(1, Number(out.totalPages || 1));
      page += 1;
    } while (page <= totalPages && page <= 30);
    }
    if(key!==registerKey())return;

    const rawRows = uniqueStudents(allRows.filter((row) => String(row.sectionId || '') === sectionId()));
    state.students = sortedStudents(rawRows);
    state.students.forEach((student) => {
      const sid = String(student.studentId || '');
      state.studentMap.set(sid, student);
      if (!state.entryMap.has(sid)) {
        state.entryMap.set(sid, {
          status: state.leaveSet.has(sid) ? 'LEAVE' : '',
          inTime: '',
          outTime: '',
          remarks: ''
        });
      }
    });

    if(state.students.length)await loadExistingEntries();
    else state.sessionId='';
    if(state.students.length && key===registerKey() && version) loadedKey=key;
    if (state.students.length && key===registerKey()) {
      shell.classList.add('has-roster');
      shell.classList.toggle('has-leave', state.students.some(s => state.leaveSet.has(String(s.studentId))));
      expandFilters(false);
      calendarNotice();
    }
    renderTable();
    renderGallery(true);
    renderSeating();
    renderCarousel();
    renderSummary();

    if (!rawRows.length) {
      el.meta.textContent = 'No enrolled students found for this section.';
      C.setStatus(el.status,calendarNotice()||'Check the section or ask an administrator to verify enrollment.');
    } else {
      el.meta.textContent = `${state.students.length} student${state.students.length===1?'':'s'}`;
      C.setStatus(el.status,calendarNotice()||(state.sessionId ? 'Attendance already recorded. Review before saving changes.' : ''));
    }
  }

  function validateBeforeSave() {
    if (!sectionId()) return 'Select section first.';
    const date = String(el.date.value || '').trim();
    if (!date) return 'Date is required.';
    if (!state.students.length) return 'No students loaded.';

    return '';
  }

  function findUnmarkedStudents() {
    return state.students.filter((student) => !String(getEntry(student.studentId).status || '').trim());
  }

  function focusFirstUnmarkedStudent(unmarkedRows) {
    const first = (unmarkedRows || [])[0];
    if (!first) return;
    const sid = String(first.studentId || '').trim();
    if (!sid) return;

    if (state.currentView === 'carousel') {
      jumpCarouselByStudent(sid);
      return;
    }

    const selector = state.currentView === 'gallery'
      ? `[data-gallery-student="${sid}"]`
      : (state.currentView === 'seating' ? `[data-seat-student="${sid}"]` : `[data-student-id="${sid}"]`);
    const node = document.querySelector(selector);
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    if (typeof node.focus === 'function') node.focus({ preventScroll: true });
  }

  async function saveAttendance() {
    if(!el.reason.parentElement.hidden&&!el.reason.value.trim()){
      el.reason.focus();
      return C.setStatus(el.status,'Enter a reason for the change.',true);
    }
    const rules=state.effectivePolicy?.rules;
    if(rules?.cutoff&&rules.autoAbsent&&window.GGAttendanceChoice.allowed(state.effectivePolicy,'ABSENT')&&
       (localRegister||el.date.value===C.getTodayIso())&&window.GGAttendanceChoice.clock()>=rules.cutoff){
      const missing=findUnmarkedStudents();
      if(missing.length){
        for(const row of missing)getEntry(row.studentId).status='ABSENT';
        if(localRegister)localRegister.dirty=true;
        else edited=true;
        renderTable();renderGallery(true);renderSeating();renderCarousel();renderSummary();
        focusFirstUnmarkedStudent(missing);
        return C.setStatus(el.status,'Past cutoff: '+missing.length+' unmarked students set to absent. Review and save again to confirm.',true);
      }
    }
    if(localRegister)return localRegister.save();
    const closure=calendarNotice();
    if(closure)return C.setStatus(el.status,closure,true);
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => C.setStatus(el.status, msg, true), READ_ONLY_REASON)) return;
    const issue = validateBeforeSave();
    if (issue) return C.setStatus(el.status, issue, true);

    const unmarked = findUnmarkedStudents();
    if (unmarked.length) {
      C.setStatus(el.status,unmarked.length+' still unmarked. Complete the highlighted student first.',true);
      focusFirstUnmarkedStudent(unmarked);
      return;
    }

    const date = String(el.date.value || '').trim();
    const entries = state.students.map((student) => {
      const sid = String(student.studentId || '');
      const entry = getEntry(sid);
      return {
        studentId: sid,
        status: String(entry.status || 'ABSENT'),
        inTime: entry.inTime || undefined,
        outTime: entry.outTime || undefined,
        remarks: entry.remarks || undefined
      };
    });

    if(busy) return;
    if(!version||loadedKey!==registerKey()) return C.setStatus(el.status,'Reload this class, date and period before saving.',true);
    const payload={
      notes:el.reason.value.trim()||undefined,
      requestId:crypto.randomUUID?.(),expectedVersion:version,
      profileId:window.GGShell.getActiveProfile().profileId,campusId:campusId()||undefined,
      institutionId: institutionId() || undefined,
      campusCourseSectionId: sectionId(),
      attendanceDate: date,
      periodNo: Number(el.period.value || 1),
      entries
    };
    busy=true;
    let out;
    try {
      const item={key:loadedKey,payload,labels:state.students.map(s=>s.fullName||s.rollNumber)};
      await window.GGWork.reconcile();
      const pending=await sync.read(outbox);
      if(pending?.item) return showPending(pending.item,pending.error);
      C.setStatus(el.status, 'Saving attendance...');
      out=await deliver(item);
    } catch {return C.setStatus(el.status,'Save not confirmed. Keep the page open and retry online.',true);}
    finally {busy=false;}
    if(!out) return;
    state.sessionId = String(out.sessionId || state.sessionId || '');
    await refreshSessionOptions();
    if (state.sessionId) el.sessionSelect.value = state.sessionId;

    edited=false;
    C.setStatus(el.status, 'Attendance saved.');
  }

  function bind() {
    historyBtn.onclick = () => showHistory(!shell.classList.contains('show-history'));
    mobileView.onchange = () => setView(mobileView.value);
    document.getElementById('atBulkMenu').onclick = e => window.GGShell.mobileActions(e.currentTarget,
      'Bulk actions', [['atAllPresent'], ['atAllAbsent'], ['atClearAll']]);
    context.onclick = () => expandFilters(shell.classList.contains('compact-class'));
    document.getElementById('atFilters').addEventListener('change', event => {
      if(!localRegister && (busy||loading||!discardChanges())){
        event.stopImmediatePropagation();
        previous.forEach((value,i)=>filters[i].value=value);
        return;
      }
      shell.classList.remove('has-roster','compact-class');
      showHistory(false);
      if (event.target !== el.period) {
        ++sessionRequest;
        historyBtn.disabled = true;
      }
    }, true);
    el.institution.addEventListener('change', async () => {
      const ok = await ensureCapabilityEnabled(String(el.institution.value || '').trim());
      if (!ok) return;
      await loadContext(String(el.institution.value || '').trim());
    });
    async function changeRegister(event){
      if(localRegister)return;
      if([el.campus,el.course,el.academicYear].includes(event.target))renderSections();
      if(!sectionId()||!el.date.value){
        loadedKey=null;
        state.students=[];
        renderTable();renderGallery(true);renderSeating();renderCarousel();renderSummary();
        calendarNotice();
        return C.setStatus(el.status,'Choose a section and date.');
      }
      loadSeatingPreference();
      const lesson=state.lookups.currentLesson;
      const period=lesson?.day===el.date.value&&lesson.sectionId===sectionId()?lesson.period:0;
      await loadStudents(false,event.target===el.period?Number(el.period.value):period,event.target!==el.period);
      await refreshSessionOptions();
    }
    for(const field of [el.campus,el.course,el.academicYear,el.section,el.date,el.period])
      field.addEventListener('change',changeRegister);
    el.period.addEventListener('input', calendarNotice);
    el.loadBtn.addEventListener('click', ()=>discardChanges()&&loadStudents());
    el.loadSessionBtn.addEventListener('click', ()=>discardChanges()&&loadSelectedSession());
    el.saveBtn.addEventListener('click', saveAttendance);

    Object.keys(el.viewButtons).forEach((name) => {
      const btn = el.viewButtons[name];
      btn.addEventListener('click', () => setView(name));
    });

    el.bulkPresent.addEventListener('click', () => bulkApply('PRESENT'));
    el.bulkAbsent.addEventListener('click', () => bulkApply('ABSENT'));
    el.bulkClear.addEventListener('click', () => bulkApply(''));

    el.gallery.addEventListener('scroll', () => {
      const remaining = el.gallery.scrollHeight - (el.gallery.scrollTop + el.gallery.clientHeight);
      if (remaining < 180) renderGallery(false);
    });

    el.body.addEventListener('keydown', onTableKeydown);
    el.body.addEventListener('click', (event) => {
      const target = event.target instanceof HTMLElement ? event.target.closest('.at-status-btn') : null;
      if (!target) return;
      const sid = String(target.getAttribute('data-student-id') || '');
      const status = String(target.getAttribute('data-status') || '').toUpperCase();
      setEntry(sid, { status });
    });

    el.body.addEventListener('change', (event) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (!target) return;
      if (target.classList.contains('at-time')) {
        const sid = String(target.getAttribute('data-student-id') || '');
        const kind = String(target.getAttribute('data-kind') || '');
        if (kind === 'in') setEntry(sid, { inTime: target.value });
        if (kind === 'out') setEntry(sid, { outTime: target.value });
      }
      if (target.classList.contains('at-remarks')) {
        const sid = String(target.getAttribute('data-student-id') || '');
        setEntry(sid, { remarks: target.value });
      }
    });

    el.gallery.addEventListener('click', (event) => {
      const target = event.target instanceof HTMLElement ? event.target.closest('[data-gallery-student]') : null;
      if (!target) return;
      const sid = String(target.getAttribute('data-gallery-student') || '');
      const entry = getEntry(sid);
      setEntry(sid, { status: nextStatus(entry.status) });
    });

    el.seating.addEventListener('click', (event) => {
      const target = event.target instanceof HTMLElement ? event.target.closest('[data-seat-student]') : null;
      if (!target) return;
      const sid = String(target.getAttribute('data-seat-student') || '');
      const entry = getEntry(sid);
      setEntry(sid, { status: nextStatus(entry.status) });
    });

    el.seatingCols.addEventListener('change', () => {
      const cols = Number(el.seatingCols.value || 6);
      state.seating.cols = Math.max(4, Math.min(10, Number.isFinite(cols) ? cols : 6));
      el.seatingCols.value = String(state.seating.cols);
      saveSeatingPreference();
      renderSeating();
    });
    el.seatingReset.addEventListener('click', () => {
      state.seating.cols = 6;
      el.seatingCols.value = '6';
      saveSeatingPreference();
      renderSeating();
      C.setStatus(el.status, 'Seating layout reset.');
    });

    el.carousel.addEventListener('click', (event) => {
      const target = event.target instanceof HTMLElement ? event.target.closest('[data-carousel-jump]') : null;
      if (!target) return;
      jumpCarouselByStudent(String(target.getAttribute('data-carousel-jump') || ''));
    });

    Array.from(document.querySelectorAll('.at-carousel-actions [data-status]')).forEach((btn) => {
      btn.addEventListener('click', () => {
        const current = state.students[state.carouselIndex];
        if (!current) return;
        const status = String(btn.getAttribute('data-status') || '').toUpperCase();
        setEntry(current.studentId, { status });
        const isLast = state.carouselIndex >= Math.max(0, state.students.length - 1);
        if (!isLast) moveCarousel(1);
      });
    });

    document.addEventListener('pointerdown', (event) => {
      const target = event.target instanceof HTMLElement ? event.target.closest('.at-avatar-ring[data-ring-student]') : null;
      if (!target) return;
      const sid = String(target.getAttribute('data-ring-student') || '');
      if (!sid) return;
      state.swipeByPointer.set(event.pointerId, {
        studentId: sid,
        x: event.clientX,
        y: event.clientY,
        t: Date.now()
      });
    });

    document.addEventListener('pointerup', (event) => {
      const start = state.swipeByPointer.get(event.pointerId);
      if (!start) return;
      state.swipeByPointer.delete(event.pointerId);
      const dt = Date.now() - Number(start.t || 0);
      if (dt > 700) return;
      const dx = event.clientX - Number(start.x || 0);
      const dy = event.clientY - Number(start.y || 0);
      const changed = markBySwipe(String(start.studentId || ''), dx, dy);
      if (!changed) return;

      const current = state.students[state.carouselIndex];
      const isCurrentCarouselStudent = current && String(current.studentId || '') === String(start.studentId || '');
      if (isCurrentCarouselStudent && state.currentView === 'carousel') {
        const isLast = state.carouselIndex >= Math.max(0, state.students.length - 1);
        if (!isLast) moveCarousel(1);
      }
    });

    document.addEventListener('pointercancel', (event) => {
      state.swipeByPointer.delete(event.pointerId);
    });

    window.addEventListener('resize', () => applySupportedViewRules());
  }

  async function savedAttendance(saved){
    const pack=saved.record;
    if(pack.directoryOnly){
      const heading=document.createElement('h2');
      heading.textContent='My classes';
      const note=document.createElement('p');
      note.textContent='Connect to load today’s attendance periods and approved leave.';
      shell.replaceChildren(heading,note);
      for(const group of pack.classes){
        const details=document.createElement('details');
        details.open=pack.classes.length===1;
        const summary=document.createElement('summary');
        summary.textContent=group.label;
        details.append(summary);
        for(const student of group.students){
          const line=document.createElement('p');
          line.textContent=[student.roll,student.name].filter(Boolean).join(' / ');
          details.append(line);
        }
        shell.append(details);
      }
      window.addEventListener('online',()=>{if(saved.valid())location.reload();},{once:true});
      return;
    }
    owner=sync.identity();
    let changedRoster=false;
    const valid=()=>!changedRoster&&saved.valid() && window.GGRegister.matches(pack,window.GGShell.getActiveProfile());
    const pending=saved.transport?{item:{payload:{registers:(await saved.transport.pending()).filter(i=>i.op==='register')}}}:await sync.read(outbox);
    if(!valid())return;
    for(const r of pending?.item?.payload?.registers||[]){
      if(r.attendanceDate===pack.day)pack.classes.find(c=>c.id===r.campusCourseSectionId)?.taken.push(r.periodNo);
    }
    canManage=true;
    el.date.value=pack.day;
    el.date.disabled=true;
    for(const field of [el.institution,el.campus,el.academicYear,el.course])field.closest('label').classList.add('hidden');
    for(const field of [el.loadBtn,el.loadSessionBtn,el.sessionSelect,el.leavesLink,historyBtn])field.classList.add('hidden');
    el.section.replaceChildren(...pack.classes.map(c=>new Option(c.label,c.id)));
    const params=new URLSearchParams(location.search);
    const linked=params.get('institutionId')===pack.institutionId && (!params.has('date')||params.get('date')===pack.day)
      && pack.classes.find(c=>c.id===params.get('section'));
    const suggested=params.has('section')?linked:window.GGAttendanceChoice.current(pack.classes).group;
    if(suggested)el.section.value=suggested.id;
    else el.section.prepend(new Option('Choose your class','',true,true));
    window.GGShell.showFixedChoice(el.section);
    state.lookups.sections=pack.classes;
    let group,period;
    function select(afterSave=false){
      if(!valid())return;
      if(group && ((busy && afterSave!==true) || (localRegister.dirty && !confirm('Discard unsaved marks and switch register?')))){
        el.section.value=group.id;
        el.period.value=String(period);
        shell.classList.add('has-roster');
        return;
      }
      if(!sectionId()) {
        el.saveBtn.disabled=el.period.disabled=true;
        return C.setStatus(el.status,'Choose your class to see students.');
      }
      el.section.querySelector('option[value=""]')?.remove();
      const changed=group?.id!==sectionId();
      const first=!group;
      group=pack.classes.find(c=>c.id===sectionId());
      state.effectivePolicy=group;
      const numbers=sessionOptions(group,changed?(first&&linked&&group.attendanceMode!=='TWICE_DAILY'?Number(params.get('period')):undefined):Number(el.period.value));
      period=Number(el.period.value);
      el.period.value=String(period);
      el.period.disabled=group.daily;
      localRegister.dirty=false;
      const blocked=group.closed||!numbers.includes(period)||group.taken.includes(period);
      state.students=blocked?[]:sortedStudents(group.students.map(s=>({studentId:s.id,fullName:s.name,rollNumber:s.roll,photo:s.photo,photoVersion:s.photoVersion})));
      state.studentMap=new Map(state.students.map(s=>[s.studentId,s]));
      state.entryMap.clear();
      state.leaveSet=new Set(group.students.filter(s=>s.leave).map(s=>s.id));
      el.leaveNotice.textContent=state.leaveSet.size+' on approved leave';
      state.carouselIndex=0;
      renderTable();renderGallery(true);renderSeating();renderCarousel();renderSummary();
      shell.classList.toggle('has-roster',!blocked);
      shell.classList.toggle('has-leave',!!state.leaveSet.size);
      expandFilters(blocked);
      el.saveBtn.disabled=blocked;
      el.meta.textContent=group.label+' / '+pack.day+' / '+el.period.selectedOptions[0].textContent;
      C.setStatus(el.status,group.closed?'No attendance scheduled for this class today.':blocked?(group.taken.includes(period)?'Already marked. Reconnect to review.':'Choose period '+numbers.join(', ')):
        'Mark attendance and save on this device.');
    }
    async function save(){
      if(busy || !valid() || !state.students.length || group.taken.includes(period) ||
        sectionId()!==group.id || Number(el.period.value)!==period)return;
      busy=true;
      shell.inert=true;
      try{
        const marks=group.students.map(s=>({...getEntry(s.id),value:getEntry(s.id).status}));
        const message=await window.GGRegister.enqueue(pack,group,period,marks,valid);
        group.taken.push(period);
        localRegister.dirty=false;
        select(true);
        C.setStatus(el.status,message);
        if(!saved.transport&&navigator.onLine)void window.GGWork.retry().catch(()=>{});
      }catch(error){C.setStatus(el.status,error.message||'Keep this screen open and retry.',true);}
      finally{busy=false;shell.inert=false;}
    }
    localRegister={valid,select,save,dirty:false};
    if(!saved.transport){
      // Keep today's marks in place. An amended register must be reviewed
      // against the new roster, not replayed against removed students.
      const review=document.createElement('button');
      review.type='button';
      review.className='pill';
      review.textContent='Review sessions and other dates';
      review.hidden=true;
      el.status.after(review);
      review.onclick=async()=>{
        if(!localRegister||!saved.valid()||busy||!navigator.onLine)return;
        if(localRegister.dirty&&!confirm('Discard unsaved marks and review sessions?'))return;
        const schedule=new URLSearchParams({institutionId:pack.institutionId,section:sectionId(),period:el.period.value});
        review.disabled=true;
        try{
          if(!await ensureCapabilityEnabled(pack.institutionId)||!saved.valid())return;
          if(!await loadContext()||!saved.valid())return;
          el.section.removeEventListener('change',select);
          el.period.removeEventListener('change',select);
          localRegister=null;
          review.remove();
          el.date.disabled=false;
          for(const field of [el.loadBtn,el.loadSessionBtn,el.sessionSelect,el.leavesLink,historyBtn])field.classList.remove('hidden');
          await chooseRegister(schedule);
        }finally{review.disabled=false;}
      };
      window.GGShell.onVerified?.(async()=>{
        if(!localRegister||!valid())return;
        review.hidden=false;
        await window.GGRegister.refresh(true);
        if(valid())void retry();
      });
      window.addEventListener('gg:directory-updated',event=>{
        if(!localRegister||!valid())return;
        const classes=event.detail;
        if(!Array.isArray(classes)||!window.GGRegister.owns({...pack,classes},window.GGShell.getActiveProfile()))return;
        const next=classes.find(c=>c.id===group?.id);
        if(!classes.length||group&&!next)return window.GGShell.invalidateLocalAccess('Class access changed.');
        if(localRegister.dirty||busy){
          if(group&&JSON.stringify([group.students,group.taken,group.closed,group.periods])!==
             JSON.stringify([next.students,next.taken,next.closed,next.periods])){
            changedRoster=true;
            el.saveBtn.disabled=true;
            C.setStatus(el.status,'Attendance changed. Review the register before saving.',true);
          }
          return;
        }
        for(const c of classes){
          const old=pack.classes.find(prev=>prev.id===c.id);
          c.taken=[...new Set([...c.taken,...old?.taken||[]])];
        }
        pack.classes=state.lookups.sections=classes;
        el.section.replaceChildren(...classes.map(c=>new Option(c.label,c.id)));
        if(group)el.section.value=group.id;
        else if(classes.length>1)el.section.prepend(new Option('Choose your class','',true,true));
        select();
      });
    }
    el.section.addEventListener('change',select);
    el.period.addEventListener('change',select);
    window.addEventListener('online',()=>{if(!saved.transport&&valid())void window.GGWork.retry().catch(()=>{});});
    select();
  }

  (async function boot() {
    await window.GGShell.boot();
    el.date.value = C.getTodayIso();
    bind();
    loadSeatingPreference();
    applySupportedViewRules();
    const saved=window.GGShell.savedScreen?.();
    if(saved){
      try{await savedAttendance(saved);}catch{C.setStatus(el.status,'Unable to verify pending attendance. Reconnect before marking.',true);}
      return;
    }
    const activeInstitutionId = String((window.GGShell.getActiveProfile() || {}).tenantId || '').trim();
    const capabilityOk = await ensureCapabilityEnabled(activeInstitutionId);
    if (!capabilityOk) return;
    owner=sync.identity();
    const roster=window.GGRegister?.controls();
    if(sync.nativeRecords)initialRoster=roster;
    await loadContext();
    if (sync.mobile) window.addEventListener('online',retry);
    else window.addEventListener('gg:web-retry',event=>{
      const {key,result}=event.detail;
      if (key!==outbox || owner!==sync.identity()) return;
      if (result.item) return showPending(result.item,result.error);
      loadedKey=null;
      notice.textContent='Queued attendance synced. Reload before saving further changes.';
      C.setStatus(el.status,'Attendance synced.');
    });
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden && notice.querySelector('details')) void retry();
    });
    await retry();
    await chooseRegister(new URLSearchParams(location.search));
  })();

  async function chooseRegister(schedule){
    const lesson = state.lookups.currentLesson;
    if (!schedule.has('section') && lesson?.day === el.date.value &&
        (!schedule.has('institutionId') || schedule.get('institutionId') === institutionId())) {
      schedule.set('section',lesson.sectionId);
      schedule.set('institutionId',institutionId());
      schedule.set('period',String(lesson.period));
    }
    if(!schedule.has('section')&&state.lookups.singleAssignment&&!schedule.has('institutionId')){
      schedule.set('section',state.lookups.singleAssignment);
      schedule.set('institutionId',institutionId());
    }
    const selected = state.lookups.sections?.find(row=>row.id===schedule.get('section'));
    if (selected && institutionId()===schedule.get('institutionId')) {
      el.campus.value=selected.campusId;
      el.academicYear.value=selected.academicYearId;
      el.course.value=selected.courseId;
      renderSections();
      el.section.value=selected.id;
      if (/^\d{4}-\d{2}-\d{2}$/.test(schedule.get('date'))) el.date.value=schedule.get('date');
    }
    if (!canManage) {
      C.setStatus(el.status, 'Read-only access. Attendance can be viewed but not saved.', true);
    }
    // A timetable period is not an explicit morning/afternoon roll call.
    if (sectionId()) await loadStudents(true,Number(schedule.get('period')||0),true);
    else C.setStatus(el.status,'Choose a section to load students.');
    await refreshSessionOptions();
  }
})();
