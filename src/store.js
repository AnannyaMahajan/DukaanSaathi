'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * Persistent JSON data store for DukaanSaathi.
 * Auto-seeds realistic Indian kirana customers, 12 products, and today's ledger entries
 * when ./data/store.json (or /tmp/dukaansaathi-store.json on Vercel) does not yet exist.
 */

const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data');
const DEFAULT_DATA_FILE = path.join(DEFAULT_DATA_DIR, 'store.json');

function getDataFilePath() {
  if (process.env.DATA_FILE) return process.env.DATA_FILE;
  if (process.env.VERCEL) return path.join(os.tmpdir(), 'dukaansaathi-store.json');
  return DEFAULT_DATA_FILE;
}

function buildSeedData(now = new Date()) {
  const isoNow = now.toISOString();
  const minutesAgo = (mins) => new Date(now.getTime() - mins * 60 * 1000).toISOString();
  const daysAgo = (days) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

  const customers = [
    {
      id: 'cust_ramesh',
      name: 'Ramesh',
      hindiName: 'रमेश',
      phone: '919876500101',
      udhaar: 650,
      oldestUdhaarAt: daysAgo(15),
      lastActivityAt: daysAgo(3)
    },
    {
      id: 'cust_rakesh',
      name: 'Rakesh',
      hindiName: 'राकेश',
      phone: '919876500102',
      udhaar: 180,
      oldestUdhaarAt: daysAgo(5),
      lastActivityAt: daysAgo(5)
    },
    {
      id: 'cust_suresh',
      name: 'Suresh',
      hindiName: 'सुरेश',
      phone: '919876500103',
      udhaar: 420,
      oldestUdhaarAt: daysAgo(11),
      lastActivityAt: minutesAgo(95)
    },
    {
      id: 'cust_sunita',
      name: 'Sunita Devi',
      hindiName: 'सुनीता देवी',
      phone: '919876500104',
      udhaar: 340,
      oldestUdhaarAt: daysAgo(9),
      lastActivityAt: minutesAgo(160)
    },
    {
      id: 'cust_mohan',
      name: 'Mohan',
      hindiName: 'मोहन',
      phone: '919876500105',
      udhaar: 0,
      oldestUdhaarAt: null,
      lastActivityAt: minutesAgo(125)
    },
    {
      id: 'cust_geeta',
      name: 'Geeta',
      hindiName: 'गीता',
      phone: '919876500106',
      udhaar: 230,
      oldestUdhaarAt: daysAgo(6),
      lastActivityAt: minutesAgo(50)
    },
    {
      id: 'cust_anil',
      name: 'Anil',
      hindiName: 'अनिल',
      phone: '919876500107',
      udhaar: 510,
      oldestUdhaarAt: daysAgo(13),
      lastActivityAt: daysAgo(7)
    },
    {
      id: 'cust_pooja',
      name: 'Pooja',
      hindiName: 'पूजा',
      phone: '919876500108',
      udhaar: 90,
      oldestUdhaarAt: daysAgo(2),
      lastActivityAt: daysAgo(2)
    }
  ];

  const inventory = [
    {
      id: 'prod_atta',
      key: 'atta',
      name: 'Atta',
      hindiName: 'आटा',
      marathiName: 'पीठ',
      aliases: ['atta', 'aata', 'gehu atta', 'peeth', 'pith'],
      unit: 'kilo',
      stock: 3,
      threshold: 5,
      price: 44,
      soldToday: 6
    },
    {
      id: 'prod_chini',
      key: 'chini',
      name: 'Chini',
      hindiName: 'चीनी',
      marathiName: 'साखर',
      aliases: ['chini', 'cheeni', 'shakkar', 'sakhar', 'sugar'],
      unit: 'kilo',
      stock: 18,
      threshold: 5,
      price: 45,
      soldToday: 9
    },
    {
      id: 'prod_chawal',
      key: 'chawal',
      name: 'Chawal',
      hindiName: 'चावल',
      marathiName: 'तांदूळ',
      aliases: ['chawal', 'chaawal', 'rice', 'tandul', 'basmati'],
      unit: 'kilo',
      stock: 24,
      threshold: 8,
      price: 56,
      soldToday: 5
    },
    {
      id: 'prod_dal',
      key: 'dal',
      name: 'Toor Dal',
      hindiName: 'दाल',
      marathiName: 'तूर डाळ',
      aliases: ['dal', 'daal', 'toor dal', 'arhar dal', 'moong dal'],
      unit: 'kilo',
      stock: 11,
      threshold: 4,
      price: 130,
      soldToday: 3
    },
    {
      id: 'prod_tel',
      key: 'tel',
      name: 'Sarso Tel',
      hindiName: 'तेल',
      marathiName: 'तेल',
      aliases: ['tel', 'oil', 'sarso tel', 'refined'],
      unit: 'liter',
      stock: 4,
      threshold: 5,
      price: 150,
      soldToday: 4
    },
    {
      id: 'prod_chai',
      key: 'chai',
      name: 'Chai Patti',
      hindiName: 'चाय पत्ती',
      marathiName: 'चहा पावडर',
      aliases: ['chai', 'chai patti', 'chaha', 'tea', 'patti'],
      unit: 'packet',
      stock: 14,
      threshold: 5,
      price: 50,
      soldToday: 8
    },
    {
      id: 'prod_namak',
      key: 'namak',
      name: 'Namak',
      hindiName: 'नमक',
      marathiName: 'मीठ',
      aliases: ['namak', 'meeth', 'mith', 'salt', 'tata namak'],
      unit: 'packet',
      stock: 20,
      threshold: 5,
      price: 28,
      soldToday: 4
    },
    {
      id: 'prod_biscuit',
      key: 'biscuit',
      name: 'Parle Biscuit',
      hindiName: 'बिस्कुट',
      marathiName: 'बिस्किट',
      aliases: ['biscuit', 'biskit', 'parle', 'parle g', 'marie'],
      unit: 'packet',
      stock: 30,
      threshold: 10,
      price: 10,
      soldToday: 16
    },
    {
      id: 'prod_sabun',
      key: 'sabun',
      name: 'Sabun',
      hindiName: 'साबुन',
      marathiName: 'साबण',
      aliases: ['sabun', 'saabun', 'saban', 'soap', 'lifebuoy', 'rin'],
      unit: 'piece',
      stock: 15,
      threshold: 6,
      price: 35,
      soldToday: 3
    },
    {
      id: 'prod_doodh',
      key: 'doodh',
      name: 'Doodh',
      hindiName: 'दूध',
      marathiName: 'दूध',
      aliases: ['doodh', 'dudh', 'milk', 'amul doodh'],
      unit: 'packet',
      stock: 3,
      threshold: 6,
      price: 30,
      soldToday: 14
    },
    {
      id: 'prod_maggi',
      key: 'maggi',
      name: 'Maggi',
      hindiName: 'मैगी',
      marathiName: 'मॅगी',
      aliases: ['maggi', 'maggie', 'noodles'],
      unit: 'packet',
      stock: 22,
      threshold: 6,
      price: 14,
      soldToday: 10
    },
    {
      id: 'prod_masala',
      key: 'masala',
      name: 'Garam Masala',
      hindiName: 'गरम मसाला',
      marathiName: 'मसाला',
      aliases: ['masala', 'garam masala', 'haldi', 'mirchi'],
      unit: 'packet',
      stock: 9,
      threshold: 4,
      price: 20,
      soldToday: 2
    }
  ];

  const ledger = [
    {
      id: 'led_seed_1',
      timestamp: minutesAgo(160),
      type: 'sale',
      customerId: 'cust_sunita',
      customerName: 'Sunita Devi',
      items: [
        { productId: 'prod_chini', name: 'Chini', qty: 2, unit: 'kilo' },
        { productId: 'prod_chai', name: 'Chai Patti', qty: 2, unit: 'packet' }
      ],
      total: 190,
      paid: 100,
      credit: 90,
      note: '2 kilo Chini, 2 packet Chai Patti',
      undoMeta: {
        previousUdhaar: 250,
        previousOldestUdhaarAt: daysAgo(9),
        stockDeltas: [
          { productId: 'prod_chini', stockChange: -2, soldChange: 2 },
          { productId: 'prod_chai', stockChange: -2, soldChange: 2 }
        ]
      }
    },
    {
      id: 'led_seed_2',
      timestamp: minutesAgo(125),
      type: 'sale',
      customerId: 'cust_mohan',
      customerName: 'Mohan',
      items: [
        { productId: 'prod_biscuit', name: 'Parle Biscuit', qty: 5, unit: 'packet' },
        { productId: 'prod_doodh', name: 'Doodh', qty: 2, unit: 'packet' }
      ],
      total: 110,
      paid: 110,
      credit: 0,
      note: '5 packet Parle Biscuit, 2 packet Doodh',
      undoMeta: {
        previousUdhaar: 0,
        previousOldestUdhaarAt: null,
        stockDeltas: [
          { productId: 'prod_biscuit', stockChange: -5, soldChange: 5 },
          { productId: 'prod_doodh', stockChange: -2, soldChange: 2 }
        ]
      }
    },
    {
      id: 'led_seed_3',
      timestamp: minutesAgo(95),
      type: 'payment',
      customerId: 'cust_suresh',
      customerName: 'Suresh',
      items: [],
      total: 0,
      paid: 150,
      credit: 0,
      note: 'Udhaar jama ₹150',
      undoMeta: {
        previousUdhaar: 570,
        previousOldestUdhaarAt: daysAgo(11),
        stockDeltas: []
      }
    },
    {
      id: 'led_seed_4',
      timestamp: minutesAgo(50),
      type: 'sale',
      customerId: 'cust_geeta',
      customerName: 'Geeta',
      items: [
        { productId: 'prod_dal', name: 'Toor Dal', qty: 1, unit: 'kilo' }
      ],
      total: 130,
      paid: 0,
      credit: 130,
      note: '1 kilo Toor Dal (Udhaar)',
      undoMeta: {
        previousUdhaar: 100,
        previousOldestUdhaarAt: daysAgo(6),
        stockDeltas: [
          { productId: 'prod_dal', stockChange: -1, soldChange: 1 }
        ]
      }
    }
  ];

  return {
    meta: {
      shopName: 'DukaanSaathi Kirana Store',
      seededAt: isoNow,
      updatedAt: isoNow
    },
    customers,
    inventory,
    ledger
  };
}

