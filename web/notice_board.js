(function () {
  'use strict';

  function esc(v) {
    return String(v || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtDate(v) {
    const raw = String(v || '').trim();
    if (!raw) return '-';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  const el = {
    institutionWrap: null,
    institution: null,
    campusWrap: null,
    campus: null,
    search: null,
    loadBtn: null,
    refreshBtn: null,
    pageSize: null,
    prevBtn: null,
    nextBtn: null,
    pageMeta: null,
    body: null,
    msg: null
  };

  const state = {
    institutionId: '',
    campusId: '',
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
    institutions: [],
    campuses: [],
    rows: []
  };

  function setMsg(t, err) {
    if (!(el.msg instanceof HTMLElement)) return;
    el.msg.textContent = String(t || '');
    el.msg.style.color = err ? 'var(--message-error,#b42318)' : '';
  }

  function fillSelect(selectEl, rows, allLabel, value) {
    if (!(selectEl instanceof HTMLSelectElement)) return;
    const opts = [];
    if (allLabel) opts.push(`<option value="">${esc(allLabel)}</option>`);
    for (const r of rows) opts.push(`<option value="${esc(r.id)}">${esc(r.name)}</option>`);
    selectEl.innerHTML = opts.join('');
    selectEl.value = value || '';
  }

  function applyScopeUi() {
    const hasMultipleInstitutions = state.institutions.length > 1;
    const hasMultipleCampuses = state.campuses.length > 1;
    if (el.institution instanceof HTMLSelectElement) el.institution.disabled = !hasMultipleInstitutions;
    if (el.campus instanceof HTMLSelectElement) el.campus.disabled = !hasMultipleCampuses;
    if (el.institutionWrap instanceof HTMLElement) el.institutionWrap.classList.toggle('hidden', !hasMultipleInstitutions);
    if (el.campusWrap instanceof HTMLElement) el.campusWrap.classList.toggle('hidden', !hasMultipleCampuses);
  }

  async function loadLookups() {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    const out = await window.GGShell.getJson(window.GGShell.api('/notices/lookups?' + params.toString()));
    if(out.offline&&await window.GGShell.recoverNoticeBoard?.())return applyScopeUi();
    if (!out.ok) throw new Error(out.error || 'Unable to load notice board');
    state.institutions = Array.isArray(out.institutions) ? out.institutions : [];
    state.campuses = Array.isArray(out.campuses) ? out.campuses : [];
    if (!state.institutionId) state.institutionId = String(out.institutionId || state.institutions[0]?.id || '');
    if (!state.campusId && state.campuses.length === 1) state.campusId = String(state.campuses[0]?.id || '');
    fillSelect(el.institution, state.institutions, state.institutions.length > 1 ? 'All Institutions' : '', state.institutionId);
    fillSelect(el.campus, state.campuses, state.campuses.length > 1 ? 'All Campuses' : '', state.campusId);
    applyScopeUi();
  }

  function priorityPill(priority) {
    const p = String(priority || 'NORMAL').toUpperCase();
    const klass = p === 'URGENT' ? 'danger' : (p === 'HIGH' ? 'warn' : '');
    return klass?`<span class="news-tag ${klass}">${esc(p[0]+p.slice(1).toLowerCase())}</span>`:'';
  }

  function renderAttachments(attachments) {
    const rows = Array.isArray(attachments) ? attachments : [];
    if (!rows.length) return '';
    return `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">${
      rows.map((a) => {
        const label = String(a.fileName || a.file_name || 'Attachment');
        const href = String(a.fileUrl || a.file_url || '#');
        const type = String(a.fileType || a.file_type || a.mimeType || a.mime_type || '').toUpperCase() || 'FILE';
        return `<a class="pill" ${window.GGShell.fileAttributes(href,state.institutionId)} target="_blank" rel="noopener noreferrer">${esc(type)}: ${esc(label)}</a>`;
      }).join('')
    }</div>`;
  }

  let readObserver;
  const readTimers=new Map();
  function stopReading(){
    readObserver?.disconnect();
    for(const timer of readTimers.values())clearTimeout(timer);
    readTimers.clear();
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)stopReading();
    else el.body?.querySelectorAll('[data-notice]').forEach(node=>readObserver?.observe(node));
  });
  function renderRows() {
    stopReading();
    if (!(el.body instanceof HTMLElement)) return;
    if (!state.rows.length) {
      el.body.innerHTML = `
        <article class="dash-card">
          <div class="dash-card-head"><h3>No notices yet</h3></div>
          <div class="context-meta">No published notices matched the selected filters.</div>
        </article>
      `;
      return;
    }
    el.body.innerHTML = state.rows.map((row) => `
      <article class="dash-card news-item">
        <div class="news-line">
          <span class="news-kind">${row.pinned?'Pinned notice':'Notice'}</span>
          ${priorityPill(row.priorityLevel)}
          <span class="news-date">${esc(row.campusName || 'All Campuses')} · Updated ${esc(fmtDate(row.updatedAt || row.createdAt))}</span>
        </div>
        <h3>${esc(row.title || '')}</h3>
        ${row.visibleUntil ? `<div class="context-meta">Visible until ${esc(fmtDate(row.visibleUntil))}</div>` : ''}
        <div data-notice="${esc(row.noticeId)}">
          <p class="news-copy">${esc(row.contentText || '')}</p>
          ${renderAttachments(row.attachments)}
          ${row.hasAttachments&&!row.image&&!row.file?'<p>Reconnect to review attachments before acknowledging.</p>':''}
          ${row.requiresAcknowledgement&&!row.acknowledgedAt&&!row.hasAttachments?'<button type="button" class="pill">Acknowledge</button>':''}
        </div>
        <small role="status">${row.acknowledgedAt?'Acknowledged':row.requiresAcknowledgement?'Acknowledgement required':row.readAt?'Read':'Unread'}</small>
      </article>
    `).join('');
    const readers=new WeakMap();
    readObserver=new IntersectionObserver((entries,observer)=>{
      for(const {target,isIntersecting,intersectionRect} of entries){
        clearTimeout(readTimers.get(target));
        readTimers.delete(target);
        if(!isIntersecting||intersectionRect.height<1||document.hidden)continue;
        readTimers.set(target,setTimeout(()=>{
          readTimers.delete(target);
          if(document.hidden||!target.isConnected)return;
          observer.unobserve(target);
          readers.get(target)?.();
        },900));
      }
    });
    const target=new URLSearchParams(location.search).get('noticeId');
    el.body.querySelectorAll('[data-notice]').forEach((details,i)=>{
      if(target===details.dataset.notice)details.scrollIntoView({block:'center'});
      const row=state.rows[i];
      const status=details.nextElementSibling;
      const paintStatus=()=>{status.dataset.state=row.acknowledgedAt?'done':row.requiresAcknowledgement?'pending':row.readAt?'done':'new';};
      paintStatus();
      let button=details.querySelector('button');
      const reviewed=()=>{
          if(!row.requiresAcknowledgement||row.acknowledgedAt||button)return;
          button=document.createElement('button');
          button.type='button';
          button.className='pill';
          button.textContent='Acknowledge';
          button.onclick=()=>record('acknowledge');
          details.append(button);
      };
      if(row.file)window.GGData.attachment(details,row,reviewed);
      if(row.attachments?.length||row.hasAttachments&&!row.image&&!row.file)
        window.GGData?.saveFiles?.(details,'notices',row.noticeId,reviewed);
      if(row.image){
        const image=document.createElement('img');
        image.alt='Notice attachment';
        image.style.maxWidth='100%';
        image.onload=reviewed;
        image.onerror=()=>image.replaceWith('Reconnect to review the attachment.');
        image.src=row.image;
        details.append(image);
      }
      async function record(action){
        const source=window.GGShell.collection?.();
        if(source&&!source.rows().some(r=>r.id===row.noticeId&&r.noticeVersion===row.revision))return;
        if(!details.isConnected||row.acknowledgedAt||(action==='read'&&row.readAt))return;
        if(action==='acknowledge'&&row.file&&Date.now()>=row.file.expires){
          button?.remove();status.textContent='Reconnect to review the attachment again.';return;
        }
        if(button)button.disabled=true;
        try{
          const out=window.GGShell.savedScreen?.()||!navigator.onLine?{offline:true}:await window.GGShell.postJson(window.GGShell.api('/notices/receipt'),{
            token:window.GGShell.getSessionToken(),institutionId:row.institutionId,
            noticeId:row.noticeId,revision:row.revision,action,studentId:row.studentId
          });
          if((out.offline||out.retryable)&&window.GGFlows?.notice){
            const message=await window.GGFlows.notice(row,action);
            status.textContent=message;
            if(action==='acknowledge')button?.remove();
            return;
          }
          if(!out.ok||!out.receipt)throw Error();
          Object.assign(row,out.receipt);
          paintStatus();
          status.textContent=row.acknowledgedAt?'Acknowledged':row.requiresAcknowledgement?'Read. Acknowledgement required.':'Read';
          if(row.acknowledgedAt)button?.remove();
        }catch{
          status.textContent='Could not save. Refresh the board and try again.';
        }finally{if(button)button.disabled=false;}
      }
      readers.set(details,()=>{if(!button?.disabled)void record('read');});
      if(!document.hidden)readObserver.observe(details);
      button?.addEventListener('click',()=>record('acknowledge'));
    });
  }

  const selectedChild=()=>window.GGShell.getActiveWard?.()?.studentId||undefined;
  let version=0,expiry;
  function watchExpiry(request,rows){
    clearTimeout(expiry);
    const earliest=Math.min(...rows.map(r=>Date.parse(r.visibleUntil||r.until)).filter(Number.isFinite));
    if(!Number.isFinite(earliest))return;
    expiry=setTimeout(()=>{
      if(request!==version)return;
      state.rows=state.rows.filter(r=>!r.visibleUntil||Date.parse(r.visibleUntil)>Date.now());
      renderRows();
      void loadRows().catch(()=>setMsg('Refresh to check for notices.',true));
    },Math.min(2147483647,Math.max(1000,earliest-Date.now()+50)));
  }
  async function loadRows() {
    const request=++version;
    const source=window.GGShell.collection?.(),saved=window.GGShell.savedScreen?.();
    let out;
    if(source||saved){
      if(!saved.valid()){
        state.rows=[];
        renderRows();
        return;
      }
      const search=el.search.value.trim().toLowerCase();
      const rows=(source?source.rows():saved.record.rows).filter(r=>r.noticeVersion&&(!r.until||Date.parse(r.until)>Date.now())&&
        (r.title+' '+r.body).toLowerCase().includes(search));
      state.totalPages=Math.max(1,Math.ceil(rows.length/state.pageSize));
      state.page=Math.min(state.page,state.totalPages);
      out={total:rows.length,totalPages:state.totalPages,rows:rows.slice((state.page-1)*state.pageSize,state.page*state.pageSize).map(r=>({
        ...r,studentId:selectedChild(),institutionId:state.institutionId,noticeId:r.id,revision:r.noticeVersion,
        contentText:r.body,visibleUntil:r.until,createdAt:r.date,campusName:r.campusId?'Your campus':'All Campuses'
      }))};
    }else{
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      status: 'PUBLISHED',board:'1',
      page: String(state.page),
      pageSize: String(state.pageSize)
    });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    if (state.campusId) params.set('campusId', state.campusId);
    if (el.search instanceof HTMLInputElement && el.search.value.trim()) params.set('search', el.search.value.trim());
    const studentId=selectedChild();
    if(studentId)params.set('studentId',studentId);
    out = await window.GGShell.getJson(window.GGShell.api('/notices?' + params.toString()));
    if(request!==version)return;
    if(out.offline&&await window.GGShell.recoverNoticeBoard?.())return loadRows();
    if(out.denied)el.body.replaceChildren();
    if (!out.ok) throw new Error(out.error || 'Unable to load notices');
    }
    const studentId=selectedChild();
    state.rows = Array.isArray(out.rows) ? out.rows.map(r=>({...r,studentId})) : [];
    watchExpiry(request,state.rows);
    state.total = Number(out.total || 0);
    state.totalPages = Number(out.totalPages || 1);
    renderRows();
    if (el.pageMeta instanceof HTMLElement) {
      el.pageMeta.textContent = `Page ${state.page} of ${state.totalPages} • ${state.total} ${state.total===1?'notice':'notices'}`;
    }
    if (el.prevBtn instanceof HTMLButtonElement) el.prevBtn.disabled = state.page <= 1;
    if (el.nextBtn instanceof HTMLButtonElement) el.nextBtn.disabled = state.page >= state.totalPages;
    setMsg('');
  }

  function bind() {
    window.addEventListener('gg:ward-changed',()=>{
      el.body.replaceChildren();
      state.rows=[];
      state.page=1;
      void loadRows().catch(()=>setMsg('Refresh to check for notices.',true));
    });
    const source=window.GGShell.collection?.();
    source?.subscribe(()=>void loadRows());
    if(!source)window.addEventListener('gg:feed-change',event=>{
      if(event.detail==='notices')void loadRows().catch(()=>setMsg('Refresh to check for notices.',true));
    });
    if (el.institution instanceof HTMLSelectElement) {
      el.institution.addEventListener('change', async () => {
        state.institutionId = el.institution.value;
        state.campusId = '';
        state.page = 1;
        await loadLookups();
        await loadRows();
      });
    }
    if (el.campus instanceof HTMLSelectElement) {
      el.campus.addEventListener('change', () => {
        state.campusId = el.campus.value;
      });
    }
    if (el.loadBtn instanceof HTMLButtonElement) {
      el.loadBtn.form.addEventListener('submit', event => {
        event.preventDefault();
        state.campusId = el.campus instanceof HTMLSelectElement ? el.campus.value : '';
        state.page = 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load notices', true));
      });
    }
    if (el.refreshBtn instanceof HTMLButtonElement) {
      el.refreshBtn.addEventListener('click', () => {
        if(source)return source.refresh().catch(()=>setMsg('Refresh to check for notices.',true));
        if(window.GGShell.savedScreen?.())return location.reload();
        loadRows().catch((e) => setMsg(e.message || 'Unable to load notices', true));
      });
    }
    if (el.pageSize instanceof HTMLSelectElement) {
      el.pageSize.addEventListener('change', () => {
        state.pageSize = Number(el.pageSize.value || 10);
        state.page = 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load notices', true));
      });
    }
    if (el.prevBtn instanceof HTMLButtonElement) {
      el.prevBtn.addEventListener('click', () => {
        if (state.page <= 1) return;
        state.page -= 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load notices', true));
      });
    }
    if (el.nextBtn instanceof HTMLButtonElement) {
      el.nextBtn.addEventListener('click', () => {
        if (state.page >= state.totalPages) return;
        state.page += 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load notices', true));
      });
    }
  }

  function mount() {
    window.GGShell.mountPage({
      title: 'Notice Board',
      activeNav: 'notice_board',
      includeContextPanel: false,
      contentHtml:
        window.GGShell.templates.communicationFeed('nb',
          '<label id="nbInstitutionWrap">Institution <select id="nbInstitution"></select></label>'+
          '<label id="nbCampusWrap">Campus <select id="nbCampus"></select></label>'+
          '<label>Per page <select id="nbPageSize"><option>10</option><option>20</option><option>50</option></select></label>')
    });
  }

  function bindEls() {
    el.institutionWrap = document.getElementById('nbInstitutionWrap');
    el.institution = document.getElementById('nbInstitution');
    el.campusWrap = document.getElementById('nbCampusWrap');
    el.campus = document.getElementById('nbCampus');
    el.search = document.getElementById('nbSearch');
    el.loadBtn = document.getElementById('nbLoadBtn');
    el.refreshBtn = document.getElementById('nbRefreshBtn');
    el.pageSize = document.getElementById('nbPageSize');
    el.prevBtn = document.getElementById('nbPrevBtn');
    el.nextBtn = document.getElementById('nbNextBtn');
    el.pageMeta = document.getElementById('nbPageMeta');
    el.body = document.getElementById('nbBody');
    el.msg = document.getElementById('nbMsg');
  }

  async function boot() {
    mount();
    bindEls();
    try {
      await window.GGShell.boot();
      window.GGShell.setBusy(true, 'Notice Board', 'Loading notices...');
      document.body.classList.add('notice-board-page');
      const profile=window.GGShell.getActiveProfile?.();
      state.institutionId = String(profile?.institutionId || profile?.tenantId || '');
      state.pageSize = Number((el.pageSize && el.pageSize.value) || 10);
      bind();
      if(window.GGShell.savedScreen?.())applyScopeUi();
      else await loadLookups();
      await loadRows();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to load notice board', true);
    } finally {
      window.GGShell.setBusy(false);
    }
  }

  boot();
})();
