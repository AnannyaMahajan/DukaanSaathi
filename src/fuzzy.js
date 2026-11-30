'use strict';

/**
 * Fuzzy & phonetic customer matching for Indian kirana names.
 * Handles misheard consonants, noisy shop transcripts, close-neighbor ambiguity
 * (e.g., Ramesh vs Rakesh), and unknown new customer detection (e.g., Mahesh).
 */

/**
 * Standard Levenshtein edit distance between two lowercase strings.
 */
function levenshtein(a, b) {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;

  const dp = Array.from({ length: s.length + 1 }, () => new Array(t.length + 1).fill(0));
  for (let i = 0; i <= s.length; i++) dp[i][0] = i;
  for (let j = 0; j <= t.length; j++) dp[0][j] = j;

  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[s.length][t.length];
}

/**
 * Phonetic canonicalization for Indian Romanized names:
 * collapses long vowels (ee->i, oo->u, aa->a), aspiration (kh->k, bh->b, sh->s),
 * and v/w/b equivalence.
 */
function indianPhoneticKey(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/sh/g, 's')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/chh/g, 'ch')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/ph/g, 'p')
    .replace(/bh/g, 'b')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/(.)\1+/g, '$1');
}

function sameInitialGroup(a, b) {
  if (!a || !b) return false;
  const c1 = indianPhoneticKey(a[0]);
  const c2 = indianPhoneticKey(b[0]);
  if (c1 === c2) return true;
  // Bhojpuri/Hindi v <-> b confusion (e.g., Binod / Vinod)
  if ((c1 === 'b' && c2 === 'v') || (c1 === 'v' && c2 === 'b')) return true;
  return false;
}

/**
 * Matches a spoken candidate name against saved shop customers.
 *
 * @param {string} spokenName - Extracted customer token(s), e.g., "ramesh", "ramash", "mahesh", "sunita"
 * @param {Array<{id:string, name:string}>} customers - Saved customer records
 * @param {Object} options - { noisy?: boolean, confidence?: number }
 * @returns {{
 *   type: 'exact' | 'fuzzy' | 'ambiguous' | 'new_customer' | 'none',
 *   customer?: Object,
 *   candidates?: Array<Object>,
 *   spokenDisplay?: string
 * }}
 */
function matchCustomer(spokenName, customers, options = {}) {
  if (!spokenName || !customers || !customers.length) {
    return { type: 'none' };
  }

  const cleanSpoken = spokenName.trim().toLowerCase();
  const spokenDisplay = cleanSpoken
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  const isLowConfidence = Boolean(
    options.noisy ||
    (typeof options.confidence === 'number' && options.confidence > 0 && options.confidence < 0.78)
  );

  // Score every customer against full name AND first name (so "Sunita" matches "Sunita Devi")
  const scored = customers.map((cust) => {
    const fullLower = cust.name.toLowerCase();
    const firstLower = fullLower.split(/\s+/)[0];

    const distFull = levenshtein(cleanSpoken, fullLower);
    const distFirst = levenshtein(cleanSpoken, firstLower);
    const bestDist = Math.min(distFull, distFirst);

    const phonSpoken = indianPhoneticKey(cleanSpoken);
    const phonFull = indianPhoneticKey(fullLower);
    const phonFirst = indianPhoneticKey(firstLower);
    const phonDist = Math.min(
      levenshtein(phonSpoken, phonFull),
      levenshtein(phonSpoken, phonFirst)
    );

    const initialMatches = sameInitialGroup(cleanSpoken, firstLower);

    return {
      customer: cust,
      fullLower,
      firstLower,
      bestDist,
      phonDist,
      initialMatches
    };
  });

  scored.sort((a, b) => {
    if (a.bestDist !== b.bestDist) return a.bestDist - b.bestDist;
    return a.phonDist - b.phonDist;
  });

  const best = scored[0];
  const second = scored[1];

  // 1. Exact or exact-phonetic match (e.g. "Ramesh" -> Ramesh, "Geeta"/"Gita" -> Geeta, "Sunita" -> Sunita Devi)
  if (best && (best.bestDist === 0 || (best.phonDist === 0 && best.initialMatches))) {
    // In noisy shop or low speech-confidence mode, check if another customer is only 1 edit away (Ramesh vs Rakesh!)
    if (
      isLowConfidence &&
      second &&
      second.initialMatches &&
      levenshtein(best.firstLower, second.firstLower) <= 1
    ) {
      // Order Ramesh before Rakesh consistently for natural display
      const pair = [best.customer, second.customer];
      return {
        type: 'ambiguous',
        candidates: pair,
        spokenDisplay
      };
    }
    return {
      type: 'exact',
      customer: best.customer,
      spokenDisplay
    };
  }

  // 2. Fuzzy match / close-name ambiguity check
  // Require initial consonant compatibility so distinct Indian names like "Mahesh" != "Ramesh"
  const closeMatches = scored.filter((s) => {
    if (!s.initialMatches) return false;
    const maxAllowed = cleanSpoken.length <= 4 ? 1 : 2;
    return s.bestDist <= maxAllowed || s.phonDist <= 1;
  });

  if (closeMatches.length >= 2) {
    const c1 = closeMatches[0];
    const c2 = closeMatches[1];
    // If top two candidates are within 1 edit of each other (e.g., "Ramash", "Rmesh", "Rakes" -> Ramesh vs Rakesh)
    if (Math.abs(c1.bestDist - c2.bestDist) <= 1) {
      return {
        type: 'ambiguous',
        candidates: [c1.customer, c2.customer],
        spokenDisplay
      };
    }
  }

  if (closeMatches.length >= 1 && closeMatches[0].bestDist <= 1) {
    // Check if the matched customer itself has a distance-1 twin in the shop (e.g. "Rakes" -> Rakesh, twin Ramesh)
    const primary = closeMatches[0];
    const twin = scored.find(
      (s) =>
        s.customer.id !== primary.customer.id &&
        s.initialMatches &&
        levenshtein(primary.firstLower, s.firstLower) <= 1 &&
        s.bestDist <= 2
    );
    if (twin) {
      return {
        type: 'ambiguous',
        candidates: [primary.customer, twin.customer],
        spokenDisplay
      };
    }

    return {
      type: 'fuzzy',
      customer: primary.customer,
      spokenDisplay
    };
  }

  // 3. Not close to any existing customer -> treat as unknown new customer ("Mahesh")
  return {
    type: 'new_customer',
    spokenDisplay
  };
}

module.exports = {
  levenshtein,
  indianPhoneticKey,
  matchCustomer
};
