(function () {
  'use strict';
  window.GGShell.mountPage({
    title: 'Personal Settings',
    activeNav: 'personal_settings',
    contentHtml: window.GGShell.templates.personalPreferencesCard() + window.GGShell.templates.changePasswordCard()
  });

  const pane = document.getElementById('personalPreferencesPane');
  const statusEl = document.getElementById('personalStatus');
  const refreshBtn = document.getElementById('personalPrefsRefreshBtn');
  const saveBtn = document.getElementById('personalPrefsSaveBtn');
  const form = document.getElementById('personalPasswordForm');
  const currentPasswordInput = document.getElementById('personalCurrentPasswordInput');
  const newPasswordInput = document.getElementById('personalNewPasswordInput');
  const confirmPasswordInput = document.getElementById('personalConfirmPasswordInput');

  const draft = new Map();

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? '#b42318' : '';
  }

  function renderPreferences(items) {
    pane.innerHTML = '';
    draft.clear();

    if (!Array.isArray(items) || !items.length) {
      pane.innerHTML = '<div class="notif-row"><div class="notif-name">No notification settings found.</div></div>';
      return;
    }

    items.forEach((item) => {
      const code = String(item.notificationCode || '');
      const enabled = Boolean(item.enabled);
      const editable = Boolean(item.isEditable);
      draft.set(code, enabled);

      const row = document.createElement('section');
      row.className = 'notif-row';
      row.innerHTML = `
        <div class="notif-top">
          <div class="notif-name">${item.notificationName || code}</div>
          <input class="notif-toggle" type="checkbox" ${enabled ? 'checked' : ''} ${editable ? '' : 'disabled'} />
        </div>
        <div class="notif-desc">${item.description || ''}</div>
        <div class="notif-meta">Code: ${code} • Source: ${item.source || '-'}</div>
        <div class="notif-meta ${editable ? '' : 'notif-lock'}">${editable ? '' : (item.lockReason || 'Locked by policy')}</div>
      `;

      const toggle = row.querySelector('.notif-toggle');
      if (toggle) {
        toggle.addEventListener('change', () => {
          draft.set(code, Boolean(toggle.checked));
        });
      }

      pane.appendChild(row);
    });
  }

  async function loadPage() {
    setStatus('Loading personal settings...');
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api('/notifications/preferences?token=' + encodeURIComponent(token)));
    if (!out.ok) return setStatus(out.error || 'Failed to load settings', true);
    renderPreferences(out.preferences || []);
    setStatus('Loaded.');
  }

  async function savePreferences() {
    const updates = Array.from(draft.entries()).map(([notificationCode, enabled]) => ({ notificationCode, enabled: Boolean(enabled) }));
    if (!updates.length) return setStatus('Nothing to save.');

    setStatus('Saving preferences...');
    const out = await window.GGShell.patchJson(window.GGShell.api('/notifications/preferences'), {
      token: window.GGShell.getSessionToken(),
      updates
    });
    if (!out.ok) return setStatus(out.error || 'Failed to save settings', true);
    renderPreferences(out.preferences || []);
    setStatus('Preferences saved.');
  }

  async function changePassword() {
    const currentPassword = String(currentPasswordInput.value || '');
    const newPassword = String(newPasswordInput.value || '');
    const confirmPassword = String(confirmPasswordInput.value || '');

    if (!currentPassword || !newPassword || !confirmPassword) return setStatus('Fill all password fields', true);
    if (newPassword !== confirmPassword) return setStatus('New password and confirmation do not match', true);

    setStatus('Changing password...');
    const out = await window.GGShell.postJson(window.GGShell.api('/auth/password/change'), {
      token: window.GGShell.getSessionToken(),
      currentPassword,
      newPassword
    });
    if (!out.ok) return setStatus(out.error || 'Password change failed', true);

    currentPasswordInput.value = '';
    newPasswordInput.value = '';
    confirmPasswordInput.value = '';
    setStatus('Password changed successfully.');
  }

  refreshBtn.addEventListener('click', loadPage);
  saveBtn.addEventListener('click', savePreferences);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    await changePassword();
  });

  (async () => {
    await window.GGShell.boot();
    await loadPage();
  })();
})();
