# 🏪 DukaanSaathi (दुकान साथी)

**DukaanSaathi** is a voice-first AI business co-pilot built for Indian kirana and neighbourhood shop owners. Shopkeepers with busy hands can record credit sales (*udhaar*), log cash payments, track stock levels, send polite WhatsApp payment reminders, and hear their daily *hisaab* in **Hindi, Hinglish, Marathi, and Bhojpuri-inflected Hindi** — with **zero API keys required**.

---

## ✨ Key Features

- **Voice-First + Confirmation Gate**: Huge single-tap microphone button (`hi-IN` and `mr-IN`) with loud, clear `speechSynthesis` readback. Nothing touches the ledger until the shopkeeper taps **Haan** or speaks *"haan / sahi hai"*.
- **Inline Voice Corrections & Always-Visible Undo**: Say *"nahi, 150 diye"* to adjust a pending card on the fly, or tap the top **Undo (`↩ पिछला हटाएं`)** button (or say *"pichla hata do"*) to revert the last ledger & stock change.
- **Built-in Local Hinglish / Hindi / Marathi Parser (No Keys Needed)**:
  - Understands Indian fractional & compound number words: `"do sau pachaas"` (250), `"dhai sau"` (250), `"dedh sau"` (150), `"paune do sau"` (175), `"sawa sau"` (125), `"teen sau"` (300), `"sau"` (100), `"hazaar"` (1000), plus Devanagari script and `₹` digits.
  - Strips conversational shop fillers (*arre, bhai, ek minute, ji*).
  - **10 Supported Intents**: `add_sale_credit`, `payment_received`, `query_balance`, `today_sales`, `stock_query`, `stock_add`, `list_udhaar`, `send_reminder`, `undo`, `daily_summary`.
- **Noisy Shop Disambiguation & Fallbacks**:
  - Fuzzy + phonetic Indian name matching asks **"Ramesh ya Rakesh?"** when names are close or shop noise lowers confidence (try the **🔊 Noisy Shop Simulation** button!).
  - Conflicting amounts ask **"300 ya 800?"**; unknown customers ask **"Naya grahak Mahesh jodna hai?"**.
  - If input is unclear twice in a row, an accessible **Tap-to-Choose** card opens automatically.
- **Auto Inventory Decrement & Low-Stock Warnings**: Mentioning items in a sale (e.g. `"2 kilo chini, 1 packet chai"`) automatically deducts stock and warns when stock falls below threshold (`"Atta sirf 3 kilo bacha hai, mangwana hai?"`).
- **Approval-Gated WhatsApp Reminders**: Generates a polite Hindi message and opens `https://wa.me/...` **only** after explicit shopkeeper approval.

---

## 🚀 3-Command Quick Start

```bash
git clone https://github.com/AnannyaMahajan/DukaanSaathi.git
cd DukaanSaathi
docker compose up --build
```

Then open **http://localhost:3000** in your browser (Google Chrome recommended for voice).

> **Run locally without Docker (Node.js 20+):**
> ```bash
> npm install
> npm start
> # Run unit tests:
> npm test
> ```

---

## 🗣️ Demo Phrases to Try

You can speak these into the mic, type them in the fallback input box, or simply tap the **Demo Phrase** chips on the home screen:

| Intent | What to Say / Type | What DukaanSaathi Does |
| :--- | :--- | :--- |
| **Sale + Partial Payment + Udhaar** | `Ramesh ne 300 rupaye ka samaan liya, 100 diye aur baaki udhaar likh do` | Opens confirmation card: *Ramesh, total 300, 100 mile, 200 udhaar. Sahi hai?* |
| **Inline Voice Correction** | `nahi, 150 diye` *(while confirmation card is open)* | Updates pending card to `150 mile, 150 udhaar` before saving |
| **Hindi Number Words** | `Suresh ne do sau pachaas diye` | Parses `"do sau pachaas"` → `₹250` payment received from Suresh |
| **Sale + Auto Stock Decrement** | `2 kilo chini, 1 packet chai Mohan ne liya` | Calculates total from item prices and deducts Chini & Chai stock |
| **Low-Stock Warning** | `1 kilo atta Geeta ne udhaar liya` | Deducts Atta and warns: *Atta sirf 2 kilo bacha hai, mangwana hai?* |
| **Noisy Shop / Name Ambiguity** | Tap **🔊 Noisy Shop Simulation** *(or type `Ramash ne teen sau ka saman liya`)* | Asks **Ramesh ya Rakesh?** with two large tappable buttons |
| **Ambiguous Amount** | `Ramesh ne 300 ya 800 ka samaan liya` | Asks **300 ya 800?** before creating the confirmation card |
| **Unknown New Customer** | `Mahesh ne dedh sau ka samaan udhaar liya` | Parses `150` and asks **Naya grahak Mahesh jodna hai?** |
| **Customer Balance Query** | `Ramesh ka kitna baaki hai?` | Speaks and displays Ramesh's current pending udhaar |
| **Stock Check (Hindi / Marathi)** | `Chini kitni bachi hai?` / `साखर किती उरली आहे?` | Reports exact remaining stock & unit |
| **Stock Restock** | `20 kilo atta aaya` | Confirms and adds `+20 kilo` to Atta inventory |
| **WhatsApp Reminder** | `Suresh ko reminder bhejo` | Previews polite Hindi reminder; opens `wa.me` only after approval |
| **Daily Summary / Sales** | `Aaj ki bikri batao` / `Aaj ka hisaab batao` | Reads out today's total sales, cash received, and credit given |
| **Undo Last Entry** | `Pichla hata do` *(or tap top **Undo** button)* | Reverts the last ledger entry, customer udhaar, and item stock |

