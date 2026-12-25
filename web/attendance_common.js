(function () {
  'use strict';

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

  function buildQuery(params) {
    const q = new URLSearchParams();
    Object.keys(params || {}).forEach((key) => {
      const value = params[key];
      if (value === undefined || value === null || value === '') return;
      q.set(key, String(value));
    });
    return q.toString();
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

  function fillSelect(node, items, toValue, toLabel, includeEmpty, emptyLabel) {
    if (!node) return;
    const options = [];
    if (includeEmpty) options.push(`<option value="">${escapeHtml(emptyLabel || 'All')}</option>`);
    (items || []).forEach((item) => {
      options.push(`<option value="${escapeHtml(toValue(item))}">${escapeHtml(toLabel(item))}</option>`);
    });
    node.innerHTML = options.join('');
    if (/^(at|ar|arpt|ac|ap)(Institution|Campus)$/.test(node.id)) window.GGShell.selectContext(node);
  }

  async function loadLookups(input) {
    const tk = token();
    if (!tk) return { ok: false, error: 'Token missing' };
    const institutionId = String(input?.institutionId || '').trim();
    const out = await window.GGShell.getJson(
      window.GGShell.api(`/attendance/lookups?${buildQuery({ token: tk, institutionId: institutionId || undefined,
        currentLesson: input?.currentLesson ? 1 : undefined })}`)
    );
    if (!out || out.ok === false) return out || { ok: false, error: 'Unable to load context' };
    return {
      ok: true,
      canTakeAttendance: Boolean(out.canTakeAttendance),
      data: {
        currentLesson: out.currentLesson,
        singleAssignment: out.singleAssignment,
        institutions: Array.isArray(out.institutions) ? out.institutions : [],
        campuses: Array.isArray(out.campuses) ? out.campuses : [],
        courses: Array.isArray(out.courses) ? out.courses : [],
        academicYears: Array.isArray(out.academicYears) ? out.academicYears : [],
        sections: Array.isArray(out.sections) ? out.sections : []
      },
      canManage: Boolean(out.canManage)
    };
  }

  function getActiveInstitutionId() {
    const active = window.GGShell.getActiveProfile ? (window.GGShell.getActiveProfile() || {}) : {};
    return String(active.tenantId || '').trim();
  }

  window.GGAttendanceCommon = {
    token,
    escapeHtml,
    buildQuery,
    getTodayIso,
    getMonthIso,
    setStatus,
    fillSelect,
    loadLookups,
    getActiveInstitutionId
  };
})();