function ensureStoreLoaded() {
  const filePath = getDataFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(filePath)) {
    const seeded = buildSeedData();
    fs.writeFileSync(filePath, JSON.stringify(seeded, null, 2), 'utf8');
    return seeded;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.customers) || !Array.isArray(parsed.inventory)) {
      throw new Error('Corrupt store structure');
    }
    return parsed;
  } catch (_err) {
    const seeded = buildSeedData();
    fs.writeFileSync(filePath, JSON.stringify(seeded, null, 2), 'utf8');
    return seeded;
  }
}

function saveStore(state) {
  const filePath = getDataFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  state.meta = state.meta || {};
  state.meta.updatedAt = new Date().toISOString();
  fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  return state;
}

function resetStore() {
  const seeded = buildSeedData();
  saveStore(seeded);
  return seeded;
}

function isSameLocalDay(isoString, refDate = new Date()) {
  if (!isoString) return false;
  const d = new Date(isoString);
  return (
    d.getFullYear() === refDate.getFullYear() &&
    d.getMonth() === refDate.getMonth() &&
    d.getDate() === refDate.getDate()
  );
}

function daysBetween(isoString, refDate = new Date()) {
  if (!isoString) return 0;
  const diffMs = Math.max(0, refDate.getTime() - new Date(isoString).getTime());
  return Math.max(1, Math.round(diffMs / (24 * 60 * 60 * 1000)));
}

