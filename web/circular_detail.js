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

  const q = new URLSearchParams(window.location.search);
  const circularId = String(q.get('id') || '').trim();
  const from = String(q.get('from') || '').trim().toLowerCase();
  const openResponsesOnLoad = String(q.get('showResponses') || '').trim() === '1';

  const state = {
    institutionId: '',
    row: null,
    canManage: false,
    canResponse: false,
    canAcknowledge: false,
    canAnalytics: false,
    responsesPage: 1,
    responsesPageSize: 10,
    responsesTotalPages: 1
  };

  function responseInputHtml() {
    return (
      '<div id="cdResponseWrap" class="hidden">' +
      '<h4 id="cdAnswerHeading">Response</h4>' +
      '<div id="cdResponseUi" role="group" aria-labelledby="cdAnswerHeading"></div>' +
      '<div class="table-controls">' +
      '<button id="cdSubmitResponseBtn" type="button" class="pill">Submit Response</button>' +
      '</div>' +
      '<p id="cdResponseMsg" class="msg"></p>' +
      '</div>'
    );
  }

  function responsesTableHtml() {
    return (
      '<div id="cdResponsesWrap" class="dash-card hidden">' +
      '<h4>Tracking</h4><div id="cdTracking"></div>' +
      '<div class="table-controls">' +
      '<select id="cdResponsesPageSize" class="table-page-size-select" aria-label="Page Size">' +
      '<option value="10" selected>10</option><option value="20">20</option><option value="50">50</option>' +
      '</select>' +
      '<button id="cdResponsesPrevBtn" type="button" class="pill">Prev</button>' +
      '<button id="cdResponsesNextBtn" type="button" class="pill">Next</button>' +
      '<span id="cdResponsesMeta" class="meta"></span>' +
      '</div>' +
      '<div class="table-wrap">' +
      '<table><thead><tr><th>Submitted</th><th>Responder</th><th>Role</th><th>Mode</th><th>Value</th></tr></thead><tbody id="cdResponsesBody"></tbody></table>' +
      '</div>' +
      '<p id="cdResponsesMsg" class="msg"></p>' +
      '</div>'
    );
  }

  function mount() {
    window.GGShell.mountPage({
      title: 'Circular Detail',
      activeNav: from === 'manage' ? 'manage_circulars' : 'circulars_feed',
      includeContextPanel: false,
      contentHtml:
        '<article class="dash-card news-item circular-reader">' +
        '<div class="dash-card-head table-actions-head">' +
        '<h3>Circular Detail</h3>' +
        '<div class="news-buttons">' +
        '<button id="cdBackBtn" type="button" class="pill">Back to circulars</button>' +
        '<button id="cdAckBtn" type="button" class="pill hidden">Acknowledge</button>' +
        '<button id="cdViewResponsesBtn" type="button" class="pill hidden">Responses</button>' +
        '<button id="cdRemindBtn" type="button" class="pill hidden">Send Reminder</button>' +
        '</div>' +
        '</div>' +
        '<div class="news-line"><span id="cdType" class="news-kind"></span><span id="cdStatus"></span><span id="cdPriority" class="news-tag"></span><span id="cdDueAt" class="news-date"></span></div>' +
        '<h2 id="cdTitle"></h2>' +
        '<div class="cd-byline"><span id="cdCreatedBy"></span><span id="cdCampus"></span><span id="cdCreatedAt"></span></div>' +
        '<p class="news-copy" id="cdContent"></p>' +
        '<section hidden><h4>Attachments</h4><div id="cdAttachments"></div></section>' +
        responseInputHtml() +
        '<section hidden><h4>Audience</h4><div id="cdAudience"></div></section>' +
        '<p id="cdMsg" role="status" class="msg"></p>' +
        '</article>' +
        responsesTableHtml()
    });

    document.body.classList.add('masters-page');
  }

  const el = {
    backBtn: null,
    ackBtn: null,
    remindBtn: null,
    viewResponsesBtn: null,
    msg: null,
    title: null,
    type: null,
    status: null,
    priority: null,
    campus: null,
    dueAt: null,
    createdBy: null,
    createdAt: null,
    content: null,
    audience: null,
    attachments: null,
    responseWrap: null,
    responseUi: null,
    responseMsg: null,
    submitResponseBtn: null,
    responsesWrap: null,
    responsesBody: null,
    responsesMsg: null,
    responsesMeta: null,
    responsesPageSize: null,
    responsesPrevBtn: null,
    responsesNextBtn: null
  };

  function bindEls() {
    el.backBtn = document.getElementById('cdBackBtn');
    el.ackBtn = document.getElementById('cdAckBtn');
    el.remindBtn = document.getElementById('cdRemindBtn');
    el.viewResponsesBtn = document.getElementById('cdViewResponsesBtn');
    el.msg = document.getElementById('cdMsg');
    el.title = document.getElementById('cdTitle');
    el.type = document.getElementById('cdType');
    el.status = document.getElementById('cdStatus');
    el.priority = document.getElementById('cdPriority');
    el.campus = document.getElementById('cdCampus');
    el.dueAt = document.getElementById('cdDueAt');
    el.createdBy = document.getElementById('cdCreatedBy');
    el.createdAt = document.getElementById('cdCreatedAt');
    el.content = document.getElementById('cdContent');
    el.audience = document.getElementById('cdAudience');
    el.attachments = document.getElementById('cdAttachments');
    el.responseWrap = document.getElementById('cdResponseWrap');
    el.responseUi = document.getElementById('cdResponseUi');
    el.responseMsg = document.getElementById('cdResponseMsg');
    el.submitResponseBtn = document.getElementById('cdSubmitResponseBtn');
    el.responsesWrap = document.getElementById('cdResponsesWrap');
    el.responsesBody = document.getElementById('cdResponsesBody');
    el.responsesMsg = document.getElementById('cdResponsesMsg');
    el.responsesMeta = document.getElementById('cdResponsesMeta');
    el.responsesPageSize = document.getElementById('cdResponsesPageSize');
    el.responsesPrevBtn = document.getElementById('cdResponsesPrevBtn');
    el.responsesNextBtn = document.getElementById('cdResponsesNextBtn');
  }

  function setMsg(t, err) {
    if (!(el.msg instanceof HTMLElement)) return;
    el.msg.textContent = String(t || '');
    el.msg.style.color = err ? 'var(--message-error,#b42318)' : '';
  }

  function setResponseMsg(t, err) {
    if (!(el.responseMsg instanceof HTMLElement)) return;
    el.responseMsg.textContent = String(t || '');
    el.responseMsg.style.color = err ? 'var(--message-error,#b42318)' : '';
  }

  function setResponsesMsg(t, err) {
    if (!(el.responsesMsg instanceof HTMLElement)) return;
    el.responsesMsg.textContent = String(t || '');
    el.responsesMsg.style.color = err ? 'var(--message-error,#b42318)' : '';
  }

  function readResponsePayload() {
    const mode = String(state.row?.response_mode || state.row?.responseMode || 'NONE').toUpperCase();
    const myResponse = state.row?.myResponse || null;
    const payload = {
      token: window.GGShell.getSessionToken(),
      institutionId: state.institutionId,studentId:window.GGShell.getActiveWard()?.studentId,revision:state.row.circular_revision,
      circularId,
      responseMode: mode
    };
    if (mode === 'YES_NO') {
      const yes = document.querySelector('input[name="cdYesNo"]:checked');
      if (!(yes instanceof HTMLInputElement)) throw new Error('Please select Yes or No');
      payload.yesNoValue = yes.value === 'YES';
    } else if (mode === 'FREE_TEXT') {
      const ta = document.getElementById('cdFreeText');
      const text = ta instanceof HTMLTextAreaElement ? ta.value.trim() : '';
      if (!text) throw new Error('Please enter response text');
      payload.freeTextValue = text;
    } else if (mode === 'SINGLE_SELECT') {
      const sel = document.getElementById('cdSingleSelect');
      const selected = sel instanceof HTMLSelectElement ? String(sel.value || '').trim() : '';
      if (!selected) throw new Error('Please select an option');
      payload.selectedOptionId = selected;
    } else if (mode === 'MULTI_SELECT') {
      const checks = Array.from(document.querySelectorAll('input[name="cdMultiSelect"]:checked'))
        .map((x) => (x instanceof HTMLInputElement ? String(x.value || '').trim() : ''))
        .filter(Boolean);
      if (!checks.length) throw new Error('Please select at least one option');
      payload.multiSelectOptionIds = checks;
    } else if (mode === 'QUANTITY') {
      const qty = document.getElementById('cdQuantity');
      const valueRaw = qty instanceof HTMLInputElement ? qty.value.trim() : '';
      if (!valueRaw) throw new Error('Please enter quantity');
      const num = Number(valueRaw);
      if (!Number.isFinite(num)) throw new Error('Invalid quantity');
      payload.quantityValue = num;
    } else if (mode === 'CONSENT') {
      const consent = document.querySelector('input[name="cdConsent"]:checked');
      if (!(consent instanceof HTMLInputElement)) throw new Error('Please select consent');
      payload.consentValue = consent.value === 'YES';
    } else {
      throw new Error('Unsupported response mode for this UI');
    }
    if (myResponse && myResponse.response_id) payload.responseId = myResponse.response_id;
    return payload;
  }

  function renderResponseUi() {
    if (!(el.responseUi instanceof HTMLElement) || !(el.responseWrap instanceof HTMLElement)) return;
    const mode = String(state.row?.response_mode || state.row?.responseMode || 'NONE').toUpperCase();
    const requiresResponse = Boolean(state.row?.requires_response ?? state.row?.requiresResponse);
    const respondedByMe = Boolean(state.row?.responded_by_me ?? state.row?.respondedByMe);
    const canShow = requiresResponse && state.canResponse && state.row.targeted;
    if (!canShow) {
      el.responseWrap.classList.add('hidden');
      return;
    }
    el.responseWrap.classList.remove('hidden');
    let html = '';
    if (mode === 'YES_NO') {
      html =
        '<label><input type="radio" name="cdYesNo" value="YES" /> Yes</label> ' +
        '<label><input type="radio" name="cdYesNo" value="NO" /> No</label>';
    } else if (mode === 'SINGLE_SELECT') {
      const opts = Array.isArray(state.row?.responseOptions) ? state.row.responseOptions : [];
      html =
        '<select id="cdSingleSelect" aria-label="Select an option">' +
        '<option value="">Select one option</option>' +
        opts.map((o) => `<option value="${esc(o.option_id || '')}">${esc(o.option_label || o.option_code || '')}</option>`).join('') +
        '</select>';
    } else if (mode === 'MULTI_SELECT') {
      const opts = Array.isArray(state.row?.responseOptions) ? state.row.responseOptions : [];
      if (!opts.length) {
        html = '<p class="hint">No options configured for this circular.</p>';
      } else {
        html = opts
          .map(
            (o) =>
              `<label><input type="checkbox" name="cdMultiSelect" value="${esc(o.option_id || '')}" /> ${esc(o.option_label || o.option_code || '')}</label>`
          )
          .join(' ');
      }
    } else if (mode === 'FREE_TEXT') {
      html = '<textarea id="cdFreeText" aria-label="Your response" rows="4" placeholder="Enter your response"></textarea>';
    } else if (mode === 'QUANTITY') {
      html = '<input id="cdQuantity" aria-label="Quantity" type="number" step="0.01" placeholder="Enter quantity" />';
    } else if (mode === 'CONSENT') {
      html =
        '<label><input type="radio" name="cdConsent" value="YES" /> I Consent</label> ' +
        '<label><input type="radio" name="cdConsent" value="NO" /> I Do Not Consent</label>';
    } else {
      html = '<p>Response mode is not supported in this version.</p>';
    }
    el.responseUi.innerHTML = html;
    const my = state.row?.myResponse || null;
    if (my) {
      if (mode === 'YES_NO') {
        const v = my.yes_no_value === true ? 'YES' : my.yes_no_value === false ? 'NO' : '';
        const radio = v ? el.responseUi.querySelector(`input[name="cdYesNo"][value="${v}"]`) : null;
        if (radio instanceof HTMLInputElement) radio.checked = true;
      } else if (mode === 'SINGLE_SELECT') {
        const s = el.responseUi.querySelector('#cdSingleSelect');
        if (s instanceof HTMLSelectElement && my.selected_option_id) s.value = String(my.selected_option_id);
      } else if (mode === 'MULTI_SELECT') {
        const selected = new Set(Array.isArray(my.multiSelectOptionIds) ? my.multiSelectOptionIds.map((x) => String(x || '')) : []);
        el.responseUi.querySelectorAll('input[name="cdMultiSelect"]').forEach((node) => {
          if (node instanceof HTMLInputElement) node.checked = selected.has(String(node.value || ''));
        });
      } else if (mode === 'FREE_TEXT') {
        const ta = el.responseUi.querySelector('#cdFreeText');
        if (ta instanceof HTMLTextAreaElement) ta.value = String(my.free_text_value || '');
      } else if (mode === 'QUANTITY') {
        const qty = el.responseUi.querySelector('#cdQuantity');
        if (qty instanceof HTMLInputElement && my.quantity_value !== null && my.quantity_value !== undefined) {
          qty.value = String(my.quantity_value);
        }
      } else if (mode === 'CONSENT') {
        const v = my.consent_value === true ? 'YES' : my.consent_value === false ? 'NO' : '';
        const radio = v ? el.responseUi.querySelector(`input[name="cdConsent"][value="${v}"]`) : null;
        if (radio instanceof HTMLInputElement) radio.checked = true;
      }
    }
    const closed=Date.parse(state.row.due_at||state.row.dueAt)<=Date.now();
    const locked=closed||respondedByMe&&(!state.row.allow_changes||state.row.sharedResponse);
    el.submitResponseBtn.parentElement.hidden=locked;
    el.submitResponseBtn.disabled=locked;
    el.submitResponseBtn.textContent=respondedByMe?'Update response':'Submit response';
    document.getElementById('cdAnswerHeading').textContent=locked&&respondedByMe?
      (state.row.sharedResponse?'Family response':'Your response'):'Response';
    if(locked){
      const answer=my?responseValueText({...my,response_mode:mode}):'-';
      const labels=Array.from(el.responseUi.querySelectorAll('input:checked,option:checked'))
        .filter(n=>n.value).map(n=>n.labels?.[0]?.textContent.trim()||n.textContent.trim());
      const summary=document.createElement('span');
      summary.className=respondedByMe?'news-done':'news-tag';
      summary.textContent=respondedByMe?(answer!=='-'?answer:labels.join(', ')||'Submitted'):'Responses closed';
      el.responseUi.replaceChildren(summary);
    }
    setResponseMsg(!locked&&respondedByMe?'You can update your response.':'');
  }

  function renderRow(row) {
    state.row = row || null;
    if (!row) return;
    const readable=value=>String(value||'').replace(/_/g,' ').toLowerCase().replace(/^./,c=>c.toUpperCase());
    el.title.textContent=row.title||'Circular';
    el.type.textContent=readable(row.circular_type||row.circularType);
    el.status.textContent=row.managing?readable(row.status):'';
    const priority=readable(row.priority_level||row.priorityLevel);
    el.priority.textContent=priority==='Normal'?'':priority;
    el.priority.classList.toggle('danger',priority==='Urgent');
    const due=row.due_at||row.dueAt;
    el.dueAt.textContent=due?(Date.parse(due)<=Date.now()?'Closed ':'Due ')+fmtDate(due):'';
    el.campus.textContent=row.campus_name||row.campusName||'All campuses';
    el.createdBy.textContent=row.created_by_name||row.createdByName||'';
    const sent=row.published_at||row.publishedAt||row.created_at||row.createdAt;
    el.createdAt.textContent=sent?fmtDate(sent):'';
    el.content.textContent=row.content_text||row.contentText||'';

    if (el.audience instanceof HTMLElement) {
      const audience = Array.isArray(row.audience) ? row.audience : [];
      el.audience.parentElement.hidden=!row.managing||!audience.length;
      el.audience.replaceChildren();
      if (!el.audience.parentElement.hidden) {
        el.audience.innerHTML = audience
          .map((a) => {
            const t = String(a.audience_type || '');
            if (t === 'ROLE') return `<span class="pill">${esc(a.role_code || '')}</span>`;
            if (t === 'ALL') return '<span class="pill">ALL</span>';
            return `<span class="pill">${esc(t)} ${esc(a.profile_id || '')}</span>`;
          })
          .join(' ');
      }
    }

    if (el.attachments instanceof HTMLElement) {
      const atts = Array.isArray(row.attachments) ? row.attachments : [];
      el.attachments.parentElement.hidden=!atts.length;
      el.attachments.replaceChildren();
      if (atts.length) {
        el.attachments.innerHTML =
          '<div class="table-wrap"><table><thead><tr><th>Name</th><th>Type</th><th>Added</th><th>Open</th></tr></thead><tbody>' +
          atts.map((a) =>
            '<tr>' +
            `<td>${esc(a.file_name || '-')}</td>` +
            `<td>${esc(a.file_type || a.mime_type || '-')}</td>` +
            `<td>${esc(fmtDate(a.created_at || a.createdAt))}</td>` +
            `<td><a class="pill" ${window.GGShell.fileAttributes(a.file_url,state.institutionId)}>Open</a></td>` +
            '</tr>'
          ).join('') +
          '</tbody></table></div>';
      }
    }

    const reqAck = Boolean(row.requires_acknowledgement ?? row.requiresAcknowledgement);
    const ackedByMe = Boolean(row.ackedByMe || row.acked_by_me);
    if (el.ackBtn instanceof HTMLButtonElement) {
      const canAck = reqAck && row.targeted && !(Date.parse(row.due_at)<=Date.now()) && state.canAcknowledge && !ackedByMe;
      el.ackBtn.classList.toggle('hidden', !canAck);
      el.ackBtn.disabled = !canAck;
    }

    const canViewResponses = row.managing && state.canAnalytics;
    if (el.viewResponsesBtn instanceof HTMLButtonElement) {
      el.viewResponsesBtn.classList.toggle('hidden', !canViewResponses);
    }
    if (el.remindBtn instanceof HTMLButtonElement) {
      el.remindBtn.classList.toggle('hidden', !row.managing||row.status!=='PUBLISHED'||!state.canManage);
    }

    renderResponseUi();
  }

  async function loadLookupsPermissions() {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    const out = await window.GGShell.getJson(window.GGShell.api('/circulars/lookups?' + params.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load circular permissions');
    state.canManage = Boolean(out.canManage);
    state.canResponse = Boolean(out.canResponse);
    state.canAcknowledge = Boolean(out.canAcknowledge);
    state.canAnalytics = Boolean(out.canAnalytics);
  }

  let localRow,dirty=false;
  function paintRecord(){
    const saved=window.GGShell.savedScreen();
    const row=saved.record.rows[0];
    if(!saved.valid()||!row||row.id!==circularId)return;
    if(dirty){
      if(localRow?.revision_number!==row.revision_number||row.done){
        el.submitResponseBtn.disabled=true;
        setResponseMsg('The circular changed. Check the latest response before submitting.',true);
      }
      return;
    }
    localRow=row;
    state.canResponse=state.canAcknowledge=true;
    renderRow({title:row.title,contentText:row.body,circularType:row.category,campusName:row.campusName,
      publishedAt:row.date,due_at:row.deadline,targeted:true,circular_revision:row.revision_number,
      requiresAcknowledgement:row.ack,ackedByMe:row.done,respondedByMe:row.done,
      responseMode:row.mode,requiresResponse:!!row.mode&&!['ACKNOWLEDGE','NONE'].includes(row.mode),
      responseOptions:(row.options||[]).map(o=>({option_id:o.id,option_label:o.label}))});
  }
  async function queueAnswer(action,choices=[]){
    const saved=window.GGShell.savedScreen();
    const row=saved.record.rows[0];
    if(!saved.valid()||!row||row.id!==circularId||row.done||row.revision_number!==state.row.circular_revision||
      Date.parse(row.deadline)<=Date.now())throw Error('Check the latest circular before responding.');
    await window.GGFlows.circular(row,action,choices);
    dirty=true;
    el.ackBtn.classList.add('hidden');
    el.submitResponseBtn.disabled=true;
    setMsg('Response saved. Waiting for confirmation.');
  }
  async function loadDetail(background=false) {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    const ward=window.GGShell.getActiveWard()?.studentId;
    if(ward)params.set('studentId',ward);
    const out = await window.GGShell.getJson(window.GGShell.api('/circulars/' + encodeURIComponent(circularId) + '?' + params.toString()));
    if(background&&(!window.GGShell.savedScreen()?.valid()||dirty))return;
    if (!out.ok) {
      if(out.denied)window.GGShell.invalidateLocalAccess(out.error);
      throw new Error(out.error || 'Unable to load circular detail');
    }
    renderRow(out.row || {});
    setMsg('');
  }

  function responseValueText(r) {
    const mode = String(r.response_mode || '-');
    if (mode === 'YES_NO') return r.yes_no_value === null || r.yes_no_value === undefined ? '-' : (r.yes_no_value ? 'Yes' : 'No');
    if (mode === 'SINGLE_SELECT') return String(r.selected_option_label || '-');
    if (mode === 'FREE_TEXT') return String(r.free_text_value || '-');
    if (mode === 'QUANTITY') return String(r.quantity_value ?? '-');
    if (mode === 'CONSENT') return r.consent_value === null || r.consent_value === undefined ? '-' : (r.consent_value ? 'Consent' : 'No Consent');
    if (Array.isArray(r.multi_select_labels) && r.multi_select_labels.length) return r.multi_select_labels.join(', ');
    return '-';
  }

  function renderTracking({rows=[],results=[],history=[]}={}){
    const host=document.getElementById('cdTracking');
    const pending=rows.filter(r=>!r.done).length;
    const headings=['Student or recipient','Section','Read','Acknowledged','Responded','Status'];
    const data=rows.map(r=>[r.label,r.section_name,fmtDate(r.read_at),fmtDate(r.acked_at),fmtDate(r.responded_at),r.done?'Complete':'Pending']);
    host.innerHTML='<p>'+rows.length+' recipients · '+rows.filter(r=>r.read_at).length+' read · '+pending+' pending</p>'+
      results.map(o=>'<p>'+esc(o.label)+' <progress value="'+o.votes+'" max="'+Math.max(1,rows.length,o.votes)+'"></progress> '+o.votes+'</p>').join('')+
      '<button class="pill" id="cdDownload">Download CSV</button> <button class="pill" id="cdPrint">Print</button>'+
      '<details><summary>Recipient progress and guardian receipts</summary><div class="table-wrap"><table><thead><tr>'+
      headings.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
      data.map((values,i)=>'<tr>'+values.map((v,j)=>'<td>'+esc(v)+(j?'':(rows[i].guardian_log||[]).map(g=>
        '<br><small>'+esc(g.name)+' · Read: '+esc(fmtDate(g.read))+' · Acknowledged: '+esc(fmtDate(g.ack))+'</small>').join(''))+'</td>').join('')+'</tr>').join('')+
      '</tbody></table></div></details><details><summary>History</summary>'+history.map(h=>'<p>'+esc(fmtDate(h.created_at))+' · '+esc(h.action)+' '+esc(h.title)+' '+esc(h.message)+'</p>').join('')+'</details>';
    document.getElementById('cdPrint').onclick=()=>{
      const progress=host.querySelector('details');
      const open=progress.open;
      progress.open=true;
      window.print();
      progress.open=open;
    };
    document.getElementById('cdDownload').onclick=()=>{
      const cell=v=>'"'+String(v??'').replace(/^\s*[=+@-]/,m=>"'"+m).replaceAll('"','""')+'"';
      const csv=[headings,...data,[],['Option','Votes'],...results.map(o=>[o.label,o.votes])].map(r=>r.map(cell).join(',')).join('\r\n');
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
      link.download='circular-progress.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    };
  }

  async function loadResponses() {
    if (!(el.responsesBody instanceof HTMLElement)) return;
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      page: String(state.responsesPage),
      pageSize: String(state.responsesPageSize)
    });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    const out = await window.GGShell.getJson(window.GGShell.api('/circulars/' + encodeURIComponent(circularId) + '/responses?' + params.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load responses');
    const rows = Array.isArray(out.rows) ? out.rows : [];
    renderTracking(out.tracking);
    state.responsesTotalPages = Number(out.totalPages || 1);
    if (!rows.length) {
      el.responsesBody.innerHTML = '<tr><td colspan="5">Individual answers are not shown here if the poll is anonymous or there are no responses.</td></tr>';
    } else {
      el.responsesBody.innerHTML = rows
        .map((r) =>
          '<tr>' +
          `<td>${esc(fmtDate(r.submitted_at || r.submittedAt))}</td>` +
          `<td>${esc(r.responder_name || '-')}${r.student_name?'<br>For '+esc(r.student_name):''}</td>` +
          `<td>${esc(r.responder_role || '-')}</td>` +
          `<td>${esc(r.response_mode || '-')}</td>` +
          `<td>${esc(responseValueText(r))}</td>` +
          '</tr>'
        )
        .join('');
    }
    if (el.responsesMeta instanceof HTMLElement) {
      el.responsesMeta.textContent = `Page ${state.responsesPage} of ${state.responsesTotalPages} • ${Number(out.total || 0)} response(s)`;
    }
    if (el.responsesPrevBtn instanceof HTMLButtonElement) el.responsesPrevBtn.disabled = state.responsesPage <= 1;
    if (el.responsesNextBtn instanceof HTMLButtonElement) el.responsesNextBtn.disabled = state.responsesPage >= state.responsesTotalPages;
    setResponsesMsg('Responses loaded.');
  }

  function bind() {
    if (el.backBtn instanceof HTMLButtonElement) {
      el.backBtn.addEventListener('click', () => {
        if (from === 'manage') {
          window.location.href = './manage_circulars.html';
          return;
        }
        window.location.href = './circulars_feed.html';
      });
    }
    if (el.ackBtn instanceof HTMLButtonElement) {
      el.ackBtn.addEventListener('click', async () => {
        el.ackBtn.disabled = true;
        try {
          if(localRow)return await queueAnswer('ack');
          const out = await window.GGShell.postJson(window.GGShell.api('/circulars/acknowledge'), {
            token: window.GGShell.getSessionToken(),
            institutionId: state.institutionId,
            circularId,studentId:window.GGShell.getActiveWard()?.studentId,revision:state.row.circular_revision
          });
          if (!out.ok) throw new Error(out.error || 'Unable to acknowledge');
          await loadDetail();
          setMsg('Acknowledged.');
        } catch (err) {
          setMsg(err instanceof Error ? err.message : 'Unable to acknowledge', true);
        } finally {
          el.ackBtn.disabled = false;
        }
      });
    }
    if (el.submitResponseBtn instanceof HTMLButtonElement) {
      el.submitResponseBtn.addEventListener('click', async () => {
        if (el.submitResponseBtn.disabled) return;
        try {
          const payload = readResponsePayload();
          if(localRow?.category==='POLL'&&['SINGLE_SELECT','MULTI_SELECT'].includes(payload.responseMode)&&!state.row.myResponse)
            return await queueAnswer(payload.responseMode,payload.multiSelectOptionIds||[payload.selectedOptionId]);
          if(localRow&&!window.GGShell.savedScreen()?.verified)throw Error('Connect to your school to confirm this response.');
          const out = await window.GGShell.postJson(window.GGShell.api('/circulars/response'), payload);
          if (!out.ok) throw new Error(out.error || 'Unable to submit response');
          await loadDetail();
          setResponseMsg('Response submitted.');
        } catch (err) {
          setResponseMsg(err instanceof Error ? err.message : 'Unable to submit response', true);
        }
      });
    }
    if (el.remindBtn instanceof HTMLButtonElement) {
      el.remindBtn.addEventListener('click', async () => {
        el.remindBtn.disabled = true;
        try {
          const out = await window.GGShell.postJson(window.GGShell.api('/circulars/remind'), {
            token: window.GGShell.getSessionToken(),
            institutionId: state.institutionId,
            circularId
          });
          if (!out.ok) throw new Error(out.error || 'Unable to send reminder');
          setMsg(`Reminder sent to ${Number(out.remindedCount || 0)} recipient(s).`);
        } catch (err) {
          setMsg(err instanceof Error ? err.message : 'Unable to send reminder', true);
        } finally {
          el.remindBtn.disabled = false;
        }
      });
    }
    if (el.viewResponsesBtn instanceof HTMLButtonElement && el.responsesWrap instanceof HTMLElement) {
      el.viewResponsesBtn.addEventListener('click', async () => {
        const hidden = el.responsesWrap.classList.toggle('hidden');
        if (!hidden) {
          state.responsesPage = 1;
          await loadResponses();
        }
      });
    }
    if (el.responsesPageSize instanceof HTMLSelectElement) {
      el.responsesPageSize.addEventListener('change', async () => {
        state.responsesPageSize = Number(el.responsesPageSize.value || 10);
        state.responsesPage = 1;
        await loadResponses();
      });
    }
    if (el.responsesPrevBtn instanceof HTMLButtonElement) {
      el.responsesPrevBtn.addEventListener('click', async () => {
        if (state.responsesPage <= 1) return;
        state.responsesPage -= 1;
        await loadResponses();
      });
    }
    if (el.responsesNextBtn instanceof HTMLButtonElement) {
      el.responsesNextBtn.addEventListener('click', async () => {
        if (state.responsesPage >= state.responsesTotalPages) return;
        state.responsesPage += 1;
        await loadResponses();
      });
    }
  }

  async function boot() {
    mount();
    bindEls();
    await window.GGShell.boot();
    const shell=window.GGShell,saved=shell.savedScreen?.();
    if(saved){
      state.institutionId=shell.getActiveProfile().tenantId;
      bind();
      paintRecord();
      if(!localRow)return setMsg('This circular is no longer available.',true);
      el.responseUi.addEventListener('input',()=>{dirty=true;});
      shell.collection?.()?.subscribe(paintRecord);
      el.content.dataset.circular=circularId;
      window.CircularTools.observe(el.content.parentElement,async id=>{
        if(saved.valid()&&id===circularId&&saved.record.rows[0])await window.GGFlows.circular(saved.record.rows[0],'read');
      });
      if(!saved.transport)shell.onVerified?.(()=>loadDetail(true));
      return;
    }
    if (!circularId) {
      setMsg('Circular id is required', true);
      return;
    }
    try {
      window.GGShell.setBusy(true, 'Circulars', 'Loading circular detail...');
      state.institutionId = String(q.get('institutionId')||(window.GGShell.getActiveProfile?.() || {}).institutionId || '');
      bind();
      await loadLookupsPermissions();
      await loadDetail();
      if (openResponsesOnLoad && state.row.managing && state.canAnalytics && el.responsesWrap instanceof HTMLElement) {
        el.responsesWrap.classList.remove('hidden');
        state.responsesPage = 1;
        await loadResponses();
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to load circular detail', true);
    } finally {
      window.GGShell.setBusy(false);
    }
  }

  boot();
})();
