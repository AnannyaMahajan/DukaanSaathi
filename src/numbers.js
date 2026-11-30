'use strict';

/**
 * Hindi, Hinglish, Marathi & Bhojpuri text normalizer and number-word parser.
 * Converts Devanagari digits & script, strips shopkeeper filler phrases, and
 * resolves fractional and compound Indian number words into numeric values.
 */

const DEVANAGARI_DIGITS = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
};

// Direct dictionary for high-accuracy Devanagari words (Hindi + Marathi + Bhojpuri)
const DEVANAGARI_WORD_MAP = {
  // Fractions & multipliers
  'डेढ़': 'dedh', 'डेढ': 'dedh',
  'ढाई': 'dhai', 'अढ़ाई': 'dhai', 'अढाई': 'dhai', 'अडीच': 'dhai',
  'सवा': 'sawa', 'सव्वा': 'sawa',
  'पौने': 'paune', 'पौना': 'paune', 'पावणे': 'paune',
  'आधा': 'aadha', 'अर्धा': 'aadha',
  'पाव': 'paav',
  'सौ': 'sau', 'शंभर': 'sau', 'शे': 'sau',
  'हज़ार': 'hazaar', 'हजार': 'hazaar',

  // Base numbers
  'शून्य': 'zero', 'एक': 'ek', 'दो': 'do', 'दोन': 'do', 'तीन': 'teen',
  'चार': 'chaar', 'पांच': 'paanch', 'पाँच': 'paanch', 'छह': 'chhah', 'सहा': 'chhah',
  'सात': 'saat', 'आठ': 'aath', 'नौ': 'nau', 'नऊ': 'nau', 'दस': 'das', 'दहा': 'das',
  'ग्यारह': 'gyarah', 'अकरा': 'gyarah', 'बारह': 'barah', 'बारा': 'barah',
  'तेरह': 'terah', 'चौदह': 'chaudah', 'पंद्रह': 'pandrah', 'पंधरा': 'pandrah',
  'सोलह': 'solah', 'सत्रह': 'satrah', 'अठारह': 'atharah', 'उन्नीस': 'unnis',
  'बीस': 'bees', 'वीस': 'bees', 'पच्चीस': 'pachees', 'पंचवीस': 'pachees',
  'तीस': 'tees', 'पैंतीस': 'paintis', 'चालीस': 'chalis', 'चाळीस': 'chalis',
  'पैंतालीस': 'paintalis', 'पचास': 'pachaas', 'पन्नास': 'pachaas',
  'साठ': 'saath', 'सत्तर': 'sattar', 'पचहत्तर': 'pachattar', 'पंचाहत्तर': 'pachattar',
  'अस्सी': 'assi', 'ऐंशी': 'assi', 'नब्बे': 'nabbe', 'नव्वद': 'nabbe',

  // Shop & ledger keywords (Hindi + Marathi + Bhojpuri)
  'रुपये': 'rupaye', 'रुपए': 'rupaye', 'रुपया': 'rupaye', 'रुपिया': 'rupaye',
  'उधार': 'udhaar', 'उधारी': 'udhaar', 'खाता': 'khata', 'खाते': 'khata',
  'बाकी': 'baaki', 'बकाया': 'baaki', 'शिल्लक': 'baaki',
  'दिए': 'diye', 'दिया': 'diye', 'दिले': 'diye', 'दिलं': 'diye', 'देऊ': 'diye',
  'मिले': 'mile', 'मिला': 'mile', 'मिळाले': 'mile', 'जमा': 'jama',
  'लिया': 'liya', 'लिये': 'liya', 'ली': 'liya', 'घेतले': 'liya', 'घेतलं': 'liya',
  'सामान': 'samaan', 'माल': 'samaan', 'वस्तू': 'samaan',
  'कितना': 'kitna', 'कितनी': 'kitna', 'कितने': 'kitna', 'किती': 'kitna', 'केतना': 'kitna',
  'बचा': 'bacha', 'बची': 'bacha', 'बचे': 'bacha', 'उरली': 'bacha', 'उरले': 'bacha',
  'आया': 'aaya', 'आई': 'aaya', 'आए': 'aaya', 'आले': 'aaya', 'आला': 'aaya',
  'आज': 'aaj', 'बिक्री': 'bikri', 'विक्री': 'bikri', 'गल्ला': 'bikri',
  'हिसाब': 'hisaab', 'सारांश': 'summary', 'रिपोर्ट': 'summary',
  'सबका': 'sabka', 'सगळ्यांचे': 'sabka', 'दिखाओ': 'dikhao', 'दाखवा': 'dikhao', 'बताओ': 'batao', 'सांगा': 'batao',
  'रिमाइंडर': 'reminder', 'आठवण': 'reminder', 'याद': 'yaad',
  'भेजो': 'bhejo', 'भेज': 'bhejo', 'पाठवा': 'bhejo',
  'पिछला': 'pichla', 'मागील': 'pichla', 'हटा': 'hata', 'हटाओ': 'hata', 'काढा': 'hata', 'रद्द': 'cancel',
  'नया': 'naya', 'नवीन': 'naya', 'ग्राहक': 'grahak', 'जोड़ो': 'jodo', 'जोड़ना': 'jodna',
  'हां': 'haan', 'हाँ': 'haan', 'हं': 'haan', 'हो': 'haan', 'होय': 'haan',
  'सही': 'sahi', 'ठीक': 'theek', 'बरोबर': 'sahi', 'पक्का': 'sahi',
  'नहीं': 'nahi', 'नाही': 'nahi', 'गलत': 'galat', 'चूक': 'galat', 'मत': 'mat',
  'या': 'ya', 'किंवा': 'ya', 'और': 'aur', 'आणि': 'aur',
  'का': 'ka', 'की': 'ki', 'के': 'ke', 'को': 'ko', 'ने': 'ne', 'से': 'se', 'में': 'mein',
  'चा': 'ka', 'ची': 'ki', 'चे': 'ke', 'ला': 'ko', 'नी': 'ne',
  'लिख': 'likh', 'लिखो': 'likh', 'दो': 'do',

  // Products & units
  'किलो': 'kilo', 'ग्राम': 'gram', 'लीटर': 'liter', 'पैकेट': 'packet', 'पीस': 'piece', 'बोतल': 'bottle',
  'आटा': 'atta', 'पीठ': 'atta', 'चीनी': 'chini', 'साखर': 'chini', 'शक्कर': 'chini',
  'चावल': 'chawal', 'तांदूळ': 'chawal', 'दाल': 'dal', 'डाळ': 'dal',
  'तेल': 'tel', 'चाय': 'chai', 'चहा': 'chai', 'पत्ती': 'patti',
  'नमक': 'namak', 'मीठ': 'namak', 'बिस्कुट': 'biscuit', 'बिस्किट': 'biscuit',
  'साबुन': 'sabun', 'साबण': 'sabun', 'दूध': 'doodh', 'मैगी': 'maggi', 'मसाला': 'masala',

  // Common seeded customer names
  'रमेश': 'ramesh', 'राकेश': 'rakesh', 'सुरेश': 'suresh',
  'सुनीता': 'sunita', 'देवी': 'devi', 'मोहन': 'mohan',
  'गीता': 'geeta', 'अनिल': 'anil', 'पूजा': 'pooja', 'महेश': 'mahesh'
};