/**
 * Applies a confirmed action (add_sale_credit, payment_received, stock_add, undo)
 * to the persistent store and returns the updated entry + low-stock warnings.
 */
function commitConfirmedAction(action) {
  const state = ensureStoreLoaded();
  const nowIso = new Date().toISOString();
  const warnings = [];

  if (action.intent === 'undo') {
    return undoLastEntry();
  }

  // Ensure or create customer if needed
  let customer = null;
  let addedCustomerId = null;
  if (action.customerId) {
    customer = state.customers.find((c) => c.id === action.customerId) || null;
  }
  if (!customer && action.customer) {
    customer = state.customers.find(
      (c) => c.name.toLowerCase() === String(action.customer).trim().toLowerCase()
    ) || null;
  }
  if (!customer && action.customer && (action.createNewCustomer || action.intent === 'add_sale_credit' || action.intent === 'payment_received')) {
    const cleanName = String(action.customer)
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    addedCustomerId = 'cust_' + Date.now();
    customer = {
      id: addedCustomerId,
      name: cleanName,
      hindiName: cleanName,
      phone: '',
      udhaar: 0,
      oldestUdhaarAt: null,
      lastActivityAt: nowIso
    };
    state.customers.push(customer);
  }

  if (action.intent === 'add_sale_credit') {
    const total = Math.max(0, Number(action.total) || 0);
    const paid = Math.max(0, Number(action.paid) || 0);
    const credit = Math.max(0, action.credit !== undefined ? Number(action.credit) : total - paid);

    const prevUdhaar = customer ? customer.udhaar : 0;
    const prevOldest = customer ? customer.oldestUdhaarAt : null;

    if (customer) {
      customer.udhaar = Math.round((customer.udhaar + credit) * 100) / 100;
      if (credit > 0 && !customer.oldestUdhaarAt) {
        customer.oldestUdhaarAt = nowIso;
      }
      customer.lastActivityAt = nowIso;
    }

    const stockDeltas = [];
    const normalizedItems = Array.isArray(action.items) ? action.items : [];
    for (const item of normalizedItems) {
      const prod = state.inventory.find((p) => p.id === item.productId || p.key === item.key);
      if (prod) {
        const qty = Math.max(0, Number(item.qty) || 1);
        prod.stock = Math.max(0, Math.round((prod.stock - qty) * 100) / 100);
        prod.soldToday = Math.round(((prod.soldToday || 0) + qty) * 100) / 100;
        stockDeltas.push({ productId: prod.id, stockChange: -qty, soldChange: qty });
        if (prod.stock <= prod.threshold) {
          warnings.push({
            productId: prod.id,
            name: prod.name,
            hindiName: prod.hindiName,
            stock: prod.stock,
            unit: prod.unit,
            message: `${prod.name} sirf ${prod.stock} ${prod.unit} bacha hai, mangwana hai?`
          });
        }
      }
    }

    const itemSummary = normalizedItems.length
      ? normalizedItems.map((i) => `${i.qty} ${i.unit || ''} ${i.name}`.trim()).join(', ')
      : credit > 0
        ? 'Samaan bikri (Udhaar)'
        : 'Nagad bikri';

    const entry = {
      id: 'led_' + Date.now(),
      timestamp: nowIso,
      type: 'sale',
      customerId: customer ? customer.id : null,
      customerName: customer ? customer.name : 'Footkar Grahak',
      items: normalizedItems,
      total,
      paid,
      credit,
      note: itemSummary,
      undoMeta: {
        addedCustomerId,
        previousUdhaar: prevUdhaar,
        previousOldestUdhaarAt: prevOldest,
        stockDeltas
      }
    };

    state.ledger.push(entry);
    saveStore(state);

    return {
      ok: true,
      entry,
      customer,
      warnings,
      displayAmount: total
    };
  }

  if (action.intent === 'payment_received') {
    const amount = Math.max(0, Number(action.paid || action.amount || action.total) || 0);
    const prevUdhaar = customer ? customer.udhaar : 0;
    const prevOldest = customer ? customer.oldestUdhaarAt : null;

    if (customer) {
      customer.udhaar = Math.max(0, Math.round((customer.udhaar - amount) * 100) / 100);
      if (customer.udhaar === 0) {
        customer.oldestUdhaarAt = null;
      }
      customer.lastActivityAt = nowIso;
    }

    const entry = {
      id: 'led_' + Date.now(),
      timestamp: nowIso,
      type: 'payment',
      customerId: customer ? customer.id : null,
      customerName: customer ? customer.name : 'Grahak',
      items: [],
      total: 0,
      paid: amount,
      credit: 0,
      note: `Udhaar jama ₹${amount}`,
      undoMeta: {
        addedCustomerId,
        previousUdhaar: prevUdhaar,
        previousOldestUdhaarAt: prevOldest,
        stockDeltas: []
      }
    };

    state.ledger.push(entry);
    saveStore(state);

    return {
      ok: true,
      entry,
      customer,
      warnings: [],
      displayAmount: amount
    };
  }

  if (action.intent === 'stock_add') {
    const items = Array.isArray(action.items) ? action.items : [];
    const stockDeltas = [];
    let totalQtyAdded = 0;

    for (const item of items) {
      const prod = state.inventory.find((p) => p.id === item.productId || p.key === item.key);
      if (prod) {
        const qty = Math.max(0, Number(item.qty) || 0);
        prod.stock = Math.round((prod.stock + qty) * 100) / 100;
        totalQtyAdded += qty;
        stockDeltas.push({ productId: prod.id, stockChange: qty, soldChange: 0 });
      }
    }

    const note = items.length
      ? 'Stock aaya: ' + items.map((i) => `${i.qty} ${i.unit || ''} ${i.name}`).join(', ')
      : 'Stock update';

    const entry = {
      id: 'led_' + Date.now(),
      timestamp: nowIso,
      type: 'stock_add',
      customerId: null,
      customerName: 'Stock Bharai',
      items,
      total: 0,
      paid: 0,
      credit: 0,
      note,
      undoMeta: {
        addedCustomerId: null,
        previousUdhaar: 0,
        previousOldestUdhaarAt: null,
        stockDeltas
      }
    };

    state.ledger.push(entry);
    saveStore(state);

    return {
      ok: true,
      entry,
      customer: null,
      warnings: [],
      displayAmount: totalQtyAdded
    };
  }

  return { ok: false, error: 'Unsupported confirmation intent' };
}

