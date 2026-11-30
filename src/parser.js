'use strict';

const { normalizeText, replaceNumberWords } = require('./numbers');
const { matchCustomer } = require('./fuzzy');
const { buildWhatsAppReminderText, buildWhatsAppUrl } = require('./store');

/**
 * Rule-based Hindi / Hinglish / Marathi / Bhojpuri parser for DukaanSaathi.
 * Extracts intents, customers (with fuzzy/noisy disambiguation & new-customer detection),
 * inventory items + quantities, totals, cash paid, credit (udhaar), confirmations,
 * and inline corrections — 100% locally with zero API keys required.
 */

const CONFIRM_WORDS = new Set([
  'haan', 'ha', 'han', 'sahi', 'theek', 'thik', 'yes', 'ok', 'okay',
  'confirm', 'ho', 'hoy', 'barobar', 'pakka', 'bilkul', 'ji', 'save'
]);

const REJECT_WORDS = new Set([
  'nahi', 'na', 'galat', 'cancel', 'chook', 'mat', 'ruko', 'rehndo', 'hatao', 'no'
]);

const UNIT_ALIASES = {
  kilo: 'kilo', kg: 'kilo', kilogram: 'kilo',
  gram: 'gram', gm: 'gram', g: 'gram',
  liter: 'liter', litre: 'liter', ltr: 'liter', l: 'liter',
  packet: 'packet', pkt: 'packet', pack: 'packet', pudiya: 'packet', pouch: 'packet',
  piece: 'piece', pcs: 'piece', nag: 'piece', tikki: 'piece',
  bottle: 'bottle', botal: 'bottle',
  bori: 'bori', katta: 'bori'
};

// Non-name words so we never misidentify shop vocabulary as a customer's name
const NON_NAME_WORDS = new Set([
  'aaj', 'kal', 'abhi', 'sab', 'sabka', 'sabhi', 'mera', 'meri', 'dukaan', 'shop',
  'bikri', 'vikri', 'hisaab', 'summary', 'stock', 'maal', 'samaan', 'udhaar',
  'khata', 'balance', 'baaki', 'kitna', 'kitni', 'bacha', 'aaya', 'diye', 'mile',
  'liya', 'rupaye', 'total', 'kul', 'aur', 'ya', 'ka', 'ki', 'ke', 'ko', 'ne',
  'se', 'mein', 'par', 'pichla', 'last', 'entry', 'undo', 'hata', 'delete',
  'cancel', 'reminder', 'whatsapp', 'message', 'yaad', 'bhejo', 'dikhao', 'batao',
  'atta', 'chini', 'chawal', 'dal', 'tel', 'chai', 'patti', 'namak', 'biscuit',
  'sabun', 'doodh', 'maggi', 'masala', 'kilo', 'kg', 'gram', 'liter', 'packet',
  'piece', 'bottle', 'haan', 'nahi', 'sahi', 'galat', 'theek', 'likh', 'do',
  'kar', 'jodo', 'naya', 'grahak', 'cash', 'nagad', 'jama', 'payment', 'low'
]);

function localize(lang, variants) {
  if (lang === 'hi-IN' || lang === 'hi') return variants.hi || variants.hinglish;
  if (lang === 'mr-IN' || lang === 'mr') return variants.mr || variants.hinglish;
  return variants.hinglish;
}

/**
 * Formats the confirmation speech & display prompt for a pending mutation.
 */
function buildConfirmationMessage(action, lang) {
  if (action.intent === 'add_sale_credit') {
    const cust = action.customer || 'Grahak';
    const itemText = action.items && action.items.length
      ? ` (${action.items.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(', ')})`
      : '';
    return localize(lang, {
      hinglish: `${cust}${itemText}, total ${action.total}, ${action.paid} mile, ${action.credit} udhaar. Sahi hai?`,
      hi: `${cust}${itemText}, कुल ₹${action.total}, ₹${action.paid} मिले, ₹${action.credit} उधार। सही है?`,
      mr: `${cust}${itemText}, एकूण ₹${action.total}, ₹${action.paid} मिळाले, ₹${action.credit} उधार. बरोबर आहे का?`
    });
  }

  if (action.intent === 'payment_received') {
    const cust = action.customer || 'Grahak';
    return localize(lang, {
      hinglish: `${cust} se ₹${action.paid} jama mile. Khate mein likh dein? Sahi hai?`,
      hi: `${cust} से ₹${action.paid} जमा मिले। खाते में लिख दें? सही है?`,
      mr: `${cust} कडून ₹${action.paid} जमा मिळाले. खात्यात लिहू का? बरोबर आहे?`
    });
  }

  if (action.intent === 'stock_add') {
    const desc = (action.items || []).map((i) => `${i.qty} ${i.unit} ${i.name}`).join(', ');
    return localize(lang, {
      hinglish: `Stock mein ${desc} jodna hai. Sahi hai?`,
      hi: `स्टॉक में ${desc} जोड़ना है। सही है?`,
      mr: `स्टॉकमध्ये ${desc} जमा करायचे आहे. बरोबर आहे का?`
    });
  }

  return 'Sahi hai?';
}

/**
 * Extracts mentioned inventory items and quantities from a number-resolved normalized string.
 * Supports both "2 kilo chini" and "chini 2 kilo" or "1 packet chai patti".
 */
