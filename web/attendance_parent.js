(function () {
  'use strict';

  const C = window.GGAttendanceCommon;

  window.GGShell.mountPage({
    title: 'Attendance',
    activeNav: 'attendance_parent',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card atp-root">' +
        '<div class="dash-card-head table-actions-head">' +
          '<h3>Attendance</h3>' +
          '<div class="atp-head-actions">' +
            '<label class="atp-head-select-wrap">' +
              '<span class="atp-head-label">Year</span>' +
              '<select id="atpYear" aria-label="Attendance year"></select>' +
            '</label>' +
            '<label class="atp-head-select-wrap">' +
              '<span class="atp-head-label">Month</span>' +
              '<select id="atpMonth" aria-label="Attendance month"></select>' +
            '</label>' +
            '<a hidden id="atpLeaves" class="pill" href="./attendance_leaves.html?mode=requester">Leave requests</a>' +
            '<button id="atpRefreshBtn" type="button" class="pill">Refresh</button>' +
          '</div>' +
        '</div>' +
        '<section id="atpWardBand" class="dash-card hwp-ward-band hidden"></section>' +
        '<section id="atpSummaryWrap" class="atp-summary-wrap"></section>' +
        '<div class="atp-top-grid">' +
          '<section class="dash-card atp-trend-card atp-panel-card">' +
            '<div class="dash-card-head"><h3>Last 4 Weeks Progress</h3></div>' +
            '<div id="atpTrendWeek" class="atp-trend"></div>' +
          '</section>' +
          '<section class="dash-card atp-calendar-card atp-panel-card">' +
            '<div class="dash-card-head"><h3>Calendar</h3></div>' +
            '<div id="atpCalendar" class="atp-calendar"></div>' +
          '</section>' +
        '</div>' +
        '<section class="dash-card atp-trend-card atp-panel-card">' +
          '<div class="dash-card-head"><h3>Academic Year</h3></div>' +
          '<div id="atpTrendAy" class="atp-trend"></div>' +
        '</section>' +
        '<p id="atpStatusMsg" class="msg">Ready.</p>' +
      '</article>'
  });

  document.body.classList.add('attendance-page', 'attendance-parent-page');

  const el = {
    month: document.getElementById('atpMonth'),
    year: document.getElementById('atpYear'),
    refreshBtn: document.getElementById('atpRefreshBtn'),
    wardBand: document.getElementById('atpWardBand'),
    summaryWrap: document.getElementById('atpSummaryWrap'),
    trendAy: document.getElementById('atpTrendAy'),
    trendWeek: document.getElementById('atpTrendWeek'),
    calendar: document.getElementById('atpCalendar'),
    statusMsg: document.getElementById('atpStatusMsg')
  };

  const state = {
    institutionId: '',
    wardId: '',
    summary: null,
    monthlySeries: [],
    weeklySeries: [],
    academicYears: [],
    daily: [],
    student: null,
    peer: null,
    roleCode: String(window.GGShell.getRoleCode?.() || '').trim().toUpperCase()
  };

  const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function setStatus(text, isError) {
    if (!(el.statusMsg instanceof HTMLElement)) return;
    el.statusMsg.textContent = String(text || '');
    el.statusMsg.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function escapeHtml(value) {
    return C.escapeHtml(value);
  }

  function toDate(value) {
    const raw = String(value || '').trim();
    if (!raw) return null;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return null;
    return d;
  }

  function dateKey(value) {
    const d = toDate(value);
    if (!d) return '';
    const yyyy = String(d.getFullYear());
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function formatDateTime(value) {
    const d = toDate(value);
    if (!d) return '-';
    return d.toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatDateOnly(value) {
    const d = toDate(value);
    if (!d) return '-';
    return d.toLocaleDateString(undefined, {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  function presentLikeCount(row) {
    const present = Number(row?.present || 0);
    const late = Number(row?.late || 0);
    const halfDay = Number(row?.halfDay || row?.half_day || 0);
    return present + late + halfDay;
  }

  function dayStatus(row) {
    if (!row) return 'not_marked';
    const absent = Number(row.absent || 0);
    const leave = Number(row.leave || 0);
    const late = Number(row.late || 0);
    const present = Number(row.present || 0);
    const halfDay = Number(row.halfDay || row.half_day || 0);

    if (leave > 0) return 'leave';
    if (absent > 0) return 'absent';
    if (late > 0) return 'late';
    if (present > 0 || halfDay > 0) return 'present';
    return 'not_marked';
  }

  function statusLabel(status) {
    if (status === 'present') return 'Present';
    if (status === 'absent') return 'Absent';
    if (status === 'late') return 'Late';
    if (status === 'leave') return 'Leave';
    return 'Not Marked';
  }

  function renderWardBand() {
    if (!(el.wardBand instanceof HTMLElement)) return;

    const ward = window.GGShell.getActiveWard?.() || null;
    if (!ward) {
      el.wardBand.classList.remove('hidden');
      el.wardBand.innerHTML = '<p class="msg">No ward selected. Use top ward switcher.</p>';
      return;
    }

    const student = state.student || {};
    const campusName = String(student.campusName || ward.campusName || '').trim();
    const classSection = `${String(student.courseName || ward.courseName || '-')} • ${String(student.sectionName || ward.sectionName || '-')}`;

    el.wardBand.classList.remove('hidden');
    el.wardBand.innerHTML = (
      '<div class="dash-card-head"><h3>Ward Details</h3></div>' +
      '<div class="hwp-ward-chip-wrap">' +
        `<span class="pill hwp-ward-chip is-active"><span>${escapeHtml(ward.fullName || student.fullName || '-')}</span><small>${escapeHtml(ward.admissionNumber || student.admissionNumber || '-')}</small></span>` +
        `<span class="pill">${escapeHtml(classSection)}</span>` +
        `${campusName ? `<span class="pill">${escapeHtml(campusName)}</span>` : ''}` +
      '</div>'
    );
  }

  function summaryChip(label, value, tone) {
    return `<span class="pill atp-chip atp-chip-${tone}"><strong>${escapeHtml(String(value ?? 0))}</strong> ${escapeHtml(label)}</span>`;
  }

  function renderSummary() {
    if (!(el.summaryWrap instanceof HTMLElement)) return;
    const totals = state.summary || {};
    const peer = state.peer || {};
    const attendancePercent = Number(totals.attendancePercent || 0);
    const sectionMedian = Number(peer.medianPercent || 0);
    const sectionPercentile = Number(peer.myPercentile || 0);

    const chips = [
      summaryChip('Present', totals.present || 0, 'present'),
      summaryChip('Absent', totals.absent || 0, 'absent'),
      summaryChip('Late', totals.late || 0, 'late'),
      summaryChip('Leave', totals.leave || 0, 'leave'),
      summaryChip('Marked', totals.totalMarked || 0, 'neutral')
    ].join('');

    el.summaryWrap.innerHTML =
      '<section class="dash-card atp-summary-card">' +
        `<div class="atp-summary-chips">${chips}</div>` +
        '<div class="atp-summary-grid">' +
          `<article class="atp-summary-item"><span>Attendance %</span><strong>${escapeHtml(attendancePercent.toFixed(1))}%</strong></article>` +
          `<article class="atp-summary-item"><span>Class Avg %</span><strong>${escapeHtml(sectionMedian.toFixed(1))}%</strong></article>` +
          '<article class="atp-summary-item">' +
            '<span class="atp-label-inline">Class Percentile ' +
              '<button type="button" class="atp-info" id="atpPercentileInfoBtn" tabindex="0" aria-label="Class percentile info" aria-expanded="false" title="Class percentile means your ward attendance rank in class for selected month. Higher is better.">i</button>' +
            '</span>' +
            `<strong>${escapeHtml(sectionPercentile.toFixed(0))}</strong>` +
            '<p id="atpPercentileInfoText" class="atp-inline-help hidden">Class percentile means your ward attendance rank in class for selected month. Higher is better.</p>' +
          '</article>' +
          `<article class="atp-summary-item"><span>Section Strength</span><strong>${escapeHtml(String(peer.sectionStrength || 0))}</strong></article>` +
        '</div>' +
      '</section>';
  }

  function buildMonthSeriesWindow(monthIso, count) {
    const raw = String(monthIso || '').trim();
    const m = /^(\d{4})-(\d{2})$/.exec(raw);
    if (!m) return [];
    let y = Number(m[1]);
    let mm = Number(m[2]);
    if (!Number.isFinite(y) || !Number.isFinite(mm)) return [];
    const out = [];
    for (let i = count - 1; i >= 0; i -= 1) {
      const d = new Date(y, mm - 1 - i, 1);
      const yy = d.getFullYear();
      const mo = d.getMonth() + 1;
      out.push(`${String(yy)}-${String(mo).padStart(2, '0')}`);
    }
    return out;
  }

  function parseAcademicYearName(name) {
    const raw = String(name || '').trim();
    const m = raw.match(/(\d{4})\D+(\d{4})/);
    if (!m) return null;
    const startYear = Number(m[1]);
    const endYear = Number(m[2]);
    if (!Number.isFinite(startYear) || !Number.isFinite(endYear) || endYear < startYear) return null;
    return { startYear, endYear };
  }

  function buildAcademicYearMonths() {
    const years = Array.isArray(state.academicYears) ? state.academicYears : [];
    const current = years.find((x) => Boolean(x && x.isCurrent)) || years[0] || null;
    const parsed = parseAcademicYearName(current && current.name);
    if (!parsed) return [];
    const out = [];
    for (let mm = 4; mm <= 12; mm += 1) {
      out.push(`${String(parsed.startYear)}-${String(mm).padStart(2, '0')}`);
    }
    for (let mm = 1; mm <= 3; mm += 1) {
      out.push(`${String(parsed.endYear)}-${String(mm).padStart(2, '0')}`);
    }
    return out;
  }

  function monthShortLabel(monthIso) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(monthIso || '').trim());
    if (!m) return '';
    const mi = Number(m[2]) - 1;
    if (!Number.isFinite(mi) || mi < 0 || mi > 11) return '';
    return MONTH_LABELS[mi];
  }

  function monthYearLabel(monthIso) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(monthIso || '').trim());
    if (!m) return '';
    const mi = Number(m[2]) - 1;
    if (!Number.isFinite(mi) || mi < 0 || mi > 11) return '';
    return `${MONTH_LABELS[mi]} ${m[1]}`;
  }

  function toIsoDate(d) {
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function previousMonthIso(monthIso) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(monthIso || '').trim());
    if (!m) return '';
    const d = new Date(Number(m[1]), Number(m[2]) - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  async function fetchWardMonth(studentId, monthIso) {
    if (!studentId || !monthIso) return null;
    const out = await window.GGShell.getJson(
      window.GGShell.api(`/attendance/ward-summary?${C.buildQuery({
        token: C.token(),
        institutionId: state.institutionId || undefined,
        studentId,
        month: monthIso
      })}`)
    );
    if (!out || out.ok === false) return null;
    return out;
  }

  function trendMonths() {
    const academicMonths = buildAcademicYearMonths();
    return academicMonths.length ? academicMonths : buildMonthSeriesWindow(getMonthIso() || C.getMonthIso(), 6);
  }
  async function loadMonthlySeries(studentId,trend,version) {
    const months = trendMonths();
    if (!months.length) {
      state.monthlySeries = [];
      return;
    }
    // Older regional APIs may not yet return trend data during rollout.
    const rows=[];
    for(const month of months){
      if(version!==summaryVersion)return;
      const out=trend?trend.months.find(row=>row.month===month):await fetchWardMonth(studentId,month);
      if(!out)continue;
      const totals=out.totals||{};
      rows.push({month,label:monthShortLabel(month),present:Number(totals.present||0),
        absent:Number(totals.absent||0),late:Number(totals.late||0),leave:Number(totals.leave||0),
        percent:Number(totals.attendancePercent||0)});
    }
    if(version===summaryVersion)state.monthlySeries = rows;
  }

  async function loadWeeklySeries(studentId, currentMonthRows,trend,version) {
    const selectedMonth = getMonthIso() || C.getMonthIso();
    const prevMonth = previousMonthIso(selectedMonth);
    const prevRows = trend?.previous ?? (await fetchWardMonth(studentId, prevMonth))?.daily ?? [];
    if(version!==summaryVersion)return;
    const currentRows = Array.isArray(currentMonthRows) ? currentMonthRows : [];

    const byDate = new Map();
    prevRows.concat(currentRows).forEach((row) => {
      const key = dateKey(row && row.date);
      if (key) byDate.set(key, row);
    });

    const sel = /^(\d{4})-(\d{2})$/.exec(String(selectedMonth || '').trim());
    if (!sel) {
      state.weeklySeries = [];
      return;
    }
    const today = new Date();
    const selectedYear = Number(sel[1]);
    const selectedMon = Number(sel[2]);
    const isCurrentMonth = (today.getFullYear() === selectedYear) && ((today.getMonth() + 1) === selectedMon);
    const endDate = isCurrentMonth
      ? new Date(today.getFullYear(), today.getMonth(), today.getDate())
      : new Date(selectedYear, selectedMon, 0);
    const startDate = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - 27);

    const buckets = [0, 1, 2, 3].map((i) => ({ label: `W${i + 1}`, scored: 0, total: 0 }));
    for (let i = 0; i < 28; i += 1) {
      const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
      const key = toIsoDate(d);
      const row = byDate.get(key);
      if (!row) continue;
      const weekIdx = Math.floor(i / 7);
      const dayPresent = presentLikeCount(row);
      const dayTotal = dayPresent + Number(row.absent || 0) + Number(row.leave || 0);
      if (dayTotal <= 0) continue;
      buckets[weekIdx].scored += dayPresent;
      buckets[weekIdx].total += dayTotal;
    }

    state.weeklySeries = buckets.map((b, idx) => {
      const bucketStart = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + (idx * 7));
      const bucketEnd = new Date(bucketStart.getFullYear(), bucketStart.getMonth(), bucketStart.getDate() + 6);
      const label = `${String(bucketStart.getDate()).padStart(2, '0')}\u2013${String(bucketEnd.getDate()).padStart(2, '0')}`;
      return {
      label,
      percent: b.total > 0 ? Math.round((b.scored / b.total) * 100) : 0
      };
    });
  }

  function renderAcademicYearTrend() {
    if (!(el.trendAy instanceof HTMLElement)) return;

    const points = Array.isArray(state.monthlySeries) ? state.monthlySeries.slice() : [];
    if (!points.length) {
      el.trendAy.innerHTML = '<p class="msg">No monthly trend data.</p>';
      return;
    }

    const width = 640;
    const height = 220;
    const padLeft = 20;
    const padRight = 20;
    const padTop = 20;
    const padBottom = 34;
    const chartH = height - padTop - padBottom;
    const plotW = width - padLeft - padRight;
    const slotW = plotW / Math.max(points.length, 1);
    const barW = Math.max(26, Math.min(40, slotW * 0.48));
    const maxTotal = Math.max(1, ...points.map((p) => Number(p.present || 0) + Number(p.absent || 0) + Number(p.late || 0) + Number(p.leave || 0)));

    const bars = [];
    const hits = [];
    const linePoints = [];
    const pctLabels = [];
    const xLabels = [];

    points.forEach((pt, idx) => {
      const xCenter = padLeft + slotW * idx + slotW / 2;
      const x = xCenter - barW / 2;
      const total = Number(pt.present || 0) + Number(pt.absent || 0) + Number(pt.late || 0) + Number(pt.leave || 0);
      const scale = chartH / maxTotal;
      let y = padTop + chartH;

      const segments = [
        ['present', Number(pt.present || 0)],
        ['late', Number(pt.late || 0)],
        ['leave', Number(pt.leave || 0)],
        ['absent', Number(pt.absent || 0)]
      ];
      segments.forEach(([tone, value]) => {
        if (!value) return;
        const h = Math.max(1.2, value * scale);
        y -= h;
        bars.push(
          `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" class="atp-bar atp-bar-${tone}" rx="4" ry="4"></rect>`
        );
      });

      const pct = Math.max(0, Math.min(100, Number(pt.percent || 0)));
      const py = padTop + chartH - ((pct / 100) * chartH);
      linePoints.push(`${xCenter.toFixed(1)},${py.toFixed(1)}`);
      pctLabels.push(`<text x="${xCenter.toFixed(1)}" y="${(py - 8).toFixed(1)}" class="atp-trend-pct">${escapeHtml(String(Math.round(pct)))}%</text>`);
      xLabels.push(`<text x="${xCenter.toFixed(1)}" y="${(height - 8).toFixed(1)}" class="atp-trend-x">${escapeHtml(pt.label || '')}</text>`);
      hits.push(
        `<rect x="${(padLeft + slotW * idx).toFixed(1)}" y="${padTop.toFixed(1)}" width="${slotW.toFixed(1)}" height="${chartH.toFixed(1)}" class="atp-bar-hit" data-month-idx="${idx}" aria-label="View ${escapeHtml(monthYearLabel(pt.month) || pt.label || '')} attendance stats"></rect>`
      );
    });

    const polyline = linePoints.length > 1
      ? `<polyline points="${linePoints.join(' ')}" class="atp-trend-line"></polyline>`
      : '';
    const dots = linePoints
      .map((raw) => {
        const [x, y] = raw.split(',');
        return `<circle cx="${x}" cy="${y}" r="3.5" class="atp-trend-dot"></circle>`;
      })
      .join('');

    el.trendAy.innerHTML =
      `<svg viewBox="0 0 ${width} ${height}" class="atp-trend-svg" role="group" aria-label="Monthly attendance composition and attendance percent">` +
        `<line x1="${padLeft}" y1="${(padTop + chartH).toFixed(1)}" x2="${(width - padRight).toFixed(1)}" y2="${(padTop + chartH).toFixed(1)}" class="atp-trend-base"></line>` +
        bars.join('') +
        polyline +
        dots +
        pctLabels.join('') +
        xLabels.join('') +
        hits.join('') +
      '</svg>' +
      '<p id="atpAyHint" class="atp-trend-hint">Click a month bar/point to see detailed stats.</p>' +
      `<p class="atp-trend-caption">Stacked bars show Present/Late/Leave/Absent counts. Line shows monthly attendance % (${points.length >= 12 ? 'current academic year' : 'recent months'}).</p>`;

    el.trendAy.querySelectorAll('.atp-bar-hit').forEach((node) => {
      if (!(node instanceof Element)) return;
      node.setAttribute('role','button');
      node.setAttribute('tabindex','0');
      node.addEventListener('keydown',event=>{
        if(event.key==='Enter'||event.key===' '){
          event.preventDefault();
          node.dispatchEvent(new MouseEvent('click',{bubbles:true}));
        }
      });
      node.addEventListener('click', () => {
        const idx = Number(node.getAttribute('data-month-idx'));
        const pt = points[idx];
        if (!pt) return;
        const marked =
          Number(pt.present || 0) +
          Number(pt.absent || 0) +
          Number(pt.late || 0) +
          Number(pt.leave || 0);
        const monthTitle = monthYearLabel(pt.month) || pt.label || 'Selected month';
        const msg =
          `${monthTitle}: ${Math.round(Number(pt.percent || 0))}% ` +
          `(Marked ${marked}, ` +
          `Present ${Number(pt.present || 0)}, Absent ${Number(pt.absent || 0)}, ` +
          `Late ${Number(pt.late || 0)}, Leave ${Number(pt.leave || 0)})`;
        const hint = document.getElementById('atpAyHint');
        if (hint instanceof HTMLElement) hint.textContent = msg;
        setStatus(msg);
      });
    });
  }

  function renderWeeklyTrend() {
    if (!(el.trendWeek instanceof HTMLElement)) return;
    const points = Array.isArray(state.weeklySeries) ? state.weeklySeries.slice() : [];
    if (!points.length) {
      el.trendWeek.innerHTML = '<p class="msg">No rolling 4-week trend available.</p>';
      return;
    }

    const width = 520;
    const height = 170;
    const padX = 26;
    const padY = 20;
    const stepX = points.length > 1 ? (width - padX * 2) / (points.length - 1) : 0;
    const path = points
      .map((pt, idx) => {
        const x = padX + idx * stepX;
        const y = height - padY - (pt.percent / 100) * (height - padY * 2);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
    const dots = points
      .map((pt, idx) => {
        const x = padX + idx * stepX;
        const y = height - padY - (pt.percent / 100) * (height - padY * 2);
        return `<g><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"></circle><text x="${x.toFixed(1)}" y="${(y - 10).toFixed(1)}">${escapeHtml(String(pt.percent))}%</text></g>`;
      })
      .join('');
    const labels = points
      .map((pt, idx) => {
        const x = padX + idx * stepX;
        return `<text x="${x.toFixed(1)}" y="${(height - 2).toFixed(1)}" class="atp-trend-x">${escapeHtml(pt.label)}</text>`;
      })
      .join('');

    el.trendWeek.innerHTML =
      `<svg viewBox="0 0 ${width} ${height}" class="atp-trend-svg" role="img" aria-label="Weekly attendance trend for selected month">` +
        `<path d="${path}" class="atp-trend-line"></path>` +
        dots +
        labels +
      '</svg>' +
      '<p class="atp-trend-caption">Rolling 4-week attendance % (latest week at right). Click a point to inspect that week.</p>';
  }

  function renderCalendar() {
    if (!(el.calendar instanceof HTMLElement)) return;

    const monthValue = getMonthIso();
    if (!monthValue) {
      el.calendar.innerHTML = '<p class="msg">Select month.</p>';
      return;
    }

    const [yearStr, monthStr] = monthValue.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    if (!Number.isFinite(year) || !Number.isFinite(month)) {
      el.calendar.innerHTML = '<p class="msg">Invalid month selected.</p>';
      return;
    }

    const first = new Date(year, month - 1, 1);
    const daysInMonth = new Date(year, month, 0).getDate();
    const startWeekday = first.getDay();
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const byDate = new Map();
    (state.daily || []).forEach((row) => {
      const key = dateKey(row.date);
      if (key) byDate.set(key, row);
    });

    const cells = [];
    for (let i = 0; i < startWeekday; i += 1) {
      cells.push('<span class="atp-cal-cell is-empty"></span>');
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = `${yearStr}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const row = byDate.get(key);
      const status = dayStatus(row);
      cells.push(
        `<span class="atp-cal-cell is-${escapeHtml(status)}" title="${escapeHtml(statusLabel(status))}">${String(day)}</span>`
      );
    }

    el.calendar.innerHTML =
      '<div class="atp-cal-legend">' +
        '<span class="atp-legend-item"><i class="atp-legend-dot is-present"></i>Present</span>' +
        '<span class="atp-legend-item"><i class="atp-legend-dot is-absent"></i>Absent</span>' +
        '<span class="atp-legend-item"><i class="atp-legend-dot is-late"></i>Late</span>' +
        '<span class="atp-legend-item"><i class="atp-legend-dot is-leave"></i>Leave</span>' +
        '<span class="atp-legend-item"><i class="atp-legend-dot is-not_marked"></i>Not Marked</span>' +
      '</div>' +
      '<div class="atp-cal-weekdays">' + weekdays.map((w) => `<span>${w}</span>`).join('') + '</div>' +
      `<div class="atp-cal-grid">${cells.join('')}</div>`;
  }

  function getMonthIso() {
    const y = String(el.year?.value || '').trim();
    const m = String(el.month?.value || '').trim();
    if (!y || !m) return '';
    return `${y}-${m.padStart(2, '0')}`;
  }

  function setMonthIso(value) {
    const raw = String(value || '').trim();
    const match = /^(\d{4})-(\d{2})$/.exec(raw);
    if (!match) return;
    if (el.year) el.year.value = match[1];
    if (el.month) el.month.value = String(Number(match[2])).padStart(2, '0');
  }

  function initMonthSelectors() {
    const now = new Date();
    const baseYear = now.getFullYear();
    const years = [];
    for (let y = baseYear - 5; y <= baseYear + 1; y += 1) years.push(y);

    if (el.year) {
      el.year.innerHTML = years.map((y) => `<option value="${String(y)}">${String(y)}</option>`).join('');
    }
    if (el.month) {
      el.month.innerHTML = MONTH_LABELS
        .map((label, idx) => {
          const mm = String(idx + 1).padStart(2, '0');
          return `<option value="${mm}">${label}</option>`;
        })
        .join('');
    }
  }

  function clearSummary(){
    state.summary=null;
    state.daily=[];
    state.student=null;
    state.peer=null;
    state.monthlySeries=[];
    state.weeklySeries=[];
    renderWardBand();
    renderSummary();
    renderAcademicYearTrend();
    renderWeeklyTrend();
    renderCalendar();
  }
  let summaryVersion=0;
  async function loadSummary() {
    const version=++summaryVersion;
    const activeWard = window.GGShell.getActiveWard?.() || null;
    const studentId = String(activeWard?.studentId || state.wardId || '').trim();
    if (!studentId) {
      clearSummary();
      setStatus('Select a ward from top switcher to view attendance.', true);
      return;
    }

    state.wardId = studentId;
    setStatus('Loading attendance...');

    const out = await window.GGShell.getJson(
      window.GGShell.api(`/attendance/ward-summary?${C.buildQuery({
        token: C.token(),
        institutionId: state.institutionId || undefined,
        studentId,
        month: getMonthIso() || undefined,
        series:trendMonths().join(',')||undefined
      })}`)
    );

    if(version!==summaryVersion)return;
    if (!out || out.ok === false) {
      clearSummary();
      setStatus((out && out.error) || 'Unable to load attendance summary.', true);
      return;
    }

    state.summary = out.totals || {};
    state.daily = Array.isArray(out.daily) ? out.daily : [];
    state.student = out.student || null;
    state.peer = out.peer || null;
    await loadWeeklySeries(studentId, state.daily,out.trend,version);
    await loadMonthlySeries(studentId,out.trend,version);
    if(version!==summaryVersion)return;

    renderWardBand();
    renderSummary();
    renderAcademicYearTrend();
    renderWeeklyTrend();
    renderCalendar();

    setStatus('');
  }

  async function loadContext() {
    const activeProfile = window.GGShell.getActiveProfile?.() || {};
    const activeInstitutionId = String(activeProfile.tenantId || C.getActiveInstitutionId() || '').trim();

    const lookups = await C.loadLookups({ institutionId: activeInstitutionId || undefined });
    if (!lookups.ok) {
      setStatus(lookups.error || 'Unable to load attendance context.', true);
      return false;
    }

    const institutions = Array.isArray(lookups.data?.institutions) ? lookups.data.institutions : [];
    state.institutionId = institutions.length ? String(institutions[0].id || '').trim() : activeInstitutionId;
    state.academicYears = Array.isArray(lookups.data?.academicYears) ? lookups.data.academicYears : [];

    renderWardBand();
    return true;
  }

  function bind() {
    if (el.refreshBtn) el.refreshBtn.addEventListener('click', loadSummary);
    if (el.month) el.month.addEventListener('change', loadSummary);
    if (el.year) el.year.addEventListener('change', loadSummary);
    if (el.summaryWrap) {
      el.summaryWrap.addEventListener('click', (ev) => {
        const btn = ev.target instanceof HTMLElement ? ev.target.closest('#atpPercentileInfoBtn') : null;
        if (!btn) return;
        const help = document.getElementById('atpPercentileInfoText');
        if (!(help instanceof HTMLElement)) return;
        const expanded = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', expanded ? 'false' : 'true');
        help.classList.toggle('hidden', expanded);
      });
    }

    window.addEventListener('gg:ward-changed', async () => {
      const activeWard = window.GGShell.getActiveWard?.() || null;
      state.wardId = String(activeWard?.studentId || '').trim();
      clearSummary();
      await loadSummary();
    });
  }

  (async function boot() {
    await window.GGShell.boot();
    document.getElementById('atpLeaves').hidden=!window.GGShell.canOpen?.('leaves_root');
    const saved=window.GGShell.savedScreen?.();
    if(saved){
      if(!saved.valid())return;
      const panel=document.querySelector('.atp-root');
      const heading=document.createElement('h3');
      heading.textContent='Attendance · Last 31 days';
      panel.replaceChildren(heading);
      for(const row of saved.record.rows){
        const card=document.createElement('section');
        card.className='dash-card';
        const title=document.createElement('strong'),text=document.createElement('p');
        title.textContent=row.title;
        text.textContent=row.body;
        text.style.whiteSpace='pre-line';
        card.append(title,text);
        panel.append(card);
      }
      if(saved.record.rows.length<=1)panel.append('No submitted attendance in this saved period.');
      return;
    }
    initMonthSelectors();
    setMonthIso(C.getMonthIso());
    bind();
    const ok = await loadContext();
    if (!ok) return;
    await loadSummary();
  })();
})();
