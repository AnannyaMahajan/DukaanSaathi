'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Point store at an isolated temporary file for clean unit testing
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dukaansaathi-test-'));
process.env.DATA_FILE = path.join(tmpDir, 'store.json');

const { parseHindiNumber, normalizeText, replaceNumberWords } = require('../src/numbers');
const { parseShopCommand } = require('../src/parser');
const {
  ensureStoreLoaded,
  commitConfirmedAction,
  undoLastEntry,
  resetStore
} = require('../src/store');

test.after(() => {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch (_e) {
    // ignore cleanup error
  }
});

test('Hindi & Hinglish number words parse accurately (fractional & compound)', () => {
  assert.equal(parseHindiNumber('do sau pachaas'), 250);
  assert.equal(parseHindiNumber('dhai sau'), 250);
  assert.equal(parseHindiNumber('dedh sau'), 150);
  assert.equal(parseHindiNumber('paune do sau'), 175);
  assert.equal(parseHindiNumber('sawa sau'), 125);
  assert.equal(parseHindiNumber('teen sau'), 300);
  assert.equal(parseHindiNumber('sau rupaye'), 100);
  assert.equal(parseHindiNumber('hazaar'), 1000);
  assert.equal(parseHindiNumber('दो सौ पचास रुपये'), 250);
  assert.equal(parseHindiNumber('₹300'), 300);
});

test('Filler words and Devanagari script normalize cleanly without breaking imperative "do"', () => {
  const norm = normalizeText('Arre bhai ek minute, Ramesh ji ne 300 rupaye ka samaan liya aur baaki udhaar likh do');
  const withNums = replaceNumberWords(norm);
  assert.ok(!withNums.includes('arre'));
  assert.ok(!withNums.includes('minute'));
  // "likh do" must remain "likh do", NOT "likh 2"
  assert.ok(withNums.endsWith('likh do'), `Expected imperative "likh do", got: ${withNums}`);
});

test('Core Ramesh sale+partial payment+credit example extracts exact breakdown', () => {
  const state = resetStore();
  const res = parseShopCommand(
    'Ramesh ne 300 rupaye ka samaan liya, 100 diye aur baaki udhaar likh do',
    state,
    { lang: 'hinglish' }
  );

  assert.equal(res.understood, true);
  assert.equal(res.requiresConfirmation, true);
  assert.equal(res.intent, 'add_sale_credit');
  assert.equal(res.parsed.customer, 'Ramesh');
  assert.equal(res.parsed.total, 300);
  assert.equal(res.parsed.paid, 100);
  assert.equal(res.parsed.credit, 200);
  assert.match(res.replyText, /Ramesh.*total 300.*100 mile.*200 udhaar/i);
});

test('Inline correction ("nahi, 150 diye") updates pending confirmation card without saving prematurely', () => {
  const state = resetStore();
  const initial = parseShopCommand(
    'Ramesh ne 300 rupaye ka samaan liya, 100 diye aur baaki udhaar likh do',
    state,
    { lang: 'hinglish' }
  );

  const corrected = parseShopCommand('nahi, 150 diye', state, {
    lang: 'hinglish',
    pendingAction: initial.parsed
  });

  assert.equal(corrected.resolution, 'updated_pending');
  assert.equal(corrected.requiresConfirmation, true);
  assert.equal(corrected.parsed.total, 300);
  assert.equal(corrected.parsed.paid, 150);
  assert.equal(corrected.parsed.credit, 150);

  const approved = parseShopCommand('haan sahi hai', state, {
    lang: 'hinglish',
    pendingAction: corrected.parsed
  });
  assert.equal(approved.resolution, 'confirm_pending');
});

test('Close-name fuzzy input & noisy shop simulation trigger "Ramesh ya Rakesh?" clarification', () => {
  const state = resetStore();

  // 1. Misheard name between Ramesh & Rakesh
  const fuzzyRes = parseShopCommand('Ramash ne teen sau ka saman liya', state, {
    lang: 'hinglish'
  });
  assert.equal(fuzzyRes.needsClarification, true);
  assert.equal(fuzzyRes.clarificationType, 'customer');
  assert.equal(fuzzyRes.question, 'Ramesh ya Rakesh?');
  assert.deepEqual(fuzzyRes.choices, ['Ramesh', 'Rakesh']);

  // 2. Noisy shop simulation with "Rakesh ne teen sau ka saman liya"
  const noisyRes = parseShopCommand('Rakesh ne teen sau ka saman liya', state, {
    lang: 'hinglish',
    noisy: true
  });
  assert.equal(noisyRes.needsClarification, true);
  assert.equal(noisyRes.question, 'Ramesh ya Rakesh?');

  // 3. Selecting "Ramesh" resolves the clarification into a 300 confirmation card
  const resolved = parseShopCommand('Ramesh', state, {
    lang: 'hinglish',
    pendingClarification: noisyRes.pendingClarification
  });
  assert.equal(resolved.requiresConfirmation, true);
  assert.equal(resolved.parsed.customer, 'Ramesh');
  assert.equal(resolved.parsed.total, 300);
});

test('Ambiguous conflicting amounts trigger "300 ya 800?" and unknown customer asks to add Mahesh', () => {
  const state = resetStore();

  const amtRes = parseShopCommand('Ramesh ne 300 ya 800 ka samaan liya', state, {
    lang: 'hinglish'
  });
  assert.equal(amtRes.needsClarification, true);
  assert.equal(amtRes.clarificationType, 'amount');
  assert.equal(amtRes.question, '300 ya 800?');

  const newCustRes = parseShopCommand('Mahesh ne 200 ka samaan udhaar liya', state, {
    lang: 'hinglish'
  });
  assert.equal(newCustRes.needsClarification, true);
  assert.equal(newCustRes.clarificationType, 'new_customer');
  assert.equal(newCustRes.question, 'Naya grahak Mahesh jodna hai?');
});

test('Confirming a sale updates customer udhaar, decrements stock, warns on low stock, and Undo reverts all', () => {
  const state = resetStore();
  const rameshBefore = state.customers.find((c) => c.name === 'Ramesh').udhaar;
  const attaBefore = state.inventory.find((p) => p.key === 'atta').stock; // seeded at 3 kilo (threshold 5)

  const parsedRes = parseShopCommand(
    'Ramesh ne 1 kilo atta liya, 300 rupaye ka samaan liya, 100 diye aur baaki udhaar likh do',
    state,
    { lang: 'hinglish' }
  );

  const commitRes = commitConfirmedAction(parsedRes.parsed);
  assert.equal(commitRes.ok, true);
  assert.ok(commitRes.warnings.length >= 1, 'Expected low-stock warning for atta');
  assert.match(commitRes.warnings[0].message, /Atta sirf 2 kilo bacha hai/i);

  const afterConfirm = ensureStoreLoaded();
  assert.equal(
    afterConfirm.customers.find((c) => c.name === 'Ramesh').udhaar,
    rameshBefore + 200
  );
  assert.equal(
    afterConfirm.inventory.find((p) => p.key === 'atta').stock,
    attaBefore - 1
  );

  // Undo must restore both Ramesh's balance and Atta stock
  const undoRes = undoLastEntry();
  assert.equal(undoRes.ok, true);

  const afterUndo = ensureStoreLoaded();
  assert.equal(afterUndo.customers.find((c) => c.name === 'Ramesh').udhaar, rameshBefore);
  assert.equal(afterUndo.inventory.find((p) => p.key === 'atta').stock, attaBefore);
});
