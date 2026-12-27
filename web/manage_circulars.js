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

  function toDateTimeLocal(v) {
    const raw = String(v || '').trim();
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function fromDateTimeLocal(v) {
    const raw = String(v || '').trim();
    return raw ? new Date(raw).toISOString() : '';
  }

  function roleCheckboxId(roleCode) {
    return `mcRole_${String(roleCode || '').replace(/[^A-Za-z0-9_-]/g, '_')}`;
  }

  const el = {
    institution: document.getElementById('mcInstitution'),
    campus: document.getElementById('mcCampus'),
    status: document.getElementById('mcStatus'),
    type: document.getElementById('mcType'),
    search: document.getElementById('mcSearch'),
    loadBtn: document.getElementById('mcLoadBtn'),
    addBtn: document.getElementById('mcAddBtn'),
    pageSize: document.getElementById('mcPageSize'),
    prevBtn: document.getElementById('mcPrevBtn'),
    nextBtn: document.getElementById('mcNextBtn'),
    pageMeta: document.getElementById('mcPageMeta'),
    body: document.getElementById('mcBody'),
    msg: document.getElementById('mcMsg'),
    modal: document.getElementById('mcModal'),
    modalTitle: document.getElementById('mcModalTitle'),
    formMsg: document.getElementById('mcFormMsg'),
    circularId: document.getElementById('mcCircularId'),
    formInstitution: document.getElementById('mcFormInstitution'),
    formCampus: document.getElementById('mcFormCampus'),
    title: document.getElementById('mcTitle'),
    dueAt: document.getElementById('mcDueAt'),
    formType: document.getElementById('mcFormType'),
    priority: document.getElementById('mcPriority'),
    responseMode: document.getElementById('mcResponseMode'),
    responseOptionsWrap: document.getElementById('mcResponseOptionsWrap'),
    responseOptions: document.getElementById('mcResponseOptions'),
    formStatus: document.getElementById('mcFormStatus'),
    reqAck: document.getElementById('mcReqAck'),
    reqResponse: document.getElementById('mcReqResponse'),
    content: document.getElementById('mcContent'),
    roleChecks: document.getElementById('mcRoleChecks'),
    saveDraftBtn: document.getElementById('mcSaveDraftBtn'),
    saveBtn: document.getElementById('mcSaveBtn'),
    publishBtn: document.getElementById('mcPublishBtn'),
    closeBtn: document.getElementById('mcCloseBtn')
  };

  function modeNeedsOptions(mode) {
    const m = String(mode || '').toUpperCase();
    return m === 'SINGLE_SELECT' || m === 'MULTI_SELECT';
  }

  function isStructuredResponseMode(mode) {
    const m = String(mode || '').toUpperCase();
    return m === 'YES_NO' || m === 'SINGLE_SELECT' || m === 'MULTI_SELECT' || m === 'FREE_TEXT' || m === 'QUANTITY' || m === 'CONSENT';
  }

  function parseResponseOptionsText(raw) {
    return String(raw || '')
      .split('\n')
      .map((line) => String(line || '').trim())
      .filter(Boolean)
      .map((optionLabel, idx) => ({
        optionCode: `OPT_${String(idx + 1).padStart(2, '0')}`,
        optionLabel,
        sortOrder: idx + 1,
        isActive: true
      }));
  }

  function optionsToText(options) {
    if (!Array.isArray(options) || !options.length) return '';
    return options.map((o) => String(o.option_label || o.optionLabel || '').trim()).filter(Boolean).join('\n');
  }

  function pick(obj, ...keys) {
    for (const k of keys) {
      if (obj && Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== undefined && obj[k] !== null) return obj[k];
    }
    return '';
  }

  const field=name=>document.getElementById('mc'+name);
  const selected=name=>Array.from(field(name).selectedOptions,o=>o.value);
  const query=new URLSearchParams(location.search);
  function choices(name,rows,ids=[]){
    const select=field(name);
    select.replaceChildren();
    for(const r of rows)select.add(new Option(r.name,r.id,false,ids.includes(r.id)));
    for(const id of ids)if(!rows.some(r=>r.id===id))select.add(new Option('Saved recipient '+(select.length+1),id,false,true));
  }
  function audience(row={}){
    state.search=(state.search||0)+1;
    const campus=el.formCampus.value;
    const sections=row.section_ids||row.sections||[];
    choices('Sections',(state.editor.sections||[]).filter(s=>s.campus_id===campus),sections);
    choices('People',[],sections.length?row.learner_ids||row.learners:row.profiles||row.audience?.filter(a=>a.profile_id).map(a=>a.profile_id));
    renderRoleChecks(row.roles||deriveTargetRoles(row));
    field('GroupName').value=field('SearchPeople').value=field('Preset').value='';
    field('GroupName').disabled=!campus;
    field('Find').disabled=!campus;
  }
  function resetCampus(row){
    choices('Groups',[{id:'',name:'Choose a group'},...(state.editor.groups||[]).filter(g=>g.campus_id===el.formCampus.value).map(g=>({id:g.name,name:g.name}))]);
    audience(row);
  }
  function bindAudience(){
    field('PolicySave').onclick=async()=>{
      const policy={teacherApproval:field('Approval').checked,reminders:field('Reminder').checked};
      try{
        const out=await window.GGShell.postJson(window.GGShell.api('/circulars/publish'),{
          token:window.GGShell.getSessionToken(),institutionId:state.institutionId,policy});
        if(!out.ok)throw Error(out.error);
        state.editor.settings={teacher_approval:policy.teacherApproval,reminders:policy.reminders};
        setMsg('School settings saved.');
      }catch(e){setMsg(e.message,true);}
    };
    el.formCampus.onchange=()=>resetCampus();
    field('Groups').onchange=()=>audience(state.editor.groups.find(g=>g.name===field('Groups').value&&g.campus_id===el.formCampus.value));
    field('Sections').onchange=()=>{
      state.search++;
      choices('People',[]);
      if(selected('Sections').length)renderRoleChecks(['PARENT']);
    };
    field('Preset').onchange=event=>{
      const key=event.target.value;
      if(key)renderRoleChecks(state.roles.map(r=>r.roleCode).filter(role=>key==='all'||key===role||
        key==='staff'&&!/PARENT|STUDENT|TEACHER|COMPANY/.test(role)));
    };
    field('Find').onclick=async()=>{
      const seq=++state.search;
      try{
        const params=new URLSearchParams({token:window.GGShell.getSessionToken(),institutionId:state.institutionId,
          campusId:el.formCampus.value,directory:field('SearchPeople').value,sections:selected('Sections').join(',')});
        const out=await window.GGShell.getJson(window.GGShell.api('/circulars/lookups?'+params));
        if(seq!==state.search)return;
        if(!out.ok)throw Error(out.error);
        choices('People',out.directory||[],selected('People'));
        setFormMsg(out.directory?.length?'Select recipients below.':'No matches. Check your campus and section.');
      }catch(e){setFormMsg(e.message,true);}
    };
    field('PrivatePoll').onchange=syncResponseModeUi;
  }

  async function extraFields(){
    const sectionIds=selected('Sections'),people=selected('People'),roles=selectedRoleCodes();
    if(!roles.length&&!people.length)throw Error('Choose recipients first.');
    if(!sectionIds.length&&people.length&&roles.length)throw Error('Clear role selections to send only to individuals.');
    if(state.editor.teacher&&!sectionIds.length)throw Error('Choose your campus and assigned section.');
    const files=Array.from(field('Files').files);
    if(files.length>8||files.reduce((sum,f)=>sum+f.size,0)>12*1024*1024)throw Error('Choose up to 8 files totalling 12 MB.');
    return {revision:state.revision,sectionIds,learnerIds:sectionIds.length?people:[],targetProfileIds:sectionIds.length?[]:people,
      groupName:field('GroupName').value.trim(),sendAt:fromDateTimeLocal(field('SendAt').value)||undefined,
      expiresAt:fromDateTimeLocal(field('Expires').value)||undefined,pinned:field('Pin').checked,
      privatePoll:field('PrivatePoll').checked,bothGuardians:field('Both').checked,allowChanges:field('Changes').checked,
      files:await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject(Error('Cannot open attachment.'));
        reader.onload=()=>resolve({name:file.name,data:reader.result});
        reader.readAsDataURL(file);
      })))};
  }

  function syncResponseModeUi() {
    const type = el.formType instanceof HTMLSelectElement ? String(el.formType.value || '').toUpperCase() : 'INFORMATION';
    const mode = el.responseMode instanceof HTMLSelectElement ? el.responseMode.value : 'NONE';
    for(const [key,visible] of [['Both',mode==='CONSENT'],['PrivatePoll',modeNeedsOptions(mode)],['Changes',isStructuredResponseMode(mode)&&!field('PrivatePoll').checked]]){
      field(key).parentElement.hidden=!visible;
      if(!visible)field(key).checked=false;
    }
    el.reqAck.closest('label').hidden=mode!=='NONE';
    if(mode!=='NONE')el.reqAck.value=String(mode==='ACKNOWLEDGE');
    const show = type === 'POLL' || modeNeedsOptions(mode);
    if (el.responseOptionsWrap instanceof HTMLElement) el.responseOptionsWrap.classList.toggle('hidden', !show);
    if (!show && el.responseOptions instanceof HTMLTextAreaElement) el.responseOptions.value = '';
    if (type === 'POLL' && el.responseMode instanceof HTMLSelectElement && String(el.responseMode.value || '').toUpperCase() === 'NONE') {
      el.responseMode.value = 'SINGLE_SELECT';
    }
    const effectiveMode = el.responseMode instanceof HTMLSelectElement ? String(el.responseMode.value || '').toUpperCase() : String(mode || '').toUpperCase();
    if (el.reqResponse instanceof HTMLSelectElement) {
      if (show || isStructuredResponseMode(effectiveMode)) {
        el.reqResponse.value = 'true';
      } else if (effectiveMode === 'NONE' || effectiveMode === 'ACKNOWLEDGE') {
        el.reqResponse.value = 'false';
      }
    }
  }

  const state = {
    tab:query.get('tab')||'sent',institutionId: '',
    campusId: '',
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
    canManage: false,
    institutions: [],
    campuses: [],
    roles: [],
    rows: []
  };

  function setMsg(t, err) {
    if (!(el.msg instanceof HTMLElement)) return;
    el.msg.textContent = String(t || '');
    el.msg.style.color = err ? 'var(--message-error,#b42318)' : '';
  }

  function setFormMsg(t, err) {
    if (!(el.formMsg instanceof HTMLElement)) return;
    el.formMsg.textContent = String(t || '');
    el.formMsg.style.color = err ? 'var(--message-error,#b42318)' : '';
  }

  function fillSelect(selectEl, rows, allLabel, value) {
    if (!(selectEl instanceof HTMLSelectElement)) return;
    const opts = [];
    if (allLabel) opts.push(`<option value="">${esc(allLabel)}</option>`);
    for (const r of rows) opts.push(`<option value="${esc(r.id)}">${esc(r.name)}</option>`);
    selectEl.innerHTML = opts.join('');
    selectEl.value = value || '';
  }

  function renderRoleChecks(selected) {
    if (!(el.roleChecks instanceof HTMLElement)) return;
    const selectedSet = new Set(Array.isArray(selected) ? selected.map((x) => String(x || '').toUpperCase()) : []);
    el.roleChecks.innerHTML = state.roles
      .map((r) => {
        const id = roleCheckboxId(r.roleCode);
        const checked = selectedSet.has(String(r.roleCode || '').toUpperCase()) ? ' checked' : '';
        return `<label for="${esc(id)}"><input id="${esc(id)}" type="checkbox" data-role-code="${esc(r.roleCode)}"${checked} /><span>${esc(r.roleName || r.roleCode)}</span></label>`;
      })
      .join('');
  }

  function selectedRoleCodes() {
    if (!(el.roleChecks instanceof HTMLElement)) return [];
    return Array.from(el.roleChecks.querySelectorAll('input[data-role-code]'))
      .filter((x) => x instanceof HTMLInputElement && x.checked)
      .map((x) => String(x.getAttribute('data-role-code') || '').toUpperCase())
      .filter(Boolean);
  }

  function isResponseDriven(row) {
    const mode = String(pick(row || {}, 'responseMode', 'response_mode') || '').toUpperCase();
    return Boolean(pick(row || {}, 'requiresResponse', 'requires_response')) || (
      mode && mode !== 'NONE' && mode !== 'ACKNOWLEDGE'
    );
  }

  function responseSummaryHtml(row) {
    const audienceCount = Number(pick(row || {}, 'audienceCount', 'audience_count') || 0);
    const responseCount = Number(pick(row || {}, 'responseCount', 'response_count') || 0);
    const ackCount = Number(pick(row || {}, 'ackCount', 'ack_count') || 0);
    const summary = String(pick(row || {}, 'responseSummary', 'response_summary') || '').trim();
    if (isResponseDriven(row)) {
      const pending = Math.max(audienceCount - responseCount, 0);
      const headline = `Responses ${responseCount}${audienceCount ? ` / ${audienceCount}` : ''}`;
      const pendingText = audienceCount ? `Pending ${pending}` : '';
      return `${esc(headline)}${pendingText ? `<br/><small>${esc(pendingText)}</small>` : ''}${summary ? `<br/><small>${esc(summary)}</small>` : ''}`;
    }
    const requiresAck = Boolean(pick(row || {}, 'requiresAcknowledgement', 'requires_acknowledgement'));
    if (requiresAck) {
      const pending = Math.max(audienceCount - ackCount, 0);
      return `${esc(`Acknowledged ${ackCount}${audienceCount ? ` / ${audienceCount}` : ''}`)}${audienceCount ? `<br/><small>${esc(`Pending ${pending}`)}</small>` : ''}`;
    }
    return 'Read '+Number(row.readCount||0)+' / '+audienceCount;
  }

  function deriveTargetRoles(row) {
    const direct = pick(row || {}, 'targetRoles', 'target_roles');
    if (Array.isArray(direct) && direct.length) {
      return direct.map((x) => String(x || '').toUpperCase()).filter(Boolean);
    }
    const audience = pick(row || {}, 'audience');
    if (!Array.isArray(audience)) return [];
    return audience
      .filter((a) => String(a?.audience_type || a?.audienceType || '').toUpperCase() === 'ROLE')
      .map((a) => String(a?.role_code || a?.roleCode || '').toUpperCase())
      .filter(Boolean);
  }

  async function loadLookups() {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    const out = await window.GGShell.getJson(window.GGShell.api('/circulars/lookups?' + params.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load lookups');
    state.canManage = Boolean(out.canManage);
    state.editor=out.editor||{};
    field('Policy').hidden=!state.editor.admin;
    field('Approval').checked=!!state.editor.settings?.teacher_approval;
    field('Reminder').checked=!!state.editor.settings?.reminders;
    state.institutions = Array.isArray(out.institutions) ? out.institutions : [];
    state.campuses = Array.isArray(out.campuses) ? out.campuses : [];
    state.roles = Array.isArray(out.roles) ? out.roles : [];
    if (!state.institutionId) state.institutionId = String(out.institutionId || state.institutions[0]?.id || '');
    fillSelect(el.institution, state.institutions, '', state.institutionId);
    fillSelect(el.formInstitution, state.institutions, '', state.institutionId);
    fillSelect(el.campus, state.campuses, 'All Campuses', state.campusId);
    state.institutionId=window.GGShell.selectContext(el.institution);
    state.campusId=window.GGShell.selectContext(el.campus);
    window.GGShell.selectContext(el.formInstitution);
    fillSelect(el.formCampus, state.campuses, 'All Campuses', state.campusId);
    if (el.institution instanceof HTMLSelectElement) el.institution.disabled = state.institutions.length <= 1;
    if (el.formInstitution instanceof HTMLSelectElement) el.formInstitution.disabled = true;
    if (el.addBtn instanceof HTMLButtonElement) el.addBtn.disabled = !state.canManage;
  }

  async function loadRows() {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    if (state.campusId) params.set('campusId', state.campusId);
    if(['scheduled','approval','drafts'].includes(state.tab))params.set('bucket',state.tab);
    else if(el.status.value)params.set('status',el.status.value);
    if (el.type instanceof HTMLSelectElement && el.type.value) params.set('circularType', el.type.value);
    if (el.search instanceof HTMLInputElement && el.search.value.trim()) params.set('search', el.search.value.trim());
    params.set('page', String(state.page));
    params.set('pageSize', String(state.pageSize));
    const out = await window.GGShell.getJson(window.GGShell.api('/circulars?' + params.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load circulars');

    state.total = Number(out.total || 0);
    state.totalPages = Number(out.totalPages || 1);
    state.canManage = Boolean(out.canManage);
    state.rows = Array.isArray(out.rows) ? out.rows : [];

    if (!(el.body instanceof HTMLElement)) return;
    if (!state.rows.length) {
      el.body.innerHTML = '<tr><td colspan="8">No circulars found.</td></tr>';
    } else {
      el.body.innerHTML = state.rows.map((r) => {
        const id = String(r.circularId || '');
        const openHref = `./circular_detail.html?id=${encodeURIComponent(id)}&institutionId=${encodeURIComponent(r.institutionId||state.institutionId)}&from=manage`;
        const responsesHref = `./circular_detail.html?id=${encodeURIComponent(id)}&institutionId=${encodeURIComponent(r.institutionId||state.institutionId)}&from=manage&showResponses=1`;
        const editBtn = state.canManage && r.status==='DRAFT'&&!r.collection ? `<button type="button" class="pill" data-action="edit" data-id="${esc(id)}">Modify</button>` : '';
        const publishBtn = state.canManage && r.status==='DRAFT'&&!r.collection&&!r.scheduled&&(!r.awaitingApproval||state.editor.leader)
          ? `<button type="button" class="pill" data-action="publish" data-id="${esc(id)}">${r.awaitingApproval?"Approve":state.editor.teacher&&state.editor.settings.teacher_approval?"Request approval":"Publish"}</button>`
          : '';
        const responsesBtn = `<a class="pill" href="${responsesHref}">Tracking</a>`;
        return '<tr>' +
          `<td>${esc(fmtDate(r.dueAt))}</td>` +
          `<td><strong>${esc(r.title)}</strong><br/><small>${esc(r.campusName || '')}</small></td>` +
          `<td>${esc(r.circularType)}</td>` +
          `<td>${esc(r.priorityLevel)}</td>` +
          `<td>${r.awaitingApproval?'Awaiting approval':r.scheduled?'Scheduled '+esc(fmtDate(r.sendAt)):esc(r.status)}</td>` +
          `<td>${Number(r.audienceCount || 0)}</td>` +
          `<td>${responseSummaryHtml(r)}</td>` +
          `<td>${esc(r.createdByName || '-')}</td>` +
          `<td><a class="pill" href="${openHref}">Open</a> ${responsesBtn} ${editBtn} ${publishBtn} <button class="pill" data-action="copy" data-id="${esc(id)}">Copy</button>
          ${r.status==='ARCHIVED'||r.collection?'':'<button class="pill" data-action="withdraw" data-id="'+esc(id)+'">Withdraw</button>'}</td>` +
          '</tr>';
      }).join('');
    }

    if (el.pageMeta instanceof HTMLElement) {
      el.pageMeta.textContent = `Page ${state.page} of ${state.totalPages} • ${state.total} record(s)`;
    }
    if (el.prevBtn instanceof HTMLButtonElement) el.prevBtn.disabled = state.page <= 1;
    if (el.nextBtn instanceof HTMLButtonElement) el.nextBtn.disabled = state.page >= state.totalPages;
    setMsg('');
  }

  function openModal(row) {
    if (!(el.modal instanceof HTMLElement)) return;
    const r = row || {};
    if (el.modalTitle instanceof HTMLElement) el.modalTitle.textContent = row ? 'Modify Circular' : 'Add Circular';
    if (el.circularId instanceof HTMLInputElement) el.circularId.value = row ? String(pick(r, 'circularId', 'circular_id')) : '';
    if (el.formInstitution instanceof HTMLSelectElement) el.formInstitution.value = String(pick(r, 'institutionId', 'institution_id') || state.institutionId || '');
    if (el.formCampus instanceof HTMLSelectElement) el.formCampus.value = String(pick(r, 'campusId', 'campus_id') || state.campusId || '');
    if (el.title instanceof HTMLInputElement) el.title.value = String(pick(r, 'title'));
    if (el.dueAt instanceof HTMLInputElement) el.dueAt.value = toDateTimeLocal(pick(r, 'dueAt', 'due_at'));
    if (el.formType instanceof HTMLSelectElement) el.formType.value = String(pick(r, 'circularType', 'circular_type') || 'INFORMATION');
    if (el.priority instanceof HTMLSelectElement) el.priority.value = String(pick(r, 'priorityLevel', 'priority_level') || 'NORMAL');
    if (el.responseMode instanceof HTMLSelectElement) el.responseMode.value = String(pick(r, 'responseMode', 'response_mode') || 'NONE');
    if (el.formStatus instanceof HTMLSelectElement) el.formStatus.value = String(pick(r, 'status') || 'DRAFT');
    if (el.reqAck instanceof HTMLSelectElement) el.reqAck.value = String(Boolean(pick(r, 'requiresAcknowledgement', 'requires_acknowledgement')));
    if (el.reqResponse instanceof HTMLSelectElement) el.reqResponse.value = String(Boolean(pick(r, 'requiresResponse', 'requires_response')));
    if (el.content instanceof HTMLTextAreaElement) el.content.value = String(pick(r, 'contentText', 'content_text'));
    if (el.responseOptions instanceof HTMLTextAreaElement) {
      el.responseOptions.value = optionsToText(pick(r, 'responseOptions', 'response_options') || []);
    }
    state.revision=r.circular_revision;
    field('SendAt').value=toDateTimeLocal(r.send_at);
    field('Expires').value=toDateTimeLocal(r.expires_at);
    field('Files').value='';
    field('Existing').textContent=(r.attachments||[]).map(a=>a.file_name).join(', ');
    for(const [key,col] of Object.entries({Pin:'pinned',PrivatePoll:'private_poll',Both:'both_guardians',Changes:'allow_changes'}))field(key).checked=!!r[col];
    el.publishBtn.textContent=state.editor.teacher&&state.editor.settings?.teacher_approval?'Request approval':'Publish / schedule';
    const host=document.createElement('div');
    field('Private').replaceChildren(host);
    if(!row)state.dispose=window.CircularTools.draft(host,state.institutionId,[el.title,el.content]).catch(()=>null);
    resetCampus(r);
    syncResponseModeUi();
    setFormMsg('');
    el.modal.classList.remove('hidden');
  }

  function closeModal() {
    state.search++;
    state.dispose?.then(stop=>stop?.(false));
    state.dispose=null;
    field('Private').replaceChildren();
    if (el.modal instanceof HTMLElement) el.modal.classList.add('hidden');
  }

  async function upsert(statusOverride) {
    if (!state.canManage) throw new Error('Not allowed to manage circulars');
    const circularIdValue = el.circularId instanceof HTMLInputElement ? el.circularId.value.trim() : '';
    const institutionIdValue = el.formInstitution instanceof HTMLSelectElement ? el.formInstitution.value.trim() : state.institutionId;
    const campusIdValue = el.formCampus instanceof HTMLSelectElement ? el.formCampus.value.trim() : '';
    const dueAtValue = fromDateTimeLocal(el.dueAt instanceof HTMLInputElement ? el.dueAt.value : '');
    const payload = {
      token: window.GGShell.getSessionToken(),
      ...(circularIdValue ? { circularId: circularIdValue } : {}),
      institutionId: institutionIdValue,
      ...(campusIdValue ? { campusId: campusIdValue } : {}),
      title: el.title instanceof HTMLInputElement ? el.title.value.trim() : '',
      contentText: el.content instanceof HTMLTextAreaElement ? el.content.value : '',
      circularType: el.formType instanceof HTMLSelectElement ? el.formType.value : 'INFORMATION',
      priorityLevel: el.priority instanceof HTMLSelectElement ? el.priority.value : 'NORMAL',
      responseMode: el.responseMode instanceof HTMLSelectElement ? el.responseMode.value : 'NONE',
      ...(dueAtValue ? { dueAt: dueAtValue } : {}),
      requiresAcknowledgement: el.reqAck instanceof HTMLSelectElement ? el.reqAck.value === 'true' : false,
      requiresResponse: el.reqResponse instanceof HTMLSelectElement ? el.reqResponse.value === 'true' : false,
      targetRoles: selectedRoleCodes(), ...await extraFields(),
      status: statusOverride || (el.formStatus instanceof HTMLSelectElement ? el.formStatus.value : 'DRAFT')
    };
    if (String(payload.circularType || '').toUpperCase() === 'POLL' && String(payload.responseMode || '').toUpperCase() === 'NONE') {
      payload.responseMode = 'SINGLE_SELECT';
    }
    if (isStructuredResponseMode(payload.responseMode)) {
      payload.requiresResponse = true;
    } else if (String(payload.responseMode || '').toUpperCase() === 'NONE' || String(payload.responseMode || '').toUpperCase() === 'ACKNOWLEDGE') {
      payload.requiresResponse = false;
    }
    if (modeNeedsOptions(payload.responseMode)) {
      const options = parseResponseOptionsText(el.responseOptions instanceof HTMLTextAreaElement ? el.responseOptions.value : '');
      if (options.length < 2) throw new Error('Please add at least two response options');
      payload.responseOptions = options;
    }
    if (!payload.title) throw new Error('Title is required');
    const out = await window.GGShell.postJson(window.GGShell.api('/circulars/upsert'), payload);
    if (!out.ok) throw new Error(out.error || 'Unable to save circular');
    state.dispose?.then(stop=>stop?.(true));state.dispose=null;
    return out;
  }

  async function publish(circularId,withdraw) {
    const out = await window.GGShell.postJson(window.GGShell.api('/circulars/publish'), {
      token: window.GGShell.getSessionToken(),
      institutionId: state.institutionId,
      circularId,withdraw,revision:state.rows.find(r=>r.circularId===circularId)?.revision
    });
    if (!out.ok) throw new Error(out.error || 'Unable to publish circular');
    return out;
  }

  function bind() {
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
    if (el.pageSize instanceof HTMLSelectElement) {
      el.pageSize.addEventListener('change', () => {
        state.pageSize = Number(el.pageSize.value || 10);
        state.page = 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load circulars', true));
      });
    }
    if (el.loadBtn instanceof HTMLButtonElement) {
      el.loadBtn.addEventListener('click', () => {
        state.campusId = el.campus instanceof HTMLSelectElement ? el.campus.value : '';
        state.page = 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load circulars', true));
      });
    }
    if (el.addBtn instanceof HTMLButtonElement) {
      el.addBtn.addEventListener('click', () => {
        if (!state.canManage) return;
        openModal(null);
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
    if (el.closeBtn instanceof HTMLButtonElement) el.closeBtn.addEventListener('click', closeModal);
    if (el.saveDraftBtn instanceof HTMLButtonElement) {
      el.saveDraftBtn.addEventListener('click', async () => {
        try {
          el.publishBtn.disabled=el.saveDraftBtn.disabled=true;
          await upsert('DRAFT');
          closeModal();
          await loadRows();
          setMsg('Circular saved as draft.');
        } catch (err) {
          setFormMsg(err instanceof Error ? err.message : 'Unable to save draft', true);
        } finally {el.publishBtn.disabled=el.saveDraftBtn.disabled=false;}
      });
    }
    if (el.saveBtn instanceof HTMLButtonElement) {
      el.saveBtn.addEventListener('click', async () => {
        try {
          await upsert();
          closeModal();
          await loadRows();
          setMsg('Circular saved.');
        } catch (err) {
          setFormMsg(err instanceof Error ? err.message : 'Unable to save circular', true);
        }
      });
    }
    if (el.publishBtn instanceof HTMLButtonElement) {
      el.publishBtn.addEventListener('click', async () => {
        try {
          el.publishBtn.disabled=el.saveDraftBtn.disabled=true;
          const out = await upsert('PUBLISHED');
          closeModal();
          await loadRows();
          setMsg(out.notification||'Circular saved.');
        } catch (err) {
          setFormMsg(err instanceof Error ? err.message : 'Unable to publish circular', true);
        } finally {el.publishBtn.disabled=el.saveDraftBtn.disabled=false;}
      });
    }
    if (el.body instanceof HTMLElement) {
      el.body.addEventListener('click', async (ev) => {
        const btn = ev.target instanceof HTMLElement ? ev.target.closest('button[data-action]') : null;
        if (!btn) return;
        const action = btn.getAttribute('data-action') || '';
        const circularId = btn.getAttribute('data-id') || '';
        if (!circularId) return;
        if (action === 'edit'||action==='copy') {
          const row = state.rows.find((x) => String(x.circularId || x.circular_id || '') === circularId) || null;
          const institutionIdForDetail = String(
            pick(row || {}, 'institutionId', 'institution_id') || state.institutionId || ''
          );
          try {
            const detailParams = new URLSearchParams({ token: window.GGShell.getSessionToken() });
            if (institutionIdForDetail) detailParams.set('institutionId', institutionIdForDetail);
            const out = await window.GGShell.getJson(
              window.GGShell.api('/circulars/' + encodeURIComponent(circularId) + '?' + detailParams.toString())
            );
            if(!out.ok||!out.row)throw Error(out.error||'Unable to load circular');
            const r=out.row;
            openModal(action==='copy'?{title:r.title,content_text:r.content_text,circular_type:r.circular_type,
              response_mode:r.response_mode,responseOptions:r.responseOptions,requires_acknowledgement:r.requires_acknowledgement,
              private_poll:r.private_poll,both_guardians:r.both_guardians}:r);
          }catch(e){setMsg(e.message,true);}
          return;
        }
        if (action==='publish'||action==='withdraw') {
          if(action==='withdraw'&&!confirm('Withdraw this circular from recipients?'))return;
          btn.setAttribute('disabled', 'disabled');
          try {
            const out = await publish(circularId,action==='withdraw');
            await loadRows();
            setMsg(out.notification ? out.notification : 'Circular published.');
          } catch (err) {
            setMsg(err instanceof Error ? err.message : 'Unable to publish circular', true);
          } finally {
            btn.removeAttribute('disabled');
          }
        }
      });
    }
    if (el.modal instanceof HTMLElement) {
      el.modal.addEventListener('click', (ev) => {
        if (ev.target === el.modal) closeModal();
      });
    }
    if (el.responseMode instanceof HTMLSelectElement) {
      el.responseMode.addEventListener('change', syncResponseModeUi);
    }
    if (el.formType instanceof HTMLSelectElement && el.responseMode instanceof HTMLSelectElement) {
      el.formType.addEventListener('change', () => {
        const type = String(el.formType.value || '').toUpperCase();
        el.responseMode.value=({ACKNOWLEDGEMENT:'ACKNOWLEDGE',POLL:'SINGLE_SELECT',REGISTRATION:'YES_NO',CONSENT:'CONSENT',FEEDBACK:'FREE_TEXT',QUANTITY:'QUANTITY'})[type]||'NONE';
        el.reqAck.value=String(type==='ACKNOWLEDGEMENT');
        if(type==='CONSENT')renderRoleChecks(['PARENT']);
        syncResponseModeUi();
      });
    }
  }

  function mount() {
    window.GGShell.mountPage({
      title: 'Manage Circulars',
      activeNav: 'manage_circulars',
      includeContextPanel: false,
      contentHtml:
        window.GGShell.templates.adminTableCard({
          heading: 'Circular Management',
          addBtnId: 'mcAddBtn',
          addBtnLabel: 'Add Circular',
          filtersHtml:
            '<label><span>Institution</span><select id="mcInstitution"></select></label>' +
            '<label><span>Campus</span><select id="mcCampus"></select></label>' +
            '<label><span>Status</span><select id="mcStatus"><option value="">All</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="ARCHIVED">Archived</option></select></label>' +
            '<label><span>Type</span><select id="mcType"><option value="">All</option><option value="INFORMATION">Information</option><option value="ACKNOWLEDGEMENT">Acknowledgement</option><option value="CONSENT">Consent</option><option value="POLL">Poll</option><option value="REGISTRATION">Registration</option><option value="FEEDBACK">Feedback</option><option value="QUANTITY">Quantity</option></select></label>' +
            '<label><span>Search</span><input id="mcSearch" placeholder="Search title/content" /></label>' +
            '<button id="mcLoadBtn" type="button" class="pill">Load</button>' +
            '<select id="mcPageSize" class="table-page-size-select" aria-label="Page Size"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select>' +
            '<button id="mcPrevBtn" type="button" class="pill">Prev</button>' +
            '<button id="mcNextBtn" type="button" class="pill">Next</button>',
          pageMetaId: 'mcPageMeta',
          tableHeadHtml:
            '<tr><th>Due</th><th>Title</th><th>Type</th><th>Priority</th><th>Status</th><th>Audience</th><th>Responses</th><th>Created By</th><th>Actions</th></tr>',
          tableBodyId: 'mcBody',
          statusId: 'mcMsg'
        }) +
        `<details id="mcPolicy" class="dash-card" hidden><summary>School settings</summary><div class="mc-flags">
          <label><input id="mcApproval" type="checkbox">Require approval for teacher circulars</label>
          <label><input id="mcReminder" type="checkbox">Remind pending recipients three hours before the deadline for new circulars</label>
          <button class="pill" id="mcPolicySave" type="button">Save settings</button></div></details>` +
        window.GGShell.templates.adminModal({
          id: 'mcModal',
          titleId: 'mcModalTitle',
          title: 'Add Circular',
          bodyHtml:
            '<input id="mcCircularId" type="hidden" />' +
            '<div class="admin-form-grid circular-form-grid">' +
            '<label><span>Institution *</span><select id="mcFormInstitution"></select></label>' +
            '<label><span>Campus</span><select id="mcFormCampus"></select></label>' +
            '<label><span>Title *</span><input id="mcTitle" maxlength="200" placeholder="Circular title" /></label>' +
            '<label><span>Due At</span><input id="mcDueAt" type="datetime-local" /></label>' +
            '<label><span>Type</span><select id="mcFormType"><option value="INFORMATION">Information</option><option value="ACKNOWLEDGEMENT">Acknowledgement</option><option value="CONSENT">Consent</option><option value="POLL">Poll</option><option value="REGISTRATION">Registration</option><option value="FEEDBACK">Feedback</option><option value="QUANTITY">Quantity</option></select></label>' +
            '<label><span>Priority</span><select id="mcPriority"><option value="NORMAL">Normal</option><option value="LOW">Low</option><option value="HIGH">High</option><option value="URGENT">Urgent</option></select></label>' +
            '<label><span>Response Mode</span><select id="mcResponseMode"><option value="NONE">None</option><option value="ACKNOWLEDGE">Acknowledge</option><option value="YES_NO">Yes/No</option><option value="SINGLE_SELECT">Single Select</option><option value="MULTI_SELECT">Multi Select</option><option value="FREE_TEXT">Free Text</option><option value="QUANTITY">Quantity</option><option value="CONSENT">Consent</option></select></label>' +
            '<label><span>Status</span><select id="mcFormStatus"><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="ARCHIVED">Archived</option></select></label>' +
            '<label><span>Requires Acknowledgement</span><select id="mcReqAck"><option value="false">No</option><option value="true">Yes</option></select></label>' +
            '<label><span>Requires Response</span><select id="mcReqResponse"><option value="false">No</option><option value="true">Yes</option></select></label>' +
            '<label id="mcResponseOptionsWrap" class="full-width hidden"><span>Poll / Answer Options *</span><textarea id="mcResponseOptions" rows="5" placeholder="One option per line&#10;Example:&#10;Yes&#10;No&#10;Need more information"></textarea></label>' +
            '<label class="full-width"><span>Message *</span><textarea id="mcContent" rows="6" placeholder="Circular content"></textarea></label>' +
            `<div class="full-width" id="mcPrivate"></div>
<label>Send later<input type="datetime-local" id="mcSendAt"></label>
<label>Visible until<input type="datetime-local" id="mcExpires"></label>
<label>Attachments<input type="file" multiple id="mcFiles" accept="application/pdf,image/jpeg,image/png,image/webp,audio/mpeg,video/mp4"><small id="mcExisting"></small></label>
<div class="mc-flags">
<label><input type="checkbox" id="mcPin">Pin at top</label>
<label><input type="checkbox" id="mcBoth">Require each guardian’s consent</label>
<label><input type="checkbox" id="mcPrivatePoll">Anonymous answers (participation tracked)</label>
<label><input type="checkbox" id="mcChanges">Allow changes before closing</label>
</div>
<label>Saved audience<select id="mcGroups"></select></label>
<label>Save audience as<input id="mcGroupName" maxlength="60"></label>
<label>Classes and sections<select multiple id="mcSections"></select></label>
<label>Find people by name<input id="mcSearchPeople" maxlength="100"><button class="pill" type="button" id="mcFind">Find people</button></label>
<label class="full-width">Individual recipients (select a section to find students)<select multiple id="mcPeople"></select></label>
<label>Choose roles<select id="mcPreset"><option value="">Custom</option><option value="all">All roles</option><option value="PARENT">Parents</option><option value="STUDENT">Students</option><option value="TEACHER">Teachers</option><option value="staff">Non-teaching staff</option><option value="clear">Clear roles</option></select></label>` +
            '<div class="full-width"><span style="font-weight:700;">Audience Roles</span><div id="mcRoleChecks" class="notification-list"></div></div>' +
            '</div>' +
            '<p id="mcFormMsg" class="msg"></p>',
          actionsHtml:
            '<button id="mcSaveDraftBtn" type="button" class="pill">Save Draft</button>' +
            '<button id="mcSaveBtn" type="button" class="pill">Save</button>' +
            '<button id="mcPublishBtn" type="button" class="pill">Publish</button>' +
            '<button id="mcCloseBtn" type="button" class="pill">Close</button>'
        })
    });
    document.body.classList.add('masters-page');
  }

  function bindEls() {
    el.institution = document.getElementById('mcInstitution');
    el.campus = document.getElementById('mcCampus');
    el.status = document.getElementById('mcStatus');
    el.type = document.getElementById('mcType');
    el.search = document.getElementById('mcSearch');
    el.loadBtn = document.getElementById('mcLoadBtn');
    el.addBtn = document.getElementById('mcAddBtn');
    el.pageSize = document.getElementById('mcPageSize');
    el.prevBtn = document.getElementById('mcPrevBtn');
    el.nextBtn = document.getElementById('mcNextBtn');
    el.pageMeta = document.getElementById('mcPageMeta');
    el.body = document.getElementById('mcBody');
    el.msg = document.getElementById('mcMsg');
    el.modal = document.getElementById('mcModal');
    el.modalTitle = document.getElementById('mcModalTitle');
    el.formMsg = document.getElementById('mcFormMsg');
    el.circularId = document.getElementById('mcCircularId');
    el.formInstitution = document.getElementById('mcFormInstitution');
    el.formCampus = document.getElementById('mcFormCampus');
    el.title = document.getElementById('mcTitle');
    el.dueAt = document.getElementById('mcDueAt');
    el.formType = document.getElementById('mcFormType');
    el.priority = document.getElementById('mcPriority');
    el.responseMode = document.getElementById('mcResponseMode');
    el.responseOptionsWrap = document.getElementById('mcResponseOptionsWrap');
    el.responseOptions = document.getElementById('mcResponseOptions');
    el.formStatus = document.getElementById('mcFormStatus');
    el.reqAck = document.getElementById('mcReqAck');
    el.reqResponse = document.getElementById('mcReqResponse');
    el.content = document.getElementById('mcContent');
    el.roleChecks = document.getElementById('mcRoleChecks');
    el.saveDraftBtn = document.getElementById('mcSaveDraftBtn');
    el.saveBtn = document.getElementById('mcSaveBtn');
    el.publishBtn = document.getElementById('mcPublishBtn');
    el.closeBtn = document.getElementById('mcCloseBtn');
  }

  async function boot() {
    mount();
    bindEls();
    try {
      await window.GGShell.boot();
      window.GGShell.setBusy(true, 'Circulars', 'Loading circular management...');
      state.institutionId = window.GGShell.getActiveProfile()?.institutionId||window.GGShell.getActiveProfile()?.tenantId||window.GGShell.getCurrentContext?.()?.institutionId||'';
      window.CircularTools.tabs(state.tab);
      el.status.value='PUBLISHED';
      el.status.closest('label').hidden=state.tab!=='sent';
      el.formStatus.closest('label').hidden=el.reqResponse.closest('label').hidden=el.saveBtn.hidden=true;
      bindAudience();
      bind();
      await loadLookups();
      if(query.has('new')&&state.canManage)openModal(null);
      await loadRows();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to load circular management', true);
    } finally {
      window.GGShell.setBusy(false);
    }
  }

  boot();
})();
