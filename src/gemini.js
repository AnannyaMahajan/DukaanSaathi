'use strict';

const { buildConfirmationMessage } = require('./parser');

/**
 * Optional Gemini AI fallback parser.
 * Only used when GEMINI_API_KEY is explicitly set to a non-placeholder value AND
 * the local rule-based parser could not understand an unusual sentence.
 * Never blocks or crashes if the key is missing, invalid, or offline.
 */

function isGeminiConfigured() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) return false;
  if (key === 'your_key_here' || key === 'YOUR_KEY_HERE' || key.startsWith('your_')) {
    return false;
  }
  return key.length >= 12;
}

async function parseWithGeminiFallback(rawTranscript, storeState, lang = 'hi-IN') {
  if (!isGeminiConfigured()) {
    return null;
  }

  const apiKey = process.env.GEMINI_API_KEY.trim();
  const customerNames = (storeState.customers || []).map((c) => c.name).join(', ');
  const productKeys = (storeState.inventory || []).map((p) => `${p.key} (${p.unit}, ₹${p.price})`).join(', ');

  const systemPrompt = [
    'You are DukaanSaathi, an assistant for an Indian kirana shopkeeper.',
    `Known customers: ${customerNames}.`,
    `Known products: ${productKeys}.`,
    'Parse the shopkeeper utterance into strict JSON ONLY with keys:',
    '{"understood": boolean, "intent": "add_sale_credit"|"payment_received"|"query_balance"|"today_sales"|"stock_query"|"stock_add"|"list_udhaar"|"send_reminder"|"undo"|"daily_summary", "customer": string|null, "total": number|null, "paid": number|null, "credit": number|null, "items": [{"key": string, "qty": number}], "replyText": string}',
    'Do not wrap in markdown fences.'
  ].join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${systemPrompt}\n\nUtterance: "${rawTranscript}"` }]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;

    const cleanJson = text.replace(/^```json\s*|\s*```$/g, '').trim();
    const parsed = JSON.parse(cleanJson);
    if (!parsed || !parsed.understood || !parsed.intent) return null;

    const mappedItems = Array.isArray(parsed.items)
      ? parsed.items
          .map((it) => {
            const prod = (storeState.inventory || []).find((p) => p.key === it.key);
            if (!prod) return null;
            return {
              productId: prod.id,
              key: prod.key,
              name: prod.name,
              hindiName: prod.hindiName,
              qty: Number(it.qty) || 1,
              unit: prod.unit,
              unitPrice: prod.price
            };
          })
          .filter(Boolean)
      : [];

    const cust = parsed.customer
      ? (storeState.customers || []).find(
          (c) => c.name.toLowerCase() === String(parsed.customer).toLowerCase()
        )
      : null;

    if (['add_sale_credit', 'payment_received', 'stock_add'].includes(parsed.intent)) {
      const action = {
        intent: parsed.intent,
        customerId: cust ? cust.id : null,
        customer: cust ? cust.name : parsed.customer || 'Footkar Grahak',
        items: mappedItems,
        total: Number(parsed.total) || 0,
        paid: Number(parsed.paid) || 0,
        credit: Number(parsed.credit) || 0
      };
      return {
        ok: true,
        understood: true,
        usedAiBoost: true,
        rawTranscript,
        normalizedTranscript: rawTranscript.toLowerCase(),
        intent: parsed.intent,
        requiresConfirmation: true,
        parsed: action,
        replyText: buildConfirmationMessage(action, lang)
      };
    }

    return {
      ok: true,
      understood: true,
      usedAiBoost: true,
      rawTranscript,
      normalizedTranscript: rawTranscript.toLowerCase(),
      intent: parsed.intent,
      requiresConfirmation: false,
      replyText: parsed.replyText || 'Theek hai!'
    };
  } catch (_err) {
    // Gracefully fall back without throwing or blocking the shopkeeper
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  isGeminiConfigured,
  parseWithGeminiFallback
};