---

## 🎙️ How Voice Works

- **Recommended Browser**: Desktop or Android **Google Chrome** / Microsoft Edge (supports Web Speech API `SpeechRecognition` and `speechSynthesis` for `hi-IN` and `mr-IN`).
- **Microphone Origin Requirement**: Browsers allow microphone access on `http://localhost:3000` or any `https://` URL. Allow microphone permission when prompted.
- **No Mic? No Problem**: Every feature works identically via the **Demo Phrase chips**, the **Text Input box**, and the **Tap-to-Choose** mode.

---

## ⚙️ Optional `.env` Setup

DukaanSaathi starts and works **100% without a `.env` file or any secret keys**.

If you optionally want Gemini AI to act as a backup parser for unusual free-form sentences that the local rule-based parser does not recognize:

```bash
cp .env.example .env
# Edit .env and set GEMINI_API_KEY=your_real_gemini_key
```

If `GEMINI_API_KEY` is unset or left as placeholder, the header displays a subtle `AI boost: key not set` badge and uses the local parser silently.

---

## 📁 Project Structure

```text
DukaanSaathi/
├── Dockerfile              # node:20-alpine production image (npm install --omit=dev)
├── docker-compose.yml      # One-command startup on port 3000:3000 with ./data volume
├── .env.example            # Optional placeholder config (not required to run)
├── package.json            # Express runtime + built-in node:test script
├── src/
│   ├── server.js           # Express REST API (/api/parse, /api/confirm, /health, etc.)
│   ├── parser.js           # Rule-based Hindi/Hinglish/Marathi intent & correction parser
│   ├── numbers.js          # Devanagari transliterator + fractional Hindi number parser
│   ├── fuzzy.js            # Levenshtein + Indian phonetic customer disambiguation
│   ├── store.js            # Persistent ./data/store.json ledger, stock, undo & seed data
│   └── gemini.js           # Optional Gemini fallback (gracefully inactive if key unset)
├── public/
│   ├── index.html          # Accessible mobile-first 4-tab kirana interface
│   ├── styles.css          # High-contrast 56px+ touch targets & Hindi system font stack
│   └── app.js              # Web Speech API, confirmation state machine & live dashboard
└── test/
    └── parser.test.js      # Automated unit tests using Node's built-in test runner
```

---

## 🌐 External Services & Offline / Failure Resilience

| Feature | External Service Used | What Happens If Unavailable / Offline |
| :--- | :--- | :--- |
| **Voice Input & Readback** | Browser Web Speech API (`SpeechRecognition` / `speechSynthesis`) | Clear banner informs the user; **Text Fallback box**, **Demo Chips**, and **Tap-to-Choose UI** keep the app 100% usable. |
| **Optional AI Fallback** | Google Gemini API (`GEMINI_API_KEY`, optional) | Completely optional. Local rule-based Hindi/Hinglish/Marathi parser handles all core intents locally with zero network dependency. |
| **Payment Reminders** | WhatsApp `https://wa.me` deep link | Opens user's WhatsApp app/web only after manual approval; message text is shown directly on screen so it can also be copied or read out. |
| **Ledger & Stock Storage** | None (Local `./data/store.json` volume) | Persists locally on disk across restarts with instant one-tap Undo and Demo Reset. |
