(function () {
  'use strict';

  function esc(v) {
    return String(v || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let source,expiry;
  const queuedResponses=new Set();
  function listRecords(){
    const search=el.search.value.trim().toLowerCase();
    const records=source.rows();
    clearTimeout(expiry);
    const end=Math.min(...records.flatMap(r=>[Date.parse(r.until),Date.parse(r.deadline)]).filter(t=>t>Date.now()));
    if(Number.isFinite(end))expiry=setTimeout(loadRows,Math.min(2147483647,end-Date.now()+10));
    const matched=records.filter(r=>{
      if(!(r.title+' '+r.body).toLowerCase().includes(search))return false;
      if(state.bucket==='completed')return r.done;
      return !state.bucket||!r.done&&(r.ack||isStructuredResponseMode(r.mode))&&(!r.deadline||Date.parse(r.deadline)>Date.now());
    });
    const totalPages=Math.max(1,Math.ceil(matched.length/state.pageSize));
    state.page=Math.min(state.page,totalPages);
    const rows=matched.slice((state.page-1)*state.pageSize,state.page*state.pageSize).map(r=>({
      ...r,localRecord:r,circularId:r.id,revision:r.revision_number,contentText:r.body,publishedAt:r.date,
      dueAt:r.deadline,responseMode:r.mode,requiresAcknowledgement:r.ack,
      ackedByMe:r.done&&r.ack&&!isStructuredResponseMode(r.mode),respondedByMe:r.done&&isStructuredResponseMode(r.mode),
      responseOptions:(r.options||[]).map(o=>({optionId:o.id,optionLabel:o.label}))
    }));
    return {ok:true,rows,totalPages,total:matched.length,canAcknowledge:true,canResponse:true};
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
    search: null,
    loadBtn: null,
    refreshBtn: null,
    prevBtn: null,
    nextBtn: null,
    pageMeta: null,
    list: null,
    msg: null
  };

  const state = {
    institutionId: '',
    campusId: '',
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
    canAcknowledge: false,
    canResponse: false,
    institutions: [],
    campuses: [],
    rowsById: {},
    multiDraftById: {}
  };

  function isStructuredResponseMode(mode) {
    const m = String(mode || '').toUpperCase();
    return m === 'YES_NO' || m === 'SINGLE_SELECT' || m === 'MULTI_SELECT' || m === 'FREE_TEXT' || m === 'QUANTITY' || m === 'CONSENT';
  }

  function fallbackResponseDisplay(row, responseMode) {
    const mode = String(responseMode || '').toUpperCase();
    if (mode === 'YES_NO') {
      const yesNo = row && (row.myResponseYesNo ?? row.my_response_yes_no);
      if (yesNo === true) return 'Yes';
      if (yesNo === false) return 'No';
      return 'Submitted';
    }
    if (mode === 'SINGLE_SELECT') return 'Option selected';
    if (mode === 'MULTI_SELECT') return 'Options selected';
    if (mode === 'FREE_TEXT') return 'Text submitted';
    if (mode === 'QUANTITY') return 'Quantity submitted';
    if (mode === 'CONSENT') return 'Consent submitted';
    return 'Submitted';
  }

  function responsePromptLabel(responseMode) {
    const mode = String(responseMode || '').toUpperCase();
    if (mode === 'MULTI_SELECT') return 'Select one or more options';
    if (mode === 'SINGLE_SELECT') return 'Select one option';
    if (mode === 'YES_NO') return 'Choose Yes or No';
    if (mode === 'FREE_TEXT') return 'Enter your response';
    if (mode === 'QUANTITY') return 'Enter quantity';
    if (mode === 'CONSENT') return 'Submit your consent';
    return 'Response required';
  }

  function resolveInstitutionId(fallback) {
    const fromState = String(state.institutionId || '').trim();
    if (fromState) return fromState;
    const fromFallback = String(fallback || '').trim();
    if (fromFallback) return fromFallback;
    const profile = window.GGShell.getActiveProfile?.() || {};
    const fromProfile = String(profile.institutionId || profile.institution_id || profile.tenantId || '').trim();
    if (fromProfile) return fromProfile;
    const ctx = window.GGShell.getCurrentContext?.() || {};
    const fromContext = String(ctx.institutionId || ctx.institution_id || ctx.tenantId || '').trim();
    if (fromContext) return fromContext;
    return '';
  }

  function setMsg(t, err) {
    if (!(el.msg instanceof HTMLElement)) return;
    el.msg.textContent = String(t || '');
    el.msg.style.color = err ? 'var(--message-error,#b42318)' : '';
  }

  async function loadRows() {
    const studentId=window.GGShell.getActiveWard()?.studentId;
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (studentId) params.set('studentId',studentId);
    if (state.institutionId) params.set('institutionId', state.institutionId);
    params.set('status', 'PUBLISHED');
    params.set('forMe', '1');
    if(state.bucket)params.set('bucket',state.bucket);
    if (el.search instanceof HTMLInputElement && el.search.value.trim()) params.set('search', el.search.value.trim());
    params.set('page', String(state.page));
    params.set('pageSize', String(state.pageSize));
    const out = source?listRecords():await window.GGShell.getJson(window.GGShell.api('/circulars?' + params.toString()));
    if (studentId!==window.GGShell.getActiveWard()?.studentId) return;
    if (!out.ok) throw new Error(out.error || 'Unable to load circulars');
    state.institutionId = resolveInstitutionId(out.institutionId || out.contextInstitutionId);

    state.total = Number(out.total || 0);
    state.totalPages = Number(out.totalPages || 1);
    state.canAcknowledge = Boolean(out.canAcknowledge);
    state.canResponse = Boolean(out.canResponse);
    const rows = Array.isArray(out.rows) ? out.rows : [];
    state.rowsById = {};
    rows.forEach((r) => {
      const id = String(r.circularId || r.circular_id || '').trim();
      if (id) state.rowsById[id] = r;
    });

    if (!(el.list instanceof HTMLElement)) return;
    if (!rows.length) {
      el.list.innerHTML = '<div class="dash-card"><p>No circulars found.</p></div>';
    } else {
      el.list.innerHTML = rows.map((r) => {
        const rowInstitutionId = String(r.institutionId || r.institution_id || state.institutionId || '').trim();
        const responseMode = String(r.responseMode || r.response_mode || '').toUpperCase();
        const isAckOnlyMode = responseMode === 'NONE' || responseMode === 'ACKNOWLEDGE' || !responseMode;
        const hasStructuredResponse = (Boolean(r.requiresResponse) || isStructuredResponseMode(responseMode)) && !isAckOnlyMode;
        const open=!r.dueAt||Date.parse(r.dueAt)>Date.now();
        const waiting=queuedResponses.has(r.circularId+':'+r.revision)&&!r.done;
        const ackBtn = !waiting&&open&&Boolean(r.requiresAcknowledgement) && !Boolean(r.ackedByMe) && state.canAcknowledge && !hasStructuredResponse
          ? `<button type="button" class="pill" data-action="ack" data-id="${esc(String(r.circularId || ''))}" data-institution-id="${esc(rowInstitutionId)}">Acknowledge</button>`
          : '';
        const canRespondNow = !waiting&&open&&hasStructuredResponse && !Boolean(r.respondedByMe);
        const yesNoBtns =
          hasStructuredResponse && responseMode === 'YES_NO'
            ? `<button type="button" class="pill" ${canRespondNow ? '' : 'disabled'} data-action="yes" data-id="${esc(String(r.circularId || ''))}" data-institution-id="${esc(rowInstitutionId)}">Yes</button>
               <button type="button" class="pill" ${canRespondNow ? '' : 'disabled'} data-action="no" data-id="${esc(String(r.circularId || ''))}" data-institution-id="${esc(rowInstitutionId)}">No</button>`
            : '';
        const singleSelectOpts = Array.isArray(r.responseOptions) ? r.responseOptions : [];
        const singleSelectBtns =
          hasStructuredResponse &&
          responseMode === 'SINGLE_SELECT' &&
          singleSelectOpts.length
            ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">${
                singleSelectOpts
                  .map((opt) => {
                    const optionId = String(opt.optionId || opt.option_id || '').trim();
                    const optionLabel = String(opt.optionLabel || opt.option_label || opt.optionCode || opt.option_code || '').trim();
                    if (!optionId || !optionLabel) return '';
                    return `<button type="button" class="pill" ${canRespondNow ? '' : 'disabled'} data-action="single-select" data-option-id="${esc(optionId)}" data-id="${esc(String(r.circularId || ''))}" data-institution-id="${esc(rowInstitutionId)}">${esc(optionLabel)}</button>`;
                  })
                  .join('')
              }</div>`
            : '';
        const multiSelectOpts = Array.isArray(r.responseOptions) ? r.responseOptions : [];
        const draftSet = new Set(Array.isArray(state.multiDraftById[String(r.circularId || '')]) ? state.multiDraftById[String(r.circularId || '')] : []);
        const multiSelectUi =
          hasStructuredResponse &&
          responseMode === 'MULTI_SELECT' &&
          multiSelectOpts.length &&
          canRespondNow
            ? `<div style="display:flex;flex-direction:column;gap:8px;align-items:flex-start;">
                <span class="hint" style="margin:0;">Select one or more options, then click Submit.</span>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">${
                multiSelectOpts
                  .map((opt) => {
                    const optionId = String(opt.optionId || opt.option_id || '').trim();
                    const optionLabel = String(opt.optionLabel || opt.option_label || opt.optionCode || opt.option_code || '').trim();
                    if (!optionId || !optionLabel) return '';
                    const active = ' aria-pressed="' + draftSet.has(optionId) + '"';
                    return `<button type="button" class="pill" ${canRespondNow ? '' : 'disabled'} data-action="multi-toggle" data-option-id="${esc(optionId)}" data-id="${esc(String(r.circularId || ''))}" data-institution-id="${esc(rowInstitutionId)}"${active}>${esc(optionLabel)}</button>`;
                  })
                  .join('')
              }<button type="button" class="pill" data-action="multi-submit" data-id="${esc(String(r.circularId || ''))}" data-institution-id="${esc(rowInstitutionId)}">Submit Response</button></div>
              </div>`
            : '';
        const respondBtn =
          hasStructuredResponse &&
          responseMode !== 'YES_NO' &&
          responseMode !== 'SINGLE_SELECT' &&
          responseMode !== 'MULTI_SELECT'
            ? `<span class="pill">${esc(responsePromptLabel(responseMode))}</span>`
            : '';
        const responseText = String(r.myResponseDisplay || '').trim();
        const responseDisplay = responseText || fallbackResponseDisplay(r, responseMode);
        const done =
          (Boolean(r.ackedByMe) ? '<span>Acknowledged</span> ' : '') +
          (Boolean(r.respondedByMe)
            ? `<span>${esc(`Responded: ${responseDisplay}`)}</span>`
            : '');
        const postedAt = fmtDate(r.publishedAt||r.createdAt);
        const dueAt = r.dueAt ? fmtDate(r.dueAt) : '';
        const byLine = [r.campusName || ''].filter(Boolean).join(' • ');
        const pending=ackBtn||canRespondNow;
        const kind=r.privatePoll?'Anonymous poll':responseMode.includes('SELECT')?'Poll':responseMode==='YES_NO'?'Confirmation':'Circular';
        return `<article class="dash-card news-item" data-circular="${esc(r.circularId)}">
            <div class="news-line">
              <span class="news-kind">${r.pinned?'Pinned · ':''}${kind}</span>
              ${pending?'<span class="news-tag">Action required</span>':!open?'<span>Closed</span>':''}
              <span class="news-date">${byLine?esc(byLine)+' · ':''}${esc(postedAt)}</span>
            </div>
            <h3>${esc(r.title)}</h3>
            ${r.contentText ? `<p class="news-copy">${esc(r.contentText)}</p>` : ''}
            <div class="news-buttons">
                ${waiting?'<span>Waiting to send</span>':ackBtn}
                ${r.collection?'<a class="pill primary" href="./fees_collections.html?collection='+encodeURIComponent(r.collection.id)+'&amp;year='+encodeURIComponent(r.collection.year)+'&amp;campus='+encodeURIComponent(r.campusId)+'">Review special collection</a>':''}
                ${canRespondNow?yesNoBtns+singleSelectBtns:''}
                ${multiSelectUi}
                <a class="pill" href="./circular_detail.html?id=${encodeURIComponent(r.circularId)}&amp;institutionId=${encodeURIComponent(rowInstitutionId)}">${!open?'View closed circular':respondBtn&&!r.respondedByMe?esc(responsePromptLabel(responseMode)):'View details'}</a>
                ${done?'<span class="news-done">'+done+'</span>':''}
                ${dueAt ? `<span class="news-date">${open?'Due':'Closed'} ${esc(dueAt)}</span>` : ''}
            </div>
          </article>`;
      }).join('');
    }

    state.observer?.disconnect();
    state.observer=window.CircularTools.observe(el.list,id=>source?window.GGFlows.circular(state.rowsById[id].localRecord,'read'):window.GGShell.postJson(window.GGShell.api('/circulars/acknowledge'),{
      token:window.GGShell.getSessionToken(),institutionId:state.rowsById[id].institutionId,circularId:id,studentId,readOnly:true,revision:state.rowsById[id].revision
    }));
    if (el.pageMeta instanceof HTMLElement) {
      el.pageMeta.textContent = `Page ${state.page} of ${state.totalPages} • ${state.total} ${state.total===1?'circular':'circulars'}`;
    }
    if (el.prevBtn instanceof HTMLButtonElement) el.prevBtn.disabled = state.page <= 1;
    if (el.nextBtn instanceof HTMLButtonElement) el.nextBtn.disabled = state.page >= state.totalPages;
    setMsg('');
  }

  async function acknowledge(circularId, institutionId) {
    const resolvedInstitutionId = resolveInstitutionId(institutionId);
    if (!resolvedInstitutionId) throw new Error('Unable to resolve institution context');
    const out = await window.GGShell.postJson(window.GGShell.api('/circulars/acknowledge'), {
      token: window.GGShell.getSessionToken(),
      institutionId: resolvedInstitutionId,
      circularId,studentId:window.GGShell.getActiveWard()?.studentId,revision:state.rowsById[circularId]?.revision
    });
    if (!out.ok) throw new Error(out.error || 'Unable to acknowledge circular');
  }

  function bind() {
    if (el.loadBtn instanceof HTMLButtonElement) {
      el.loadBtn.form.addEventListener('submit', event => {
        event.preventDefault();
        state.page = 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load circulars', true));
      });
    }
    if (el.refreshBtn instanceof HTMLButtonElement) {
      el.refreshBtn.addEventListener('click', () => {
        if(source)return source.refresh().catch(()=>setMsg('Unable to refresh circulars.',true));
        loadRows().catch((e) => setMsg(e.message || 'Unable to load circulars', true));
      });
    }
    if (el.prevBtn instanceof HTMLButtonElement) {
      el.prevBtn.addEventListener('click', () => {
        if (state.page <= 1) return;
        state.page -= 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load circulars', true));
      });
    }
    if (el.nextBtn instanceof HTMLButtonElement) {
      el.nextBtn.addEventListener('click', () => {
        if (state.page >= state.totalPages) return;
        state.page += 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load circulars', true));
      });
    }
    if (el.list instanceof HTMLElement) {
      el.list.addEventListener('click', async (ev) => {
        const btn = ev.target instanceof HTMLElement ? ev.target.closest('button[data-action="ack"]') : null;
        const btnAny = ev.target instanceof HTMLElement ? ev.target.closest('button[data-id]') : null;
        if (!btnAny) return;
        const action = btnAny.getAttribute('data-action') || '';
        const circularId = btnAny.getAttribute('data-id') || '';
        const institutionIdAttr = btnAny.getAttribute('data-institution-id') || '';
        const row = state.rowsById[circularId] || {};
        const institutionId = String(
          institutionIdAttr ||
          row.institutionId ||
          row.institution_id ||
          ''
        ).trim();
        if (!circularId) return;
        if(action!=='multi-toggle')btnAny.setAttribute('disabled', 'disabled');
        try {
          const queuedAction=action==='ack'||(row.category==='POLL'&&['single-select','multi-submit'].includes(action));
          if(source&&action!=='multi-toggle'&&!queuedAction){
            if(!source.valid?.()||window.GGShell.savedScreen()?.transport||!navigator.onLine)
              throw Error('Connect to your school to submit this response.');
            if(!source.rows().includes(row.localRecord))throw Error('Please refresh this circular.');
          }
          if(source&&queuedAction){
            const record=row.localRecord;
            if(!source.rows().includes(record)||record.done||record.deadline&&Date.parse(record.deadline)<=Date.now())
              throw Error('Please refresh this circular.');
            const choices=action==='single-select'?[btnAny.dataset.optionId]:state.multiDraftById[circularId]||[];
            if(action!=='ack'&&(!choices.length||record.category!=='POLL'||!choices.every(id=>record.options?.some(o=>o.id===id))))
              throw Error('Select an option.');
            await window.GGFlows.circular(record,action==='ack'?'ack':record.mode,action==='ack'?[]:choices);
            queuedResponses.add(circularId+':'+row.revision);
            await loadRows();
            return;
          }
          if (action === 'ack') {
            await acknowledge(circularId, institutionId);
          } else if (action === 'yes' || action === 'no') {
            const resolvedInstitutionId = resolveInstitutionId(institutionId);
            if (!resolvedInstitutionId) throw new Error('Unable to resolve institution context');
            const out = await window.GGShell.postJson(window.GGShell.api('/circulars/response'), {
              token: window.GGShell.getSessionToken(),
              institutionId: resolvedInstitutionId,
              circularId,revision:row.revision,
              responseMode: 'YES_NO',
              studentId: window.GGShell.getActiveWard()?.studentId,
              yesNoValue: action === 'yes'
            });
            if (!out.ok) throw new Error(out.error || 'Unable to submit response');
          } else if (action === 'single-select') {
            const optionId = String(btnAny.getAttribute('data-option-id') || '').trim();
            if (!optionId) throw new Error('Option is required');
            const resolvedInstitutionId = resolveInstitutionId(institutionId);
            if (!resolvedInstitutionId) throw new Error('Unable to resolve institution context');
            const out = await window.GGShell.postJson(window.GGShell.api('/circulars/response'), {
              token: window.GGShell.getSessionToken(),
              institutionId: resolvedInstitutionId,
              circularId,revision:row.revision,
              responseMode: 'SINGLE_SELECT',
              studentId: window.GGShell.getActiveWard()?.studentId,
              selectedOptionId: optionId
            });
            if (!out.ok) throw new Error(out.error || 'Unable to submit response');
          } else if (action === 'multi-toggle') {
            const optionId = String(btnAny.getAttribute('data-option-id') || '').trim();
            if (!optionId) return;
            const key = String(circularId);
            const cur = new Set(Array.isArray(state.multiDraftById[key]) ? state.multiDraftById[key] : []);
            if (cur.has(optionId)) cur.delete(optionId);
            else cur.add(optionId);
            state.multiDraftById[key] = Array.from(cur);
            btnAny.setAttribute('aria-pressed',String(cur.has(optionId)));
            return;
          } else if (action === 'multi-submit') {
            const key = String(circularId);
            const selected = Array.isArray(state.multiDraftById[key]) ? state.multiDraftById[key] : [];
            if (!selected.length) throw new Error('Select at least one option');
            const resolvedInstitutionId = resolveInstitutionId(institutionId);
            if (!resolvedInstitutionId) throw new Error('Unable to resolve institution context');
            const out = await window.GGShell.postJson(window.GGShell.api('/circulars/response'), {
              token: window.GGShell.getSessionToken(),
              institutionId: resolvedInstitutionId,
              circularId,revision:row.revision,
              responseMode: 'MULTI_SELECT',
              studentId: window.GGShell.getActiveWard()?.studentId,
              multiSelectOptionIds: selected
            });
            if (!out.ok) throw new Error(out.error || 'Unable to submit response');
          }
          if(source)await source.refresh();
          else await loadRows();
          setMsg('Response saved.');
        } catch (err) {
          setMsg(err instanceof Error ? err.message : 'Unable to acknowledge circular', true);
        } finally {
          btnAny.removeAttribute('disabled');
        }
      });
    }
  }

  async function boot() {
    window.GGShell.mountPage({
      title: 'Circulars',
      activeNav: 'circulars_feed',
      includeContextPanel: false,
      contentHtml:
        window.GGShell.templates.communicationFeed('cf',
          '<select id="cfBucket" aria-label="Show circulars"><option value="">All circulars</option><option value="pending">Action required</option><option value="completed">Completed</option></select>')
    });

    document.body.classList.add('masters-page');

    try {
      await window.GGShell.boot();
      const saved=window.GGShell.savedScreen?.();
      source=window.GGShell.collection?.()||(saved&&{rows:()=>saved.valid()?saved.record.rows.filter(r=>!r.until||Date.parse(r.until)>Date.now()):[],refresh:async()=>location.reload()});
      if(saved){
        const host=document.getElementById('pageContent');
        if(window.GGShell.canOpen('manage_circulars')){
          const draft=document.createElement('section');
          draft.className='dash-card';
          draft.innerHTML='<h3>Private draft</h3><label>Title<input id="mcTitle" maxlength="200"></label><label>Message<textarea id="mcContent" maxlength="10000"></textarea></label>';
          host.append(draft);
          await window.CircularTools.draft(draft,resolveInstitutionId(),Array.from(draft.querySelectorAll('input,textarea')));
        }
      }
      window.GGShell.setBusy(true, 'Circulars', 'Loading circular feed...');
      state.institutionId = resolveInstitutionId();
      window.CircularTools.tabs('received');
      document.getElementById('cfBucket').onchange=e=>{state.bucket=e.target.value;state.page=1;loadRows().catch(err=>setMsg(err.message,true));};
      el.search = document.getElementById('cfSearch');
      el.loadBtn = document.getElementById('cfLoadBtn');
      el.refreshBtn = document.getElementById('cfRefreshBtn');
      el.prevBtn = document.getElementById('cfPrevBtn');
      el.nextBtn = document.getElementById('cfNextBtn');
      el.pageMeta = document.getElementById('cfPageMeta');
      el.list = document.getElementById('cfList');
      el.msg = document.getElementById('cfMsg');
      window.addEventListener('gg:ward-changed',()=>{
        state.page=1;
        state.multiDraftById={};
        el.list.replaceChildren();
        loadRows().catch(e=>setMsg(e.message,true));
      });
      bind();
      source?.subscribe?.(()=>{state.multiDraftById={};void loadRows();});
      await loadRows();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to load circular feed', true);
    } finally {
      window.GGShell.setBusy(false);
    }
  }

  boot();
})();
