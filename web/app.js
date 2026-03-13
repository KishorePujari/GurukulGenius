const loginForm = document.getElementById('loginForm');
const messageEl = document.getElementById('message');
const modeSwitch = document.getElementById('modeSwitch');
const modeToggle = document.getElementById('modeToggle');
const modePasswordText = document.getElementById('modePasswordText');
const modeOtpText = document.getElementById('modeOtpText');
const passwordField = document.getElementById('passwordField');
const otpField = document.getElementById('otpField');
const sendOtpBtn = document.getElementById('sendOtpBtn');
const waitOverlay = document.getElementById('waitOverlay');
const waitTitle = document.getElementById('waitTitle');
const waitText = document.getElementById('waitText');
const apiRoot = (window.GG_CONFIG && window.GG_CONFIG.API_V1_ROOT) || '/v1';

let authMode = 'password';

function setMessage(msg, isError = false) {
  messageEl.textContent = msg;
  messageEl.style.color = isError ? '#b42318' : '#0f2f93';
}

function friendlyAuthError(raw, fallback) {
  const text = String(raw || '').toLowerCase();
  if (!text) return fallback;
  if (text.includes('password')) return 'Password must be at least 6 characters.';
  if (text.includes('mobile')) return 'Enter a valid mobile number.';
  if (text.includes('otp')) return 'Enter a valid OTP.';
  if (text.includes('token')) return 'Session is invalid. Please login again.';
  return fallback;
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return { status: res.status, data: await res.json() };
}

function api(path) {
  return `${apiRoot}${path}`;
}

function setBusy(isBusy, title = 'Please wait', text = 'Processing your request...') {
  if (!waitOverlay) return;
  waitTitle.textContent = title;
  waitText.textContent = text;
  waitOverlay.classList.toggle('hidden', !isBusy);
}

function setAuthMode(mode) {
  authMode = mode === 'otp' ? 'otp' : 'password';
  modeSwitch.classList.toggle('is-otp', authMode === 'otp');
  modeToggle.setAttribute('aria-checked', authMode === 'otp' ? 'true' : 'false');
  modeToggle.setAttribute('aria-label', authMode === 'otp' ? 'Use Password login' : 'Use OTP login');
  modePasswordText.classList.toggle('active', authMode === 'password');
  modeOtpText.classList.toggle('active', authMode === 'otp');
  passwordField.classList.toggle('hidden', authMode !== 'password');
  otpField.classList.toggle('hidden', authMode !== 'otp');
}

function persistAuth(payload) {
  const auth = {
    token: payload.token,
    refreshToken: payload.refreshToken,
    profiles: payload.profiles || [],
    activeProfile: payload.activeProfile || null,
    loggedInAt: new Date().toISOString()
  };
  localStorage.setItem('gg_auth', JSON.stringify(auth));
}

function goToDashboard() {
  window.location.href = './dashboard.html';
}

function applyLoginNoticeFromQuery() {
  try {
    const params = new URLSearchParams(window.location.search || '');
    const reason = String(params.get('reason') || '').trim();
    if (!reason) return;
    const noticeMap = {
      'session-expired': 'Your session expired. Please login again.',
      unauthorized: 'Please login to continue.',
      'logged-out': 'You have been logged out.'
    };
    const msg = noticeMap[reason] || 'Please login to continue.';
    setMessage(msg, false);
  } catch (_err) {
    // Ignore query parse errors
  }
}

async function handlePasswordLogin() {
  const mobile = document.getElementById('mobile').value.trim();
  const password = document.getElementById('password').value;
  setBusy(true, 'Signing in', 'Validating credentials...');
  try {
    const out = await postJson(api('/auth/login'), { mobile, password });
    if (!out.data.ok) {
      const fallback = out.status === 401 ? 'Invalid mobile or password.' : 'Login failed.';
      return setMessage(friendlyAuthError(out.data.error, fallback), true);
    }
    persistAuth(out.data);
    setMessage('Login successful. Redirecting...');
    setTimeout(goToDashboard, 250);
  } catch (_err) {
    setMessage('Login request failed', true);
  } finally {
    setBusy(false);
  }
}

async function handleOtpLogin() {
  const mobile = document.getElementById('mobile').value.trim();
  const otp = document.getElementById('otp').value.trim();
  if (!otp) return setMessage('Enter OTP or click Send OTP', true);

  setBusy(true, 'Verifying OTP', 'Checking OTP and creating session...');
  try {
    const out = await postJson(api('/auth/otp/verify'), { mobile, otp });
    if (!out.data.ok) {
      const fallback = out.status === 401 ? 'Invalid or expired OTP.' : 'OTP verification failed.';
      return setMessage(friendlyAuthError(out.data.error, fallback), true);
    }
    persistAuth(out.data);
    setMessage('OTP verified. Redirecting...');
    setTimeout(goToDashboard, 250);
  } catch (_err) {
    setMessage('OTP verification failed', true);
  } finally {
    setBusy(false);
  }
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setMessage(authMode === 'password' ? 'Signing in...' : 'Verifying OTP...');
  if (authMode === 'password') return handlePasswordLogin();
  return handleOtpLogin();
});

sendOtpBtn.addEventListener('click', async () => {
  const mobile = document.getElementById('mobile').value.trim();
  setBusy(true, 'Sending OTP', 'Requesting one-time password...');
  try {
    const out = await postJson(api('/auth/otp/request'), { mobile });
    if (!out.data.ok) {
      return setMessage(friendlyAuthError(out.data.error, 'Unable to send OTP.'), true);
    }
    setMessage(out.data.hint || 'OTP sent.');
  } catch (_err) {
    setMessage('Failed to request OTP', true);
  } finally {
    setBusy(false);
  }
});

modeToggle.addEventListener('click', () => setAuthMode(authMode === 'password' ? 'otp' : 'password'));
modePasswordText.addEventListener('click', () => setAuthMode('password'));
modeOtpText.addEventListener('click', () => setAuthMode('otp'));
setAuthMode('password');
applyLoginNoticeFromQuery();
