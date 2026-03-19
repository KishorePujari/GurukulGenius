const form = document.getElementById('demoStartForm');
const roleSelect = document.getElementById('demoRole');
const messageEl = document.getElementById('demoMessage');
const waitOverlay = document.getElementById('waitOverlay');
const waitTitle = document.getElementById('waitTitle');
const waitText = document.getElementById('waitText');
const apiRoot = (window.GG_CONFIG && window.GG_CONFIG.API_V1_ROOT) || '/v1';

function api(path) {
  return `${apiRoot}${path}`;
}

function setBusy(isBusy, title = 'Please wait', text = 'Loading demo environment...') {
  if (!waitOverlay) return;
  waitTitle.textContent = title;
  waitText.textContent = text;
  waitOverlay.classList.toggle('hidden', !isBusy);
}

function setMessage(msg, isError = false) {
  if (!messageEl) return;
  messageEl.textContent = String(msg || '');
  messageEl.style.color = isError ? '#b42318' : '#0f2f93';
}

async function getJson(url) {
  const res = await fetch(url);
  return { status: res.status, data: await res.json() };
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  return { status: res.status, data: await res.json() };
}

function persistAuth(payload) {
  const auth = {
    token: payload.token,
    refreshToken: payload.refreshToken,
    profiles: payload.profiles || [],
    activeProfile: payload.activeProfile || null,
    requiresPasswordChange: false,
    isDemo: Boolean(payload.isDemo),
    demoRoleCode: String(payload.demoRoleCode || ''),
    demoRoleName: String(payload.demoRoleName || ''),
    demoInstitutionCode: String(payload.demoInstitutionCode || ''),
    loggedInAt: new Date().toISOString()
  };
  localStorage.setItem('gg_auth', JSON.stringify(auth));
}

async function loadRoles() {
  roleSelect.innerHTML = '<option value="">Loading roles...</option>';
  try {
    const out = await getJson(api('/auth/demo/roles'));
    if (!out.data?.ok) {
      roleSelect.innerHTML = '<option value="">No roles available</option>';
      setMessage(out.data?.error || 'Demo roles unavailable.', true);
      return;
    }
    const roles = Array.isArray(out.data.roles) ? out.data.roles : [];
    if (!roles.length) {
      roleSelect.innerHTML = '<option value="">No roles available</option>';
      setMessage('No demo roles configured.', true);
      return;
    }
    roleSelect.innerHTML = roles
      .map((role) => `<option value="${String(role.roleCode || '')}">${String(role.roleName || role.roleCode || '')}</option>`)
      .join('');
    setMessage(`Demo school ready (${String(out.data.institutionCode || '')}).`);
  } catch (_err) {
    roleSelect.innerHTML = '<option value="">No roles available</option>';
    setMessage('Unable to load demo roles. Check API connectivity.', true);
  }
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const roleCode = String(roleSelect?.value || '').trim();
  if (!roleCode) return setMessage('Select a role to continue.', true);

  setBusy(true, 'Starting demo', 'Preparing your demo profile...');
  try {
    const out = await postJson(api('/auth/demo/start'), { roleCode });
    if (!out.data?.ok) return setMessage(out.data?.error || 'Unable to start demo.', true);
    persistAuth(out.data);
    setMessage('Demo ready. Redirecting...');
    setTimeout(() => {
      window.location.href = './dashboard.html';
    }, 220);
  } catch (_err) {
    setMessage('Unable to reach server. Check API and network.', true);
  } finally {
    setBusy(false);
  }
});

loadRoles();
