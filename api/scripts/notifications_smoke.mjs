#!/usr/bin/env node

const API = process.env.API_BASE || 'http://localhost:3000';
const TOKEN = process.env.API_TOKEN || '';

if (!TOKEN) {
  console.error('Set API_TOKEN before running smoke script.');
  process.exit(1);
}

async function call(path, init = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, body: json };
}

async function main() {
  console.log('1) templates list');
  console.log(await call(`/api/templates?token=${encodeURIComponent(TOKEN)}`));

  console.log('2) reports');
  console.log(await call(`/api/notifications/reports?token=${encodeURIComponent(TOKEN)}&page=1&pageSize=5`));

  console.log('3) send (self role target example)');
  console.log(await call('/api/notifications/send', {
    method: 'POST',
    body: JSON.stringify({
      token: TOKEN,
      title: 'Smoke Test Notification',
      messageBody: 'This is a smoke test message.',
      recipientRoleCodes: ['SUPER_ADMIN'],
      channels: ['IN_APP', 'PUSH'],
      priority: 'NORMAL'
    })
  }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
