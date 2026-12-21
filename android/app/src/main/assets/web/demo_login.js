const form = document.getElementById('demoStartForm');
const roleSelect = document.getElementById('demoRole');
const messageEl = document.getElementById('demoMessage');
const roleHintEl = document.getElementById('demoRoleHint');
const waitOverlay = document.getElementById('waitOverlay');
const waitTitle = document.getElementById('waitTitle');
const waitText = document.getElementById('waitText');
const apiRoot = (window.GG_CONFIG && window.GG_CONFIG.API_V1_ROOT) || '/v1';
let demoRoles = [];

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

function escapeHtml(value) {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function updateRoleHint() {
  if (!roleHintEl) return;
  const selectedRoleCode = String(roleSelect?.value || '').trim().toUpperCase();
  const activeRole = demoRoles.find((role) => String(role.roleCode || '').trim().toUpperCase() === selectedRoleCode);
  roleHintEl.textContent = activeRole?.description
    ? String(activeRole.description)
    : 'Choose a role to explore a guided public demo environment.';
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
  try {
    if (window.GGNative && typeof window.GGNative.setSessionToken === 'function') {
      window.GGNative.setSessionToken(String(payload.token || ''));
    }
  } catch (_err) {
    // Ignore native bridge sync failures on plain web.
  }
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
    demoRoles = roles;
    roleSelect.innerHTML = roles
      .map((role) => {
        const roleCode = escapeHtml(String(role.roleCode || ''));
        const roleLabel = escapeHtml(String(role.displayName || role.roleName || role.roleCode || ''));
        return `<option value="${roleCode}">${roleLabel}</option>`;
      })
      .join('');
    updateRoleHint();
    setMessage(`Demo school ready (${String(out.data.institutionCode || '')}) • sample data is refreshed regularly.`);
  } catch (_err) {
    roleSelect.innerHTML = '<option value="">No roles available</option>';
    setMessage('Unable to load demo roles. Check API connectivity.', true);
  }
}

roleSelect?.addEventListener('change', updateRoleHint);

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