const CONSONANT_MAP = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
  'ड़': 'd', 'ढ़': 'dh', 'क़': 'k', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'फ़': 'f'
};

const VOWEL_INDEPENDENT = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
  'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'अं': 'an'
};

const VOWEL_MATRA = {
  'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e'
};

/**
 * Transliterates an arbitrary Devanagari word to Roman script (with word-final schwa deletion).
 */
function transliterateWord(word) {
  if (DEVANAGARI_WORD_MAP[word]) return DEVANAGARI_WORD_MAP[word];
  if (!/[\u0900-\u097F]/.test(word)) return word;

  const chars = Array.from(word);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    // Handle nukta combinations (e.g., ड + ़)
    if (next === '़' && CONSONANT_MAP[ch + next]) {
      const base = CONSONANT_MAP[ch + next];
      i++;
      const afterNukta = chars[i + 1];
      if (afterNukta === '्') {
        out += base;
        i++;
      } else if (afterNukta && VOWEL_MATRA[afterNukta]) {
        out += base + VOWEL_MATRA[afterNukta];
        i++;
      } else if (i < chars.length - 1) {
        out += base + 'a';
      } else {
        out += base;
      }
      continue;
    }

    if (CONSONANT_MAP[ch]) {
      const base = CONSONANT_MAP[ch];
      if (next === '्') {
        out += base;
        i++;
      } else if (next && VOWEL_MATRA[next]) {
        out += base + VOWEL_MATRA[next];
        i++;
      } else if (i < chars.length - 1) {
        // Inherent 'a' inside word
        out += base + 'a';
      } else {
        // Word-final schwa deletion in Hindi/Marathi (रमेश -> ramesh)
        out += base;
      }
    } else if (VOWEL_INDEPENDENT[ch]) {
      out += VOWEL_INDEPENDENT[ch];
    } else if (VOWEL_MATRA[ch]) {
      out += VOWEL_MATRA[ch];
    } else if (ch === 'ं' || ch === 'ँ') {
      out += 'n';
    } else if (ch === 'ः') {
      out += 'h';
    } else if (ch !== '्' && ch !== '़') {
      out += ch;
    }
  }
  return out;
}

