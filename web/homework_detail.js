(function () {
  'use strict';

  const READ_ONLY_REASON = 'View-only access. You cannot add attachments.';
  const params = new URLSearchParams(window.location.search);
  const homeworkId = String(params.get('id') || '').trim();
  const fromParentView = String(params.get('from') || '').trim().toLowerCase() === 'parent';

  window.GGShell.mountPage({
    title: 'Homework Detail',
    activeNav: fromParentView ? 'homework_parent' : 'manage_homework',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card news-item hw-reader">' +
        '<div class="dash-card-head hw-top">' +
          '<button id="hwBackBtn" type="button" class="pill">Back to Homework</button>' +
          '<button id="hwAttachmentOpenBtn" type="button" class="pill">Add Attachment</button>' +
        '</div>' +
        '<div id="hwParentView" class="hwd-parent-view hidden">' +
          '<section id="hwParentSummary" class="hwd-parent-summary"></section>' +
          '<section class="hw-files">' +
            '<h3>Attachments</h3>' +
            '<div id="hwParentAttachments" class="hwd-parent-attachments"></div>' +
          '</section>' +
        '</div>' +
        '<div id="hwDetailHead"></div>' +
        '<h3 id="hwAttachmentsHeading">Attachments</h3>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Name</th><th>Type</th><th>Size</th><th>Added On</th><th>Open</th></tr></thead><tbody id="hwAttachmentBody"></tbody></table></div>' +
        '<section id="hwProgress" aria-live="polite"></section>' +
        '<h3 id="hwSubmissionsHeading">Submissions</h3>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Student</th><th>Admission</th><th>Status</th><th>Type</th><th>Submitted At</th><th>Marks</th><th>Answer</th></tr></thead><tbody id="hwSubmissionBody"></tbody></table></div>' +
        '<h3 id="hwReadHeading">Read Tracking</h3>' +
        '<p id="hwReadSummary" class="msg">-</p>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Reader</th><th>Read At</th></tr></thead><tbody id="hwReadBody"></tbody></table></div>' +
        '<p id="hwDetailStatus" class="msg"></p>' +
      '</article>' +
      window.GGShell.templates.adminModal({
        id: 'hwAttachmentModal',
        titleId: 'hwAttachmentModalTitle',
        title: 'Add Homework Attachment',
        bodyHtml:
          '<div class="admin-form-grid masters-form-grid">' +
            '<label><span>File Name *</span><input id="hwaFileName" maxlength="240" placeholder="e.g. worksheet-1.pdf" /></label>' +
            '<label><span>Choose file</span><input id="hwNewFile" type="file" accept="application/pdf,image/*,video/mp4,audio/mpeg"></label>' +
            '<label><span>Or add a secure link</span><input id="hwaFileUrl" type="url" maxlength="1000" placeholder="https://..."></label>' +
          '</div>' +
          '<p id="hwaStatus" class="msg"></p>',
        saveBtnId: 'hwaSaveBtn',
        closeBtnId: 'hwaCloseBtn'
      })
  });

  document.body.classList.add('masters-page');

  const el = {
    backBtn: document.getElementById('hwBackBtn'),
    attachmentOpenBtn: document.getElementById('hwAttachmentOpenBtn'),
    parentView: document.getElementById('hwParentView'),
    parentSummary: document.getElementById('hwParentSummary'),
    parentAttachments: document.getElementById('hwParentAttachments'),
    detailHead: document.getElementById('hwDetailHead'),
    submissionsHeading: document.getElementById('hwSubmissionsHeading'),
    readHeading: document.getElementById('hwReadHeading'),
    readSummary: document.getElementById('hwReadSummary'),
    attachmentBody: document.getElementById('hwAttachmentBody'),
    submissionBody: document.getElementById('hwSubmissionBody'),
    readBody: document.getElementById('hwReadBody'),
    status: document.getElementById('hwDetailStatus'),
    attachmentModal: document.getElementById('hwAttachmentModal'),
    attachmentModalTitle: document.getElementById('hwAttachmentModalTitle'),
    attachmentSaveBtn: document.getElementById('hwaSaveBtn'),
    attachmentCloseBtn: document.getElementById('hwaCloseBtn'),
    attachmentStatus: document.getElementById('hwaStatus'),
    fileName: document.getElementById('hwaFileName'),
    fileType: document.getElementById('hwaFileType'),
    mimeType: document.getElementById('hwaMimeType'),
    fileUrl: document.getElementById('hwaFileUrl'),
    fileKey: document.getElementById('hwaFileKey'),
    storageProvider: document.getElementById('hwaStorageProvider'),
    bucketName: document.getElementById('hwaBucketName'),
    versionId: document.getElementById('hwaVersionId'),
    dataUrl: document.getElementById('hwaDataUrl')
  };

  const state = {
    institutionId: '',
    canManage: false,
    viewerType: 'GENERAL',
    scopedToWards: false
  };

  function isParentReadOnlyView() {
    return fromParentView || state.scopedToWards || state.viewerType === 'PARENT' || state.viewerType === 'STUDENT';
  }

  function setStatus(text, isError) {
    if (!(el.status instanceof HTMLElement)) return;
    el.status.textContent = String(text || '');
    el.status.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setAttachmentStatus(text, isError) {
    if (!(el.attachmentStatus instanceof HTMLElement)) return;
    el.attachmentStatus.textContent = String(text || '');
    el.attachmentStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtDate(v) {
    const t = String(v || '').trim();
    if (!t) return '-';
    const d = new Date(t);
    if (Number.isNaN(d.getTime())) return t;
    return d.toLocaleString(undefined,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  }

  function fmtSize(bytes) {
    const n = Number(bytes || 0);
    if (!Number.isFinite(n) || n <= 0) return '-';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function normalizeBaseUrl(value) {
    return String(value || '').replace(/\/+$/, '');
  }

  function resolveAttachmentUrl(raw) {
    const v = String(raw || '').trim();
    if (!v) return '';
    if (/^(https?:)?\/\//i.test(v) || /^data:/i.test(v) || /^blob:/i.test(v)) return v;
    const base = normalizeBaseUrl((window.GG_CONFIG && window.GG_CONFIG.API_ROOT) || '');
    if (!base) return v;
    if (v.startsWith('/')) return `${base}${v}`;
    return `${base}/${v}`;
  }

  function dueToneClass(value) {
    const t = String(value || '').trim();
    if (!t) return 'is-normal';
    const d = new Date(t);
    if (Number.isNaN(d.getTime())) return 'is-normal';
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const due = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    if (due < today) return 'is-overdue';
    if (due === today) return 'is-today';
    const tomorrow = today + (24 * 60 * 60 * 1000);
    if (due === tomorrow) return 'is-tomorrow';
    return 'is-normal';
  }

  function renderHeader(h) {
    const family=isParentReadOnlyView();
    const host=family?el.parentSummary:el.detailHead;
    (family?el.detailHead:el.parentSummary).replaceChildren();
    const tone=h.submission_mode==='PRACTICE'?'is-normal':dueToneClass(h.due_at);
    const deadline=h.due_at?'Due '+fmtDate(h.due_at):'No deadline';
    const meta=[h.course_name,h.section_name,h.campus_name,h.assigned_by&&'Assigned by '+h.assigned_by,
      h.assigned_at&&fmtDate(h.assigned_at)].filter(Boolean);
    const facts=[
      ['Type',h.assignment_type],['Difficulty',h.difficulty_level],
      ['Estimated time',h.estimated_time_minutes!=null?h.estimated_time_minutes+' min':null],
      ['Max marks',h.max_marks],
      ...(family?[]:[['Academic year',h.academic_year_name],['Primary language',h.content_language_code||'en-IN'],['Secondary language',h.secondary_language_code]])
    ].filter(([,value])=>value!=null&&value!=='');
    host.innerHTML=`
      <div class="news-line">
        <span class="news-kind">${escapeHtml(h.subject_name||'Homework')}</span>
        ${h.status&&(!family||h.status==='CLOSED')?`<span>${escapeHtml(h.status)}</span>`:''}
        <span class="hw-deadline ${tone}">${escapeHtml(deadline)}</span>
      </div>
      <h2 dir="auto">${escapeHtml(h.title||'Homework')}</h2>
      <div class="hw-byline">${meta.map(escapeHtml).join(' · ')}</div>
      ${h.description?`<p class="news-copy" dir="auto">${escapeHtml(h.description)}</p>`:''}
      ${facts.length?`<dl class="hw-facts">${facts.map(([name,value])=>`<div><dt>${name}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>`:''}`;
  }

  function renderParentCard(attachments) {
    const list = Array.isArray(attachments) ? attachments : [];
    el.parentAttachments.parentElement.hidden=!list.length;
    el.parentAttachments.innerHTML = list.map((x) => {
      const fileName = escapeHtml(x.file_name || 'Attachment');
      const fileType = escapeHtml(x.file_type || '-');
      const addedOn = escapeHtml(fmtDate(x.created_at));
      const size = escapeHtml(fmtSize(x.file_size_bytes));
      const rawUrl = String(x.file_url || x.file_key || '').trim();
      const url = resolveAttachmentUrl(rawUrl);
      const mime = String(x.mime_type || '').toLowerCase();
      const lowerName = String(x.file_name || '').toLowerCase();
      const isImage = mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/.test(lowerName);
      const isPdf = mime.includes('pdf') || /\.pdf$/.test(lowerName);
      const preview = url
        ? (
          isImage
            ? `<div class="hwd-parent-preview"><img ${window.GGShell.fileAttributes(url,state.institutionId,true)} alt="${fileName}" loading="lazy" /></div>`
            : `<div class="hwd-parent-preview hwd-parent-preview-generic">${isPdf ? 'PDF' : 'FILE'}</div>`
        )
        : '<div class="hwd-parent-preview hwd-parent-preview-generic">NO FILE</div>';
      const openCta = url
        ? `<a class="pill table-action hwd-parent-open" target="_blank" rel="noopener noreferrer" ${window.GGShell.fileAttributes(url,state.institutionId)}>Open Attachment</a>`
        : '<span class="pill readonly-dither">No File</span>';
      return (
        '<article class="hwd-parent-attachment-card">' +
          preview +
          `<h4>${fileName}</h4>` +
          `<p><strong>Type:</strong> ${fileType}</p>` +
          `<p><strong>Size:</strong> ${size}</p>` +
          `<p><strong>Added:</strong> ${addedOn}</p>` +
          `<div class="hwd-parent-attachment-actions">${openCta}</div>` +
        '</article>'
      );
    }).join('');
  }

  function renderAttachments(rows) {
    if (!(el.attachmentBody instanceof HTMLElement)) return;
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) {
      el.attachmentBody.innerHTML = '<tr><td colspan="5">No attachments.</td></tr>';
      return;
    }
    el.attachmentBody.innerHTML = list.map((x) => {
      const rawUrl = String(x.file_url || x.file_key || '').trim();
      const url = resolveAttachmentUrl(rawUrl);
      const open = url ? `<a class="pill table-action" target="_blank" rel="noopener noreferrer" ${window.GGShell.fileAttributes(url,state.institutionId)}>Open</a>` : '-';
      return (
        '<tr>' +
          `<td>${escapeHtml(x.file_name || '-')}</td>` +
          `<td>${escapeHtml(x.file_type || '-')}</td>` +
          `<td>${escapeHtml(fmtSize(x.file_size_bytes))}</td>` +
          `<td>${escapeHtml(fmtDate(x.created_at))}</td>` +
          `<td>${open}</td>` +
        '</tr>'
      );
    }).join('');
  }

  function renderSubmissions(rows) {
    if (!(el.submissionBody instanceof HTMLElement)) return;
    if (isParentReadOnlyView()) {
      el.submissionBody.innerHTML = '<tr><td colspan="7">Not shown in parent view.</td></tr>';
      return;
    }
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) {
      el.submissionBody.innerHTML = '<tr><td colspan="7">No submissions.</td></tr>';
      return;
    }
    el.submissionBody.innerHTML = list.map((x) => {
      const ans = String(x.text_answer || x.submission_file_name || '-').trim();
      return (
        '<tr>' +
          `<td>${escapeHtml(x.student_name || '-')}</td>` +
          `<td>${escapeHtml(x.admission_number || '-')}</td>` +
          `<td>${escapeHtml(x.status || '-')}</td>` +
          `<td>${escapeHtml(x.submission_type || '-')}</td>` +
          `<td>${escapeHtml(fmtDate(x.submitted_at))}</td>` +
          `<td>${escapeHtml(x.marks_obtained ?? '-')}</td>` +
          `<td>${escapeHtml(ans)}</td>` +
        '</tr>'
      );
    }).join('');
  }

  function renderReadTracking(readSummary, rows) {
    if (!(el.readBody instanceof HTMLElement) || !(el.readSummary instanceof HTMLElement) || !(el.readHeading instanceof HTMLElement)) return;
    const summary = readSummary && typeof readSummary === 'object' ? readSummary : {};
    const visible = Boolean(summary.readTrackingVisible);
    const assigned = Number(summary.assignedStudents || 0);
    const readCount = Number(summary.readCount || 0);
    const unread = Number(summary.unreadCount || 0);
    const rate = Number(summary.readRate || 0);

    el.readHeading.classList.toggle('hidden', !visible);
    el.readSummary.classList.toggle('hidden', !visible);
    const readWrap = el.readBody.closest('.table-wrap');
    if (readWrap) readWrap.classList.toggle('hidden', !visible);
    if (!visible) return;

    el.readSummary.textContent = `Read ${readCount}/${assigned} (${rate}%) • Unread ${unread}`;
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) {
      el.readBody.innerHTML = '<tr><td colspan="2">No read entries yet.</td></tr>';
      return;
    }
    el.readBody.innerHTML = list.map((x) => (
      '<tr>' +
        `<td>${escapeHtml(x.reader_label || '-')}</td>` +
        `<td>${escapeHtml(fmtDate(x.read_at))}</td>` +
      '</tr>'
    )).join('');
  }

  function readUpload(file){
    if(file.size>11*1024*1024)throw Error('Choose a file under 11 MB.');
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(Error('Unable to open this file.'));
      reader.readAsDataURL(file);
    });
  }

  function renderWork(out,offline=false){
    const host=document.getElementById('hwProgress'),h=out.homework,manager=out.canEvaluate;
    const family=out.scopedToWards;
    host.replaceChildren();
    if(!out.tracking||(!manager&&!family))return;
    const esc=escapeHtml,student=window.GGShell.getActiveWard?.()?.studentId;
    const rows=out.tracking.roster.filter(r=>!family||!student||student===r.id);
    const classroom=h.submission_mode==='CLASSROOM';
    const enabled=['PUBLISHED','CLOSED'].includes(h.status);
    const canMark=[out.viewerType,'FAMILY'].includes(out.completion);
    const history=out.tracking.changes.map(r=>`<article><h4>${esc(r.title)}</h4><small>Changed ${esc(fmtDate(r.changed_at))} | ${r.due?'Due '+esc(fmtDate(r.due)):'No deadline'}</small><p>${esc(r.description||'')}</p></article>`).join('');
    if(history)host.innerHTML='<details><summary>Correction history</summary>'+history+'</details>';
    const practice=h.submission_mode==='PRACTICE';
    const instruction=practice?'Practice: no submission required.':classroom?'Classroom: complete the work for checking in class.':'Online submission';
    host.insertAdjacentHTML('beforeend','<p class="hw-instruction">'+instruction+(h.status==='CLOSED'?' Closed.':'')+'</p>');
    if(!enabled||practice)return;
    if(!rows.length){
      host.insertAdjacentHTML('beforeend','<p class="msg">'+(family?'Select the assigned child to view their work.':'No students assigned.')+'</p>');
      return;
    }
    const attempts=new Map();
    for(const item of out.submissions||[]){
      if(!attempts.has(item.student_id))attempts.set(item.student_id,[]);
      attempts.get(item.student_id).push(item);
    }
    const pending=rows.filter(r=>!attempts.has(r.id)||attempts.get(r.id)[0].status==='REJECTED').length;
    host.insertAdjacentHTML('beforeend','<h3>'+(family?'Your work':'Review work: '+pending+' pending of '+rows.length)+'</h3>');
    for(const r of rows){
      const list=attempts.get(r.id)||[],last=list[0];
      const label=last?.outcome|| (last?'Submitted':'Pending');
      const card=document.createElement('details');
      card.className='dash-card';
      card.open=family||rows.length===1;
      const canSubmit=family&&h.status==='PUBLISHED'&&(!last||h.allow_resubmission)&&(!classroom||canMark);
      const canReview=manager&&(last||classroom);
      const review=canReview?`<label>Review<select name="outcome">${['Completed','Reviewed','Incomplete',...(h.allow_resubmission?['Resubmit']:[])].map(x=>'<option'+(last?.outcome===x?' selected':'')+'>'+x+'</option>').join('')}</select></label>
        ${h.max_marks==null?'':'<label>Marks out of '+esc(h.max_marks)+'<input name="marks" type="number" min="0" step="0.01" max="'+esc(h.max_marks)+'" value="'+esc(last?.marks_obtained??'')+'"></label>'}
        <label class="full-width">Feedback<textarea maxlength="2000" name="feedback">${esc(last?.feedback_text||'')}</textarea></label>`:'';
      const form=canSubmit&&!classroom?
        (h.submission_mode!=='FILE'?'<label class="full-width">Your answer<textarea name="answer" maxlength="6000" rows="4"></textarea></label>':'')+
        (h.submission_mode!=='TEXT'?'<label>Photo or PDF<input type="file" name="upload" accept="image/jpeg,image/png,application/pdf"></label>':''):'';
      card.innerHTML=`<summary>${esc(r.name)} <span class="${!last||last.status==='REJECTED'?'news-tag':'news-done'}">${esc(label)}</span></summary>
        ${list.map(t=>`<p>Attempt ${Number(t.attempt_number)} | ${esc(fmtDate(t.submitted_at))}${h.due_at&&t.is_late?' (late)':''}</p>
        <p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(t.text_answer||'')}</p>
        ${t.submission_file_url?`<a class="pill" data-submission-id="${esc(t.submission_id)}" ${window.GGShell.fileAttributes(t.submission_file_url,state.institutionId)}>${esc(t.submission_file_name)}</a>`:''}
        <p>${esc(t.outcome||'')} ${esc(t.marks_obtained??'')} ${esc(t.feedback_text||'')}</p>`).join('')}
        ${canSubmit||canReview?`<form class="admin-form-grid masters-form-grid">
        ${review}${form}<span class="msg full-width" role="status">${canSubmit&&h.due_at&&Date.now()>Date.parse(h.due_at)?'This will be marked late. ':''}${canSubmit&&h.submission_mode==='BOTH'?'Include text and a file.':''}</span>
        <button class="pill">${canReview?'Save review':classroom?'Mark done':last?'Resubmit':'Submit work'}</button></form>`:classroom&&!last?'<p>Your teacher will check this in class.</p>':''}`;
      host.append(card);
      const f=card.querySelector('form');
      if(!f)continue;
      f.onsubmit=async e=>{
        e.preventDefault();
        const msg=f.querySelector('[role=status]'),button=f.querySelector('button');
        if(button.disabled)return;
        button.disabled=true;
        try{
          const values=new FormData(f),file=f.elements.upload?.files[0];
          const payload={token:window.GGShell.getSessionToken(),institutionId:state.institutionId,campusId:h.campus_id,
            studentId:r.id,homeworkId,attempt:last?.submission_id||null,...(canReview?{
              action:'review',feedback:values.get('feedback'),marks:values.get('marks')?Number(values.get('marks')):null,outcome:values.get('outcome')
            }:{action:'submit',answer:values.get('answer')||'',file:file?await window.GGShell.optimizePhoto(await readUpload(file)):undefined,filename:file?.name})};
          if(offline){
            if(!canReview&&!classroom&&((!file&&!payload.answer.trim())||
               (['TEXT','BOTH'].includes(h.submission_mode)&&!payload.answer.trim())||
               (['FILE','BOTH'].includes(h.submission_mode)&&!file)))throw Error('Include the required answer or file.');
            if(file&&!['image/jpeg','image/png','application/pdf'].includes(file.type))throw Error('Choose a JPEG, PNG or PDF.');
            if(offline.expires<=Date.now())throw Error('Reconnect to refresh this assignment.');
            msg.textContent=await window.GGFlows.homework(payload,h.revision,last?.attempt_version??null);
            f.dataset.pending='true';
            return;
          }
          const result=await window.GGShell.postJson(window.GGShell.api('/homework/workflow'),payload);
          if(!result?.ok){msg.textContent=result?.error||'Unable to save. Please retry.';return;}
          await loadDetail();
        }catch(error){msg.textContent=error.message||'Unable to save.';}
        finally{button.disabled=!!f.dataset.pending;}
      };
    }
  }

  const reviewStore=()=>window.GGShell.getActiveProfile?.()?.roleCode==='TEACHER'&&
    window.GGShell.privateView?.('manage_homework','review:'+homeworkId);
  let dirty=false;
  async function loadDetail(background=false) {
    if (!homeworkId) {
      setStatus('Missing homework id in URL.', true);
      return;
    }
    if(!background)setStatus('Loading...');
    const store=reviewStore();
    const out = await window.GGShell.getJson(window.GGShell.api(`/homework/${encodeURIComponent(homeworkId)}?token=${encodeURIComponent(window.GGShell.getSessionToken())}${params.get("institutionId")?"&institutionId="+encodeURIComponent(params.get("institutionId")):""}`));
    if(background&&!window.GGShell.savedScreen()?.valid())return;
    if (!out || out.ok === false) {
      if(background&&(out?.offline||out?.retryable))return;
      if(background)return window.GGShell.invalidateLocalAccess(out?.error);
      if(out?.denied)window.GGShell.denySavedView?.();
      setStatus((out && out.error) || 'Unable to load homework detail.', true);
      return;
    }
    void window.GGShell.refreshNotificationInboxSummary();
    state.canManage = Boolean(out.canManage);
    state.viewerType = String(out.viewerType || 'GENERAL').toUpperCase();
    state.scopedToWards = Boolean(out.scopedToWards);
    state.institutionId = String((out.homework && out.homework.institution_id) || '').trim();
    if(store&&out.canEvaluate&&out.tracking&&state.institutionId===window.GGShell.getActiveProfile().tenantId){
      const pick=(row,fields)=>Object.fromEntries(fields.split(' ').map(k=>[k,row[k]]));
      void store.save({
        homework:pick(out.homework,'campus_id revision submission_mode status allow_resubmission max_marks due_at'),
        tracking:{changes:[],roster:out.tracking.roster.map(r=>pick(r,'id name'))},canEvaluate:true,
        submissions:(out.submissions||[]).map(s=>pick(s,'submission_id student_id attempt_version attempt_number status submitted_at is_late text_answer outcome marks_obtained feedback_text submission_file_url submission_file_name'))
      }).catch(()=>{});
    }else if(store)void store.save(null).catch(()=>{});
    if(!background||!dirty){
      const saved=window.GGShell.savedScreen?.();
      const match=saved?.record.rows.find(r=>r.id===homeworkId&&r.workRevision===out.homework.revision);
      renderDetail(out,match?saved.record:undefined);
      if(match?.file)window.GGData.attachment(document.getElementById('hwProgress'),match);
    }
  }

  function renderDetail(out,record){
    renderHeader(out.homework || {});
    renderAttachments(out.attachments || []);
    renderParentCard(isParentReadOnlyView()?out.attachments:[]);
    renderWork(out,record);
    if(out.attachments?.length&&!window.GGShell.savedScreen?.()?.record.rows.find(r=>r.id===homeworkId&&r.file?.expires>Date.now()))
      window.GGData?.saveFiles?.(document.getElementById('hwProgress'),'homework',homeworkId);
    renderSubmissions(out.submissions || []);
    renderReadTracking(out.readSummary || {}, out.readLog || []);
    const parentView = isParentReadOnlyView();
    if (el.parentView instanceof HTMLElement) el.parentView.classList.toggle('hidden', !parentView);
    if (el.detailHead instanceof HTMLElement) el.detailHead.classList.toggle('hidden', parentView);
    if (el.attachmentOpenBtn instanceof HTMLElement) el.attachmentOpenBtn.classList.toggle('hidden', parentView);
    if (el.submissionsHeading instanceof HTMLElement) el.submissionsHeading.classList.toggle('hidden', parentView||!!out.tracking);
    const subWrap = el.submissionBody && el.submissionBody.closest('.table-wrap');
    if (subWrap) subWrap.classList.toggle('hidden', parentView||!!out.tracking);
    if (el.attachmentBody instanceof HTMLElement) {
      const attachmentTableWrap = el.attachmentBody.closest('.table-wrap');
      if (attachmentTableWrap) attachmentTableWrap.classList.toggle('hidden', parentView||!out.attachments?.length);
    }
    const attachmentHeading = document.getElementById('hwAttachmentsHeading');
    if (attachmentHeading instanceof HTMLElement) attachmentHeading.classList.toggle('hidden', parentView||!out.attachments?.length);
    if (el.readHeading instanceof HTMLElement) el.readHeading.classList.toggle('hidden', parentView);
    if (el.readSummary instanceof HTMLElement) el.readSummary.classList.toggle('hidden', parentView);
    const readWrap = el.readBody && el.readBody.closest('.table-wrap');
    if (readWrap) readWrap.classList.toggle('hidden', parentView);
    if (el.submissionsHeading instanceof HTMLElement) {
      el.submissionsHeading.textContent = state.scopedToWards ? 'My Ward Submissions' : 'Submissions';
    }
    window.GGShell.applyReadOnlyState(el.attachmentOpenBtn, !state.canManage, READ_ONLY_REASON);
    window.GGShell.applyReadOnlyState(el.attachmentSaveBtn, !state.canManage, READ_ONLY_REASON);
    setStatus(!parentView&&!state.canManage?'View-only access.':'');
  }

  function openAttachmentModal() {
    if (window.GGShell.denyIfReadOnly(!state.canManage, (msg) => setStatus(msg, true), READ_ONLY_REASON)) return;
    const upload=document.getElementById('hwNewFile');
    upload.value='';
    upload.onchange=()=>{if(upload.files[0])el.fileName.value=upload.files[0].name;};
    if (el.fileName) el.fileName.value = '';
    if (el.fileType) el.fileType.value = '';
    if (el.mimeType) el.mimeType.value = '';
    if (el.fileUrl) el.fileUrl.value = '';
    if (el.fileKey) el.fileKey.value = '';
    if (el.storageProvider) el.storageProvider.value = '';
    if (el.bucketName) el.bucketName.value = '';
    if (el.versionId) el.versionId.value = '';
    if (el.dataUrl) el.dataUrl.value = '';
    setAttachmentStatus('');
    if (el.attachmentModal) el.attachmentModal.classList.remove('hidden');
  }

  function closeAttachmentModal() {
    if (el.attachmentModal) el.attachmentModal.classList.add('hidden');
    setAttachmentStatus('');
  }

  async function saveAttachment() {
    if (window.GGShell.denyIfReadOnly(!state.canManage, (msg) => setStatus(msg, true), READ_ONLY_REASON)) return;
    if (!homeworkId) return;
    const payload = {
      token: window.GGShell.getSessionToken(),
      institutionId: state.institutionId || undefined,
      fileName: String((el.fileName && el.fileName.value) || '').trim(),
      fileType: String((el.fileType && el.fileType.value) || '').trim() || undefined,
      mimeType: String((el.mimeType && el.mimeType.value) || '').trim() || undefined,
      fileUrl: String((el.fileUrl && el.fileUrl.value) || '').trim() || undefined,
      fileKey: String((el.fileKey && el.fileKey.value) || '').trim() || undefined,
      storageProvider: String((el.storageProvider && el.storageProvider.value) || '').trim() || undefined,
      bucketName: String((el.bucketName && el.bucketName.value) || '').trim() || undefined,
      versionId: String((el.versionId && el.versionId.value) || '').trim() || undefined,
      fileDataUrl: String((el.dataUrl && el.dataUrl.value) || '').trim() || undefined
    };
    const file=document.getElementById('hwNewFile').files[0];
    if(file&&payload.fileUrl)return setAttachmentStatus('Choose a file or enter a link, not both.',true);
    if(file){
      try{payload.fileDataUrl=await readUpload(file);payload.mimeType=file.type;}
      catch(e){return setAttachmentStatus(e.message,true);}
    }
    setAttachmentStatus('Saving...');
    const out = await window.GGShell.postAttachment(window.GGShell.api(`/homework/${encodeURIComponent(homeworkId)}/attachments`), payload);
    if (!out || out.ok === false) {
      setAttachmentStatus((out && out.error) || 'Unable to save attachment', true);
      return;
    }
    closeAttachmentModal();
    await loadDetail();
  }

  function bind() {
    if (el.backBtn) {
      el.backBtn.addEventListener('click', () => {
        if (fromParentView) {
          window.location.href = './homework_parent.html';
          return;
        }
        window.location.href = './manage_homework.html';
      });
    }
    if (el.attachmentOpenBtn) el.attachmentOpenBtn.addEventListener('click', openAttachmentModal);
    if (el.attachmentCloseBtn) el.attachmentCloseBtn.addEventListener('click', closeAttachmentModal);
    if (el.attachmentSaveBtn) el.attachmentSaveBtn.addEventListener('click', saveAttachment);
  }

  async function boot() {
    const shell=window.GGShell,saved=shell.savedScreen?.();
    if(saved){
      bind();
      const holder=document.getElementById('hwProgress');
      holder.addEventListener('input',()=>{dirty=true;});
      holder.addEventListener('submit',()=>{dirty=true;});
      const profile=shell.getActiveProfile(),ward=shell.getActiveWard?.();
      state.institutionId=profile.tenantId;
      state.viewerType=profile.roleCode;
      state.scopedToWards=['PARENT','STUDENT'].includes(profile.roleCode);
      let last;
      async function paint(){
        const row=saved.record.rows[0];
        if(!saved.valid()||!row||row.id!==homeworkId)return;
        if(last&&last.revision===row.revision&&last.workRevision===row.workRevision&&
           (dirty||last.file?.expires===row.file?.expires))return;
        if(dirty){
          holder.querySelectorAll('button[type=submit],form button').forEach(b=>b.disabled=true);
          setStatus('Homework changed. Check the latest instructions before submitting.',true);
          return;
        }
        last=row;
        const work={homework:{title:row.title,description:row.body,course_name:row.courseName,
          section_name:row.sectionName,subject_name:row.subjectName,status:'PUBLISHED',campus_id:row.workCampus,
          revision:row.workRevision,submission_mode:row.mode,allow_resubmission:row.allowRetry,due_at:row.undated?null:row.date},
          scopedToWards:state.scopedToWards,viewerType:profile.roleCode,completion:row.completion};
        let expiry=saved.record;
        if(profile.roleCode==='TEACHER'&&row.editor?.profileId===profile.profileId&&row.review&&
           shell.canSync('manage_homework')&&(!saved.transport||saved.campusId===row.workCampus)){
          work.homework.max_marks=row.editor.maxMarks;
          work.homework.description=row.editor.description||'';
          work.canEvaluate=true;
          work.tracking={changes:[],roster:row.review.roster};
          work.submissions=row.review.submissions;
        }else if(profile.roleCode==='TEACHER'&&!saved.transport&&row.workRevision){
          const snapshot=await reviewStore()?.read().catch(()=>null);
          if(!saved.valid()||last!==row||dirty)return;
          if(snapshot?.value?.homework?.revision===row.workRevision){
            Object.assign(work,{...snapshot.value,homework:{...work.homework,...snapshot.value.homework}});
            expiry=snapshot;
            setTimeout(()=>{if(last===row&&expiry===snapshot)holder.replaceChildren();},Math.max(0,snapshot.expires-Date.now()));
          }
        }else if(state.scopedToWards&&row.workRevision&&row.workCampus&&ward?.studentId&&
            ward.studentId===(saved.transport?saved.groupId:JSON.parse(window.GGSync.identity())[6])){
          work.tracking={roster:[{id:ward.studentId,name:ward.studentName||'My work'}],changes:[]};
          work.submissions=row.lastAttempt?[{...row.lastAttempt,student_id:ward.studentId}]:[];
        }
        renderDetail(work,expiry);
        if(row.file)window.GGData.attachment(holder,row);
        else if(row.hasAttachments){
          if(saved.verified||saved.transport)window.GGData.saveFiles(holder,'homework',homeworkId);
          else holder.append(document.createTextNode('Connect to open attachments.'));
        }
      }
      shell.collection?.()?.subscribe(paint);
      await paint();
      if(!saved.transport) shell.onVerified?.(()=>loadDetail(true));
      return;
    }
    bind();
    await loadDetail();
  }

  window.GGShell.boot().then(boot);
})();
