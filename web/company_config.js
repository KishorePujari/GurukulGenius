(function () {
  'use strict';

  const pane = document.getElementById('companyPoliciesPane');
  const statusEl = document.getElementById('companyStatus');
  const refreshBtn = document.getElementById('companyPolicyRefreshBtn');
  const POLICY_MODES = window.GGShell.policyModes;
  let catalog = [];

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? '#b42318' : '';
  }

  function optionHtml(values, selected) {
    return values.map((v) => `<option value="${v}" ${String(v) === String(selected) ? 'selected' : ''}>${v}</option>`).join('');
  }

  function roleOptions() {
    return ['*', 'COMPANY_CEO', 'COMPANY_ASSOCIATE', 'CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN', 'PRINCIPAL', 'TEACHER', 'PARENT', 'STUDENT'];
  }

  function policyOverrideValue(value) {
    if (value === true) return 'true';
    if (value === false) return 'false';
    return 'null';
  }

  function renderPolicies(policies, canManage) {
    pane.innerHTML = '';
    if (!canManage) {
      pane.innerHTML = '<div class="policy-row"><div class="policy-head">You do not have access to company-level policy management.</div></div>';
      return;
    }

    const add = document.createElement('section');
    add.className = 'policy-row';
    add.innerHTML = `
      <div class="policy-head">Add / Update Software Policy</div>
      <div class="policy-form">
        <select class="p-code">${optionHtml(catalog.map((x) => x.notificationCode), catalog[0]?.notificationCode || '')}</select>
        <select class="p-role">${optionHtml(roleOptions(), '*')}</select>
        <button type="button" class="p-save">Save</button>
      </div>
      <div class="policy-form">
        <select class="p-mode">${optionHtml(POLICY_MODES, 'INHERIT')}</select>
        <select class="p-override"><option value="null">Auto</option><option value="true">Default ON</option><option value="false">Default OFF</option></select>
        <span></span>
      </div>
    `;

    add.querySelector('.p-save').addEventListener('click', async () => {
      const out = await window.GGShell.putJson(window.GGShell.api('/notifications/software/policies'), {
        token: window.GGShell.getSessionToken(),
        notificationCode: add.querySelector('.p-code').value,
        roleCode: add.querySelector('.p-role').value,
        policyMode: add.querySelector('.p-mode').value,
        defaultEnabledOverride: add.querySelector('.p-override').value === 'null' ? null : add.querySelector('.p-override').value === 'true'
      });
      if (!out.ok) return setStatus(out.error || 'Policy save failed', true);
      setStatus('Policy saved.');
      await loadPage();
    });

    pane.appendChild(add);

    (policies || []).forEach((p) => {
      const row = document.createElement('section');
      row.className = 'policy-row';
      row.innerHTML = `
        <div class="policy-head">${p.notificationCode} • ${p.roleCode}</div>
        <div class="policy-form">
          <select class="p-mode">${optionHtml(POLICY_MODES, p.policyMode)}</select>
          <select class="p-override">
            <option value="null" ${policyOverrideValue(p.defaultEnabledOverride) === 'null' ? 'selected' : ''}>Auto</option>
            <option value="true" ${policyOverrideValue(p.defaultEnabledOverride) === 'true' ? 'selected' : ''}>Default ON</option>
            <option value="false" ${policyOverrideValue(p.defaultEnabledOverride) === 'false' ? 'selected' : ''}>Default OFF</option>
          </select>
          <button type="button" class="p-save">Save</button>
        </div>
      `;

      row.querySelector('.p-save').addEventListener('click', async () => {
        const out = await window.GGShell.putJson(window.GGShell.api('/notifications/software/policies'), {
          token: window.GGShell.getSessionToken(),
          notificationCode: p.notificationCode,
          roleCode: p.roleCode,
          policyMode: row.querySelector('.p-mode').value,
          defaultEnabledOverride: row.querySelector('.p-override').value === 'null' ? null : row.querySelector('.p-override').value === 'true'
        });
        if (!out.ok) return setStatus(out.error || 'Policy save failed', true);
        setStatus('Policy saved.');
        await loadPage();
      });

      pane.appendChild(row);
    });
  }

  async function loadPage() {
    setStatus('Loading company policies...');
    const token = window.GGShell.getSessionToken();

    const [catalogOut, policyOut] = await Promise.all([
      window.GGShell.getJson(window.GGShell.api('/notifications/catalog')),
      window.GGShell.getJson(window.GGShell.api('/notifications/software/policies?token=' + encodeURIComponent(token)))
    ]);

    if (!catalogOut.ok) return setStatus(catalogOut.error || 'Failed to load catalog', true);
    if (!policyOut.ok) return setStatus(policyOut.error || 'Failed to load policies', true);

    catalog = Array.isArray(catalogOut.catalog) ? catalogOut.catalog : [];
    renderPolicies(policyOut.policies || [], Boolean(policyOut.canManage));
    setStatus('Loaded.');
  }

  refreshBtn.addEventListener('click', loadPage);

  (async () => {
    await window.GGShell.boot();
    await loadPage();
  })();
})();
