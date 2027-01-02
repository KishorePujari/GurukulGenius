(function () {
  'use strict';

  const CAMPUS_FILTER_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE', 'CHAIRMAN_FOUNDER', 'SUPER_ADMIN']);

  function normalizeRoleCode(raw) {
    return String(raw || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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

  function niceDateHeading(key) {
    if (!key || key==='no-date') return 'No deadline';
    const today = new Date();
    const tKey = dateKey(today.toISOString());
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const tmKey = dateKey(tomorrow.toISOString());
    if (key === tKey) return 'Today';
    if (key === tmKey) return 'Tomorrow';
    const d = new Date(`${key}T00:00:00`);
    return d.toLocaleDateString(undefined, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  }

  function dayTone(key) {
    if (!key || key==='no-date') return 'neutral';
    const today = new Date();
    const tKey = dateKey(today.toISOString());
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const tmKey = dateKey(tomorrow.toISOString());
    if (key === tKey) return 'today';
    if (key === tmKey) return 'tomorrow';
    if (key < tKey) return 'overdue';
    return 'upcoming';
  }

  function dueText(value) {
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

  window.GGShell.mountPage({
    title: 'Homework',
    activeNav: 'homework_parent',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card news-tools hw-toolbar">' +
        '<div class="dash-card-head hw-top">' +
          '<h3>Homework</h3>' +
          (new URLSearchParams(location.search).get('from')==='manage'?'<a class="pill" href="./manage_homework.html">Back to Homework</a>':'') +
          '<a class="pill" href="./homework_calendar.html?from=feed">Calendar</a>' +
          '<button id="hwpRefreshBtn" type="button" class="pill hwp-refresh-btn">Refresh</button>' +
        '</div>' +
        '<section id="hwpWardBand" class="hw-student hidden"></section>' +
        '<div id="hwpFilters" class="admin-filters hwp-filters"></div>' +
        '<p id="hwpStatusMsg" class="msg" role="status"></p>' +
      '</article><div id="hwpFeed" class="news-list"></div>'
  });

  document.body.classList.add('masters-page');

  const el = {
    refreshBtn: document.getElementById('hwpRefreshBtn'),
    filters: document.getElementById('hwpFilters'),
    wardBand: document.getElementById('hwpWardBand'),
    feed: document.getElementById('hwpFeed'),
    statusMsg: document.getElementById('hwpStatusMsg')
  };

  const state = {
    roleCode: normalizeRoleCode(window.GGShell.getRoleCode?.()),
    activeProfile: window.GGShell.getActiveProfile?.() || null,
    viewerType: 'GENERAL',
    institutionId: '',
    campusId: '',
    courseId: '',
    sectionId: '',
    subjectId: '',
    status: '',
    studentId: '',
    institutions: [],
    campuses: [],
    courses: [],
    sections: [],
    subjects: [],
    wards: [],
    rows: []
  };

  function setStatus(text, isError) {
    if (!(el.statusMsg instanceof HTMLElement)) return;
    el.statusMsg.textContent = String(text || '');
    el.statusMsg.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function optionHtml(value, label, selectedValue) {
    const selected = String(value) === String(selectedValue) ? ' selected' : '';
    return `<option value="${escapeHtml(String(value || ''))}"${selected}>${escapeHtml(String(label || ''))}</option>`;
  }

  function selectLabel(label, selectId, options, selectedValue, attrs) {
    const extraAttrs = String(attrs || '').trim();
    return (
      `<label><span>${escapeHtml(label)}</span>` +
      `<select id="${escapeHtml(selectId)}"${extraAttrs ? ` ${extraAttrs}` : ''}>${options.map((opt) => optionHtml(opt.value, opt.label, selectedValue)).join('')}</select>` +
      '</label>'
    );
  }

  function isParentLike() {
    return state.viewerType === 'PARENT' || state.viewerType === 'STUDENT';
  }

  function canChooseCampus() {
    return CAMPUS_FILTER_ROLES.has(normalizeRoleCode(state.roleCode));
  }

  function resolveCurrentCampusId() {
    const fromState = String(state.campusId || '').trim();
    if (fromState) return fromState;
    const fromProfile = activeProfileCampusId();
    if (fromProfile) return fromProfile;
    const first = String(state.campuses?.[0]?.id || '').trim();
    return first;
  }

  function sectionCourseId(row) {
    return String((row && (row.courseId || row.course_id)) || '').trim();
  }

  function sectionCampusId(row) {
    return String((row && (row.campusId || row.campus_id)) || '').trim();
  }

  function campusNameById(campusId) {
    const id = String(campusId || '').trim();
    if (!id) return '';
    const found = (state.campuses || []).find((c) => sameId(c.id, id));
    return String(found?.name || '').trim();
  }

  function activeProfileCampusId() {
    return String((state.activeProfile && (state.activeProfile.campusId || state.activeProfile.campus_id)) || '').trim();
  }

  function sameId(a, b) {
    return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  }

  function renderWardBand() {
    if (!(el.wardBand instanceof HTMLElement)) return;
    if (!isParentLike()) {
      el.wardBand.classList.add('hidden');
      el.wardBand.innerHTML = '';
      return;
    }
    const activeWard = window.GGShell.getActiveWard?.() || null;
    if (!activeWard) {
      el.wardBand.classList.remove('hidden');
      el.wardBand.innerHTML = '<p class="msg">No ward linked to this account.</p>';
      return;
    }
    el.wardBand.classList.remove('hidden');
    el.wardBand.innerHTML = [
      activeWard.fullName && '<strong>'+escapeHtml(activeWard.fullName)+'</strong>',
      ...[activeWard.courseName,activeWard.sectionName,activeWard.admissionNumber].filter(Boolean).map(escapeHtml)
    ].filter(Boolean).join(' · ');
  }

  function renderFilters() {
    if (!(el.filters instanceof HTMLElement)) return;
    const fields = [];
    if (!isParentLike()) {
      const hasMultipleCampuses = state.campuses.length > 1;
      const currentCampusId = resolveCurrentCampusId();
      const campusOptions = canChooseCampus()
        ? (hasMultipleCampuses ? [{ value: '', label: 'All Campuses' }] : []).concat(
          state.campuses.map((x) => ({ value: x.id, label: x.name }))
        )
        : state.campuses
            .filter((x) => sameId(x.id, currentCampusId))
            .map((x) => ({ value: x.id, label: x.name }));
      const campusAttrs = canChooseCampus()
        ? (hasMultipleCampuses ? '' : 'disabled aria-disabled="true"')
        : 'disabled aria-disabled="true"';
      fields.push(selectLabel('Campus', 'hwpCampusSelect', campusOptions, state.campusId, campusAttrs));

      const institutions = (Array.isArray(state.institutions) ? state.institutions : []).map((x) => ({ value: x.id, label: x.name }));
      if (institutions.length > 1) {
        fields.push(selectLabel('Institution', 'hwpInstitutionSelect', institutions, state.institutionId));
      }
      const courseOptions = [{ value: '', label: 'All Classes' }].concat(
        state.courses.map((x) => ({ value: x.id, label: x.name }))
      );
      fields.push(selectLabel('Class', 'hwpCourseSelect', courseOptions, state.courseId));

      const sectionOptions = [{ value: '', label: 'All Sections' }].concat(
        state.sections
          .filter((x) => !state.courseId || sameId(sectionCourseId(x), state.courseId))
          .filter((x) => !state.campusId || sameId(sectionCampusId(x), state.campusId))
          .map((x) => {
            const campusName = campusNameById(sectionCampusId(x));
            const baseName = String(x?.name || '').trim() || '-';
            const label = campusName ? `${baseName} • ${campusName}` : baseName;
            return { value: x.id, label };
          })
      );
      fields.push(selectLabel('Section', 'hwpSectionSelect', sectionOptions, state.sectionId));

      const subjectOptions = [{ value: '', label: 'All Subjects' }].concat(
        state.subjects.map((x) => ({ value: x.id, label: x.name }))
      );
      fields.push(selectLabel('Subject', 'hwpSubjectSelect', subjectOptions, state.subjectId));
      fields.push('<button id="hwpLoadBtn" type="button" class="pill">Load</button>');
    }
    el.filters.innerHTML = fields.join('');
    el.filters.classList.toggle('hidden', isParentLike());
  }

  async function loadInstitutionScope() {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    if (state.campusId) params.set('campusId', state.campusId);
    if (state.courseId) params.set('courseId', state.courseId);
    const out = await window.GGShell.getJson(window.GGShell.api(`/homework/lookups?${params.toString()}`));
    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to resolve homework context.', true);
      return false;
    }
    state.viewerType = String(out.viewerType || 'GENERAL').toUpperCase();
    state.institutions = Array.isArray(out.institutions) ? out.institutions : [];
    state.campuses = Array.isArray(out.campuses) ? out.campuses : [];
    state.courses = Array.isArray(out.courses) ? out.courses : [];
    state.sections = Array.isArray(out.sections) ? out.sections : [];
    state.subjects = Array.isArray(out.subjects) ? out.subjects : [];
    state.wards = Array.isArray(out.wards) ? out.wards : [];

    const profileInstitutionId = String(state.activeProfile?.tenantId || '').trim();
    if (!state.institutionId) {
      const fromUrl = String(new URL(window.location.href).searchParams.get('institutionId') || '').trim();
      state.institutionId = fromUrl || String(out.institutionId || '').trim() || profileInstitutionId;
    } else {
      state.institutionId = String(out.institutionId || '').trim() || state.institutionId || profileInstitutionId;
    }

    if (isParentLike()) {
      const currentWard = window.GGShell.getActiveWard?.();
      state.studentId = String(currentWard?.studentId || '').trim();
    } else if (!canChooseCampus()) {
      const profileCampusId = activeProfileCampusId();
      const exists = state.campuses.some((c) => sameId(c.id, profileCampusId));
      if (exists) {
        state.campusId = profileCampusId;
      } else if (state.campuses.length === 1) {
        state.campusId = String(state.campuses[0]?.id || '').trim();
      } else if (state.campuses.length > 1 && !state.campusId) {
        state.campusId = String(state.campuses[0]?.id || '').trim();
      } else if (!state.campuses.length) {
        state.campusId = '';
      }
    } else if (state.campusId && !state.campuses.some((x) => sameId(x.id, state.campusId))) {
      state.campusId = '';
    } else if (canChooseCampus() && state.campuses.length === 1) {
      state.campusId = String(state.campuses[0]?.id || '').trim();
    }

    if (state.courseId && !state.courses.some((x) => sameId(x.id, state.courseId))) state.courseId = '';
    if (state.subjectId && !state.subjects.some((x) => sameId(x.id, state.subjectId))) state.subjectId = '';
    if (state.sectionId && !state.sections.some((x) => sameId(x.id, state.sectionId))) state.sectionId = '';

    renderFilters();
    renderWardBand();
    return true;
  }

  function renderFeed() {
    if (!(el.feed instanceof HTMLElement)) return;
    const filtered = Array.isArray(state.rows) ? state.rows.slice() : [];
    if(window.GGShell.collection?.()||window.GGShell.savedScreen?.()){
      const link=document.querySelector('.hw-toolbar a[href*="homework_calendar"],.hw-toolbar a[href="#savedDeadlines"]');
      const prior=document.getElementById('savedDeadlines');
      const host=prior||document.createElement('section');
      host.className='dash-card';
      if(!prior)host.hidden=true;
      host.replaceChildren();
      el.feed.before(host);
      link.href='#savedDeadlines';
      host.id='savedDeadlines';
      const updateCalendar=()=>{
        link.setAttribute('aria-expanded',String(!host.hidden));
        if(!host.hidden&&!host.childElementCount){
          window.GGDates.monthView(host,filtered.filter(r=>r.dueAt).map(r=>({
            from:dateKey(r.dueAt),label:r.title,text:r.title+' · '+dueText(r.dueAt)
          })),{empty:'No saved deadline'});
        }
      };
      link.onclick=event=>{
        event.preventDefault();
        host.hidden=!host.hidden;
        updateCalendar();
      };
      updateCalendar();
    }

    if (!filtered.length) {
      el.feed.innerHTML = '<div class="dash-card hwp-empty"><p class="msg">No homework to show.</p></div>';
      return;
    }

    const grouped = new Map();
    filtered
      .slice()
      .sort((a, b) => {
        if(!a.dueAt&&!b.dueAt)return Date.parse(b.assignedAt||b.date)-Date.parse(a.assignedAt||a.date);
        const ad = toDate(a.dueAt);
        const bd = toDate(b.dueAt);
        return (ad ? ad.getTime() : 0) - (bd ? bd.getTime() : 0);
      })
      .forEach((row) => {
        const key = dateKey(row.dueAt) || 'no-date';
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(row);
      });

    const sectionOrderWeight = (key) => {
      if (key === 'no-date') return 1.5;
      const today = dateKey(new Date().toISOString());
      const tomorrow = (() => {
        const t = new Date();
        t.setDate(t.getDate() + 1);
        return dateKey(t.toISOString());
      })();
      if (key === today) return 0;
      if (key === tomorrow) return 1;
      if (key > today) return 2;
      return 3;
    };

    const sections = Array.from(grouped.entries())
      .sort((a, b) => {
        const wa = sectionOrderWeight(a[0]);
        const wb = sectionOrderWeight(b[0]);
        if (wa !== wb) return wa - wb;
        if (wa === 3) return String(b[0]).localeCompare(String(a[0]));
        return String(a[0]).localeCompare(String(b[0]));
      })
      .map(([key, list]) => {
        const tone = dayTone(key);
        const cards = list.map((row) => {
          const practice=row.mode==='PRACTICE';
          const status=practice||row.saved&&!row.workRevision||!isParentLike()?'':row.evaluatedWards?'Reviewed':
            row.submittedWards?'Submitted':row.status==='CLOSED'?'Closed':row.dueAt&&Date.parse(row.dueAt)<Date.now()?'Overdue':'Pending';
          const badge=['Submitted','Reviewed'].includes(status)?'news-done':status==='Overdue'?'news-tag danger':status==='Pending'?'news-tag':'';
          const mode=practice?'Practice: no submission required':row.mode==='CLASSROOM'?'Classroom':row.mode?'Online submission':'Homework';
          const group=[row.courseName,row.sectionName].filter(Boolean).join(' · ');
          return `<article class="dash-card news-item hwp-card" data-saved-id="${escapeHtml(row.saved?row.id||'':'')}">
            <div class="news-line">
              <span class="news-kind">${escapeHtml(row.subjectName||'Homework')}</span>
              ${status?`<span class="${badge}">${status}</span>`:''}
              ${group?`<span class="hw-class">${escapeHtml(group)}</span>`:''}
            </div>
            <h3 dir="auto">${escapeHtml(row.title||'Homework')}</h3>
            ${row.saved?`<p class="news-copy" dir="auto">${escapeHtml(row.body)}</p>`:''}
            <div class="hw-bottom">
              <span>${mode} · ${row.dueAt?'Due '+escapeHtml(dueText(row.dueAt)):'No deadline'}</span>
              ${row.saved?'':`<a class="pill" aria-label="View details: ${escapeHtml(row.title)}" href="./homework_detail.html?id=${encodeURIComponent(String(row.homeworkId||''))}&amp;from=parent">View details</a>`}
            </div>
          </article>`;
        }).join('');
        return (
          `<section class="hw-group hw-group-${escapeHtml(tone)}">` +
            `<div class="hw-group-heading"><h3>${escapeHtml(niceDateHeading(key))}</h3><span class="msg">${list.length} ${list.length===1?'assignment':'assignments'}</span></div>` +
            `<div class="hw-assignments">${cards}</div>` +
          '</section>'
        );
      }).join('');

    el.feed.innerHTML = sections;
    const cards=el.feed.querySelectorAll('.hwp-card');
    for(const card of cards){
      const row=state.rows.find(r=>r.id===card.dataset.savedId);
      if(row?.workRevision){
        const link=document.createElement('a');
        link.className='pill';
        link.textContent='View work';
        link.href='./homework_detail.html?from=parent&id='+encodeURIComponent(row.id);
        card.append(link);
      }
      if(!row?.hasAttachments)continue;
      if(row.file){window.GGData.attachment(card,row);continue;}
      if(!row.image){
        window.GGData.saveFiles(card,'homework',row.id);
        continue;
      }
      const image=document.createElement('img');
      image.alt='Homework attachment';
      image.style.maxWidth='100%';
      image.onerror=()=>image.replaceWith('Reconnect to see the attachment.');
      image.src=row.image;
      card.append(image);
    }

  }

  let loadVersion=0;
  async function loadRows() {
    const version=++loadVersion;
    setStatus('Loading homework...');
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId: state.institutionId,
      page: '1',
      pageSize: '100'
    });

    if (isParentLike()) {
      params.set('status', 'PUBLISHED');
      const activeWard = window.GGShell.getActiveWard?.();
      const activeWardId = String(activeWard?.studentId || state.studentId || '').trim();
      if (!activeWardId) {
        state.rows = [];
        renderFeed();
        setStatus('Select a ward from top menu to view homework.');
        return;
      }
      params.set('studentId', activeWardId);
    } else {
      if (state.campusId) params.set('campusId', state.campusId);
      if (state.courseId) params.set('courseId', state.courseId);
      if (state.sectionId) params.set('sectionId', state.sectionId);
      if (state.subjectId) params.set('subjectId', state.subjectId);
      if (state.status) params.set('status', state.status);
    }

    const sync=window.GGSync;
    const owner=sync?.identity();
    const ward=params.get('studentId');
    const out = ward && sync?.nativeRecords?
      await window.GGShell.mobileRead('homework',params,'rows',(row,result)=>
        result.scopedToWards && row.status==='PUBLISHED' && row.institutionId===state.institutionId &&
        (!state.activeProfile.campusId || state.activeProfile.campusId===row.campusId)):
      await window.GGShell.getJson(window.GGShell.api(`/homework?${params.toString()}`));
    if(version!==loadVersion || (sync?.nativeRecords && (owner!==sync.identity() || (ward && ward!==window.GGShell.getActiveWard()?.studentId))))return;
    if(sync?.nativeRecords && ward && out?.ok && (!out.scopedToWards || !out.rows?.length)){
      await (await sync.vault('feed:homework'))?.remove().catch(()=>{});
      if(owner!==sync.identity())return;
    }

    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to load homework.', true);
      return;
    }

    state.rows = Array.isArray(out.rows) ? out.rows : [];
    renderFeed();
    setStatus('');
  }

  function bind() {
    window.addEventListener('gg:feed-change',event=>{
      if(event.detail==='homework' && (isParentLike()||state.roleCode==='TEACHER') && state.institutionId)
        void loadRows().catch(()=>setStatus('Refresh to check for new homework.',true));
    });
    if (el.refreshBtn) el.refreshBtn.addEventListener('click', async () => {
      await loadInstitutionScope();
      await loadRows();
    });
    if (el.filters) {
      el.filters.addEventListener('change', async (event) => {
        const target = event.target instanceof HTMLElement ? event.target : null;
        if (!(target instanceof HTMLSelectElement)) return;
        const id = String(target.id || '');
        if (id === 'hwpInstitutionSelect') {
          state.institutionId = String(target.value || '').trim();
          state.campusId = '';
          state.courseId = '';
          state.sectionId = '';
          state.subjectId = '';
          state.studentId = '';
          await loadInstitutionScope();
          await loadRows();
          return;
        }
        if (id === 'hwpCampusSelect') {
          state.campusId = String(target.value || '').trim();
          state.courseId = '';
          state.sectionId = '';
          renderFilters();
          await loadInstitutionScope();
          await loadRows();
          return;
        }
        if (id === 'hwpCourseSelect') {
          state.courseId = String(target.value || '').trim();
          state.sectionId = '';
          renderFilters();
          await loadInstitutionScope();
          await loadRows();
          return;
        }
        if (id === 'hwpSectionSelect') {
          state.sectionId = String(target.value || '').trim();
          await loadRows();
          return;
        }
        if (id === 'hwpSubjectSelect') {
          state.subjectId = String(target.value || '').trim();
          await loadRows();
        }
      });
      el.filters.addEventListener('click', async (event) => {
        const target = event.target instanceof Element ? event.target.closest('button') : null;
        if (!(target instanceof HTMLButtonElement)) return;
        if (target.id === 'hwpLoadBtn') {
          await loadRows();
        }
      });
    }
    window.addEventListener('gg:ward-changed', async () => {
      if (!isParentLike()) return;
      el.feed.replaceChildren();
      const activeWard = window.GGShell.getActiveWard?.();
      state.studentId = String(activeWard?.studentId || '').trim();
      renderWardBand();
      await loadRows();
    });
  }

  async function boot() {
    const source=window.GGShell.collection?.(),saved=window.GGShell.savedScreen?.();
    if(source||saved){
      state.viewerType=window.GGShell.getRoleCode();
      el.filters.hidden=true;
      renderWardBand();
      const update=()=>{
        const rows=source?source.rows():saved.valid()?saved.record.rows:[];
        state.rows=rows.map(r=>({...r,saved:true,dueAt:r.undated?null:r.date,
          submittedWards:!!r.lastAttempt,evaluatedWards:r.lastAttempt?.status==='EVALUATED'}));
        renderFeed();
        setStatus(saved?.record.missing?'Go online once to download homework.':'');
      };
      el.refreshBtn.onclick=()=>source?source.refresh().catch(()=>setStatus('Unable to refresh homework.',true)):location.reload();
      source?.subscribe(update);
      update();
      return;
    }
    state.activeProfile = window.GGShell.getActiveProfile?.() || null;
    state.roleCode = normalizeRoleCode(
      window.GGShell.getRoleCode?.()
      || state.activeProfile?.roleCode
      || state.activeProfile?.role_code
    );
    bind();
    if(window.GGSync?.nativeRecords && ['PARENT','STUDENT'].includes(state.roleCode) && window.GGShell.getActiveWard()){
      state.viewerType=state.roleCode;
      state.institutionId=state.activeProfile.tenantId;
      state.studentId=window.GGShell.getActiveWard().studentId;
      renderWardBand();
      renderFilters();
      await loadRows();
      return;
    }
    const ok = await loadInstitutionScope();
    if (!ok) return;
    await loadRows();
  }

  window.GGShell.boot().then(boot);
})();
