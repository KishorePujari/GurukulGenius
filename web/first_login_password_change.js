const form = document.getElementById('firstLoginPasswordForm');
const msgEl = document.getElementById('firstLoginMessage');
const waitOverlay = document.getElementById('waitOverlay');
const waitTitle = document.getElementById('waitTitle');
const waitText = document.getElementById('waitText');
const apiRoot = (window.GG_CONFIG && window.GG_CONFIG.API_V1_ROOT) || '/v1';

function api(path) {
  return `${apiRoot}${path}`;
}

function goToLogin(reason = 'unauthorized') {
  window.location.href = `./index.html?reason=${encodeURIComponent(reason)}`;
}

function goToDashboard() {
  window.location.href = './dashboard.html';
}

function setMessage(text, isError = false) {
  if (!msgEl) return;
  msgEl.textContent = String(text || '');
  msgEl.style.color = isError ? 'var(--message-error,#b42318)' : 'var(--message-info,#0f2f93)';
}

function setBusy(isBusy, title = 'Please wait', text = 'Processing your request...') {
  if (!waitOverlay) return;
  if (waitTitle) waitTitle.textContent = title;
  if (waitText) waitText.textContent = text;
  waitOverlay.classList.toggle('hidden', !isBusy);
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  return { status: res.status, data: await res.json() };
}

async function getJson(url) {
  const res = await fetch(url);
  return { status: res.status, data: await res.json() };
}

async function readAuth() {
  if (window.GGSession) return window.GGSession.read();
  try {
    const raw = localStorage.getItem('gg_auth');
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (_err) {
    return null;
  }
}

function writeAuth(next) {
  if (window.GGSession) return window.GGSession.update(next);
  localStorage.setItem('gg_auth', JSON.stringify(next));
}

async function ensureForcedPasswordFlow() {
  const auth = await readAuth();
  const token = String(auth?.token || '').trim();
  if (!token) {
    goToLogin('unauthorized');
    return;
  }

  setBusy(true, 'Checking session', 'Verifying account status...');
  try {
    const out = await getJson(`${api('/auth/me/context')}?token=${encodeURIComponent(token)}`);
    if (!out.data?.ok) {
      goToLogin(out.status === 401 ? 'session-expired' : 'unauthorized');
      return;
    }
    if (!Boolean(out.data.requiresPasswordChange)) {
      goToDashboard();
      return;
    }
    await writeAuth({
      ...auth,
      profiles: out.data.profiles || auth.profiles || [],
      activeProfile: out.data.activeProfile || auth.activeProfile || null,
      requiresPasswordChange: true
    });
    setMessage('Please set a new password to continue.');
  } catch (_err) {
    setMessage('Unable to verify session right now.', true);
  } finally {
    setBusy(false);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const auth = await readAuth();
  const token = String(auth?.token || '').trim();
  if (!token) {
    goToLogin('unauthorized');
    return;
  }

  const currentPassword = String(document.getElementById('currentPassword')?.value || '');
  const newPassword = String(document.getElementById('newPassword')?.value || '');
  const confirmPassword = String(document.getElementById('confirmPassword')?.value || '');

  if (!currentPassword || !newPassword || !confirmPassword) {
    setMessage('Enter current password, new password and confirm password.', true);
    return;
  }
  if (newPassword.length < 6) {
    setMessage('New password must be at least 6 characters.', true);
    return;
  }
  if (newPassword !== confirmPassword) {
    setMessage('New password and confirm password do not match.', true);
    return;
  }

  setBusy(true, 'Updating password', 'Applying secure password update...');
  try {
    const out = await postJson(api('/auth/password/change'), {
      token,
      currentPassword,
      newPassword
    });

    if (!out.data?.ok) {
      const err = String(out.data?.error || '').toLowerCase();
      if (err.includes('current password')) {
        setMessage('Current password is incorrect.', true);
      } else if (err.includes('session') || out.status === 401) {
        goToLogin('session-expired');
      } else {
        setMessage(out.data?.error || 'Unable to update password.', true);
      }
      return;
    }

    await writeAuth({
      ...auth,
      requiresPasswordChange: false
    });
    setMessage('Password updated successfully. Redirecting...');
    setTimeout(goToDashboard, 350);
  } catch (_err) {
    setMessage('Password update failed. Please try again.', true);
  } finally {
    setBusy(false);
  }
});

ensureForcedPasswordFlow();
