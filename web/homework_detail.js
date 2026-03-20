(function () {
  'use strict';

  const READ_ONLY_REASON = 'View-only access. You cannot add attachments.';

  window.GGShell.mountPage({
    title: 'Homework Detail',
    activeNav: 'homework',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card">' +
        '<div class="dash-card-head table-actions-head">' +
          '<button id="hwBackBtn" type="button" class="pill">Back to Homework</button>' +
          '<button id="hwAttachmentOpenBtn" type="button" class="pill">Add Attachment</button>' +
        '</div>' +
        '<div id="hwDetailHead" class="admin-form-grid masters-form-grid"></div>' +
        '<h3 id="hwAttachmentsHeading">Attachments</h3>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Name</th><th>Type</th><th>Provider</th><th>Size</th><th>Added On</th><th>Open</th></tr></thead><tbody id="hwAttachmentBody"></tbody></table></div>' +
        '<h3 id="hwSubmissionsHeading">Submissions</h3>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Student</th><th>Admission</th><th>Status</th><th>Type</th><th>Submitted At</th><th>Marks</th><th>Answer</th></tr></thead><tbody id="hwSubmissionBody"></tbody></table></div>' +
        '<p id="hwDetailStatus" class="msg"></p>' +
      '</article>' +
      window.GGShell.templates.adminModal({
        id: 'hwAttachmentModal',
        titleId: 'hwAttachmentModalTitle',
        title: 'Add Homework Attachment',
        bodyHtml:
          '<div class="admin-form-grid masters-form-grid">' +
            '<label><span>File Name *</span><input id="hwaFileName" maxlength="240" placeholder="e.g. worksheet-1.pdf" /></label>' +
            '<label><span>File Type</span><input id="hwaFileType" maxlength="80" placeholder="WORKSHEET / PDF / IMAGE" /></label>' +
            '<label><span>MIME Type</span><input id="hwaMimeType" maxlength="160" placeholder="application/pdf" /></label>' +
            '<label><span>URL (normal storage)</span><input id="hwaFileUrl" maxlength="1000" placeholder="https://... or /uploads/..." /></label>' +
            '<label><span>Storage Key (provider-neutral)</span><input id="hwaFileKey" maxlength="1000" placeholder="bucket/path/file.ext" /></label>' +
            '<label><span>Storage Provider</span><input id="hwaStorageProvider" maxlength="80" placeholder="S3 / GCS / LOCAL / URL" /></label>' +
            '<label><span>Bucket Name</span><input id="hwaBucketName" maxlength="180" placeholder="optional" /></label>' +
            '<label><span>Version Id</span><input id="hwaVersionId" maxlength="180" placeholder="optional" /></label>' +
            '<label class="full-width"><span>Or Upload Data URL (base64)</span><textarea id="hwaDataUrl" rows="4" placeholder="data:application/pdf;base64,...."></textarea></label>' +
          '</div>' +
          '<p id="hwaStatus" class="msg"></p>',
        saveBtnId: 'hwaSaveBtn',
        closeBtnId: 'hwaCloseBtn'
      })
  });

  document.body.classList.add('masters-page');

  const params = new URLSearchParams(window.location.search);
  const homeworkId = String(params.get('id') || '').trim();

  const el = {
    backBtn: document.getElementById('hwBackBtn'),
    attachmentOpenBtn: document.getElementById('hwAttachmentOpenBtn'),
    detailHead: document.getElementById('hwDetailHead'),
    submissionsHeading: document.getElementById('hwSubmissionsHeading'),
    attachmentBody: document.getElementById('hwAttachmentBody'),
    submissionBody: document.getElementById('hwSubmissionBody'),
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

  function setStatus(text, isError) {
    if (!(el.status instanceof HTMLElement)) return;
    el.status.textContent = String(text || '');
    el.status.style.color = isError ? '#b42318' : '';
  }

  function setAttachmentStatus(text, isError) {
    if (!(el.attachmentStatus instanceof HTMLElement)) return;
    el.attachmentStatus.textContent = String(text || '');
    el.attachmentStatus.style.color = isError ? '#b42318' : '';
  }

  function escapeHtml(value) {
    return String(value || '')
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
    return d.toLocaleString();
  }

  function fmtSize(bytes) {
    const n = Number(bytes || 0);
    if (!Number.isFinite(n) || n <= 0) return '-';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function renderHeader(homework) {
    if (!(el.detailHead instanceof HTMLElement)) return;
    el.detailHead.innerHTML =
      `<label><span>Title</span><input readonly value="${escapeHtml(homework.title || '-')}" /></label>` +
      `<label><span>Status</span><input readonly value="${escapeHtml(homework.status || '-')}" /></label>` +
      `<label><span>Campus</span><input readonly value="${escapeHtml(homework.campus_name || '-')}" /></label>` +
      `<label><span>Course</span><input readonly value="${escapeHtml(homework.course_name || '-')}" /></label>` +
      `<label><span>Section</span><input readonly value="${escapeHtml(homework.section_name || '-')}" /></label>` +
      `<label><span>Subject</span><input readonly value="${escapeHtml(homework.subject_name || '-')}" /></label>` +
      `<label><span>Academic Year</span><input readonly value="${escapeHtml(homework.academic_year_name || '-')}" /></label>` +
      `<label><span>Due At</span><input readonly value="${escapeHtml(fmtDate(homework.due_at))}" /></label>` +
      `<label><span>Assigned By</span><input readonly value="${escapeHtml(homework.assigned_by || '-')}" /></label>` +
      `<label><span>Assigned At</span><input readonly value="${escapeHtml(fmtDate(homework.assigned_at))}" /></label>` +
      `<label><span>Type</span><input readonly value="${escapeHtml(homework.assignment_type || '-')}" /></label>` +
      `<label><span>Difficulty</span><input readonly value="${escapeHtml(homework.difficulty_level || '-')}" /></label>` +
      `<label><span>Estimated Min</span><input readonly value="${escapeHtml(homework.estimated_time_minutes || '-')}" /></label>` +
      `<label><span>Max Marks</span><input readonly value="${escapeHtml(homework.max_marks ?? '-')}" /></label>` +
      `<label class="full-width"><span>Description</span><textarea rows="3" readonly>${escapeHtml(homework.description || '-')}</textarea></label>`;
  }

  function renderAttachments(rows) {
    if (!(el.attachmentBody instanceof HTMLElement)) return;
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) {
      el.attachmentBody.innerHTML = '<tr><td colspan="6">No attachments.</td></tr>';
      return;
    }
    el.attachmentBody.innerHTML = list.map((x) => {
      const url = String(x.file_url || x.file_key || '').trim();
      const open = url ? `<a class="pill table-action" target="_blank" rel="noopener noreferrer" href="${escapeHtml(url)}">Open</a>` : '-';
      return (
        '<tr>' +
          `<td>${escapeHtml(x.file_name || '-')}</td>` +
          `<td>${escapeHtml(x.file_type || '-')}</td>` +
          `<td>${escapeHtml(x.storage_provider || '-')}</td>` +
          `<td>${escapeHtml(fmtSize(x.file_size_bytes))}</td>` +
          `<td>${escapeHtml(fmtDate(x.created_at))}</td>` +
          `<td>${open}</td>` +
        '</tr>'
      );
    }).join('');
  }

  function renderSubmissions(rows) {
    if (!(el.submissionBody instanceof HTMLElement)) return;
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

  async function loadDetail() {
    if (!homeworkId) {
      setStatus('Missing homework id in URL.', true);
      return;
    }
    setStatus('Loading...');
    const out = await window.GGShell.getJson(window.GGShell.api(`/homework/${encodeURIComponent(homeworkId)}?token=${encodeURIComponent(window.GGShell.getSessionToken())}`));
    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to load homework detail.', true);
      return;
    }
    state.canManage = Boolean(out.canManage);
    state.viewerType = String(out.viewerType || 'GENERAL').toUpperCase();
    state.scopedToWards = Boolean(out.scopedToWards);
    state.institutionId = String((out.homework && out.homework.institution_id) || '').trim();
    renderHeader(out.homework || {});
    renderAttachments(out.attachments || []);
    renderSubmissions(out.submissions || []);
    if (el.submissionsHeading instanceof HTMLElement) {
      el.submissionsHeading.textContent = state.scopedToWards ? 'My Ward Submissions' : 'Submissions';
    }
    window.GGShell.applyReadOnlyState(el.attachmentOpenBtn, !state.canManage, READ_ONLY_REASON);
    window.GGShell.applyReadOnlyState(el.attachmentSaveBtn, !state.canManage, READ_ONLY_REASON);
    if (state.scopedToWards) {
      setStatus('Showing submissions for your linked ward(s).');
      return;
    }
    setStatus(state.canManage ? 'Ready.' : 'View-only access.');
  }

  function openAttachmentModal() {
    if (window.GGShell.denyIfReadOnly(!state.canManage, (msg) => setStatus(msg, true), READ_ONLY_REASON)) return;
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
    setAttachmentStatus('Saving...');
    const out = await window.GGShell.postJson(window.GGShell.api(`/homework/${encodeURIComponent(homeworkId)}/attachments`), payload);
    if (!out || out.ok === false) {
      setAttachmentStatus((out && out.error) || 'Unable to save attachment', true);
      return;
    }
    closeAttachmentModal();
    await loadDetail();
  }

  function bind() {
    if (el.backBtn) el.backBtn.addEventListener('click', () => { window.location.href = './homework.html'; });
    if (el.attachmentOpenBtn) el.attachmentOpenBtn.addEventListener('click', openAttachmentModal);
    if (el.attachmentCloseBtn) el.attachmentCloseBtn.addEventListener('click', closeAttachmentModal);
    if (el.attachmentSaveBtn) el.attachmentSaveBtn.addEventListener('click', saveAttachment);
  }

  async function boot() {
    bind();
    await loadDetail();
  }

  window.GGShell.boot().then(boot);
})();
