'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');

// Optional zero-dependency .env loader (silently skipped if no .env file exists)
(function loadOptionalDotEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch (_e) {
    // Ignore optional .env parse errors
  }
})();

const {
  ensureStoreLoaded,
  commitConfirmedAction,
  undoLastEntry,
  computeSummary,
  resetStore
} = require('./store');
const { parseShopCommand } = require('./parser');
const { isGeminiConfigured, parseWithGeminiFallback } = require('./gemini');

function localizeServerReply(lang, variants) {
  if (lang === 'hi-IN' || lang === 'hi') return variants.hi || variants.hinglish;
  if (lang === 'mr-IN' || lang === 'mr') return variants.mr || variants.hinglish;
  return variants.hinglish;
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  // Ensure initial JSON store is seeded on startup
  ensureStoreLoaded();

  // Serve frontend static assets directly at root (opens directly on DukaanSaathi main screen)
  const publicDir = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDir));

  // Health check endpoint
  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'DukaanSaathi',
      status: 'healthy',
      aiBoostConfigured: isGeminiConfigured(),
      uptimeSeconds: Math.round(process.uptime())
    });
  });

  // Dashboard summary
  app.get('/api/summary', (_req, res) => {
    try {
      const summary = computeSummary();
      res.json({
        ok: true,
        aiBoostConfigured: isGeminiConfigured(),
        aiBoostMessage: isGeminiConfigured()
          ? 'AI boost: active (Gemini fallback ready)'
          : 'AI boost: key not set (Local Hinglish parser active)',
        ...summary
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'Hisaab load karne mein dikkat aayi.' });
    }
  });

  // Full ledger list
  app.get('/api/ledger', (_req, res) => {
    const state = ensureStoreLoaded();
    res.json({
      ok: true,
      ledger: [...state.ledger].reverse()
    });
  });

  // Customers list with pending udhaar & age
  app.get('/api/customers', (_req, res) => {
    const state = ensureStoreLoaded();
    const summary = computeSummary();
    const pendingMap = new Map(summary.pendingCustomers.map((c) => [c.id, c]));
    const customers = state.customers.map((c) => pendingMap.get(c.id) || { ...c, daysPending: 0 });
    customers.sort((a, b) => (b.udhaar || 0) - (a.udhaar || 0));
    res.json({ ok: true, customers });
  });

  // Inventory list & low-stock alerts
  app.get('/api/inventory', (_req, res) => {
    const state = ensureStoreLoaded();
    const summary = computeSummary();
    res.json({
      ok: true,
      inventory: state.inventory,
      lowStockItems: summary.lowStockItems
    });
  });

  // Parse voice or text transcript (never mutates ledger before confirmation, except explicit undo)
  app.post('/api/parse', async (req, res) => {
    try {
      const {
        transcript = '',
        lang = 'hi-IN',
        pendingAction = null,
        pendingClarification = null,
        noisy = false,
        confidence = null
      } = req.body || {};

      const state = ensureStoreLoaded();
      let result = parseShopCommand(String(transcript), state, {
        lang,
        pendingAction,
        pendingClarification,
        noisy: Boolean(noisy),
        confidence
      });

      // Optional Gemini fallback if rule-based parser did not understand
      if (!result.understood && isGeminiConfigured() && !pendingAction && !pendingClarification) {
        const aiResult = await parseWithGeminiFallback(String(transcript), state, lang);
        if (aiResult) {
          result = aiResult;
        }
      }

      // Enrich read-only / immediate intents with live shop metrics
      if (result.intent === 'today_sales') {
        const sum = computeSummary();
        result.summary = sum;
        result.displayAmount = sum.todaySales;
        result.replyText = localizeServerReply(lang, {
          hinglish: `Aaj kul ₹${sum.todaySales} ki bikri hui — ₹${sum.cashReceived} nagad mile aur ₹${sum.creditGiven} udhaar gaya.`,
          hi: `आज कुल ₹${sum.todaySales} की बिक्री हुई — ₹${sum.cashReceived} नकद मिले और ₹${sum.creditGiven} उधार गया।`,
          mr: `आज एकूण ₹${sum.todaySales} ची विक्री झाली — ₹${sum.cashReceived} रोख मिळाले आणि ₹${sum.creditGiven} उधार गेले.`
        });
      } else if (result.intent === 'daily_summary') {
        const sum = computeSummary();
        result.summary = sum;
        result.displayAmount = sum.todaySales;
        result.switchTab = 'summary';
        result.replyText = localizeServerReply(lang, {
          hinglish: `Aaj ka hisaab: Bikri ₹${sum.todaySales}, Nagad ₹${sum.cashReceived}, Naya udhaar ₹${sum.creditGiven}. Kul baaki udhaar ₹${sum.totalPendingUdhaar}.`,
          hi: `आज का हिसाब: बिक्री ₹${sum.todaySales}, नकद ₹${sum.cashReceived}, नया उधार ₹${sum.creditGiven}। कुल बाकी उधार ₹${sum.totalPendingUdhaar}।`,
          mr: `आजचा हिशोब: विक्री ₹${sum.todaySales}, रोख ₹${sum.cashReceived}, नवीन उधार ₹${sum.creditGiven}. एकूण बाकी उधार ₹${sum.totalPendingUdhaar}.`
        });
      } else if (result.intent === 'list_udhaar') {
        const sum = computeSummary();
        result.summary = sum;
        result.displayAmount = sum.totalPendingUdhaar;
        result.switchTab = 'khata';
        const topTwo = sum.pendingCustomers
          .slice(0, 2)
          .map((c) => `${c.name} ₹${c.udhaar}`)
          .join(', ');
        result.replyText = localizeServerReply(lang, {
          hinglish: `${sum.pendingCustomers.length} grahakon par kul ₹${sum.totalPendingUdhaar} udhaar baaki hai. Sabse zyada: ${topTwo}.`,
          hi: `${sum.pendingCustomers.length} ग्राहकों पर कुल ₹${sum.totalPendingUdhaar} उधार बाकी है। सबसे ज़्यादा: ${topTwo}।`,
          mr: `${sum.pendingCustomers.length} ग्राहकांकडे एकूण ₹${sum.totalPendingUdhaar} उधार बाकी आहे. सर्वाधिक: ${topTwo}.`
        });
      } else if (result.executeUndo) {
        const undoRes = undoLastEntry();
        const sum = computeSummary();
        result.undoResult = undoRes;
        result.summary = sum;
        if (undoRes.ok) {
          const amt = undoRes.removed.total || undoRes.removed.paid || 0;
          result.displayAmount = amt;
          result.completed = true;
          result.replyText = localizeServerReply(lang, {
            hinglish: `Pichli entry (${undoRes.removed.customerName} ₹${amt}) hata di gayi.`,
            hi: `पिछली एंट्री (${undoRes.removed.customerName} ₹${amt}) हटा दी गई।`,
            mr: `मागील नोंद (${undoRes.removed.customerName} ₹${amt}) काढून टाकली.`
          });
        } else {
          result.replyText = undoRes.message;
        }
      }

      res.json({
        ...result,
        aiBoostConfigured: isGeminiConfigured()
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        understood: false,
        replyText: 'Maaf kijiye, awaaz samajhne mein chhoti si galti hui. Dobara koshish karein.'
      });
    }
  });

  // Confirm & persist pending ledger/stock action
  app.post('/api/confirm', (req, res) => {
    try {
      const { action, lang = 'hi-IN' } = req.body || {};
      if (!action || !action.intent) {
        return res.status(400).json({
          ok: false,
          replyText: 'Confirm karne ke liye koi pending hisaab nahi mila.'
        });
      }

      const committed = commitConfirmedAction(action);
      if (!committed.ok) {
        return res.status(400).json({
          ok: false,
          replyText: committed.error || 'Save nahi ho paya.'
        });
      }

      const summary = computeSummary();
      let replyText = '';
      if (action.intent === 'add_sale_credit') {
        replyText = localizeServerReply(lang, {
          hinglish: `Likh liya! ${committed.entry.customerName}: total ₹${committed.entry.total}, ₹${committed.entry.paid} mile, ₹${committed.entry.credit} udhaar.`,
          hi: `लिख लिया! ${committed.entry.customerName}: कुल ₹${committed.entry.total}, ₹${committed.entry.paid} मिले, ₹${committed.entry.credit} उधार।`,
          mr: `लिहून घेतले! ${committed.entry.customerName}: एकूण ₹${committed.entry.total}, ₹${committed.entry.paid} मिळाले, ₹${committed.entry.credit} उधार.`
        });
      } else if (action.intent === 'payment_received') {
        const rem = committed.customer ? committed.customer.udhaar : 0;
        replyText = localizeServerReply(lang, {
          hinglish: `Jama ho gaya! ${committed.entry.customerName} se ₹${committed.entry.paid} mile. Ab baaki udhaar ₹${rem}.`,
          hi: `जमा हो गया! ${committed.entry.customerName} से ₹${committed.entry.paid} मिले। अब बाकी उधार ₹${rem}।`,
          mr: `जमा झाले! ${committed.entry.customerName} कडून ₹${committed.entry.paid} मिळाले. आता बाकी उधार ₹${rem}.`
        });
      } else if (action.intent === 'stock_add') {
        replyText = localizeServerReply(lang, {
          hinglish: `Stock jud gaya! ${committed.entry.note}.`,
          hi: `स्टॉक जुड़ गया! ${committed.entry.note}।`,
          mr: `स्टॉक जमा झाला! ${committed.entry.note}.`
        });
      }

      if (committed.warnings && committed.warnings.length > 0) {
        replyText += ' ' + committed.warnings.map((w) => w.message).join(' ');
      }

      res.json({
        ok: true,
        completed: true,
        entry: committed.entry,
        customer: committed.customer,
        warnings: committed.warnings,
        displayAmount: committed.displayAmount,
        replyText,
        summary
      });
    } catch (_err) {
      res.status(500).json({
        ok: false,
        replyText: 'Khate mein likhte waqt dikkat aayi. Kripya dobara dabayein.'
      });
    }
  });

  // One-tap Undo last ledger entry
  app.post('/api/undo', (req, res) => {
    const lang = req.body?.lang || 'hi-IN';
    const undoRes = undoLastEntry();
    const summary = computeSummary();

    if (!undoRes.ok) {
      return res.json({
        ok: false,
        empty: true,
        replyText: localizeServerReply(lang, {
          hinglish: 'Abhi hatane ke liye koi pichli entry nahi hai.',
          hi: 'अभी हटाने के लिए कोई पिछली एंट्री नहीं है।',
          mr: 'सध्या काढण्यासाठी कोणतीही मागील नोंद नाही.'
        }),
        summary
      });
    }

    const amt = undoRes.removed.total || undoRes.removed.paid || 0;
    res.json({
      ok: true,
      removed: undoRes.removed,
      displayAmount: amt,
      replyText: localizeServerReply(lang, {
        hinglish: `Pichli entry hata di: ${undoRes.removed.customerName} (₹${amt}).`,
        hi: `पिछली एंट्री हटा दी: ${undoRes.removed.customerName} (₹${amt})।`,
        mr: `मागील नोंद काढली: ${undoRes.removed.customerName} (₹${amt}).`
      }),
      summary
    });
  });

  // Reset demo data back to initial realistic seed
  app.post('/api/reset-demo', (req, res) => {
    const lang = req.body?.lang || 'hi-IN';
    resetStore();
    const summary = computeSummary();
    res.json({
      ok: true,
      replyText: localizeServerReply(lang, {
        hinglish: 'Demo data naye sire se taiyaar ho gaya!',
        hi: 'डेमो डेटा नए सिरे से तैयार हो गया!',
        mr: 'डेमो डेटा पुन्हा तयार झाला आहे!'
      }),
      summary
    });
  });

  // Fallback to index.html for root/SPA navigation
  app.get('*', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  return app;
}

const app = createApp();

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = '0.0.0.0';
  app.listen(port, host, () => {
    console.log(`DukaanSaathi server listening on http://${host}:${port}`);
  });
}

app.createApp = createApp;
app.default = app;
module.exports = app;
