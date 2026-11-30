/* DukaanSaathi Frontend Application — Warm Sunrise UI & Voice Co-Pilot */
(function () {
  'use strict';

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    lang: 'hinglish',         // 'hinglish' | 'hi-IN' | 'mr-IN'
    speechLang: 'hi-IN',      // SpeechRecognition & SpeechSynthesis BCP-47 tag
    ttsEnabled: true,
    isListening: false,
    recognition: null,
    pendingAction: null,
    pendingClarification: null,
    unclearStreak: 0,
    selectedFallbackCustomer: null,
    summary: null,
    customers: [],
    inventory: []
  };

  const SVG_SPEAKER_ON = `
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
    </svg>`;

  const SVG_SPEAKER_OFF = `
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
      <line x1="23" y1="9" x2="17" y2="15"></line>
      <line x1="17" y1="9" x2="23" y2="15"></line>
    </svg>`;

  const SVG_WHATSAPP = `
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
    </svg>`;

  // UI Elements
  const el = {
    langSelect: document.getElementById('langSelect'),
    ttsToggleBtn: document.getElementById('ttsToggleBtn'),
    ttsIcon: document.getElementById('ttsIcon'),
    ttsLabel: document.getElementById('ttsLabel'),
    globalUndoBtn: document.getElementById('globalUndoBtn'),
    hdrSales: document.getElementById('hdrSales'),
    hdrCash: document.getElementById('hdrCash'),
    hdrUdhaar: document.getElementById('hdrUdhaar'),
    hdrLowStock: document.getElementById('hdrLowStock'),
    aiBadgeBtn: document.getElementById('aiBadgeBtn'),
    aiBadgeText: document.getElementById('aiBadgeText'),
    aiInfoBanner: document.getElementById('aiInfoBanner'),
    aiInfoText: document.getElementById('aiInfoText'),
    closeAiInfoBtn: document.getElementById('closeAiInfoBtn'),
    liveAnnouncer: document.getElementById('liveAnnouncer'),

    segmentedTablist: document.getElementById('segmentedTablist'),
    tabSlidingIndicator: document.getElementById('tabSlidingIndicator'),
    tabs: Array.from(document.querySelectorAll('[role="tab"]')),
    panels: Array.from(document.querySelectorAll('[role="tabpanel"]')),
    khataCountBadge: document.getElementById('khataCountBadge'),
    lowStockCountBadge: document.getElementById('lowStockCountBadge'),

    smartSuggestionText: document.getElementById('smartSuggestionText'),
    smartSuggestionActions: document.getElementById('smartSuggestionActions'),
    speechUnsupportedBanner: document.getElementById('speechUnsupportedBanner'),

    micHeading: document.getElementById('micHeading'),
    hugeMicBtn: document.getElementById('hugeMicBtn'),
    micBtnStateText: document.getElementById('micBtnStateText'),
    heardTranscriptText: document.getElementById('heardTranscriptText'),
    actionZone: document.getElementById('actionZone'),

    tapFallbackCard: document.getElementById('tapFallbackCard'),
    openTapFallbackBtn: document.getElementById('openTapFallbackBtn'),
    closeTapFallbackBtn: document.getElementById('closeTapFallbackBtn'),
    fallbackCustomerGrid: document.getElementById('fallbackCustomerGrid'),
    fallbackCustomAmt: document.getElementById('fallbackCustomAmt'),
    fallbackUdhaarBtn: document.getElementById('fallbackUdhaarBtn'),
    fallbackJamaBtn: document.getElementById('fallbackJamaBtn'),

    textCommandForm: document.getElementById('textCommandForm'),
    textCommandInput: document.getElementById('textCommandInput'),
    noisyShopBtn: document.getElementById('noisyShopBtn'),
    demoChipsContainer: document.getElementById('demoChipsContainer'),
    boloRecentLedgerList: document.getElementById('boloRecentLedgerList'),

    khataTotalPending: document.getElementById('khataTotalPending'),
    whatsAppApprovalSlot: document.getElementById('WhatsAppApprovalSlot'),
    pendingCustomersList: document.getElementById('pendingCustomersList'),
    fullLedgerList: document.getElementById('fullLedgerList'),

    lowStockSection: document.getElementById('lowStockSection'),
    lowStockList: document.getElementById('lowStockList'),
    inventoryGrid: document.getElementById('inventoryGrid'),

    sumTodaySales: document.getElementById('sumTodaySales'),
    sumEntryCount: document.getElementById('sumEntryCount'),
    sumCashReceived: document.getElementById('sumCashReceived'),
    sumCreditGiven: document.getElementById('sumCreditGiven'),
    sumTotalPending: document.getElementById('sumTotalPending'),
    summarySvgChartWrap: document.getElementById('summarySvgChartWrap'),
    topSellingList: document.getElementById('topSellingList'),
    speakSummaryBtn: document.getElementById('speakSummaryBtn'),
    resetDemoBtn: document.getElementById('resetDemoBtn')
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTime(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    } catch (_e) {
      return '';
    }
  }

  function announce(msg) {
    if (el.liveAnnouncer) {
      el.liveAnnouncer.textContent = msg;
    }
  }

  /**
   * Smooth count-up animation for stat numbers on load & updates.
   */
  function animateStatNumber(domEl, targetValue, prefix = '', suffix = '') {
    if (!domEl) return;
    const endVal = Math.round(Number(targetValue) || 0);
    const prevVal = Number(domEl.dataset.value || 0);
    domEl.dataset.value = String(endVal);

    if (prefersReducedMotion || prevVal === endVal) {
      domEl.textContent = `${prefix}${endVal}${suffix}`;
      return;
    }

    const duration = 520;
    const startTime = performance.now();

    function tick(now) {
      const elapsed = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const current = Math.round(prevVal + (endVal - prevVal) * eased);
      domEl.textContent = `${prefix}${current}${suffix}`;
      if (elapsed < 1) {
        requestAnimationFrame(tick);
      }
    }
    requestAnimationFrame(tick);
  }

  /**
   * Speaks a short reply aloud using browser speechSynthesis in hi-IN or mr-IN.
   */
  function speakAloud(text) {
    if (!state.ttsEnabled || !text || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const targetLang = state.speechLang || 'hi-IN';
      utter.lang = targetLang;
      utter.rate = 0.96;

      const voices = window.speechSynthesis.getVoices() || [];
      const matchingVoice =
        voices.find((v) => v.lang && v.lang.toLowerCase() === targetLang.toLowerCase()) ||
        voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase())) ||
        voices.find((v) => v.lang && v.lang.toLowerCase().includes('in'));
      if (matchingVoice) {
        utter.voice = matchingVoice;
      }
      window.speechSynthesis.speak(utter);
    } catch (_err) {
      // Ignore synthesis errors on unsupported devices
    }
  }

  /* ================= ACCESSIBLE TABS + SLIDING PILL ================= */
  function updateTabIndicator() {
    const activeTab = el.tabs.find((t) => t.getAttribute('aria-selected') === 'true');
    if (!activeTab || !el.tabSlidingIndicator || !el.segmentedTablist) return;
    const x = activeTab.offsetLeft;
    const w = activeTab.offsetWidth;
    if (w > 0) {
      el.segmentedTablist.classList.add('indicator-ready');
      el.tabSlidingIndicator.style.width = `${w}px`;
      el.tabSlidingIndicator.style.transform = `translateX(${x}px)`;
    }
  }

  function activateTab(tabId, moveFocus = false) {
    const targetTab = el.tabs.find((t) => t.id === tabId || t.dataset.panel === `panel-${tabId}`);
    if (!targetTab) return;

    for (const tab of el.tabs) {
      const isSelected = tab === targetTab;
      tab.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      tab.tabIndex = isSelected ? 0 : -1;
    }

    for (const panel of el.panels) {
      const isMatch = panel.id === targetTab.dataset.panel;
      panel.hidden = !isMatch;
      if (isMatch) {
        panel.tabIndex = 0;
      } else {
        panel.removeAttribute('tabindex');
      }
    }

    targetTab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    requestAnimationFrame(updateTabIndicator);

    if (moveFocus) {
      targetTab.focus();
    }
  }

  function setupTabs() {
    el.tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => activateTab(tab.id, false));
      tab.addEventListener('keydown', (e) => {
        let nextIdx = null;
        if (e.key === 'ArrowRight') nextIdx = (idx + 1) % el.tabs.length;
        else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + el.tabs.length) % el.tabs.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = el.tabs.length - 1;

        if (nextIdx !== null) {
          e.preventDefault();
          activateTab(el.tabs[nextIdx].id, true);
        }
      });
    });

    window.addEventListener('resize', updateTabIndicator);
    if ('ResizeObserver' in window && el.segmentedTablist) {
      new ResizeObserver(updateTabIndicator).observe(el.segmentedTablist);
    }
    requestAnimationFrame(updateTabIndicator);
  }

  /* ================= SPEECH RECOGNITION ================= */
  function setupSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      el.speechUnsupportedBanner.hidden = false;
      el.micBtnStateText.textContent = 'नीचे लिखें ⌨️';
      return;
    }

    const rec = new SpeechRecognition();
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.lang = state.speechLang;

    rec.onstart = () => {
      state.isListening = true;
      el.hugeMicBtn.classList.add('is-listening');
      el.micBtnStateText.textContent = state.lang === 'mr-IN' ? 'ऐकत आहे...' : 'सुन रहा हूँ...';
      el.micHeading.textContent = state.lang === 'mr-IN' ? 'आता बोला...' : 'बोलिए, मैं सुन रहा हूँ';
    };

    rec.onresult = (event) => {
      let interim = '';
      let finalStr = '';
      let confidence = null;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalStr += res[0].transcript;
          confidence = res[0].confidence;
        } else {
          interim += res[0].transcript;
        }
      }

      if (interim) {
        el.heardTranscriptText.textContent = interim + ' ...';
      }
      if (finalStr.trim()) {
        el.heardTranscriptText.textContent = finalStr.trim();
        sendTranscriptToBackend(finalStr.trim(), { confidence });
      }
    };

    rec.onerror = (event) => {
      stopListeningUi();
      if (event.error === 'not-allowed') {
        renderErrorCard('माइक की अनुमति (Permission) बंद है। ब्राउज़र में माइक Allow करें या नीचे टाइप करके बोलें।');
      } else if (event.error === 'no-speech') {
        renderErrorCard('कोई आवाज़ सुनाई नहीं दी। माइक दबाकर थोड़ा तेज़ बोलें या नीचे लिखें।');
      }
    };

    rec.onend = () => {
      stopListeningUi();
    };

    state.recognition = rec;
  }

  function stopListeningUi() {
    state.isListening = false;
    el.hugeMicBtn.classList.remove('is-listening');
    el.micBtnStateText.textContent = state.lang === 'mr-IN' ? 'बोला • Tap Mic' : 'बोलो • Tap Mic';
    el.micHeading.textContent =
      state.lang === 'mr-IN' ? 'बोला, हिशोब आपोआप' : 'बोलो, हिसाब अपने आप';
  }

  function toggleMic() {
    if (!state.recognition) {
      el.speechUnsupportedBanner.hidden = false;
      el.textCommandInput.focus();
      return;
    }
    if (state.isListening) {
      state.recognition.stop();
      return;
    }
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      state.recognition.lang = state.speechLang;
      state.recognition.start();
    } catch (_err) {
      stopListeningUi();
    }
  }

  /* ================= API CALLS & VOICE WORKFLOW ================= */
  async function fetchAllData() {
    try {
      const [sumRes, custRes, invRes, ledRes] = await Promise.all([
        fetch('/api/summary').then((r) => r.json()),
        fetch('/api/customers').then((r) => r.json()),
        fetch('/api/inventory').then((r) => r.json()),
        fetch('/api/ledger').then((r) => r.json())
      ]);

      if (sumRes.ok) {
        state.summary = sumRes;
        el.aiBadgeText.textContent = sumRes.aiBoostConfigured
          ? 'AI boost: active'
          : 'AI boost: key not set';
      }
      if (custRes.ok) state.customers = custRes.customers || [];
      if (invRes.ok) state.inventory = invRes.inventory || [];

      renderDashboard(ledRes.ledger || []);
      renderFallbackCustomers();
      requestAnimationFrame(updateTabIndicator);
    } catch (_err) {
      renderErrorCard('सर्वर से जुड़ने में दिक्कत आई। पेज रीफ़्रेश करें।');
    }
  }

  async function sendTranscriptToBackend(transcript, opts = {}) {
    if (!transcript) return;
    activateTab('tab-bolo', false);

    el.heardTranscriptText.textContent = opts.noisy
      ? `${transcript} (शोर में सुना गया)`
      : transcript;

    try {
      const res = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript,
          lang: state.lang,
          pendingAction: state.pendingAction,
          pendingClarification: state.pendingClarification,
          noisy: Boolean(opts.noisy),
          confidence: opts.confidence ?? null
        })
      });
      const data = await res.json();
      handleParseResponse(data);
    } catch (_err) {
      renderErrorCard('माफ़ कीजिए, आवाज़ प्रोसेस नहीं हो पाई। दोबारा कोशिश करें।');
    }
  }

  function handleParseResponse(data) {
    if (data.resolution === 'confirm_pending' && state.pendingAction) {
      confirmPendingAction(state.pendingAction);
      return;
    }

    if (data.resolution === 'cancel_pending') {
      state.pendingAction = null;
      state.pendingClarification = null;
      renderInfoActionCard('एंट्री रद्द कर दी गई', data.replyText);
      speakAloud(data.replyText);
      return;
    }

    if (data.needsClarification) {
      state.unclearStreak = 0;
      state.pendingAction = null;
      state.pendingClarification = data.pendingClarification;
      renderClarificationCard(data);
      speakAloud(data.replyText);
      return;
    }

    if (data.requiresConfirmation && data.parsed) {
      state.unclearStreak = 0;
      state.pendingClarification = null;
      state.pendingAction = data.parsed;
      renderConfirmationCard(data);
      speakAloud(data.replyText);
      return;
    }

    if (!data.understood) {
      state.unclearStreak += 1;
      renderErrorCard(data.replyText);
      speakAloud(data.replyText);
      if (state.unclearStreak >= 2) {
        el.tapFallbackCard.hidden = false;
        el.tapFallbackCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      return;
    }

    state.unclearStreak = 0;
    state.pendingAction = null;
    state.pendingClarification = null;

    if (data.intent === 'send_reminder' && data.reminder) {
      renderReminderApprovalCard(data.reminder, data.replyText, el.actionZone);
      speakAloud(data.replyText);
      return;
    }

    if (data.executeUndo) {
      fetchAllData();
      renderCompletedCard({
        amount: data.displayAmount,
        replyText: data.replyText,
        warnings: []
      });
      speakAloud(data.replyText);
      return;
    }

    if (data.summary) {
      fetchAllData();
    }

    renderCompletedCard({
      amount: data.displayAmount ?? data.balance,
      replyText: data.replyText,
      warnings: []
    });
    speakAloud(data.replyText);
  }

  async function confirmPendingAction(actionToSave) {
    if (!actionToSave) return;
    try {
      const res = await fetch('/api/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: actionToSave,
          lang: state.lang
        })
      });
      const data = await res.json();
      state.pendingAction = null;
      state.pendingClarification = null;

      if (!data.ok) {
        renderErrorCard(data.replyText || 'सेव नहीं हो पाया।');
        return;
      }

      renderCompletedCard({
        amount: data.displayAmount,
        replyText: data.replyText,
        warnings: data.warnings || [],
        isStockQty: actionToSave.intent === 'stock_add'
      });
      speakAloud(data.replyText);
      await fetchAllData();
    } catch (_err) {
      renderErrorCard('खाते में सेव करते समय नेटवर्क समस्या आई।');
    }
  }

  async function triggerUndo() {
    try {
      const res = await fetch('/api/undo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: state.lang })
      });
      const data = await res.json();
      state.pendingAction = null;
      state.pendingClarification = null;
      activateTab('tab-bolo', false);

      if (data.ok) {
        renderCompletedCard({
          amount: data.displayAmount,
          replyText: data.replyText,
          warnings: []
        });
      } else {
        renderInfoActionCard('पिछली एंट्री (Undo)', data.replyText);
      }
      speakAloud(data.replyText);
      await fetchAllData();
    } catch (_err) {
      renderErrorCard('पिछली एंट्री हटाने में दिक्कत आई।');
    }
  }

  /* ================= RENDER DYNAMIC CARDS ================= */
  function renderConfirmationCard(data) {
    const p = data.parsed;
    let numbersHtml = '';

    if (p.intent === 'add_sale_credit') {
      numbersHtml = `
        <div class="confirm-numbers-row">
          <div class="num-box">
            <span class="num-box-label">ग्राहक • Customer</span>
            <strong class="num-box-val">${escapeHtml(p.customer)}</strong>
          </div>
          <div class="num-box">
            <span class="num-box-label">कुल • Total</span>
            <strong class="num-box-val">₹${escapeHtml(p.total)}</strong>
          </div>
          <div class="num-box num-box-paid">
            <span class="num-box-label">मिले • Paid</span>
            <strong class="num-box-val">₹${escapeHtml(p.paid)}</strong>
          </div>
          <div class="num-box num-box-udhaar">
            <span class="num-box-label">उधार • Credit</span>
            <strong class="num-box-val">₹${escapeHtml(p.credit)}</strong>
          </div>
        </div>
      `;
    } else if (p.intent === 'payment_received') {
      numbersHtml = `
        <div class="confirm-numbers-row">
          <div class="num-box">
            <span class="num-box-label">ग्राहक • Customer</span>
            <strong class="num-box-val">${escapeHtml(p.customer)}</strong>
          </div>
          <div class="num-box num-box-paid">
            <span class="num-box-label">जमा मिले • Received</span>
            <strong class="num-box-val">₹${escapeHtml(p.paid)}</strong>
          </div>
        </div>
      `;
    } else if (p.intent === 'stock_add') {
      const itemsStr = (p.items || []).map((i) => `${i.qty} ${i.unit} ${i.name}`).join(', ');
      numbersHtml = `
        <div class="confirm-numbers-row">
          <div class="num-box num-box-paid">
            <span class="num-box-label">नया स्टॉक • Stock Added</span>
            <strong class="num-box-val">${escapeHtml(itemsStr)}</strong>
          </div>
        </div>
      `;
    }

    const previewWarnHtml =
      data.stockPreviewWarnings && data.stockPreviewWarnings.length
        ? `<div class="low-stock-inline-alert">⚠️ ध्यान दें: ${escapeHtml(data.stockPreviewWarnings.join(' • '))}</div>`
        : '';

    el.actionZone.innerHTML = `
      <div class="action-card action-card-confirm">
        <span class="card-eyebrow">पक्का करें • Confirm Entry</span>
        <h3 class="confirm-prompt-title">${escapeHtml(data.replyText)}</h3>
        ${numbersHtml}
        ${previewWarnHtml}
        <div class="confirm-btn-pair">
          <button type="button" id="btnConfirmYes" class="btn-confirm-yes">✓ हाँ, सही है (Haan)</button>
          <button type="button" id="btnConfirmNo" class="btn-confirm-no">✕ नहीं / रद्द (Nahi)</button>
        </div>
        <div class="correction-hint-row">
          <span>आवाज़ से बोलें <strong>“हाँ”</strong> या सुधारें: <strong>“नहीं, 150 दिए”</strong></span>
          <button type="button" id="btnSampleCorrection" class="quick-correction-btn">सुधार टेस्ट: “nahi, 150 diye”</button>
        </div>
      </div>
    `;

    document.getElementById('btnConfirmYes').addEventListener('click', () => {
      confirmPendingAction(state.pendingAction);
    });
    document.getElementById('btnConfirmNo').addEventListener('click', () => {
      sendTranscriptToBackend('nahi cancel');
    });
    document.getElementById('btnSampleCorrection').addEventListener('click', () => {
      sendTranscriptToBackend('nahi, 150 diye');
    });

    el.actionZone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    announce(data.replyText);
  }

  function renderClarificationCard(data) {
    const buttonsHtml = (data.choices || [])
      .map(
        (choice) =>
          `<button type="button" class="btn-choice" data-choice="${escapeHtml(choice)}">${escapeHtml(choice)}</button>`
      )
      .join('');

    el.actionZone.innerHTML = `
      <div class="action-card action-card-clarify">
        <span class="card-eyebrow card-eyebrow-warn">एक छोटा सवाल • Clarify</span>
        <h3 class="confirm-prompt-title">${escapeHtml(data.replyText)}</h3>
        <div class="clarify-choices-row">
          ${buttonsHtml}
        </div>
      </div>
    `;

    el.actionZone.querySelectorAll('.btn-choice').forEach((btn) => {
      btn.addEventListener('click', () => {
        sendTranscriptToBackend(btn.dataset.choice);
      });
    });

    el.actionZone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    announce(data.replyText);
  }

  function renderCompletedCard({ amount, replyText, warnings, isStockQty }) {
    const hasAmount = amount !== undefined && amount !== null && !Number.isNaN(Number(amount));
    const formattedAmt = hasAmount
      ? isStockQty
        ? `+${amount}`
        : `₹${amount}`
      : '';

    const warnHtml =
      warnings && warnings.length
        ? `<div class="low-stock-inline-alert">⚠️ ${warnings.map((w) => escapeHtml(w.message)).join('<br>⚠️ ')}</div>`
        : '';

    el.actionZone.innerHTML = `
      <div class="action-card action-card-success">
        <div class="tick-glow-circle" aria-hidden="true">
          <svg class="tick-draw-svg" viewBox="0 0 52 52" width="44" height="44" fill="none">
            <path d="M14 27.5L22.5 36L38.5 17.5" stroke="#1F9D55" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        ${formattedAmt ? `<div class="huge-completed-amount">${escapeHtml(formattedAmt)}</div>` : ''}
        <p class="completed-reply-text">${escapeHtml(replyText)}</p>
        ${warnHtml}
      </div>
    `;
    announce(replyText);
  }

  function renderReminderApprovalCard(reminder, replyText, containerEl) {
    containerEl.innerHTML = `
      <div class="action-card action-card-confirm">
        <span class="card-eyebrow">WhatsApp रिमाइंडर • Approve Before Sending</span>
        <h3 class="confirm-prompt-title">${escapeHtml(replyText)}</h3>
        <div class="whatsapp-preview-box">
          <strong>संदेश (Message Preview):</strong><br>
          ${escapeHtml(reminder.message)}
        </div>
        <div class="clarify-choices-row">
          <a href="${escapeHtml(reminder.whatsappUrl)}" target="_blank" rel="noopener noreferrer" class="btn-whatsapp">
            ${SVG_WHATSAPP} <span>WhatsApp खोलकर भेजें</span>
          </a>
          <button type="button" class="pill-outline-btn btn-close-rem">अभी नहीं</button>
        </div>
      </div>
    `;
    const cancelBtn = containerEl.querySelector('.btn-close-rem');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        containerEl.innerHTML = '';
      });
    }
  }

  function renderInfoActionCard(title, message) {
    el.actionZone.innerHTML = `
      <div class="action-card">
        <h3 class="confirm-prompt-title">${escapeHtml(title)}</h3>
        <p class="completed-reply-text">${escapeHtml(message)}</p>
      </div>
    `;
  }

  function renderErrorCard(message) {
    el.actionZone.innerHTML = `
      <div class="action-card action-card-error">
        <span class="card-eyebrow card-eyebrow-warn">दोबारा बोलें • Try Again</span>
        <p class="completed-reply-text">${escapeHtml(message)}</p>
      </div>
    `;
  }

  /* ================= INLINE SVG SUMMARY CHART ================= */
  function renderSummarySvgChart(sum) {
    if (!el.summarySvgChartWrap) return;
    const cash = Math.max(0, Number(sum.cashReceived) || 0);
    const credit = Math.max(0, Number(sum.creditGiven) || 0);
    const total = cash + credit;

    const r = 56;
    const circumference = 2 * Math.PI * r;
    const cashRatio = total > 0 ? cash / total : 0.5;
    const cashArc = Math.round(cashRatio * circumference * 100) / 100;
    const creditArc = Math.max(0, Math.round((circumference - cashArc) * 100) / 100);
    const cashPct = total > 0 ? Math.round(cashRatio * 100) : 0;
    const creditPct = total > 0 ? 100 - cashPct : 0;

    el.summarySvgChartWrap.innerHTML = `
      <svg viewBox="0 0 150 150" width="154" height="154" role="img" aria-label="नकद ${cashPct}% और उधार ${creditPct}% चार्ट">
        <circle cx="75" cy="75" r="${r}" fill="none" stroke="rgba(244, 123, 22, 0.16)" stroke-width="18"></circle>
        <circle
          cx="75" cy="75" r="${r}"
          fill="none"
          stroke="#F47B16"
          stroke-width="18"
          stroke-dasharray="${creditArc} ${circumference}"
          stroke-dashoffset="${-cashArc}"
          transform="rotate(-90 75 75)"
          stroke-linecap="round"
        ></circle>
        <circle
          cx="75" cy="75" r="${r}"
          fill="none"
          stroke="#1F9D55"
          stroke-width="18"
          stroke-dasharray="${cashArc} ${circumference}"
          transform="rotate(-90 75 75)"
          stroke-linecap="round"
        ></circle>
        <text x="75" y="70" text-anchor="middle" fill="#1D1410" font-size="13" font-weight="700">नकद हिस्सा</text>
        <text x="75" y="92" text-anchor="middle" fill="#1D1410" font-size="20" font-weight="800">${cashPct}%</text>
      </svg>

      <div class="donut-legend">
        <div class="legend-row">
          <span class="legend-swatch" style="background:#1F9D55;"></span>
          <span>नकद व जमा: <strong>₹${escapeHtml(cash)}</strong> (${cashPct}%)</span>
        </div>
        <div class="legend-row">
          <span class="legend-swatch" style="background:#F47B16;"></span>
          <span>आज का उधार: <strong>₹${escapeHtml(credit)}</strong> (${creditPct}%)</span>
        </div>
      </div>
    `;
  }

  /* ================= RENDER DASHBOARD TABS ================= */
  function renderDashboard(fullLedger) {
    const sum = state.summary;
    if (!sum) return;

    const lowItems = sum.lowStockItems || [];

    // Count-up stats strip
    animateStatNumber(el.hdrSales, sum.todaySales, '₹', '');
    animateStatNumber(el.hdrCash, sum.cashReceived, '₹', '');
    animateStatNumber(el.hdrUdhaar, sum.totalPendingUdhaar, '₹', '');
    animateStatNumber(el.hdrLowStock, lowItems.length, '', ' सामान');

    el.globalUndoBtn.disabled = !sum.canUndo;
    el.khataCountBadge.textContent = String((sum.pendingCustomers || []).length);
    el.lowStockCountBadge.textContent = String(lowItems.length);

    // 6. "Aaj ka suggestion" Soft Amber Card
    if (sum.smartSuggestion) {
      const s = sum.smartSuggestion;
      const localizedSug =
        state.lang === 'hi-IN'
          ? s.hindiText || s.text
          : state.lang === 'mr-IN'
            ? s.marathiText || s.text
            : s.text;
      el.smartSuggestionText.textContent = localizedSug;

      if (s.type === 'reminder' && s.whatsappUrl) {
        el.smartSuggestionActions.innerHTML = `
          <button type="button" id="sugRemindBtn" class="btn-wa-pill">${SVG_WHATSAPP} <span>याद दिलाएं (WhatsApp)</span></button>
        `;
        document.getElementById('sugRemindBtn').addEventListener('click', () => {
          renderReminderApprovalCard(
            {
              customerName: s.customerName,
              amount: s.amount,
              message: s.whatsappMessage,
              whatsappUrl: s.whatsappUrl
            },
            `${s.customerName} को ₹${s.amount} का विनम्र रिमाइंडर भेजें?`,
            el.actionZone
          );
          el.actionZone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      } else {
        el.smartSuggestionActions.innerHTML = '';
      }
    }

    // Ledger Rows
    const ledgerHtml = (entries) => {
      if (!entries.length) {
        return `<li class="ledger-item">अभी कोई एंट्री नहीं है।</li>`;
      }
      return entries
        .map((e) => {
          let badge = '';
          let mainAmt = '';
          if (e.type === 'sale') {
            mainAmt = `₹${e.total}`;
            badge =
              e.credit > 0
                ? `<span class="pill-tag-udhaar">उधार ₹${e.credit} • मिले ₹${e.paid}</span>`
                : `<span class="pill-tag-cash">नकद ₹${e.paid}</span>`;
          } else if (e.type === 'payment') {
            mainAmt = `+₹${e.paid}`;
            badge = `<span class="pill-tag-cash">उधार जमा</span>`;
          } else {
            mainAmt = `स्टॉक`;
            badge = `<span class="pill-tag-cash">स्टॉक जुड़ा</span>`;
          }

          return `
            <li class="ledger-item">
              <div class="ledger-left">
                <span class="ledger-cust">${escapeHtml(e.customerName)}</span>
                <span class="ledger-note">${escapeHtml(e.note || '')}</span>
                <span class="ledger-time">${escapeHtml(formatTime(e.timestamp))}</span>
              </div>
              <div class="ledger-right">
                <div class="ledger-amt-main">${escapeHtml(mainAmt)}</div>
                ${badge}
              </div>
            </li>
          `;
        })
        .join('');
    };

    el.boloRecentLedgerList.innerHTML = ledgerHtml((sum.recentLedger || []).slice(0, 6));
    el.fullLedgerList.innerHTML = ledgerHtml(fullLedger.length ? fullLedger : sum.recentLedger || []);

    // Khata Tab — Rounded Customer Rows with Avatar Circle + Age Chip + WhatsApp Pill
    el.khataTotalPending.textContent = `₹${sum.totalPendingUdhaar}`;
    const pending = sum.pendingCustomers || [];
    el.pendingCustomersList.innerHTML = pending.length
      ? pending
          .map((c) => {
            const initial = (c.name || 'G').trim().charAt(0).toUpperCase();
            const days = Number(c.daysPending) || 1;
            const ageClass =
              days > 10 ? 'age-chip-red' : days >= 5 ? 'age-chip-amber' : 'age-chip-green';

            return `
              <li class="khata-row">
                <div class="khata-row-left">
                  <span class="avatar-circle" aria-hidden="true">${escapeHtml(initial)}</span>
                  <div class="khata-cust-meta">
                    <strong class="khata-cust-name">${escapeHtml(c.name)} <span class="en-hint">${escapeHtml(c.hindiName || '')}</span></strong>
                    <span class="age-chip ${ageClass}">${escapeHtml(days)} दिन से बाकी</span>
                  </div>
                </div>
                <div class="khata-row-right">
                  <strong class="khata-row-amt">₹${escapeHtml(c.udhaar)}</strong>
                  <button type="button" class="btn-wa-pill btn-cust-remind" data-cust="${escapeHtml(c.name)}">
                    ${SVG_WHATSAPP} <span>याद दिलाएं</span>
                  </button>
                  <button type="button" class="btn-jama-pill btn-cust-jama" data-cust="${escapeHtml(c.name)}" data-amt="${escapeHtml(c.udhaar)}">
                    जमा लिखें
                  </button>
                </div>
              </li>
            `;
          })
          .join('')
      : `<li class="khata-row">किसी ग्राहक पर उधार बाकी नहीं है! 🎉</li>`;

    el.pendingCustomersList.querySelectorAll('.btn-cust-remind').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.cust;
        fetch('/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transcript: `${name} ko reminder bhejo`, lang: state.lang })
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.reminder) {
              renderReminderApprovalCard(d.reminder, d.replyText, el.whatsAppApprovalSlot);
              el.whatsAppApprovalSlot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          });
      });
    });

    el.pendingCustomersList.querySelectorAll('.btn-cust-jama').forEach((btn) => {
      btn.addEventListener('click', () => {
        sendTranscriptToBackend(`${btn.dataset.cust} ne ${btn.dataset.amt} diye`);
      });
    });

    // Stock Tab — Progress Bar Cards + "Low" Badge
    const renderStockCard = (p) => {
      const isLow = p.stock <= p.threshold;
      const maxCap = Math.max((p.threshold || 5) * 4, p.stock, 10);
      const pct = Math.max(6, Math.min(100, Math.round((p.stock / maxCap) * 100)));

      return `
        <li class="stock-card ${isLow ? 'is-low' : ''}">
          <div>
            <div class="stock-top-row">
              <strong class="stock-name">${escapeHtml(p.name)} <span class="en-hint">${escapeHtml(p.hindiName)}</span></strong>
              ${isLow ? `<span class="low-badge">Low</span>` : ''}
            </div>
            <div class="stock-qty-big">${escapeHtml(p.stock)} ${escapeHtml(p.unit)}</div>
            <div class="ledger-note">₹${escapeHtml(p.price)}/${escapeHtml(p.unit)} • आज बिका: ${escapeHtml(p.soldToday || 0)}</div>
          </div>
          <div class="stock-bar-track" aria-hidden="true">
            <div class="stock-bar-fill" style="width:${pct}%;"></div>
          </div>
          <button type="button" class="btn-restock-pill btn-restock" data-phrase="10 ${escapeHtml(p.unit)} ${escapeHtml(p.key)} aaya">
            +10 ${escapeHtml(p.unit)} स्टॉक जोड़ें
          </button>
        </li>
      `;
    };

    el.lowStockSection.hidden = lowItems.length === 0;
    el.lowStockList.innerHTML = lowItems.map(renderStockCard).join('');
    el.inventoryGrid.innerHTML = (state.inventory || []).map(renderStockCard).join('');

    document.querySelectorAll('.btn-restock').forEach((btn) => {
      btn.addEventListener('click', () => {
        sendTranscriptToBackend(btn.dataset.phrase);
      });
    });

    // Summary Tab KPIs, Donut Chart & Top Selling Bars
    el.sumTodaySales.textContent = `₹${sum.todaySales}`;
    el.sumEntryCount.textContent = `आज की कुल ${sum.todayEntryCount} एंट्री`;
    el.sumCashReceived.textContent = `₹${sum.cashReceived}`;
    el.sumCreditGiven.textContent = `₹${sum.creditGiven}`;
    el.sumTotalPending.textContent = `₹${sum.totalPendingUdhaar}`;

    renderSummarySvgChart(sum);

    const topItems = sum.topSellingItems || [];
    const maxSold = Math.max(1, ...topItems.map((i) => Number(i.soldToday) || 1));
    el.topSellingList.innerHTML = topItems
      .map((item, idx) => {
        const wPct = Math.max(12, Math.round(((Number(item.soldToday) || 0) / maxSold) * 100));
        return `
          <li class="top-sell-item">
            <div class="top-sell-label-row">
              <span>${idx + 1}. ${escapeHtml(item.name)} <span class="en-hint">(${escapeHtml(item.hindiName)})</span></span>
              <strong>${escapeHtml(item.soldToday)} ${escapeHtml(item.unit)}</strong>
            </div>
            <div class="top-sell-track" aria-hidden="true">
              <div class="top-sell-fill" style="width:${wPct}%;"></div>
            </div>
          </li>
        `;
      })
      .join('');
  }

  /* ================= TAP-TO-CHOOSE FALLBACK ================= */
  function renderFallbackCustomers() {
    if (!state.customers.length) return;
    if (!state.selectedFallbackCustomer) {
      state.selectedFallbackCustomer = state.customers[0].name;
    }
    el.fallbackCustomerGrid.innerHTML = state.customers
      .map(
        (c) => `
        <button type="button" class="tap-cust-btn ${
          state.selectedFallbackCustomer === c.name ? 'selected' : ''
        }" data-cname="${escapeHtml(c.name)}">
          ${escapeHtml(c.name)}
        </button>
      `
      )
      .join('');

    el.fallbackCustomerGrid.querySelectorAll('.tap-cust-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedFallbackCustomer = btn.dataset.cname;
        renderFallbackCustomers();
      });
    });
  }

  /* ================= EVENT LISTENERS ================= */
  function bindEvents() {
    el.hugeMicBtn.addEventListener('click', toggleMic);
    el.globalUndoBtn.addEventListener('click', triggerUndo);

    el.langSelect.addEventListener('change', () => {
      const opt = el.langSelect.options[el.langSelect.selectedIndex];
      state.lang = el.langSelect.value;
      state.speechLang = opt.dataset.sr || 'hi-IN';
      document.documentElement.lang = state.lang === 'mr-IN' ? 'mr' : 'hi';
      if (state.recognition) {
        state.recognition.lang = state.speechLang;
      }
      stopListeningUi();
      fetchAllData();
    });

    el.ttsToggleBtn.addEventListener('click', () => {
      state.ttsEnabled = !state.ttsEnabled;
      el.ttsToggleBtn.setAttribute('aria-pressed', state.ttsEnabled ? 'true' : 'false');
      el.ttsIcon.innerHTML = state.ttsEnabled ? SVG_SPEAKER_ON : SVG_SPEAKER_OFF;
      el.ttsLabel.textContent = state.ttsEnabled ? 'आवाज़' : 'म्यूट';
      if (!state.ttsEnabled && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    });

    el.aiBadgeBtn.addEventListener('click', () => {
      const configured = state.summary?.aiBoostConfigured;
      el.aiInfoText.textContent = configured
        ? 'Gemini AI Boost चालू है: जटिल वाक्यों के लिए यह बैकअप के रूप में काम करता है।'
        : 'AI Boost Key सेट नहीं है (GEMINI_API_KEY not set) — DukaanSaathi का लोकल Hinglish/Hindi/Marathi पार्सर बिना किसी चाबी (API key) के 100% काम कर रहा है।';
      el.aiInfoBanner.hidden = false;
      el.aiInfoBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    el.closeAiInfoBtn.addEventListener('click', () => {
      el.aiInfoBanner.hidden = true;
    });

    el.textCommandForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = el.textCommandInput.value.trim();
      if (!val) return;
      el.textCommandInput.value = '';
      sendTranscriptToBackend(val);
    });

    el.demoChipsContainer.querySelectorAll('.demo-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        sendTranscriptToBackend(chip.dataset.phrase);
      });
    });

    el.noisyShopBtn.addEventListener('click', () => {
      sendTranscriptToBackend('Rakesh ne teen sau ka saman liya', { noisy: true });
    });

    el.openTapFallbackBtn.addEventListener('click', () => {
      activateTab('tab-bolo', false);
      el.tapFallbackCard.hidden = !el.tapFallbackCard.hidden;
      if (!el.tapFallbackCard.hidden) {
        el.tapFallbackCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
    el.closeTapFallbackBtn.addEventListener('click', () => {
      el.tapFallbackCard.hidden = true;
    });

    document.querySelectorAll('.preset-amt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.preset-amt-btn').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        el.fallbackCustomAmt.value = btn.dataset.amt;
      });
    });

    el.fallbackUdhaarBtn.addEventListener('click', () => {
      const amt = Number(el.fallbackCustomAmt.value) || 100;
      const cust = state.selectedFallbackCustomer || 'Ramesh';
      el.tapFallbackCard.hidden = true;
      sendTranscriptToBackend(`${cust} ne ${amt} rupaye ka samaan udhaar liya`);
    });

    el.fallbackJamaBtn.addEventListener('click', () => {
      const amt = Number(el.fallbackCustomAmt.value) || 100;
      const cust = state.selectedFallbackCustomer || 'Ramesh';
      el.tapFallbackCard.hidden = true;
      sendTranscriptToBackend(`${cust} ne ${amt} diye`);
    });

    el.speakSummaryBtn.addEventListener('click', () => {
      sendTranscriptToBackend('aaj ka hisaab batao');
      activateTab('tab-summary', false);
    });

    el.resetDemoBtn.addEventListener('click', async () => {
      const res = await fetch('/api/reset-demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: state.lang })
      });
      const data = await res.json();
      if (data.ok) {
        await fetchAllData();
        activateTab('tab-bolo', false);
        renderInfoActionCard('Demo Data रीसेट हो गया', data.replyText);
        speakAloud(data.replyText);
      }
    });
  }

  // Initialize App
  setupTabs();
  setupSpeechRecognition();
  bindEvents();
  fetchAllData();
})();