// Multi-word and single-word conversational fillers to strip cleanly
const MULTI_WORD_FILLERS = [
  /\bek\s+minute\b/gi,
  /\bek\s+min\b/gi,
  /\bsuno\s+na\b/gi,
  /\bsuniye\s+ji\b/gi,
  /\bdekho\s+bhai\b/gi,
  /\barre\s+yaar\b/gi,
  /\barre\s+bhai\b/gi,
  /\bdukaan\s+saathi\b/gi,
  /\bdukaansaathi\b/gi
];

const SINGLE_FILLER_SET = new Set([
  'arre', 'arey', 'are', 'bhai', 'bhaiya', 'bhau', 'dada', 'didi',
  'babu', 'yaar', 'zara', 'jara', 'please', 'plz', 'acha', 'accha',
  'achha', 'सुनो', 'अरे', 'भाई', 'भैया', 'जरा', 'जी'
]);

// Number word vocabulary (Roman variants across Hindi, Hinglish, Marathi, Bhojpuri)
const BASE_NUMBERS = {
  zero: 0, shunya: 0, sifar: 0,
  ek: 1, yek: 1, one: 1,
  do: 2, don: 2, du: 2, dui: 2, two: 2,
  teen: 3, tin: 3, three: 3,
  chaar: 4, char: 4, four: 4,
  paanch: 5, panch: 5, five: 5,
  chhah: 6, chhe: 6, cheh: 6, che: 6, saha: 6, six: 6,
  saat: 7, sat: 7, seven: 7,
  aath: 8, ath: 8, eight: 8,
  nau: 9, no: 9, nauv: 9, nine: 9,
  das: 10, dus: 10, daha: 10, ten: 10,
  gyarah: 11, gyara: 11, akra: 11, eleven: 11,
  barah: 12, bara: 12, twelve: 12,
  terah: 13, tera: 13, thirteen: 13,
  chaudah: 14, chauda: 14, fourteen: 14,
  pandrah: 15, pandra: 15, pandhara: 15, fifteen: 15,
  solah: 16, sola: 16, sixteen: 16,
  satrah: 17, satra: 17, seventeen: 17,
  atharah: 18, athara: 18, eighteen: 18,
  unnis: 19, unnees: 19, nineteen: 19,
  bees: 20, bis: 20, vees: 20, twenty: 20,
  ikkis: 21, ikkees: 21,
  bais: 22, baees: 22,
  teis: 23, taees: 23,
  chaubis: 24, chaubees: 24,
  pachees: 25, pachis: 25, pachchis: 25, twentyfive: 25,
  chhabbis: 26, chhabis: 26,
  sattais: 27, satais: 27,
  athais: 28, athaees: 28,
  untis: 29, untees: 29,
  tees: 30, tis: 30, thirty: 30,
  ikattis: 31, battis: 32, taintis: 33, chauntis: 34,
  paintis: 35, paitis: 35, chhattis: 36, saintis: 37, adtis: 38, untalis: 39,
  chalis: 40, chaalees: 40, chalees: 40, forty: 40,
  iktalis: 41, bayalis: 42, taintalis: 43, chavalis: 44,
  paintalis: 45, paitalis: 45, chhiyalis: 46, saintalis: 47, adtalis: 48, unchas: 49,
  pachaas: 50, pachas: 50, pannaas: 50, pannas: 50, fifty: 50,
  ikyavan: 51, bavan: 52, tirpan: 53, chauvan: 54, pachpan: 55,
  chhappan: 56, sattavan: 57, athavan: 58, unsath: 59,
  saath: 60, sath: 60, sixty: 60,
  iksath: 61, basath: 62, tirsath: 63, chausath: 64, painsath: 65,
  chhiyasath: 66, sadsath: 67, adsath: 68, unhattar: 69,
  sattar: 70, seventy: 70,
  ikhattar: 71, bahattar: 72, tihattar: 73, chauhattar: 74,
  pachattar: 75, pachhattar: 75, छिहत्तर: 76, सतहत्तर: 77, अठहत्तर: 78, उनासी: 79,
  assi: 80, asee: 80, ainshi: 80, eighty: 80,
  ikyasi: 81, bayasi: 82, tirasi: 83, chaurasi: 84, pachasi: 85,
  nabbe: 90, navvad: 90, ninety: 90,
  panchaanbe: 95, ninyanbe: 99
};