/**
 * Reverts the most recent ledger entry and restores customer balance + product stock.
 */
function undoLastEntry() {
  const state = ensureStoreLoaded();
  if (!state.ledger.length) {
    return {
      ok: false,
      empty: true,
      message: 'Abhi hatane ke liye koi pichli entry nahi hai.'
    };
  }

  const removed = state.ledger.pop();
  const meta = removed.undoMeta || {};

  if (meta.addedCustomerId) {
    state.customers = state.customers.filter((c) => c.id !== meta.addedCustomerId);
  } else if (removed.customerId) {
    const cust = state.customers.find((c) => c.id === removed.customerId);
    if (cust && meta.previousUdhaar !== undefined) {
      cust.udhaar = meta.previousUdhaar;
      cust.oldestUdhaarAt = meta.previousOldestUdhaarAt ?? cust.oldestUdhaarAt;
    }
  }

  if (Array.isArray(meta.stockDeltas)) {
    for (const delta of meta.stockDeltas) {
      const prod = state.inventory.find((p) => p.id === delta.productId);
      if (prod) {
        prod.stock = Math.max(0, Math.round((prod.stock - (delta.stockChange || 0)) * 100) / 100);
        prod.soldToday = Math.max(0, Math.round(((prod.soldToday || 0) - (delta.soldChange || 0)) * 100) / 100);
      }
    }
  }

  saveStore(state);
  return {
    ok: true,
    removed
  };
}

