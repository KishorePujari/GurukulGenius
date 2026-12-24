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
      '<article class="dash-card">' +
        '<div class="dash-card-head table-actions-head">' +
          '<button id="hwBackBtn" type="button" class="pill">Back to Homework</button>' +
          '<button id="hwAttachmentOpenBtn" type="button" class="pill">Add Attachment</button>' +
        '</div>' +
        '<div id="hwParentView" class="hwd-parent-view hidden">' +
          '<section id="hwParentSummary" class="hwd-parent-summary"></section>' +
          '<section class="hwd-parent-section">' +
            '<h3>Attachments</h3>' +
            '<div id="hwParentAttachments" class="hwd-parent-attachments"></div>' +
          '</section>' +
        '</div>' +
        '<div id="hwDetailHead" class="admin-form-grid masters-form-grid"></div>' +
        '<h3 id="hwAttachmentsHeading">Attachments</h3>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Name</th><th>Type</th><th>Provider</th><th>Size</th><th>Added On</th><th>Open</th></tr></thead><tbody id="hwAttachmentBody"></tbody></table></div>' +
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

  function renderHeader(homework) {
    if (!(el.detailHead instanceof HTMLElement)) return;
    if (isParentReadOnlyView()) {
      el.detailHead.innerHTML = '';
      return;
    }
    el.detailHead.innerHTML =
      `<label><span>Title</span><input readonly value="${escapeHtml(homework.title || '-')}" /></label>` +
      `<label><span>Status</span><input readonly value="${escapeHtml(homework.status || '-')}" /></label>` +
      `<label><span>Campus</span><input readonly value="${escapeHtml(homework.campus_name || '-')}" /></label>` +
      `<label><span>Course</span><input readonly value="${escapeHtml(homework.course_name || '-')}" /></label>` +
      `<label><span>Section</span><input readonly value="${escapeHtml(homework.section_name || '-')}" /></label>` +
      `<label><span>Subject</span><input readonly value="${escapeHtml(homework.subject_name || '-')}" /></label>` +
      `<label><span>Primary Language</span><input readonly value="${escapeHtml(homework.content_language_code || 'en-IN')}" /></label>` +
      `<label><span>Secondary Language</span><input readonly value="${escapeHtml(homework.secondary_language_code || '-')}" /></label>` +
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

  function renderParentCard(homework, attachments) {
    if (!(el.parentSummary instanceof HTMLElement) || !(el.parentAttachments instanceof HTMLElement)) return;
    const subject = escapeHtml(homework.subject_name || '-');
    const course = escapeHtml(homework.course_name || '-');
    const section = escapeHtml(homework.section_name || '-');
    const dueAt = escapeHtml(fmtDate(homework.due_at));
    const assignedBy = escapeHtml(homework.assigned_by || '-');
    const assignedAt = escapeHtml(fmtDate(homework.assigned_at));
    const title = escapeHtml(homework.title || '-');
    const description = escapeHtml(homework.description || '-');
    const dueTone = dueToneClass(homework.due_at);

    el.parentSummary.innerHTML =
      '<div class="hwd-parent-hero">' +
        '<div class="hwd-parent-title-row">' +
          `<h2>${title}</h2>` +
          `<span class="pill hwd-parent-due ${dueTone}">Due: ${dueAt}</span>` +
        '</div>' +
        `<p class="hwd-parent-subline"><strong>${subject}</strong> • ${course} • Section ${section}</p>` +
        '<div class="hwd-parent-meta-grid">' +
          `<div class="hwd-parent-meta-item"><span>Assigned By</span><strong>${assignedBy}</strong></div>` +
          `<div class="hwd-parent-meta-item"><span>Assigned At</span><strong>${assignedAt}</strong></div>` +
        '</div>' +
      '</div>' +
      '<div class="hwd-parent-section">' +
        '<h3>Description</h3>' +
        `<p class="hwd-parent-description">${description}</p>` +
      '</div>';

    const list = Array.isArray(attachments) ? attachments : [];
    if (!list.length) {
      el.parentAttachments.innerHTML = '<div class="hwd-parent-empty">No attachments for this homework.</div>';
      return;
    }
    el.parentAttachments.innerHTML = list.map((x) => {
      const fileName = escapeHtml(x.file_name || 'Attachment');
      const fileType = escapeHtml(x.file_type || '-');
      const addedOn = escapeHtml(fmtDate(x.created_at));
      const size = escapeHtml(fmtSize(x.file_size_bytes));
      const provider = escapeHtml(x.storage_provider || '-');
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
          `<p><strong>Provider:</strong> ${provider}</p>` +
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
      el.attachmentBody.innerHTML = '<tr><td colspan="6">No attachments.</td></tr>';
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
    void window.GGShell.refreshNotificationInboxSummary();
    state.canManage = Boolean(out.canManage);
    state.viewerType = String(out.viewerType || 'GENERAL').toUpperCase();
    state.scopedToWards = Boolean(out.scopedToWards);
    state.institutionId = String((out.homework && out.homework.institution_id) || '').trim();
    renderHeader(out.homework || {});
    renderAttachments(out.attachments || []);
    renderParentCard(out.homework || {}, out.attachments || []);
    renderSubmissions(out.submissions || []);
    renderReadTracking(out.readSummary || {}, out.readLog || []);
    const parentView = isParentReadOnlyView();
    if (el.parentView instanceof HTMLElement) el.parentView.classList.toggle('hidden', !parentView);
    if (el.detailHead instanceof HTMLElement) el.detailHead.classList.toggle('hidden', parentView);
    if (el.status instanceof HTMLElement) el.status.classList.toggle('hidden', parentView);
    if (el.attachmentOpenBtn instanceof HTMLElement) el.attachmentOpenBtn.classList.toggle('hidden', parentView);
    if (el.submissionsHeading instanceof HTMLElement) el.submissionsHeading.classList.toggle('hidden', parentView);
    const subWrap = el.submissionBody && el.submissionBody.closest('.table-wrap');
    if (subWrap) subWrap.classList.toggle('hidden', parentView);
    if (el.attachmentBody instanceof HTMLElement) {
      const attachmentTableWrap = el.attachmentBody.closest('.table-wrap');
      if (attachmentTableWrap) attachmentTableWrap.classList.toggle('hidden', parentView);
    }
    const attachmentHeading = document.getElementById('hwAttachmentsHeading');
    if (attachmentHeading instanceof HTMLElement) attachmentHeading.classList.toggle('hidden', parentView);
    if (el.readHeading instanceof HTMLElement) el.readHeading.classList.toggle('hidden', parentView);
    if (el.readSummary instanceof HTMLElement) el.readSummary.classList.toggle('hidden', parentView);
    const readWrap = el.readBody && el.readBody.closest('.table-wrap');
    if (readWrap) readWrap.classList.toggle('hidden', parentView);
    if (el.submissionsHeading instanceof HTMLElement) {
      el.submissionsHeading.textContent = state.scopedToWards ? 'My Ward Submissions' : 'Submissions';
    }
    window.GGShell.applyReadOnlyState(el.attachmentOpenBtn, !state.canManage, READ_ONLY_REASON);
    window.GGShell.applyReadOnlyState(el.attachmentSaveBtn, !state.canManage, READ_ONLY_REASON);
    if (parentView) {
      setStatus('Showing homework details for your ward.');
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
    bind();
    await loadDetail();
  }

  window.GGShell.boot().then(boot);
})();
