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
    return `mnRole_${String(roleCode || '').replace(/[^A-Za-z0-9_-]/g, '_')}`;
  }

  const ROLE_GROUPS = {
    ALL: 'ALL',
    CLEAR: 'CLEAR',
    TEACHING: 'TEACHING',
    NON_TEACHING: 'NON_TEACHING',
    LEADERSHIP: 'LEADERSHIP',
    FAMILY: 'FAMILY'
  };

  const el = {
    institution: null,
    campus: null,
    status: null,
    search: null,
    loadBtn: null,
    addBtn: null,
    pageSize: null,
    prevBtn: null,
    nextBtn: null,
    pageMeta: null,
    body: null,
    msg: null,
    modal: null,
    modalTitle: null,
    formMsg: null,
    noticeId: null,
    formInstitution: null,
    formCampus: null,
    title: null,
    priority: null,
    visibleUntil: null,
    formStatus: null,
    content: null,
    roleChecks: null,
    roleSummary: null,
    attachmentInput: null,
    attachmentStatus: null,
    pendingAttachments: null,
    existingAttachments: null,
    saveDraftBtn: null,
    saveBtn: null,
    publishBtn: null,
    closeBtn: null
  };

  const state = {
    institutionId: '',
    campusId: '',
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
    canManage: false,
    institutions: [],
    campuses: [],
    roles: [],
    rows: [],
    pendingAttachments: []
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

  function roleGroupForCode(roleCode) {
    const code = String(roleCode || '').toUpperCase();
    if (['TEACHER', 'PRINCIPAL', 'VICE_PRINCIPAL'].includes(code)) return ROLE_GROUPS.TEACHING;
    if (['PARENT', 'STUDENT'].includes(code)) return ROLE_GROUPS.FAMILY;
    if (['COMPANY_CEO', 'COMPANY_ASSOCIATE', 'CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN'].includes(code)) return ROLE_GROUPS.LEADERSHIP;
    return ROLE_GROUPS.NON_TEACHING;
  }

  function updateRoleSummary() {
    if (!(el.roleChecks instanceof HTMLElement) || !(el.roleSummary instanceof HTMLElement)) return;
    const checks = Array.from(el.roleChecks.querySelectorAll('input[data-role-code]'))
      .filter((x) => x instanceof HTMLInputElement);
    const selected = checks.filter((x) => x.checked);
    if (!checks.length) {
      el.roleSummary.textContent = 'No roles available.';
      return;
    }
    if (!selected.length) {
      el.roleSummary.textContent = 'No specific role selected. Notice will be available to all roles in scope.';
      return;
    }
    if (selected.length === checks.length) {
      el.roleSummary.textContent = `All ${checks.length} roles selected.`;
      return;
    }
    el.roleSummary.textContent = `${selected.length} of ${checks.length} roles selected.`;
  }

  function renderRoleChecks(selected) {
    if (!(el.roleChecks instanceof HTMLElement)) return;
    const selectedSet = new Set(Array.isArray(selected) ? selected.map((x) => String(x || '').toUpperCase()) : []);
    el.roleChecks.innerHTML =
      '<div class="audience-role-toolbar">' +
        '<button type="button" class="pill" data-role-bulk="ALL">Select All</button>' +
        '<button type="button" class="pill" data-role-bulk="CLEAR">Clear</button>' +
        '<button type="button" class="pill" data-role-bulk="TEACHING">Teaching Roles</button>' +
        '<button type="button" class="pill" data-role-bulk="NON_TEACHING">Non-Teaching Roles</button>' +
        '<button type="button" class="pill" data-role-bulk="LEADERSHIP">Leadership</button>' +
        '<button type="button" class="pill" data-role-bulk="FAMILY">Parents / Students</button>' +
      '</div>' +
      '<div class="audience-role-grid">' +
      state.roles
        .map((r) => {
          const id = roleCheckboxId(r.roleCode);
          const checked = selectedSet.has(String(r.roleCode || '').toUpperCase()) ? ' checked' : '';
          const group = roleGroupForCode(r.roleCode);
          return `<label for="${esc(id)}" class="audience-role-chip" data-role-group="${esc(group)}"><input id="${esc(id)}" type="checkbox" data-role-code="${esc(r.roleCode)}"${checked} /><span class="audience-role-name">${esc(r.roleName || r.roleCode)}</span><span class="audience-role-group">${esc(group.replace('_', ' '))}</span></label>`;
        })
        .join('') +
      '</div>';
    updateRoleSummary();
  }

  function selectedRoleCodes() {
    if (!(el.roleChecks instanceof HTMLElement)) return [];
    return Array.from(el.roleChecks.querySelectorAll('input[data-role-code]'))
      .filter((x) => x instanceof HTMLInputElement && x.checked)
      .map((x) => String(x.getAttribute('data-role-code') || '').toUpperCase())
      .filter(Boolean);
  }

  function applyRoleBulkSelection(group) {
    if (!(el.roleChecks instanceof HTMLElement)) return;
    const checks = Array.from(el.roleChecks.querySelectorAll('input[data-role-code]'))
      .filter((x) => x instanceof HTMLInputElement);
    if (group === ROLE_GROUPS.CLEAR) {
      checks.forEach((x) => { x.checked = false; });
      updateRoleSummary();
      return;
    }
    checks.forEach((x) => {
      const code = String(x.getAttribute('data-role-code') || '').toUpperCase();
      x.checked = group === ROLE_GROUPS.ALL || roleGroupForCode(code) === group;
    });
    updateRoleSummary();
  }

  function clearPendingAttachments() {
    state.pendingAttachments = [];
    renderPendingAttachments();
  }

  function renderPendingAttachments() {
    if (!(el.pendingAttachments instanceof HTMLElement)) return;
    if (!state.pendingAttachments.length) {
      el.pendingAttachments.innerHTML = '<div class="context-meta">No new attachments selected.</div>';
      return;
    }
    el.pendingAttachments.innerHTML = state.pendingAttachments.map((item, index) => (
      `<div class="pill" style="display:inline-flex;gap:8px;align-items:center;margin:4px 6px 0 0;">
        <span>${esc(item.fileName)} (${esc(item.fileType)})</span>
        <button type="button" class="pill" data-remove-attachment="${index}">Remove</button>
      </div>`
    )).join('');
  }

  function renderExistingAttachments(attachments) {
    if (!(el.existingAttachments instanceof HTMLElement)) return;
    const rows = Array.isArray(attachments) ? attachments : [];
    if (!rows.length) {
      el.existingAttachments.innerHTML = '<div class="context-meta">No attachments uploaded yet.</div>';
      return;
    }
    el.existingAttachments.innerHTML =
      '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Name</th><th>Type</th><th>Added</th><th>Open</th></tr></thead><tbody>' +
      rows.map((a) => (
        '<tr>' +
        `<td>${esc(a.fileName || a.file_name || '-')}</td>` +
        `<td>${esc(a.fileType || a.file_type || a.mimeType || a.mime_type || '-')}</td>` +
        `<td>${esc(fmtDate(a.createdAt || a.created_at))}</td>` +
        `<td><a class="pill" ${window.GGShell.fileAttributes(a.fileUrl || a.file_url,el.formInstitution.value)} target="_blank" rel="noopener noreferrer">Open</a></td>` +
        '</tr>'
      )).join('') +
      '</tbody></table></div>';
  }

  function deriveTargetRoles(row) {
    const audience = Array.isArray(row && row.audience) ? row.audience : [];
    return audience
      .filter((a) => String(a?.audienceType || a?.audience_type || '').toUpperCase() === 'ROLE')
      .map((a) => String(a?.roleCode || a?.role_code || '').toUpperCase())
      .filter(Boolean);
  }

  async function loadLookups() {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    const out = await window.GGShell.getJson(window.GGShell.api('/notices/lookups?' + params.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load lookups');
    state.canManage = Boolean(out.canManage);
    state.institutions = Array.isArray(out.institutions) ? out.institutions : [];
    state.campuses = Array.isArray(out.campuses) ? out.campuses : [];
    state.roles = Array.isArray(out.roles) ? out.roles : [];
    if (!state.institutionId) state.institutionId = String(out.institutionId || state.institutions[0]?.id || '');
    fillSelect(el.institution, state.institutions, state.institutions.length > 1 ? 'All Institutions' : '', state.institutionId);
    fillSelect(el.formInstitution, state.institutions, '', state.institutionId);
    fillSelect(el.campus, state.campuses, 'All Campuses', state.campusId);
    state.institutionId=window.GGShell.selectContext(el.institution);
    state.campusId=window.GGShell.selectContext(el.campus);
    window.GGShell.selectContext(el.formInstitution);
    fillSelect(el.formCampus, state.campuses, 'All Campuses', state.campusId);
    if (el.institution instanceof HTMLSelectElement) el.institution.disabled = state.institutions.length <= 1;
    if (el.formInstitution instanceof HTMLSelectElement) el.formInstitution.disabled = state.institutions.length <= 1;
    if (el.addBtn instanceof HTMLButtonElement) el.addBtn.disabled = !state.canManage;
  }

  async function loadRows() {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    if (state.campusId) params.set('campusId', state.campusId);
    if (el.status instanceof HTMLSelectElement && el.status.value) params.set('status', el.status.value);
    if (el.search instanceof HTMLInputElement && el.search.value.trim()) params.set('search', el.search.value.trim());
    params.set('page', String(state.page));
    params.set('pageSize', String(state.pageSize));
    const out = await window.GGShell.getJson(window.GGShell.api('/notices?' + params.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load notices');

    state.total = Number(out.total || 0);
    state.totalPages = Number(out.totalPages || 1);
    state.canManage = Boolean(out.canManage);
    state.rows = Array.isArray(out.rows) ? out.rows : [];

    if (!(el.body instanceof HTMLElement)) return;
    if (!state.rows.length) {
      el.body.innerHTML = '<tr><td colspan="8">No notices found.</td></tr>';
    } else {
      el.body.innerHTML = state.rows.map((r) => {
        const id = String(r.noticeId || '');
        const editBtn = state.canManage ? `<button type="button" class="pill" data-action="edit" data-id="${esc(id)}">Modify</button>` : '';
        const publishBtn = state.canManage && String(r.status || '') !== 'PUBLISHED'
          ? `<button type="button" class="pill" data-action="publish" data-id="${esc(id)}">Publish</button>`
          : '';
        const archiveBtn = state.canManage && String(r.status || '') !== 'ARCHIVED'
          ? `<button type="button" class="pill" data-action="archive" data-id="${esc(id)}">Archive</button>`
          : '';
        return '<tr>' +
          `<td><strong>${esc(r.title)}</strong><br/><small>${esc(r.noticeCode || '')}</small></td>` +
          `<td>${esc(r.campusName || 'All Campuses')}</td>` +
          `<td>${esc(r.priorityLevel || 'NORMAL')}</td>` +
          `<td>${esc(r.status || '')}</td>` +
          `<td>${Number(r.audienceCount || 0)} targets<br><small>${Number(r.engagement?.reads || 0)} read${r.requiresAcknowledgement?' / '+Number(r.engagement?.acknowledged||0)+' acknowledged':''}</small></td>` +
          `<td>${esc(fmtDate(r.visibleUntil))}</td>` +
          `<td>${esc(fmtDate(r.updatedAt || r.createdAt))}<br/><small>${esc(r.createdByName || '-')}</small></td>` +
          `<td>${editBtn} ${publishBtn} ${archiveBtn}</td>` +
          '</tr>';
      }).join('');
    }

    if (el.pageMeta instanceof HTMLElement) {
      el.pageMeta.textContent = `Page ${state.page} of ${state.totalPages} • ${state.total} record(s)`;
    }
    if (el.prevBtn instanceof HTMLButtonElement) el.prevBtn.disabled = state.page <= 1;
    if (el.nextBtn instanceof HTMLButtonElement) el.nextBtn.disabled = state.page >= state.totalPages;
    setMsg('Notices loaded.');
  }

  function openModal(row) {
    if (!(el.modal instanceof HTMLElement)) return;
    const r = row || {};
    if (el.modalTitle instanceof HTMLElement) el.modalTitle.textContent = row ? 'Modify Notice' : 'Add Notice';
    if (el.noticeId instanceof HTMLInputElement) el.noticeId.value = row ? String(r.noticeId || '') : '';
    if (el.formInstitution instanceof HTMLSelectElement) el.formInstitution.value = String(r.institutionId || state.institutionId || '');
    if (el.formCampus instanceof HTMLSelectElement) el.formCampus.value = String(r.campusId || '');
    if (el.title instanceof HTMLInputElement) el.title.value = String(r.title || '');
    if (el.priority instanceof HTMLSelectElement) el.priority.value = String(r.priorityLevel || 'NORMAL');
    if (el.visibleUntil instanceof HTMLInputElement) el.visibleUntil.value = toDateTimeLocal(r.visibleUntil);
    if (el.formStatus instanceof HTMLSelectElement) el.formStatus.value = String(r.status || 'DRAFT');
    if (el.content instanceof HTMLTextAreaElement) el.content.value = String(r.contentText || '');
    el.requireAck.value=r.requiresAcknowledgement?'yes':'no';
    renderRoleChecks(deriveTargetRoles(r));
    renderExistingAttachments(r.attachments || []);
    clearPendingAttachments();
    if (el.attachmentInput instanceof HTMLInputElement) el.attachmentInput.value = '';
    if (el.attachmentStatus instanceof HTMLElement) el.attachmentStatus.textContent = '';
    setFormMsg('');
    el.modal.classList.remove('hidden');
  }

  function closeModal() {
    if (el.modal instanceof HTMLElement) el.modal.classList.add('hidden');
  }

  async function loadDetail(noticeId) {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    const out = await window.GGShell.getJson(window.GGShell.api('/notices/' + encodeURIComponent(noticeId) + '?' + params.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load notice detail');
    return out.row || null;
  }

  async function upsert(statusOverride) {
    if (!state.canManage) throw new Error('Not allowed to manage notice board');
    const noticeIdValue = el.noticeId instanceof HTMLInputElement ? el.noticeId.value.trim() : '';
    const institutionIdValue = el.formInstitution instanceof HTMLSelectElement ? el.formInstitution.value.trim() : state.institutionId;
    const campusIdValue = el.formCampus instanceof HTMLSelectElement ? el.formCampus.value.trim() : '';
    const visibleUntilValue = fromDateTimeLocal(el.visibleUntil instanceof HTMLInputElement ? el.visibleUntil.value : '');
    const payload = {
      token: window.GGShell.getSessionToken(),
      ...(noticeIdValue ? { noticeId: noticeIdValue } : {}),
      institutionId: institutionIdValue,
      ...(campusIdValue ? { campusId: campusIdValue } : {}),
      title: el.title instanceof HTMLInputElement ? el.title.value.trim() : '',
      contentText: el.content instanceof HTMLTextAreaElement ? el.content.value : '',
      requiresAcknowledgement:el.requireAck.value==='yes',
      priorityLevel: el.priority instanceof HTMLSelectElement ? el.priority.value : 'NORMAL',
      ...(visibleUntilValue ? { visibleUntil: visibleUntilValue } : {}),
      targetRoles: selectedRoleCodes(),
      status: statusOverride || (el.formStatus instanceof HTMLSelectElement ? el.formStatus.value : 'DRAFT')
    };
    if (!payload.title) throw new Error('Title is required');
    const out = await window.GGShell.postJson(window.GGShell.api('/notices/upsert'), payload);
    if (!out.ok) throw new Error(out.error || 'Unable to save notice');
    return out;
  }

  async function uploadPendingAttachments(noticeId) {
    if (!noticeId || !state.pendingAttachments.length) return;
    if (el.attachmentStatus instanceof HTMLElement) el.attachmentStatus.textContent = 'Uploading attachments...';
    for (const item of state.pendingAttachments) {
      const out = await window.GGShell.postJson(
        window.GGShell.api(`/notices/${encodeURIComponent(noticeId)}/attachments`),
        {
          token: window.GGShell.getSessionToken(),
          institutionId: state.institutionId,
          fileName: item.fileName,
          fileType: item.fileType,
          mimeType: item.mimeType,
          fileDataUrl: item.fileDataUrl
        }
      );
      if (!out.ok) throw new Error(out.error || `Attachment upload failed for ${item.fileName}`);
    }
    clearPendingAttachments();
    if (el.attachmentStatus instanceof HTMLElement) el.attachmentStatus.textContent = 'Attachments uploaded.';
  }

  async function publish(noticeId) {
    const out = await window.GGShell.postJson(window.GGShell.api('/notices/publish'), {
      token: window.GGShell.getSessionToken(),
      institutionId: state.institutionId,
      noticeId
    });
    if (!out.ok) throw new Error(out.error || 'Unable to publish notice');
    return out;
  }

  async function archive(noticeId) {
    const out = await window.GGShell.postJson(window.GGShell.api('/notices/archive'), {
      token: window.GGShell.getSessionToken(),
      institutionId: state.institutionId,
      noticeId
    });
    if (!out.ok) throw new Error(out.error || 'Unable to archive notice');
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
        loadRows().catch((e) => setMsg(e.message || 'Unable to load notices', true));
      });
    }
    if (el.loadBtn instanceof HTMLButtonElement) {
      el.loadBtn.addEventListener('click', () => {
        state.campusId = el.campus instanceof HTMLSelectElement ? el.campus.value : '';
        state.page = 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load notices', true));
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
    if (el.closeBtn instanceof HTMLButtonElement) el.closeBtn.addEventListener('click', closeModal);
    if (el.saveDraftBtn instanceof HTMLButtonElement) {
      el.saveDraftBtn.addEventListener('click', async () => {
        try {
          const out = await upsert('DRAFT');
          await uploadPendingAttachments(String(out.noticeId || ''));
          await loadRows();
          closeModal();
          setMsg('Notice saved as draft.');
        } catch (err) {
          setFormMsg(err instanceof Error ? err.message : 'Unable to save draft', true);
        }
      });
    }
    if (el.saveBtn instanceof HTMLButtonElement) {
      el.saveBtn.addEventListener('click', async () => {
        try {
          const out = await upsert();
          await uploadPendingAttachments(String(out.noticeId || ''));
          await loadRows();
          closeModal();
          setMsg('Notice saved.');
        } catch (err) {
          setFormMsg(err instanceof Error ? err.message : 'Unable to save notice', true);
        }
      });
    }
    if (el.publishBtn instanceof HTMLButtonElement) {
      el.publishBtn.addEventListener('click', async () => {
        try {
          const out = await upsert('PUBLISHED');
          await uploadPendingAttachments(String(out.noticeId || ''));
          await publish(String(out.noticeId || ''));
          await loadRows();
          closeModal();
          setMsg('Notice published.');
        } catch (err) {
          setFormMsg(err instanceof Error ? err.message : 'Unable to publish notice', true);
        }
      });
    }
    if (el.body instanceof HTMLElement) {
      el.body.addEventListener('click', async (ev) => {
        const btn = ev.target instanceof HTMLElement ? ev.target.closest('button[data-action]') : null;
        if (!btn) return;
        const action = btn.getAttribute('data-action') || '';
        const noticeId = btn.getAttribute('data-id') || '';
        if (!noticeId) return;
        if (action === 'edit') {
          try {
            const detail = await loadDetail(noticeId);
            openModal(detail);
          } catch (err) {
            setMsg(err instanceof Error ? err.message : 'Unable to load notice detail', true);
          }
          return;
        }
        btn.setAttribute('disabled', 'disabled');
        try {
          if (action === 'publish') {
            await publish(noticeId);
            setMsg('Notice published.');
          } else if (action === 'archive') {
            await archive(noticeId);
            setMsg('Notice archived.');
          }
          await loadRows();
        } catch (err) {
          setMsg(err instanceof Error ? err.message : 'Unable to update notice', true);
        } finally {
          btn.removeAttribute('disabled');
        }
      });
    }
    if (el.pendingAttachments instanceof HTMLElement) {
      el.pendingAttachments.addEventListener('click', (ev) => {
        const btn = ev.target instanceof HTMLElement ? ev.target.closest('button[data-remove-attachment]') : null;
        if (!btn) return;
        const index = Number(btn.getAttribute('data-remove-attachment'));
        if (!Number.isInteger(index) || index < 0 || index >= state.pendingAttachments.length) return;
        state.pendingAttachments.splice(index, 1);
        renderPendingAttachments();
      });
    }
    if (el.roleChecks instanceof HTMLElement) {
      el.roleChecks.addEventListener('click', (ev) => {
        const btn = ev.target instanceof HTMLElement ? ev.target.closest('button[data-role-bulk]') : null;
        if (btn) {
          applyRoleBulkSelection(String(btn.getAttribute('data-role-bulk') || ''));
          return;
        }
      });
      el.roleChecks.addEventListener('change', (ev) => {
        const input = ev.target instanceof HTMLInputElement ? ev.target : null;
        if (input && input.hasAttribute('data-role-code')) updateRoleSummary();
      });
    }
    if (el.attachmentInput instanceof HTMLInputElement) {
      el.attachmentInput.addEventListener('change', () => {
        const files = Array.from(el.attachmentInput.files || []);
        if (!files.length) return;
        const accepted = files.filter((file) => {
          const mime = String(file.type || '').toLowerCase();
          return mime.startsWith('image/') || ['application/pdf','audio/mpeg','video/mp4'].includes(mime);
        });
        if (accepted.length !== files.length && el.attachmentStatus instanceof HTMLElement) {
          el.attachmentStatus.textContent = 'Only images, PDF, MP3 and MP4 files were added.';
        }
        Promise.all(accepted.map((file) => new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve({
            fileName: String(file.name || 'attachment'),
            mimeType: String(file.type || 'application/octet-stream'),
            fileType: file.type==='application/pdf'?'PDF':file.type.split('/')[0].toUpperCase(),
            fileDataUrl: String(reader.result || '')
          });
          reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
          reader.readAsDataURL(file);
        }))).then((items) => {
          state.pendingAttachments = state.pendingAttachments.concat(items);
          renderPendingAttachments();
          if (el.attachmentStatus instanceof HTMLElement) {
            el.attachmentStatus.textContent = `${state.pendingAttachments.length} attachment(s) ready.`;
          }
          el.attachmentInput.value = '';
        }).catch((err) => {
          if (el.attachmentStatus instanceof HTMLElement) {
            el.attachmentStatus.textContent = err instanceof Error ? err.message : 'Unable to prepare attachments';
          }
        });
      });
    }
    if (el.modal instanceof HTMLElement) {
      el.modal.addEventListener('click', (ev) => {
        if (ev.target === el.modal) closeModal();
      });
    }
  }

  function mount() {
    window.GGShell.mountPage({
      title: 'Manage Notice Board',
      activeNav: 'manage_notice_board',
      includeContextPanel: false,
      contentHtml:
        window.GGShell.templates.adminTableCard({
          heading: 'Notice Board Management',
          addBtnId: 'mnAddBtn',
          addBtnLabel: 'Add Notice',
          filtersHtml:
            '<label><span>Institution</span><select id="mnInstitution"></select></label>' +
            '<label><span>Campus</span><select id="mnCampus"></select></label>' +
            '<label><span>Status</span><select id="mnStatus"><option value="">All</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="ARCHIVED">Archived</option></select></label>' +
            '<label><span>Search</span><input id="mnSearch" placeholder="Search title/message" /></label>' +
            '<button id="mnLoadBtn" type="button" class="pill">Load</button>' +
            '<select id="mnPageSize" class="table-page-size-select" aria-label="Page Size"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select>' +
            '<button id="mnPrevBtn" type="button" class="pill">Prev</button>' +
            '<button id="mnNextBtn" type="button" class="pill">Next</button>',
          pageMetaId: 'mnPageMeta',
          tableHeadHtml:
            '<tr><th>Title</th><th>Campus</th><th>Priority</th><th>Status</th><th>Audience</th><th>Visible Until</th><th>Updated</th><th>Actions</th></tr>',
          tableBodyId: 'mnBody',
          statusId: 'mnMsg'
        }) +
        window.GGShell.templates.adminModal({
          id: 'mnModal',
          titleId: 'mnModalTitle',
          title: 'Add Notice',
          bodyHtml:
            '<input id="mnNoticeId" type="hidden" />' +
            '<div class="admin-form-grid circular-form-grid">' +
            '<label><span>Institution *</span><select id="mnFormInstitution"></select></label>' +
            '<label><span>Campus</span><select id="mnFormCampus"></select></label>' +
            '<label><span>Title *</span><input id="mnTitle" maxlength="200" placeholder="Notice title" /></label>' +
            '<label><span>Priority</span><select id="mnPriority"><option value="NORMAL">Normal</option><option value="LOW">Low</option><option value="HIGH">High</option><option value="URGENT">Urgent</option></select></label>' +
            '<label><span>Visible Until</span><input id="mnVisibleUntil" type="datetime-local" /></label>' +
            '<label><span>Status</span><select id="mnFormStatus"><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="ARCHIVED">Archived</option></select></label>' +
            '<label class="full-width"><span>Message *</span><textarea id="mnContent" rows="6" placeholder="Notice message"></textarea></label>' +
            '<label class="full-width"><span>Require acknowledgement</span><select id="mnRequireAck"><option value="no">No</option><option value="yes">Yes</option></select></label>' +
            '<div class="full-width"><span style="font-weight:700;">Audience Roles</span><div id="mnRoleChecks" class="notification-list audience-role-panel"></div><div id="mnRoleSummary" class="context-meta">Leave empty to publish for all roles within the selected scope.</div></div>' +
            '<div class="full-width"><span style="font-weight:700;">Attachments</span><div class="context-meta">Images, PDF, MP3 and MP4.</div><input id="mnAttachmentInput" type="file" accept="image/*,application/pdf,audio/mpeg,video/mp4" multiple /><div id="mnAttachmentStatus" class="context-meta"></div><div id="mnPendingAttachments" class="notification-list"></div><div id="mnExistingAttachments"></div></div>' +
            '</div>' +
            '<p id="mnFormMsg" class="msg"></p>',
          actionsHtml:
            '<button id="mnSaveDraftBtn" type="button" class="pill">Save Draft</button>' +
            '<button id="mnSaveBtn" type="button" class="pill">Save</button>' +
            '<button id="mnPublishBtn" type="button" class="pill">Publish</button>' +
            '<button id="mnCloseBtn" type="button" class="pill">Close</button>'
        })
    });
    document.body.classList.add('masters-page');
  }

  function bindEls() {
    el.institution = document.getElementById('mnInstitution');
    el.campus = document.getElementById('mnCampus');
    el.status = document.getElementById('mnStatus');
    el.search = document.getElementById('mnSearch');
    el.loadBtn = document.getElementById('mnLoadBtn');
    el.addBtn = document.getElementById('mnAddBtn');
    el.pageSize = document.getElementById('mnPageSize');
    el.prevBtn = document.getElementById('mnPrevBtn');
    el.nextBtn = document.getElementById('mnNextBtn');
    el.pageMeta = document.getElementById('mnPageMeta');
    el.body = document.getElementById('mnBody');
    el.msg = document.getElementById('mnMsg');
    el.modal = document.getElementById('mnModal');
    el.modalTitle = document.getElementById('mnModalTitle');
    el.formMsg = document.getElementById('mnFormMsg');
    el.noticeId = document.getElementById('mnNoticeId');
    el.formInstitution = document.getElementById('mnFormInstitution');
    el.formCampus = document.getElementById('mnFormCampus');
    el.title = document.getElementById('mnTitle');
    el.priority = document.getElementById('mnPriority');
    el.visibleUntil = document.getElementById('mnVisibleUntil');
    el.requireAck = document.getElementById('mnRequireAck');
    el.formStatus = document.getElementById('mnFormStatus');
    el.content = document.getElementById('mnContent');
    el.roleChecks = document.getElementById('mnRoleChecks');
    el.roleSummary = document.getElementById('mnRoleSummary');
    el.attachmentInput = document.getElementById('mnAttachmentInput');
    el.attachmentStatus = document.getElementById('mnAttachmentStatus');
    el.pendingAttachments = document.getElementById('mnPendingAttachments');
    el.existingAttachments = document.getElementById('mnExistingAttachments');
    el.saveDraftBtn = document.getElementById('mnSaveDraftBtn');
    el.saveBtn = document.getElementById('mnSaveBtn');
    el.publishBtn = document.getElementById('mnPublishBtn');
    el.closeBtn = document.getElementById('mnCloseBtn');
  }

  async function boot() {
    mount();
    bindEls();
    try {
      await window.GGShell.boot();
      window.GGShell.setBusy(true, 'Notice Board', 'Loading notice board management...');
      state.institutionId = String((window.GGShell.getActiveProfile?.() || {}).institutionId || '');
      bind();
      await loadLookups();
      await loadRows();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to load notice board management', true);
    } finally {
      window.GGShell.setBusy(false);
    }
  }

  boot();
})();