/**
 * Computes comprehensive dashboard summary: today's sales, cash received, credit given,
 * pending udhaar sorted by amount & age, low-stock items, top-selling items, and smart suggestion.
 */
function computeSummary() {
  const state = ensureStoreLoaded();
  const now = new Date();

  const todaysEntries = state.ledger.filter((e) => isSameLocalDay(e.timestamp, now));

  let todaySales = 0;
  let cashReceived = 0;
  let creditGiven = 0;

  for (const e of todaysEntries) {
    if (e.type === 'sale') {
      todaySales += Number(e.total) || 0;
      cashReceived += Number(e.paid) || 0;
      creditGiven += Number(e.credit) || 0;
    } else if (e.type === 'payment') {
      cashReceived += Number(e.paid) || 0;
    }
  }

  const pendingCustomers = state.customers
    .filter((c) => (Number(c.udhaar) || 0) > 0)
    .map((c) => ({
      ...c,
      daysPending: c.oldestUdhaarAt ? daysBetween(c.oldestUdhaarAt, now) : 1
    }))
    .sort((a, b) => {
      // Sort by combination of high amount and age (primary: amount desc, tie-breaker: daysPending desc)
      if (b.udhaar !== a.udhaar) return b.udhaar - a.udhaar;
      return b.daysPending - a.daysPending;
    });

  const totalPendingUdhaar = pendingCustomers.reduce((sum, c) => sum + c.udhaar, 0);

  const lowStockItems = state.inventory
    .filter((p) => p.stock <= p.threshold)
    .map((p) => ({
      ...p,
      warningText: `${p.name} sirf ${p.stock} ${p.unit} bacha hai, mangwana hai?`
    }))
    .sort((a, b) => a.stock - b.stock);

  const topSellingItems = [...state.inventory]
    .filter((p) => (p.soldToday || 0) > 0)
    .sort((a, b) => (b.soldToday || 0) - (a.soldToday || 0))
    .slice(0, 5);

  // Smart suggestion of the day: prioritize oldest/largest overdue udhaar (>= 10 days), else critical low stock
  const overdueLeader = [...pendingCustomers].sort((a, b) => {
    const scoreA = a.daysPending * 30 + a.udhaar;
    const scoreB = b.daysPending * 30 + b.udhaar;
    return scoreB - scoreA;
  })[0];

  let smartSuggestion = null;
  if (overdueLeader && overdueLeader.daysPending >= 7) {
    const reminderMessage = buildWhatsAppReminderText(overdueLeader.name, overdueLeader.udhaar);
    smartSuggestion = {
      type: 'reminder',
      customerId: overdueLeader.id,
      customerName: overdueLeader.name,
      amount: overdueLeader.udhaar,
      daysPending: overdueLeader.daysPending,
      text: `${overdueLeader.name} ka udhaar ${overdueLeader.daysPending} din se pending hai (₹${overdueLeader.udhaar}), yaad dilayein?`,
      hindiText: `${overdueLeader.hindiName || overdueLeader.name} का ₹${overdueLeader.udhaar} उधार ${overdueLeader.daysPending} दिन से बाकी है, याद दिलाएं?`,
      marathiText: `${overdueLeader.hindiName || overdueLeader.name} यांचे ₹${overdueLeader.udhaar} उधार ${overdueLeader.daysPending} दिवसांपासून बाकी आहे, आठवण पाठवायची का?`,
      whatsappUrl: buildWhatsAppUrl(overdueLeader.phone, reminderMessage),
      whatsappMessage: reminderMessage
    };
  } else if (lowStockItems.length > 0) {
    const crit = lowStockItems[0];
    smartSuggestion = {
      type: 'low_stock',
      productId: crit.id,
      text: `${crit.name} sirf ${crit.stock} ${crit.unit} bacha hai — aaj hi mangwa lein?`,
      hindiText: `${crit.hindiName} सिर्फ ${crit.stock} ${crit.unit} बचा है — आज मंगवा लें?`,
      marathiText: `${crit.marathiName || crit.name} फक्त ${crit.stock} ${crit.unit} उरले आहे — मागवायचे का?`
    };
  } else {
    smartSuggestion = {
      type: 'info',
      text: `Aaj ₹${todaySales} ki bikri ho chuki hai. Sab badhiya chal raha hai!`,
      hindiText: `आज ₹${todaySales} की बिक्री हो चुकी है। सब बढ़िया चल रहा है!`,
      marathiText: `आज ₹${todaySales} ची विक्री झाली आहे. सर्व छान सुरू आहे!`
    };
  }

  return {
    shopName: state.meta?.shopName || 'DukaanSaathi Kirana Store',
    todaySales: Math.round(todaySales * 100) / 100,
    cashReceived: Math.round(cashReceived * 100) / 100,
    creditGiven: Math.round(creditGiven * 100) / 100,
    totalPendingUdhaar: Math.round(totalPendingUdhaar * 100) / 100,
    todayEntryCount: todaysEntries.length,
    pendingCustomers,
    lowStockItems,
    topSellingItems,
    smartSuggestion,
    recentLedger: [...state.ledger].reverse().slice(0, 25),
    canUndo: state.ledger.length > 0,
    lastEntry: state.ledger.length > 0 ? state.ledger[state.ledger.length - 1] : null
  };
}

function buildWhatsAppReminderText(customerName, amount) {
  return `नमस्ते ${customerName} जी 🙏, हमारी दुकान पर आपका ₹${amount} का हिसाब बाकी है। जब सुविधा हो कृपया जमा कर दें। धन्यवाद! — DukaanSaathi`;
}

function buildWhatsAppUrl(phone, message) {
  const cleanPhone = String(phone || '').replace(/\D/g, '');
  const encoded = encodeURIComponent(message);
  if (cleanPhone.length >= 10) {
    return `https://wa.me/${cleanPhone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

module.exports = {
  ensureStoreLoaded,
  saveStore,
  resetStore,
  commitConfirmedAction,
  undoLastEntry,
  computeSummary,
  buildWhatsAppReminderText,
  buildWhatsAppUrl
};
