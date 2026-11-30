#!/usr/bin/env node
/**
 * BRIAM MCP server (stdio).
 *
 * Tools:
 *  - briam_check_connection : cek BRIAM bisa dijangkau & lihat jenis callback login (tanpa kredensial)
 *  - briam_login_start      : kirim Personal Number + Password (dibaca dari env var)
 *  - briam_submit_otp       : kirim OTP 6 digit dari authenticator
 *  - briam_session_status   : validasi token sesi yang aktif
 *  - briam_logout           : akhiri sesi
 *
 * Kredensial TIDAK diterima lewat argumen tool supaya tidak masuk ke chat/log AI.
 * Set di environment Windows (user):
 *   BRIAM_PERSONAL_NUMBER, BRIAM_PASSWORD
 * Opsional: BRIAM_BASE_URL, BRIAM_REALM, BRIAM_AUTH_SERVICE
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const BASE = (process.env.BRIAM_BASE_URL || 'https://am.bri.co.id/openam').replace(/\/$/, '');
const REALM = process.env.BRIAM_REALM || 'root';
const SERVICE = process.env.BRIAM_AUTH_SERVICE || '';

const AUTH_HEADERS = {
  'Content-Type': 'application/json',
  'Accept-API-Version': 'resource=2.0, protocol=1.0',
};

// State hanya di memori proses MCP
let pending = null; // langkah auth yang menunggu OTP
let token = null; // tokenId SSO

function authUrl() {
  const q = SERVICE ? `?authIndexType=service&authIndexValue=${encodeURIComponent(SERVICE)}` : '';
  return `${BASE}/json/realms/${REALM}/authenticate${q}`;
}

async function call(url, { method = 'POST', headers = AUTH_HEADERS, body } = {}) {
  const res = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* bukan JSON */
  }
  return { status: res.status, ok: res.ok, json, text };
}

/** Ringkas callback tanpa nilai sensitif. */
function describe(step) {
  return (step?.callbacks || []).map((cb) => ({
    type: cb.type,
    prompt: cb.output?.find((o) => o.name === 'prompt')?.value ?? null,
  }));
}

function fill(step, values) {
  let i = 0;
  const inputTypes = ['NameCallback', 'PasswordCallback', 'StringAttributeInputCallback', 'ValidatedPasswordCallback'];
  return {
    ...step,
    callbacks: step.callbacks.map((cb) =>
      inputTypes.includes(cb.type) && i < values.length
        ? { ...cb, input: [{ name: cb.input[0].name, value: values[i++] }] }
        : cb,
    ),
  };
}

const mask = (t) => (t ? `${t.slice(0, 6)}…${t.slice(-4)} (${t.length} chars)` : null);
const text = (obj) => ({ content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }] });
const fail = (msg) => ({ ...text(msg), isError: true });

function errMsg(e) {
  const cause = e?.cause?.code || e?.cause?.message || '';
  return `Tidak dapat terhubung ke ${BASE}: ${e.message}${cause ? ` (${cause})` : ''}. Pastikan terhubung ke jaringan/VPN BRI.`;
}

const server = new McpServer({ name: 'briam', version: '1.0.0' });

server.tool(
  'briam_check_connection',
  'Cek apakah BRIAM dapat dijangkau dan tampilkan jenis input login yang diminta (tanpa kredensial).',
  {},
  async () => {
    try {
      const r = await call(authUrl());
      return text({
        endpoint: authUrl(),
        httpStatus: r.status,
        reachable: true,
        callbacks: r.json ? describe(r.json) : null,
        stage: r.json?.stage ?? null,
        raw: r.json ? undefined : r.text.slice(0, 500),
      });
    } catch (e) {
      return fail(errMsg(e));
    }
  },
);

server.tool(
  'briam_login_start',
  'Mulai login BRIAM memakai Personal Number & Password dari env var BRIAM_PERSONAL_NUMBER / BRIAM_PASSWORD. Setelah ini panggil briam_submit_otp.',
  {},
  async () => {
    const pn = process.env.BRIAM_PERSONAL_NUMBER;
    const pw = process.env.BRIAM_PASSWORD;
    if (!pn || !pw) {
      return fail('Env var BRIAM_PERSONAL_NUMBER dan/atau BRIAM_PASSWORD belum di-set. Set lalu restart Kiro / reconnect MCP server.');
    }
    try {
      const first = await call(authUrl());
      if (!first.ok || !first.json?.authId) return fail(`Respons awal tidak valid (HTTP ${first.status}).`);
      const r = await call(authUrl(), { body: fill(first.json, [pn, pw]) });
      if (r.status === 401) return fail('Personal Number atau Password salah (HTTP 401).');
      if (!r.ok) return fail(`Login gagal (HTTP ${r.status}): ${r.json?.message ?? r.text.slice(0, 200)}`);
      if (r.json?.tokenId) {
        token = r.json.tokenId;
        pending = null;
        return text({ status: 'success', note: 'Login berhasil tanpa OTP.', token: mask(token) });
      }
      pending = r.json;
      return text({ status: 'otp_required', nextStep: 'Panggil briam_submit_otp dengan 6 digit OTP.', callbacks: describe(r.json) });
    } catch (e) {
      return fail(errMsg(e));
    }
  },
);

server.tool(
  'briam_submit_otp',
  'Kirim kode OTP 6 digit dari aplikasi authenticator untuk menyelesaikan login BRIAM.',
  { otp: z.string().regex(/^\d{6}$/, 'OTP harus 6 digit angka') },
  async ({ otp }) => {
    if (!pending) return fail('Belum ada login yang menunggu OTP. Jalankan briam_login_start dulu.');
    try {
      const r = await call(authUrl(), { body: fill(pending, [otp]) });
      if (r.status === 401) {
        pending = null;
        return fail('OTP salah atau sesi login kedaluwarsa. Ulangi briam_login_start.');
      }
      if (!r.ok) return fail(`Verifikasi OTP gagal (HTTP ${r.status}).`);
      if (r.json?.tokenId) {
        token = r.json.tokenId;
        pending = null;
        return text({ status: 'success', token: mask(token), successUrl: r.json.successUrl, realm: r.json.realm });
      }
      pending = r.json;
      return text({ status: 'more_input_required', callbacks: describe(r.json) });
    } catch (e) {
      return fail(errMsg(e));
    }
  },
);

server.tool('briam_session_status', 'Validasi token sesi BRIAM yang aktif.', {}, async () => {
  if (!token) return text({ loggedIn: false });
  try {
    const r = await call(`${BASE}/json/realms/${REALM}/sessions?_action=validate`, {
      headers: { 'Content-Type': 'application/json', 'Accept-API-Version': 'resource=2.1, protocol=1.0' },
      body: { tokenId: token },
    });
    return text({ loggedIn: true, token: mask(token), httpStatus: r.status, validation: r.json });
  } catch (e) {
    return fail(errMsg(e));
  }
});

server.tool('briam_logout', 'Akhiri sesi BRIAM yang aktif.', {}, async () => {
  if (!token) return text('Tidak ada sesi aktif.');
  try {
    const r = await call(`${BASE}/json/realms/${REALM}/sessions?_action=logout`, {
      headers: { 'Content-Type': 'application/json', 'Accept-API-Version': 'resource=3.1, protocol=1.0', iPlanetDirectoryPro: token },
      body: {},
    });
    token = null;
    return text({ loggedOut: true, httpStatus: r.status });
  } catch (e) {
    token = null;
    return fail(errMsg(e));
  }
});

await server.connect(new StdioServerTransport());