function extractItems(numText, inventory) {
  const found = [];
  let working = ` ${numText} `;

  // Sort aliases longest-first so "chai patti" matches before "chai"
  const aliasEntries = [];
  for (const prod of inventory) {
    const names = new Set([prod.key, prod.name.toLowerCase(), ...(prod.aliases || [])]);
    for (const al of names) {
      if (al) aliasEntries.push({ alias: al.toLowerCase(), prod });
    }
  }
  aliasEntries.sort((a, b) => b.alias.length - a.alias.length);

  const matchedProductIds = new Set();

  for (const { alias, prod } of aliasEntries) {
    if (matchedProductIds.has(prod.id)) continue;
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // Pattern 1: "<qty> [unit] <product>" (e.g. "2 kilo chini", "0.5 kg atta", "3 biscuit")
    const beforeRx = new RegExp(
      `(?:^|\\s)(\\d+(?:\\.\\d+)?)\\s*(?:(kilo|kg|kilogram|gram|gm|liter|litre|ltr|packet|pkt|pack|pouch|piece|pcs|nag|bottle|botal|bori)\\s+)?${escaped}(?=\\s|,|$)`,
      'i'
    );
    // Pattern 2: "<product> <qty> [unit]" (e.g. "chini 2 kilo", "atta 20 kilo")
    const afterRx = new RegExp(
      `(?:^|\\s)${escaped}\\s+(\\d+(?:\\.\\d+)?)\\s*(kilo|kg|kilogram|gram|gm|liter|litre|ltr|packet|pkt|pack|pouch|piece|pcs|nag|bottle|botal|bori)?(?=\\s|,|$)`,
      'i'
    );

    let match = working.match(beforeRx);
    let qty = null;
    let rawUnit = null;

    if (match) {
      // Avoid confusing "300 rupaye" with a product qty if "rupaye" was right after number
      qty = parseFloat(match[1]);
      rawUnit = match[2];
      working = working.replace(match[0], ' __ITEM__ ');
    } else {
      match = working.match(afterRx);
      if (match) {
        qty = parseFloat(match[1]);
        rawUnit = match[2];
        working = working.replace(match[0], ' __ITEM__ ');
      }
    }

    if (qty !== null && !Number.isNaN(qty)) {
      let unit = rawUnit ? (UNIT_ALIASES[rawUnit.toLowerCase()] || prod.unit) : prod.unit;
      let normalizedQty = qty;
      // Convert grams to kilo if product is tracked in kilo (e.g., 500 gram chini -> 0.5 kilo)
      if (unit === 'gram' && prod.unit === 'kilo') {
        normalizedQty = Math.round((qty / 1000) * 100) / 100;
        unit = 'kilo';
      }
      matchedProductIds.add(prod.id);
      found.push({
        productId: prod.id,
        key: prod.key,
        name: prod.name,
        hindiName: prod.hindiName,
        qty: normalizedQty,
        unit,
        unitPrice: prod.price,
        estimatedCost: Math.round(normalizedQty * (prod.price || 0))
      });
    }
  }

  return { items: found, strippedText: working.replace(/\s+/g, ' ').trim() };
}

/**
 * Finds a single mentioned product (even without a quantity) for stock queries like "chini kitni bachi hai?".
 */
