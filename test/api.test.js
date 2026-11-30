'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dukaansaathi-api-test-'));
process.env.DATA_FILE = path.join(tmpDir, 'store.json');
delete process.env.GEMINI_API_KEY;

const { createApp } = require('../src/server');

let server;
let baseUrl;

test.before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch (_e) {
    // ignore cleanup error
  }
});

test('GET / serves real DukaanSaathi main screen and GET /health succeeds with no API keys', async () => {
  const htmlRes = await fetch(`${baseUrl}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /DukaanSaathi/);
  assert.match(html, /id="hugeMicBtn"/);

  const healthRes = await fetch(`${baseUrl}/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.aiBoostConfigured, false);
});

test('Full API round-trip: Ramesh 300/100/200 -> Confirm -> Ledger/Summary -> Undo -> do sau pachaas -> Ambiguity', async () => {
  await fetch(`${baseUrl}/api/reset-demo`, { method: 'POST' });

  const sumBefore = await (await fetch(`${baseUrl}/api/summary`)).json();
  const rameshBefore = sumBefore.pendingCustomers.find((c) => c.name === 'Ramesh').udhaar;

  // 1. Parse Ramesh example (must NOT mutate ledger yet)
  const parseRes = await (
    await fetch(`${baseUrl}/api/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: 'Ramesh ne 300 rupaye ka samaan liya, 100 diye aur baaki udhaar likh do',
        lang: 'hinglish'
      })
    })
  ).json();

  assert.equal(parseRes.requiresConfirmation, true);
  assert.equal(parseRes.parsed.customer, 'Ramesh');
  assert.equal(parseRes.parsed.total, 300);
  assert.equal(parseRes.parsed.paid, 100);
  assert.equal(parseRes.parsed.credit, 200);

  // Verify ledger unchanged before confirm
  const sumMid = await (await fetch(`${baseUrl}/api/summary`)).json();
  assert.equal(sumMid.pendingCustomers.find((c) => c.name === 'Ramesh').udhaar, rameshBefore);

  // 2. Confirm saves it
  const confirmRes = await (
    await fetch(`${baseUrl}/api/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: parseRes.parsed, lang: 'hinglish' })
    })
  ).json();

  assert.equal(confirmRes.ok, true);
  assert.equal(
    confirmRes.summary.pendingCustomers.find((c) => c.name === 'Ramesh').udhaar,
    rameshBefore + 200
  );

  // 3. Undo reverts it
  const undoRes = await (
    await fetch(`${baseUrl}/api/undo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang: 'hinglish' })
    })
  ).json();

  assert.equal(undoRes.ok, true);
  assert.equal(
    undoRes.summary.pendingCustomers.find((c) => c.name === 'Ramesh').udhaar,
    rameshBefore
  );

  // 4. "do sau pachaas" parses to 250
  const numWordRes = await (
    await fetch(`${baseUrl}/api/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: 'Suresh ne do sau pachaas diye',
        lang: 'hinglish'
      })
    })
  ).json();
  assert.equal(numWordRes.parsed.paid, 250);

  // 5. Ramesh / Rakesh ambiguity triggers clarification question
  const ambigRes = await (
    await fetch(`${baseUrl}/api/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: 'Rakesh ne teen sau ka saman liya',
        noisy: true,
        lang: 'hinglish'
      })
    })
  ).json();
  assert.equal(ambigRes.needsClarification, true);
  assert.equal(ambigRes.question, 'Ramesh ya Rakesh?');

  // 6. Verify remaining REST endpoints (/api/customers, /api/inventory, /api/ledger)
  const [custs, inv, led] = await Promise.all([
    fetch(`${baseUrl}/api/customers`).then((r) => r.json()),
    fetch(`${baseUrl}/api/inventory`).then((r) => r.json()),
    fetch(`${baseUrl}/api/ledger`).then((r) => r.json())
  ]);
  assert.equal(custs.customers.length, 8);
  assert.equal(inv.inventory.length, 12);
  assert.ok(led.ledger.length >= 4);
});
