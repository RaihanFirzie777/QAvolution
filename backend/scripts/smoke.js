// Smoke test: jalankan server (tsx) dengan .env sementara lalu uji alur mock login -> otp -> profile -> logout.
// Pakai: node scripts/smoke.js   (dari folder backend)
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const envFile = path.join(root, '.env');
const PORT = 3456;
const base = `http://127.0.0.1:${PORT}/api`;

fs.writeFileSync(
  envFile,
  [
    'NODE_ENV=development',
    `PORT=${PORT}`,
    'JWT_SECRET=smoke-test-secret-smoke-test-secret-0123456789',
    'DB_TYPE=sqlite',
    'BRIAM_MOCK=true',
    '',
  ].join('\n'),
);

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'src/app.ts'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '';
server.stdout.on('data', (d) => (out += d));
server.stderr.on('data', (d) => (out += d));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(method, url, body, token) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

(async () => {
  let ok = false;
  try {
    for (let i = 0; i < 60; i++) {
      try {
        if ((await call('GET', '/health')).status === 200) break;
      } catch {}
      await sleep(500);
    }
    const steps = [];
    const rec = (name, r, expected) => {
      steps.push(`${name}: ${r.status}${r.status === expected ? '' : ' (EXPECTED ' + expected + ')'}`);
      if (r.status !== expected) throw new Error(`${name} gagal: ${JSON.stringify(r.body)}`);
      return r.body;
    };
    rec('health', await call('GET', '/health'), 200);
    const l = rec('login', await call('POST', '/auth/login', { personalNumber: '12345678', password: 'qavolution123' }), 200);
    const o = rec('otp', await call('POST', '/auth/otp', { challengeId: l.challengeId, otp: '123456' }), 200);
    const p = rec('profile', await call('GET', '/profile', null, o.accessToken), 200);
    console.log('profile:', JSON.stringify(p));
    rec('logout', await call('POST', '/auth/logout', null, o.accessToken), 204);
    rec('profile after logout', await call('GET', '/profile', null, o.accessToken), 401);
    console.log(steps.join('\n'));
    ok = p.displayName === 'Pengguna Demo';
    console.log(ok ? 'SMOKE OK' : 'SMOKE FAIL: displayName');
  } catch (e) {
    console.log('SMOKE FAIL:', e.message, '\nserver output:\n' + out);
  } finally {
    server.kill();
    await sleep(500);
    fs.rmSync(envFile, { force: true });
    process.exit(ok ? 0 : 1);
  }
})();