function findSingleProduct(numText, inventory) {
  const padded = ` ${numText} `;
  for (const prod of inventory) {
    const names = [prod.key, prod.name.toLowerCase(), ...(prod.aliases || [])];
    for (const al of names) {
      const escaped = al.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(?:^|\\s)${escaped}(?=\\s|,|$)`, 'i').test(padded)) {
        return prod;
      }
    }
  }
  return null;
}

/**
 * Extracts a candidate customer name from normalized text.
 * Checks explicit "<Name> ya <Name>" ambiguity first, then saved customers, then postposition patterns ("<Name> ne/ka/ko/se").
 */
function extractCustomerCandidate(numText, customers) {
  const tokens = numText.split(/\s+/).filter((t) => t && t !== ',');

  // 1. Check explicit spoken uncertainty: "ramesh ya rakesh"
  for (let i = 0; i < tokens.length - 2; i++) {
    if (tokens[i + 1] === 'ya') {
      const left = tokens[i];
      const right = tokens[i + 2];
      if (!/^\d/.test(left) && !/^\d/.test(right) && !NON_NAME_WORDS.has(left) && !NON_NAME_WORDS.has(right)) {
        return { explicitOr: [left, right] };
      }
    }
  }

  // 2. Look for postposition markers: "<Name> [Devi] ne | ka | ki | ke | ko | se"
  const postpositions = new Set(['ne', 'ka', 'ki', 'ke', 'ko', 'se']);
  for (let i = 1; i < tokens.length; i++) {
    if (postpositions.has(tokens[i])) {
      const prev1 = tokens[i - 1];
      const prev2 = i >= 2 ? tokens[i - 2] : null;

      if (prev1 === 'devi' && prev2 && !NON_NAME_WORDS.has(prev2) && !/^\d/.test(prev2)) {
        return { spoken: `${prev2} devi` };
      }
      if (prev1 && !NON_NAME_WORDS.has(prev1) && !/^\d/.test(prev1) && prev1 !== '__item__') {
        return { spoken: prev1 };
      }
    }
  }

  // 3. Direct scan against saved customer names anywhere in sentence (e.g., "udhaar likho ramesh 200")
  for (const cust of customers) {
    const full = cust.name.toLowerCase();
    const first = full.split(/\s+/)[0];
    if (numText.includes(full)) return { spoken: full };
    if (tokens.includes(first)) return { spoken: first };
  }

  // 4. First capitalized/alphabetic leading word before numbers (e.g., "Ramesh 300 udhaar")
  if (tokens[0] && !NON_NAME_WORDS.has(tokens[0]) && !/^\d/.test(tokens[0]) && tokens[0].length >= 3) {
    if (tokens[1] === 'devi') return { spoken: `${tokens[0]} devi` };
    if (/^\d/.test(tokens[1] || '') || tokens.includes('udhaar') || tokens.includes('baaki') || tokens.includes('reminder')) {
      return { spoken: tokens[0] };
    }
  }

  return { spoken: null };
}

/**
 * Extracts monetary amounts (total, paid, credit) and checks for conflicting/ambiguous numbers.
 */
function extractMonetaryBreakdown(strippedText, items) {
  // Check explicit "300 ya 800" number ambiguity!
  const explicitOrMatch = strippedText.match(/(\d+(?:\.\d+)?)\s+ya\s+(\d+(?:\.\d+)?)/);
  if (explicitOrMatch) {
    return {
      ambiguousAmounts: [parseFloat(explicitOrMatch[1]), parseFloat(explicitOrMatch[2])]
    };
  }

  // Check two adjacent conflicting bare numbers right next to each other ("300 800 ka samaan")
  const adjacentConflict = strippedText.match(/(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(?:rupaye\s+)?(?:ka|ke|ki|samaan|udhaar)/);
  if (adjacentConflict && adjacentConflict[1] !== adjacentConflict[2]) {
    return {
      ambiguousAmounts: [parseFloat(adjacentConflict[1]), parseFloat(adjacentConflict[2])]
    };
  }

  // Split into clauses by comma or "aur"/"baaki"/"lekin"/"par"
  const clauses = strippedText.split(/\s*(?:,|\baur\b|\blekin\b|\bpar\b|\bmagar\b)\s*/).filter(Boolean);

  let total = null;
  let paid = null;
  let credit = null;
  const unassignedNumbers = [];

  for (const clause of clauses) {
    const nums = (clause.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    if (!nums.length) continue;

    const hasTotalCue = /\b(total|kul|samaan|maal|liya|khareeda|ka\s+samaan|rupaye\s+ka)\b/.test(clause);
    const hasPaidCue = /\b(diye|diya|mile|mila|jama|cash|nagad|de\s+diye)\b/.test(clause);
    const hasCreditCue = /\b(udhaar|baaki|khata|khate)\b/.test(clause);

    if (nums.length >= 2 && hasTotalCue && hasPaidCue) {
      total = nums[0];
      paid = nums[1];
      if (nums[2] !== undefined && hasCreditCue) {
        credit = nums[2];
      }
    } else if (nums.length === 1) {
      const val = nums[0];
      if (hasPaidCue && !hasTotalCue) {
        paid = val;
      } else if (hasCreditCue && !hasTotalCue && total !== null) {
        credit = val;
      } else if (hasTotalCue) {
        total = val;
      } else if (hasCreditCue && total === null) {
        credit = val;
      } else {
        unassignedNumbers.push(val);
      }
    } else {
      for (const n of nums) unassignedNumbers.push(n);
    }
  }

  // Fallback assignment for unassigned numbers
  if (total === null && credit !== null && paid === null && unassignedNumbers.length === 0) {
    // Pure udhaar statement: "Ramesh ka 250 udhaar likh do"
    total = credit;
    paid = 0;
  } else if (total === null && unassignedNumbers.length >= 1) {
    if (unassignedNumbers.length >= 2 && paid === null && credit === null) {
      // Check if sentence mentions diye/udhaar globally or if numbers conflict
      if (/\b(diye|mile|jama)\b/.test(strippedText)) {
        total = unassignedNumbers[0];
        paid = unassignedNumbers[1];
      } else {
        return {
          ambiguousAmounts: [unassignedNumbers[0], unassignedNumbers[1]]
        };
      }
    } else {
      total = unassignedNumbers[0];
    }
  }

  // Auto-calculate total from items if items were priced and no explicit rupee total was spoken
  const itemsEstimatedTotal = items.reduce((sum, it) => sum + (it.estimatedCost || 0), 0);
  if (total === null && itemsEstimatedTotal > 0) {
    total = itemsEstimatedTotal;
  }

  if (total !== null) {
    const hasUdhaarWord = /\b(udhaar|baaki|khata|khate)\b/.test(strippedText);
    if (paid !== null && credit === null) {
      credit = Math.max(0, Math.round((total - paid) * 100) / 100);
    } else if (credit !== null && paid === null) {
      paid = Math.max(0, Math.round((total - credit) * 100) / 100);
    } else if (paid === null && credit === null) {
      if (hasUdhaarWord) {
        paid = 0;
        credit = total;
      } else {
        paid = total;
        credit = 0;
      }
    }
  }

  return { total, paid, credit };
}

/**
 * Handles voice/text responses while a Confirmation Card is currently open on screen.
 */
function handlePendingActionReply(rawTranscript, numText, pendingAction, storeState, lang) {
  const tokens = numText.split(/\s+/).filter((t) => t && t !== ',');
  const nums = (numText.match(/\d+(?:\.\d+)?/g) || []).map(Number);

  const hasConfirm = tokens.some((t) => CONFIRM_WORDS.has(t));
  const hasReject = tokens.some((t) => REJECT_WORDS.has(t));

  // 1. Pure confirmation ("haan", "sahi hai", "theek", "yes", "confirm")
  if (hasConfirm && !hasReject && nums.length === 0) {
    return {
      ok: true,
      rawTranscript,
      normalizedTranscript: numText,
      resolution: 'confirm_pending',
      pendingAction,
      replyText: localize(lang, {
        hinglish: 'Pakka! Khate mein save kar rahe hain.',
        hi: 'पक्का! खाते में सेव कर रहे हैं।',
        mr: 'नक्की! खात्यात जतन करत आहोत.'
      })
    };
  }

  // 2. Inline correction ("nahi, 150 diye", "nahi galat hai, 150", "total 400 tha", "nahi Rakesh tha")
  const updated = JSON.parse(JSON.stringify(pendingAction));
  let corrected = false;

  // Check if customer name was corrected ("nahi Rakesh tha")
  const custCand = extractCustomerCandidate(numText, storeState.customers);
  if (custCand.spoken) {
    const m = matchCustomer(custCand.spoken, storeState.customers);
    if (m.type === 'exact' || m.type === 'fuzzy') {
      updated.customer = m.customer.name;
      updated.customerId = m.customer.id;
      corrected = true;
    }
  }

  if (nums.length > 0) {
    const newVal = nums[nums.length - 1];
    if (updated.intent === 'add_sale_credit') {
      if (/\b(total|kul|samaan)\b/.test(numText) && !/\b(diye|mile)\b/.test(numText)) {
        updated.total = newVal;
        updated.credit = Math.max(0, Math.round((updated.total - updated.paid) * 100) / 100);
      } else if (/\b(udhaar|baaki)\b/.test(numText) && !/\b(diye|mile)\b/.test(numText)) {
        updated.credit = newVal;
        updated.paid = Math.max(0, Math.round((updated.total - updated.credit) * 100) / 100);
      } else if (updated.paid > 0 || /\b(diye|diya|mile|jama)\b/.test(numText) || updated.total > newVal) {
        updated.paid = newVal;
        updated.credit = Math.max(0, Math.round((updated.total - updated.paid) * 100) / 100);
      } else {
        updated.total = newVal;
        updated.credit = Math.max(0, Math.round((updated.total - updated.paid) * 100) / 100);
      }
      corrected = true;
    } else if (updated.intent === 'payment_received') {
      updated.paid = newVal;
      updated.total = 0;
      corrected = true;
    } else if (updated.intent === 'stock_add' && updated.items && updated.items[0]) {
      updated.items[0].qty = newVal;
      corrected = true;
    }
  }

  if (corrected) {
    const confirmPrompt = buildConfirmationMessage(updated, lang);
    const prefix = localize(lang, {
      hinglish: 'Sudhaar liya — ',
      hi: 'सुधार लिया — ',
      mr: 'दुरुस्त केले — '
    });
    return {
      ok: true,
      rawTranscript,
      normalizedTranscript: numText,
      resolution: 'updated_pending',
      requiresConfirmation: true,
      intent: updated.intent,
      parsed: updated,
      replyText: prefix + confirmPrompt
    };
  }

  // 3. Pure cancellation ("nahi", "galat", "cancel")
  if (hasReject) {
    return {
      ok: true,
      rawTranscript,
      normalizedTranscript: numText,
      resolution: 'cancel_pending',
      replyText: localize(lang, {
        hinglish: 'Theek hai, yeh entry radd kar di gayi.',
        hi: 'ठीक है, यह एंट्री रद्द कर दी गई।',
        mr: 'ठीक आहे, ही नोंद रद्द केली.'
      })
    };
  }

  // Otherwise fall through to normal parsing if user spoke a completely new command
  return null;
}

/**
 * Resolves a pending clarification question ("Ramesh ya Rakesh?", "300 ya 800?", "Naya grahak Mahesh jodna hai?").
 */
function handlePendingClarificationReply(rawTranscript, numText, pendingClarification, storeState, lang) {
  const tokens = numText.split(/\s+/).filter(Boolean);
  const hasReject = tokens.some((t) => REJECT_WORDS.has(t));
  const hasConfirm = tokens.some((t) => CONFIRM_WORDS.has(t));

  if (pendingClarification.clarificationType === 'new_customer') {
    if (hasReject && !hasConfirm) {
      return {
        ok: true,
        rawTranscript,
        normalizedTranscript: numText,
        resolution: 'cancel_pending',
        replyText: localize(lang, {
          hinglish: 'Theek hai, naya grahak nahi joda.',
          hi: 'ठीक है, नया ग्राहक नहीं जोड़ा।',
          mr: 'ठीक आहे, नवीन ग्राहक जोडला नाही.'
        })
      };
    }
    if (hasConfirm || numText.includes(pendingClarification.newCustomerName.toLowerCase()) || tokens.includes('jodo')) {
      const draft = {
        ...pendingClarification.draftAction,
        customer: pendingClarification.newCustomerName,
        createNewCustomer: true
      };
      return {
        ok: true,
        rawTranscript,
        normalizedTranscript: numText,
        requiresConfirmation: true,
        intent: draft.intent,
        parsed: draft,
        replyText: buildConfirmationMessage(draft, lang)
      };
    }
  }

  if (pendingClarification.clarificationType === 'customer') {
    for (const choice of pendingClarification.choices || []) {
      const choiceLower = choice.toLowerCase();
      const firstLower = choiceLower.split(/\s+/)[0];
      if (numText.includes(choiceLower) || tokens.includes(firstLower)) {
        const cust = storeState.customers.find((c) => c.name.toLowerCase() === choiceLower);
        const rebuiltTranscript = pendingClarification.originalTranscript.replace(
          new RegExp(pendingClarification.ambiguousToken || firstLower, 'i'),
          choice
        );
        // Re-run parser with exact resolved customer override
        return parseShopCommand(rebuiltTranscript, storeState, {
          lang,
          resolvedCustomer: cust || { name: choice }
        });
      }
    }
  }

  if (pendingClarification.clarificationType === 'amount') {
    const nums = (numText.match(/\d+(?:\.\d+)?/g) || []).map(Number);
    if (nums.length === 1) {
      const chosenAmount = nums[0];
      const draft = {
        ...pendingClarification.draftAction,
        total: chosenAmount,
        paid: pendingClarification.draftAction.paid || 0,
        credit: pendingClarification.draftAction.hasUdhaar ? chosenAmount : 0
      };
      if (!pendingClarification.draftAction.hasUdhaar) {
        draft.paid = chosenAmount;
      }
      return {
        ok: true,
        rawTranscript,
        normalizedTranscript: numText,
        requiresConfirmation: true,
        intent: draft.intent,
        parsed: draft,
        replyText: buildConfirmationMessage(draft, lang)
      };
    }
  }

  return null;
}

/**
 * Main entry point: parses any shopkeeper utterance into structured intent & reply.
 */
function parseShopCommand(rawTranscript, storeState, options = {}) {
  const lang = options.lang || 'hi-IN';
  const normalized = normalizeText(rawTranscript);
  const numText = replaceNumberWords(normalized);

  if (!numText) {
    return {
      ok: false,
      understood: false,
      rawTranscript: rawTranscript || '',
      normalizedTranscript: '',
      replyText: localize(lang, {
        hinglish: 'Kuch sunai nahi diya. Mic daba kar dobara bolein ya neeche likhein.',
        hi: 'कुछ सुनाई नहीं दिया। माइक दबाकर दोबारा बोलें या नीचे लिखें।',
        mr: 'काही ऐकू आले नाही. माईक दाबून पुन्हा बोला किंवा खाली लिहा.'
      })
    };
  }

  // 1. Check active clarification state first
  if (options.pendingClarification) {
    const resolvedClar = handlePendingClarificationReply(
      rawTranscript,
      numText,
      options.pendingClarification,
      storeState,
      lang
    );
    if (resolvedClar) return resolvedClar;
  }

  // 2. Check active confirmation state next
  if (options.pendingAction) {
    const resolvedPending = handlePendingActionReply(
      rawTranscript,
      numText,
      options.pendingAction,
      storeState,
      lang
    );
    if (resolvedPending) return resolvedPending;
  }

  const customers = storeState.customers || [];
  const inventory = storeState.inventory || [];

  // 3. Intent: UNDO ("pichla hata do", "undo", "last entry cancel")
  if (
    /\b(undo|pichla|pichli|pichhle|magil)\b/.test(numText) &&
    /\b(hata|delete|cancel|mitaa|mita|wapas|undo)\b/.test(numText) ||
    numText === 'undo'
  ) {
    return {
      ok: true,
      understood: true,
      rawTranscript,
      normalizedTranscript: numText,
      intent: 'undo',
      requiresConfirmation: false,
      executeUndo: true
    };
  }

  // 4. Intent: DAILY SUMMARY ("aaj ka hisaab", "daily summary", "poora hisaab")
  if (/\b(hisaab|summary|galla)\b/.test(numText) && !/\b(udhaar\s+likh)\b/.test(numText)) {
    return {
      ok: true,
      understood: true,
      rawTranscript,
      normalizedTranscript: numText,
      intent: 'daily_summary',
      requiresConfirmation: false
    };
  }

  // 5. Intent: TODAY SALES ("aaj ki bikri batao", "today sales")
  if (/\b(bikri|vikri|sales|sale)\b/.test(numText) && /\b(aaj|today|kitna|kitni|batao|dikhao|sanga)\b/.test(numText)) {
    return {
      ok: true,
      understood: true,
      rawTranscript,
      normalizedTranscript: numText,
      intent: 'today_sales',
      requiresConfirmation: false
    };
  }

  // 6. Intent: LIST UDHAAR ("sabka udhaar dikhao", "udhaar list", "khata dikhao")
  if (
    (/\b(sabka|sabhi|all|poora|list)\b/.test(numText) && /\b(udhaar|baaki|khata)\b/.test(numText)) ||
    /^(udhaar|khata)\s+(dikhao|batao|list)$/.test(numText)
  ) {
    return {
      ok: true,
      understood: true,
      rawTranscript,
      normalizedTranscript: numText,
      intent: 'list_udhaar',
      requiresConfirmation: false
    };
  }

  // 7. Intent: STOCK QUERY ("chini kitni bachi hai?", "atta stock kitna hai?", "low stock")
  if (
    (/\b(bacha|bachi|bache|stock|kitna|kitni|urli|urla)\b/.test(numText) &&
      !(/\b(baaki\s+hai)\b/.test(numText) && !findSingleProduct(numText, inventory)) &&
      !/\b(aaya|aayi|jodo|liya|diye)\b/.test(numText))
  ) {
    const prod = findSingleProduct(numText, inventory);
    if (prod || /\bstock\b/.test(numText)) {
      if (prod) {
        const isLow = prod.stock <= prod.threshold;
        const lowSuffix = isLow
          ? localize(lang, {
              hinglish: ` Stock kam hai — mangwana hai?`,
              hi: ` स्टॉक कम है — मंगवाना है?`,
              mr: ` स्टॉक कमी आहे — मागवायचे का?`
            })
          : '';
        return {
          ok: true,
          understood: true,
          rawTranscript,
          normalizedTranscript: numText,
          intent: 'stock_query',
          requiresConfirmation: false,
          product: prod,
          replyText: localize(lang, {
            hinglish: `${prod.name} abhi ${prod.stock} ${prod.unit} bacha hai.${lowSuffix}`,
            hi: `${prod.hindiName} अभी ${prod.stock} ${prod.unit} बचा है।${lowSuffix}`,
            mr: `${prod.marathiName || prod.name} सध्या ${prod.stock} ${prod.unit} उरले आहे.${lowSuffix}`
          })
        };
      }
      const lowCount = inventory.filter((p) => p.stock <= p.threshold).length;
      return {
        ok: true,
        understood: true,
        rawTranscript,
        normalizedTranscript: numText,
        intent: 'stock_query',
        requiresConfirmation: false,
        replyText: localize(lang, {
          hinglish: `Dukaan mein kul ${inventory.length} items hain, jinmein ${lowCount} items low stock mein hain.`,
          hi: `दुकान में कुल ${inventory.length} सामान हैं, जिनमें ${lowCount} सामान कम स्टॉक में हैं।`,
          mr: `दुकानात एकूण ${inventory.length} वस्तू आहेत, त्यापैकी ${lowCount} वस्तूंचा स्टॉक कमी आहे.`
        })
      };
    }
  }

  // 8. Intent: STOCK ADD ("20 kilo atta aaya", "10 packet doodh stock mein jodo")
  const extractedForStock = extractItems(numText, inventory);
  if (
    extractedForStock.items.length > 0 &&
    /\b(aaya|aayi|aaye|bharo|stock\s+mein|maal\s+aaya|add\s+stock|jama\s+stock)\b/.test(numText) &&
    !/\b(liya|udhaar|diye)\b/.test(numText)
  ) {
    const action = {
      intent: 'stock_add',
      items: extractedForStock.items
    };
    return {
      ok: true,
      understood: true,
      rawTranscript,
      normalizedTranscript: numText,
      intent: 'stock_add',
      requiresConfirmation: true,
      parsed: action,
      replyText: buildConfirmationMessage(action, lang)
    };
  }

  // Resolve customer (either from resolved override or from transcript)
  let resolvedCustObj = options.resolvedCustomer || null;
  let customerMatch = null;
  const custCandidate = extractCustomerCandidate(numText, customers);

  if (!resolvedCustObj) {
    if (custCandidate.explicitOr) {
      const m1 = matchCustomer(custCandidate.explicitOr[0], customers);
      const m2 = matchCustomer(custCandidate.explicitOr[1], customers);
      const name1 = m1.customer ? m1.customer.name : custCandidate.explicitOr[0];
      const name2 = m2.customer ? m2.customer.name : custCandidate.explicitOr[1];
      return {
        ok: true,
        understood: true,
        rawTranscript,
        normalizedTranscript: numText,
        needsClarification: true,
        clarificationType: 'customer',
        question: `${name1} ya ${name2}?`,
        choices: [name1, name2],
        pendingClarification: {
          clarificationType: 'customer',
          choices: [name1, name2],
          ambiguousToken: `${custCandidate.explicitOr[0]} ya ${custCandidate.explicitOr[1]}`,
          originalTranscript: rawTranscript
        },
        replyText: `${name1} ya ${name2}?`
      };
    }

    if (custCandidate.spoken) {
      customerMatch = matchCustomer(custCandidate.spoken, customers, {
        noisy: options.noisy,
        confidence: options.confidence
      });

      if (customerMatch.type === 'ambiguous') {
        const [c1, c2] = customerMatch.candidates;
        // Present Ramesh ya Rakesh in consistent natural order
        const ordered = [c1.name, c2.name].sort((a, b) => {
          if (a === 'Ramesh' && b === 'Rakesh') return -1;
          if (a === 'Rakesh' && b === 'Ramesh') return 1;
          return 0;
        });
        const question = `${ordered[0]} ya ${ordered[1]}?`;
        return {
          ok: true,
          understood: true,
          rawTranscript,
          normalizedTranscript: numText,
          needsClarification: true,
          clarificationType: 'customer',
          question,
          choices: ordered,
          pendingClarification: {
            clarificationType: 'customer',
            choices: ordered,
            ambiguousToken: custCandidate.spoken,
            originalTranscript: rawTranscript
          },
          replyText: options.noisy
            ? localize(lang, {
                hinglish: `Dukaan mein shor tha — ${question}`,
                hi: `दुकान में शोर था — ${ordered[0]} या ${ordered[1]}?`,
                mr: `आवाज कमी आला — ${ordered[0]} की ${ordered[1]}?`
              })
            : question
        };
      }

      if (customerMatch.type === 'exact' || customerMatch.type === 'fuzzy') {
        resolvedCustObj = customerMatch.customer;
      }
    }
  }

  // 9. Intent: SEND REMINDER ("Suresh ko reminder bhejo", "Ramesh ko whatsapp yaad dilao")
  if (/\b(reminder|whatsapp|yaad|message|bhejo|dilao|pathva)\b/.test(numText) && !/\b(samaan\s+liya)\b/.test(numText)) {
    if (!resolvedCustObj) {
      return {
        ok: true,
        understood: false,
        rawTranscript,
        normalizedTranscript: numText,
        replyText: localize(lang, {
          hinglish: 'Kisko reminder bhejna hai? Naam bolein, jaise "Suresh ko reminder bhejo".',
          hi: 'किसको रिमाइंडर भेजना है? नाम बोलें, जैसे "सुरेश को रिमाइंडर भेजो"।',
          mr: 'कोणाला आठवण पाठवायची आहे? नाव सांगा, उदा. "सुरेशला रिमाइंडर पाठवा".'
        })
      };
    }
    const amt = resolvedCustObj.udhaar || 0;
    const msg = buildWhatsAppReminderText(resolvedCustObj.name, amt);
    const url = buildWhatsAppUrl(resolvedCustObj.phone, msg);
    return {
      ok: true,
      understood: true,
      rawTranscript,
      normalizedTranscript: numText,
      intent: 'send_reminder',
      requiresConfirmation: false,
      reminder: {
        customerId: resolvedCustObj.id,
        customerName: resolvedCustObj.name,
        amount: amt,
        message: msg,
        whatsappUrl: url
      },
      replyText: amt > 0
        ? localize(lang, {
            hinglish: `${resolvedCustObj.name} ka ₹${amt} baaki hai. WhatsApp message taiyaar hai — button daba kar bhejein.`,
            hi: `${resolvedCustObj.hindiName || resolvedCustObj.name} का ₹${amt} बाकी है। WhatsApp संदेश तैयार है — बटन दबाकर भेजें।`,
            mr: `${resolvedCustObj.hindiName || resolvedCustObj.name} यांचे ₹${amt} बाकी आहे. WhatsApp संदेश तयार आहे — बटण दाबून पाठवा.`
          })
        : localize(lang, {
            hinglish: `${resolvedCustObj.name} ka koi udhaar baaki nahi hai (₹0).`,
            hi: `${resolvedCustObj.hindiName || resolvedCustObj.name} का कोई उधार बाकी नहीं है (₹0)।`,
            mr: `${resolvedCustObj.hindiName || resolvedCustObj.name} यांचे काहीही उधार बाकी नाही (₹0).`
          })
    };
  }

  // 10. Intent: QUERY BALANCE ("Ramesh ka kitna baaki hai?", "Sunita ka udhaar batao")
  const hasAnyDigits = /\d/.test(numText);
  if (
    !hasAnyDigits &&
    /\b(kitna|baaki|udhaar|balance|khata|hisaab)\b/.test(numText) &&
    !/\b(likh|jodo|diye|liya)\b/.test(numText)
  ) {
    if (resolvedCustObj) {
      const bal = resolvedCustObj.udhaar || 0;
      return {
        ok: true,
        understood: true,
        rawTranscript,
        normalizedTranscript: numText,
        intent: 'query_balance',
        requiresConfirmation: false,
        customer: resolvedCustObj.name,
        balance: bal,
        replyText: bal > 0
          ? localize(lang, {
              hinglish: `${resolvedCustObj.name} ka ₹${bal} udhaar baaki hai.`,
              hi: `${resolvedCustObj.hindiName || resolvedCustObj.name} का ₹${bal} उधार बाकी है।`,
              mr: `${resolvedCustObj.hindiName || resolvedCustObj.name} यांचे ₹${bal} उधार बाकी आहे.`
            })
          : localize(lang, {
              hinglish: `${resolvedCustObj.name} ka hisaab saaf hai — ₹0 baaki.`,
              hi: `${resolvedCustObj.hindiName || resolvedCustObj.name} का हिसाब साफ़ है — ₹0 बाकी।`,
              mr: `${resolvedCustObj.hindiName || resolvedCustObj.name} यांचा हिशोब पूर्ण आहे — ₹0 बाकी.`
            })
      };
    }
    if (customerMatch && customerMatch.type === 'new_customer') {
      return {
        ok: true,
        understood: true,
        rawTranscript,
        normalizedTranscript: numText,
        intent: 'query_balance',
        requiresConfirmation: false,
        replyText: localize(lang, {
          hinglish: `${customerMatch.spokenDisplay} naam ka koi khata abhi nahi hai.`,
          hi: `${customerMatch.spokenDisplay} नाम का कोई खाता अभी नहीं है।`,
          mr: `${customerMatch.spokenDisplay} नावाचे कोणतेही खाते सध्या नाही.`
        })
      };
    }
  }

  // 11. Extract items and numbers for SALE / CREDIT or PAYMENT RECEIVED
  const { items, strippedText } = extractedForStock;
  const money = extractMonetaryBreakdown(strippedText, items);

  // Ambiguous amounts check ("300 ya 800?")
  if (money.ambiguousAmounts) {
    const [a1, a2] = money.ambiguousAmounts;
    const customerName = resolvedCustObj
      ? resolvedCustObj.name
      : customerMatch?.spokenDisplay || 'Grahak';
    const hasUdhaar = /\b(udhaar|baaki|khata)\b/.test(numText);
    const question = `${a1} ya ${a2}?`;
    return {
      ok: true,
      understood: true,
      rawTranscript,
      normalizedTranscript: numText,
      needsClarification: true,
      clarificationType: 'amount',
      question,
      choices: [String(a1), String(a2)],
      pendingClarification: {
        clarificationType: 'amount',
        choices: [String(a1), String(a2)],
        draftAction: {
          intent: 'add_sale_credit',
          customer: customerName,
          customerId: resolvedCustObj ? resolvedCustObj.id : null,
          items,
          paid: 0,
          hasUdhaar
        }
      },
      replyText: question
    };
  }

  // Pure PAYMENT RECEIVED ("Suresh ne 200 diye", "Ramesh se 150 jama mile")
  const hasSaleWords = /\b(samaan|maal|liya|khareeda|udhaar\s+likh|baaki\s+udhaar)\b/.test(numText) || items.length > 0;
  const hasPaymentWords = /\b(diye|diya|mile|mila|jama|wapas|chukaye|paid)\b/.test(numText);

  if (!hasSaleWords && hasPaymentWords && (money.paid !== null || money.total !== null)) {
    const amount = money.paid !== null ? money.paid : money.total;
    if (customerMatch && customerMatch.type === 'new_customer') {
      const newName = customerMatch.spokenDisplay;
      const question = `Naya grahak ${newName} jodna hai?`;
      return {
        ok: true,
        understood: true,
        rawTranscript,
        normalizedTranscript: numText,
        needsClarification: true,
        clarificationType: 'new_customer',
        newCustomerName: newName,
        question,
        choices: [`Haan, ${newName} jodo`, 'Nahi'],
        pendingClarification: {
          clarificationType: 'new_customer',
          newCustomerName: newName,
          draftAction: {
            intent: 'payment_received',
            customer: newName,
            items: [],
            total: 0,
            paid: amount,
            credit: 0
          }
        },
        replyText: question
      };
    }

    const custName = resolvedCustObj ? resolvedCustObj.name : 'Grahak';
    const action = {
      intent: 'payment_received',
      customerId: resolvedCustObj ? resolvedCustObj.id : null,
      customer: custName,
      items: [],
      total: 0,
      paid: amount,
      credit: 0
    };
    return {
      ok: true,
      understood: true,
      rawTranscript,
      normalizedTranscript: numText,
      intent: 'payment_received',
      requiresConfirmation: true,
      parsed: action,
      replyText: buildConfirmationMessage(action, lang)
    };
  }

  // 12. Intent: ADD SALE / CREDIT ("Ramesh ne 300 rupaye ka samaan liya, 100 diye aur baaki udhaar likh do")
  if (money.total !== null) {
    // Unknown new customer check: "Naya grahak Mahesh jodna hai?"
    if (customerMatch && customerMatch.type === 'new_customer') {
      const newName = customerMatch.spokenDisplay;
      const question = `Naya grahak ${newName} jodna hai?`;
      const draftAction = {
        intent: 'add_sale_credit',
        customer: newName,
        items,
        total: money.total,
        paid: money.paid ?? 0,
        credit: money.credit ?? money.total
      };
      return {
        ok: true,
        understood: true,
        rawTranscript,
        normalizedTranscript: numText,
        needsClarification: true,
        clarificationType: 'new_customer',
        newCustomerName: newName,
        question,
        choices: [`Haan, ${newName} jodo`, 'Nahi'],
        pendingClarification: {
          clarificationType: 'new_customer',
          newCustomerName: newName,
          draftAction
        },
        replyText: question
      };
    }

    const custName = resolvedCustObj ? resolvedCustObj.name : 'Footkar Grahak';
    const action = {
      intent: 'add_sale_credit',
      customerId: resolvedCustObj ? resolvedCustObj.id : null,
      customer: custName,
      items,
      total: money.total,
      paid: money.paid ?? 0,
      credit: money.credit ?? 0
    };

    // Preview low-stock alert right on the confirmation card if sale crosses threshold
    const stockPreviewWarnings = [];
    for (const item of items) {
      const prod = inventory.find((p) => p.id === item.productId);
      if (prod && prod.stock - item.qty <= prod.threshold) {
        const rem = Math.max(0, Math.round((prod.stock - item.qty) * 100) / 100);
        stockPreviewWarnings.push(`${prod.name} sirf ${rem} ${prod.unit} bachega!`);
      }
    }

    return {
      ok: true,
      understood: true,
      rawTranscript,
      normalizedTranscript: numText,
      intent: 'add_sale_credit',
      requiresConfirmation: true,
      parsed: action,
      stockPreviewWarnings,
      replyText: buildConfirmationMessage(action, lang)
    };
  }

  // Could not understand via rule-based parser -> eligible for optional Gemini fallback or friendly clarification
  return {
    ok: true,
    understood: false,
    rawTranscript,
    normalizedTranscript: numText,
    replyText: localize(lang, {
      hinglish: 'Samajh nahi aaya. Aise bolein: "Ramesh ne 300 ka samaan liya, 100 diye" ya "Chini kitni bachi hai?"',
      hi: 'समझ नहीं आया। ऐसे बोलें: "रमेश ने 300 का सामान लिया, 100 दिए" या "चीनी कितनी बची है?"',
      mr: 'समजले नाही. असे बोला: "रमेशने 300 चे सामान घेतले, 100 दिले" किंवा "साखर किती उरली आहे?"'
    })
  };
}

module.exports = {
  parseShopCommand,
  buildConfirmationMessage,
  extractItems,
  extractMonetaryBreakdown
};