const SCALES = {
  sau: 100, so: 100, shambhar: 100, hundred: 100,
  hazaar: 1000, hazar: 1000, hajaar: 1000, thousand: 1000
};

const DIRECT_FRACTIONS = {
  dedh: 1.5, dhed: 1.5, deed: 1.5,
  dhai: 2.5, adhai: 2.5, adich: 2.5,
  aadha: 0.5, adha: 0.5, ardha: 0.5, half: 0.5,
  paav: 0.25, pav: 0.25
};

const MODIFIER_FRACTIONS = {
  sawa: 0.25, savva: 0.25, sava: 0.25,
  paune: -0.25, pauna: -0.25, pavne: -0.25
};

// Notice "do" in Hindi can also be the imperative verb "likh do" / "kar do" / "hata do" / "bhej do"!
const VERB_BEFORE_DO = new Set([
  'likh', 'kar', 'hata', 'bhej', 'de', 'daal', 'dal', 'jod', 'rakh', 'bata', 'dikha', 'chhod', 'mitaa', 'mita'
]);

/**
 * Replaces Devanagari digits and transliterates Devanagari words to lowercase Roman Hinglish.
 */
function normalizeText(raw) {
  if (!raw || typeof raw !== 'string') return '';

  // 1. Replace Devanagari digits
  let text = raw.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] || d);

  // 2. Standardize currency symbols and punctuation spacing
  text = text
    .replace(/₹\s*(\d+)/g, '$1 rupaye')
    .replace(/₹/g, ' rupaye ')
    .replace(/\brs\.?\s*(\d+)/gi, '$1 rupaye')
    .replace(/(\d+)\s*\/-/g, '$1 rupaye')
    .replace(/[,;|!?]+/g, ' , ')
    .replace(/।/g, ' , ');

  // 3. Lowercase and transliterate Devanagari tokens
  const rawTokens = text.toLowerCase().trim().split(/\s+/);
  const romanTokens = rawTokens.map((tok) => {
    const clean = tok.replace(/^['"()]+|['"().]+$/g, '');
    if (!clean) return '';
    return transliterateWord(clean);
  }).filter(Boolean);

  let joined = romanTokens.join(' ');

  // 4. Strip multi-word fillers
  for (const rx of MULTI_WORD_FILLERS) {
    joined = joined.replace(rx, ' ');
  }

  // 5. Strip standalone conversational fillers & honorific "ji" (except when standalone confirmation)
  const filtered = joined.split(/\s+/).filter((tok, idx, arr) => {
    if (!tok) return false;
    if (tok === 'ji' && arr.length > 1) return false;
    if (SINGLE_FILLER_SET.has(tok) && arr.length > 1) return false;
    return true;
  });

  return filtered.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Checks if token `tok` at `index` in `tokens` is the verb "do" (e.g. "likh do", "hata do")
 * rather than the number 2 ("do sau", "do kilo", "do rupaye").
 */
function isImperativeDo(tokens, index) {
  if (tokens[index] !== 'do') return false;
  const prev = tokens[index - 1] || '';
  const next = tokens[index + 1] || '';
  if (VERB_BEFORE_DO.has(prev)) return true;
  // End of sentence or before comma after udhaar/naam ("udhaar do")
  if (!next || next === ',') {
    if (prev !== 'ek' && prev !== 'ya' && prev !== 'paune' && prev !== 'sawa') {
      return true;
    }
  }
  return false;
}

/**
 * Consumes a contiguous Indian number-word sequence starting at `startIdx`.
 * Returns { value, nextIdx } or null if no number starts at `startIdx`.
 */
function consumeNumberPhrase(tokens, startIdx) {
  const first = tokens[startIdx];
  if (!first) return null;

  // Already a numeric literal (e.g., "300" or "2.5") followed optionally by scale ("2.5 sau", "2 hazaar")
  if (/^\d+(\.\d+)?$/.test(first)) {
    let val = parseFloat(first);
    let idx = startIdx + 1;
    if (tokens[idx] && SCALES[tokens[idx]]) {
      val = val * SCALES[tokens[idx]];
      idx++;
      // Optional trailing tens/units after "2 sau pachaas"
      if (tokens[idx] && BASE_NUMBERS[tokens[idx]] !== undefined && !isImperativeDo(tokens, idx)) {
        val += BASE_NUMBERS[tokens[idx]];
        idx++;
      }
    }
    return { value: roundClean(val), nextIdx: idx };
  }

  // Direct fractional words: "dedh" (1.5), "dhai" (2.5), "aadha" (0.5), "paav" (0.25)
  if (DIRECT_FRACTIONS[first] !== undefined) {
    const frac = DIRECT_FRACTIONS[first];
    let idx = startIdx + 1;
    if (tokens[idx] && SCALES[tokens[idx]]) {
      let total = frac * SCALES[tokens[idx]];
      idx++;
      return { value: roundClean(total), nextIdx: idx };
    }
    return { value: frac, nextIdx: idx };
  }

  // Modifier fractions: "sawa" (+0.25), "paune" (-0.25)
  if (MODIFIER_FRACTIONS[first] !== undefined) {
    const delta = MODIFIER_FRACTIONS[first];
    let idx = startIdx + 1;
    let base = 1;
    // Note: "paune sau" = 75, "sawa sau" = 125, "paune do sau" = 175, "sawa do sau" = 225
    if (tokens[idx] && (BASE_NUMBERS[tokens[idx]] !== undefined || /^\d+$/.test(tokens[idx]))) {
      base = /^\d+$/.test(tokens[idx]) ? parseFloat(tokens[idx]) : BASE_NUMBERS[tokens[idx]];
      idx++;
    }
    if (tokens[idx] && SCALES[tokens[idx]]) {
      const scale = SCALES[tokens[idx]];
      idx++;
      return { value: roundClean((base + delta) * scale), nextIdx: idx };
    }
    // Without scale: "paune do kilo" -> 1.75, "sawa kilo" -> 1.25
    return { value: roundClean(base + delta), nextIdx: idx };
  }

  // Standalone scale at start: "sau" (100), "hazaar" (1000)
  if (SCALES[first] !== undefined) {
    // Avoid turning Hindi "so" in casual English "so" unless followed by rupaye/ka/diye or token is "sau"/"hazaar"/"shambhar"
    if (first === 'so') {
      const next = tokens[startIdx + 1] || '';
      const prev = tokens[startIdx - 1] || '';
      const validContext = ['rupaye', 'ka', 'ke', 'ki', 'diye', 'mile', 'udhaar', 'baaki'].includes(next) ||
        BASE_NUMBERS[prev] !== undefined;
      if (!validContext) return null;
    }
    let total = SCALES[first];
    let idx = startIdx + 1;
    // "sau pachaas" or "hazaar do sau"
    if (total === 1000) {
      const sub = consumeSubThousand(tokens, idx);
      if (sub) {
        total += sub.value;
        idx = sub.nextIdx;
      }
    } else if (total === 100 && tokens[idx] && BASE_NUMBERS[tokens[idx]] !== undefined && !isImperativeDo(tokens, idx)) {
      total += BASE_NUMBERS[tokens[idx]];
      idx++;
    }
    return { value: roundClean(total), nextIdx: idx };
  }

  // Base number word (0..99)
  if (BASE_NUMBERS[first] !== undefined && !isImperativeDo(tokens, startIdx)) {
    // Guard against "no" meaning English "no" at start of response unless followed by scale/unit/rupaye
    if (first === 'no') {
      const next = tokens[startIdx + 1] || '';
      if (!SCALES[next] && !['rupaye', 'kilo', 'kg', 'packet', 'liter', 'piece'].includes(next)) {
        return null;
      }
    }

    let total = 0;
    let current = BASE_NUMBERS[first];
    let idx = startIdx + 1;
    let usedThousand = false;
    let usedHundred = false;

    while (idx < tokens.length) {
      const tok = tokens[idx];
      if (SCALES[tok] === 1000 && !usedThousand && !usedHundred) {
        total += (current || 1) * 1000;
        current = 0;
        usedThousand = true;
        idx++;
      } else if (SCALES[tok] === 100 && !usedHundred) {
        total += (current || 1) * 100;
        current = 0;
        usedHundred = true;
        idx++;
      } else if (
        BASE_NUMBERS[tok] !== undefined &&
        !isImperativeDo(tokens, idx) &&
        current === 0 &&
        (usedThousand || usedHundred)
      ) {
        // After scale, e.g., "do sau pachaas" or "ek hazaar teen sau"
        // Peek ahead: if `tok` is followed by `sau` and we already usedHundred, stop so "teen sau aath sau" stays two numbers!
        const afterTok = tokens[idx + 1];
        if (afterTok && SCALES[afterTok] === 100 && usedHundred) {
          break;
        }
        if (afterTok && SCALES[afterTok] === 1000 && usedThousand) {
          break;
        }
        current = BASE_NUMBERS[tok];
        idx++;
      } else if (tok === 'ek' && prevIsPaav(tokens, idx - 1)) {
        break;
      } else {
        break;
      }
    }

    // Special idiom: "ek paav" = 0.25
    if (total === 0 && current === 1 && (tokens[idx] === 'paav' || tokens[idx] === 'pav')) {
      return { value: 0.25, nextIdx: idx + 1 };
    }

    return { value: roundClean(total + current), nextIdx: idx };
  }

  return null;
}

function prevIsPaav(tokens, idx) {
  return tokens[idx] === 'paav' || tokens[idx] === 'pav';
}

function consumeSubThousand(tokens, startIdx) {
  const first = tokens[startIdx];
  if (!first) return null;
  if (BASE_NUMBERS[first] !== undefined && !isImperativeDo(tokens, startIdx)) {
    let val = BASE_NUMBERS[first];
    let idx = startIdx + 1;
    if (tokens[idx] && SCALES[tokens[idx]] === 100) {
      val = val * 100;
      idx++;
      if (tokens[idx] && BASE_NUMBERS[tokens[idx]] !== undefined && !isImperativeDo(tokens, idx)) {
        val += BASE_NUMBERS[tokens[idx]];
        idx++;
      }
    }
    return { value: val, nextIdx: idx };
  }
  if (SCALES[first] === 100) {
    let val = 100;
    let idx = startIdx + 1;
    if (tokens[idx] && BASE_NUMBERS[tokens[idx]] !== undefined && !isImperativeDo(tokens, idx)) {
      val += BASE_NUMBERS[tokens[idx]];
      idx++;
    }
    return { value: val, nextIdx: idx };
  }
  return null;
}

function roundClean(num) {
  return Math.round(num * 100) / 100;
}

/**
 * Replaces all Hindi/Hinglish/Marathi number-word spans in a normalized string with digit literals.
 * Example: "ramesh ne do sau pachaas ka samaan liya" -> "ramesh ne 250 ka samaan liya"
 */
function replaceNumberWords(normalizedStr) {
  if (!normalizedStr) return '';
  const tokens = normalizedStr.split(/\s+/).filter(Boolean);
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const parsed = consumeNumberPhrase(tokens, i);
    if (parsed) {
      out.push(String(parsed.value));
      i = parsed.nextIdx;
    } else {
      out.push(tokens[i]);
      i++;
    }
  }
  return out.join(' ');
}

/**
 * Parses a standalone number string or phrase ("do sau pachaas" -> 250, "paune do sau" -> 175).
 */
function parseHindiNumber(phrase) {
  const norm = normalizeText(phrase);
  const replaced = replaceNumberWords(norm);
  const match = replaced.match(/-?\d+(\.\d+)?/);
  return match ? parseFloat(match[0]) : null;
}

module.exports = {
  normalizeText,
  replaceNumberWords,
  parseHindiNumber,
  transliterateWord
};
