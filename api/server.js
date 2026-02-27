const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 8080);
const WEB_ROOT = path.join(__dirname, '..', 'web');

const users = {
  '9999999999': {
    password: 'Admin@123',
    otpEnabled: true,
    profiles: [
      { profileId: 'P-001', roleCode: 'SUPER_ADMIN', tenantId: 'TENANT_DEMO_01', campusId: 'CAMPUS_01', name: 'Kishore Pujari' },
      { profileId: 'P-002', roleCode: 'CAMPUS_ADMIN', tenantId: 'TENANT_DEMO_01', campusId: 'CAMPUS_02', name: 'Kishore Pujari' }
    ]
  }
};

const pendingOtp = new Map();
const sessions = new Map();

function sendJson(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function notFound(res) {
  sendJson(res, 404, { ok: false, error: 'Not found' });
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk.toString('utf8');
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res) {
  const reqPath = req.url === '/' ? '/index.html' : req.url;
  const cleaned = path.normalize(reqPath).replace(/^\.+/, '');
  const full = path.join(WEB_ROOT, cleaned);

  if (!full.startsWith(WEB_ROOT)) {
    return notFound(res);
  }

  fs.stat(full, (err, stat) => {
    if (err || !stat.isFile()) {
      return notFound(res);
    }
    const ext = path.extname(full).toLowerCase();
    const ct = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8'
    }[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': ct });
    fs.createReadStream(full).pipe(res);
  });
}

function createSession(mobile, profile) {
  const token = crypto.randomBytes(24).toString('hex');
  const refreshToken = crypto.randomBytes(24).toString('hex');
  sessions.set(token, {
    mobile,
    profile,
    refreshToken,
    createdAt: Date.now()
  });
  return { token, refreshToken };
}

async function handleLogin(req, res) {
  const body = await parseBody(req);
  const mobile = String(body.mobile || '').trim();
  const password = String(body.password || '');
  const user = users[mobile];

  if (!user || user.password !== password) {
    return sendJson(res, 401, { ok: false, error: 'Invalid credentials' });
  }

  if (user.otpEnabled) {
    const otp = '123456';
    pendingOtp.set(mobile, { otp, exp: Date.now() + 5 * 60 * 1000 });
    return sendJson(res, 200, { ok: true, otpRequired: true, hint: 'Use 123456 for demo' });
  }

  const selected = user.profiles[0];
  const session = createSession(mobile, selected);
  return sendJson(res, 200, {
    ok: true,
    otpRequired: false,
    ...session,
    profiles: user.profiles,
    activeProfile: selected
  });
}

async function handleOtpVerify(req, res) {
  const body = await parseBody(req);
  const mobile = String(body.mobile || '').trim();
  const otp = String(body.otp || '').trim();
  const record = pendingOtp.get(mobile);
  const user = users[mobile];

  if (!record || !user || Date.now() > record.exp || otp !== record.otp) {
    return sendJson(res, 401, { ok: false, error: 'Invalid OTP' });
  }

  pendingOtp.delete(mobile);
  const selected = user.profiles[0];
  const session = createSession(mobile, selected);
  return sendJson(res, 200, {
    ok: true,
    ...session,
    profiles: user.profiles,
    activeProfile: selected
  });
}

async function handleProfileSelect(req, res) {
  const body = await parseBody(req);
  const token = String(body.token || '');
  const profileId = String(body.profileId || '');
  const session = sessions.get(token);
  if (!session) return sendJson(res, 401, { ok: false, error: 'Session expired' });

  const user = users[session.mobile];
  const found = (user.profiles || []).find((p) => p.profileId === profileId);
  if (!found) return sendJson(res, 404, { ok: false, error: 'Profile not found' });

  session.profile = found;
  return sendJson(res, 200, { ok: true, activeProfile: found });
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/v1/health') {
      return sendJson(res, 200, { ok: true, service: 'fresh-auth-api', at: new Date().toISOString() });
    }
    if (req.method === 'POST' && req.url === '/v1/auth/login') {
      return await handleLogin(req, res);
    }
    if (req.method === 'POST' && req.url === '/v1/auth/otp/verify') {
      return await handleOtpVerify(req, res);
    }
    if (req.method === 'POST' && req.url === '/v1/auth/profile/select') {
      return await handleProfileSelect(req, res);
    }

    if (req.method === 'GET') {
      return serveStatic(req, res);
    }

    return notFound(res);
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: err.message || 'Server error' });
  }
});

server.listen(PORT, () => {
  console.log(`FreshBuild API+Web running at http://localhost:${PORT}`);
});
