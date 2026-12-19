# HealthSakhi AI

A responsive, bilingual (English + Hindi + Hinglish) everyday health-awareness web application. Designed with clean vector icons, health animations, an intelligent offline awareness engine, and built-in readiness for live generative AI APIs (OpenAI-compatible, Google Gemini, or a custom backend proxy). It runs locally without any build step and can be published free with GitHub Pages.

## Features

- Modern clinical UI with crisp inline SVG icons and zero emojis
- Purposeful health animations: animated ECG heartbeat pulse, orbiting wellness indicators, interactive 4-4-4 guided breathing widget, and animated daily habit completion ring
- Bilingual (English / Hindi) interface switch plus Hinglish recognition in the AI assistant
- Dual-mode HealthSakhi AI assistant (`ai.js`):
  - **Smart Local AI (built-in):** 20+ structured health-awareness domains, multi-turn follow-up context, emergency red-flag triage (112 / Tele-MANAS 14416), streaming output, and clickable follow-up prompts
  - **Live API Connector:** Ready for OpenAI-compatible endpoints (OpenAI, Groq, OpenRouter, Ollama), Google Gemini API, or a custom backend proxy URL via the in-app **AI Settings** modal or `window.HEALTHSAKHI_AI_CONFIG`
- Browser speech recognition (with animated listening waveform) and text-to-speech playback controls
- Interactive Health Library with category filters, search, animated vector cards, and direct "Ask AI" links
- **Dual-Role Login System (Patient & Administrative Portals):**
  - **Patient Login:** Sign in with Patient ID / Phone + PIN (or self-register as a new patient). Adapts the website to a personal Patient Care Portal where patients view their assigned Bed/Room, Doctor & Care summary, **Call Nurse** to their bedside, **Take Doctor Appointments**, **Raise Inquiries**, and view **Notifications**.
  - **Administrative / Receptionist Login:** Sign in (`admin` / `HealthSakhi@2026` or `reception` / `1234`) to unlock the **Receptionist Backend** and **One-Click Phone & WhatsApp Notifier**.
- **Receptionist Backend (`view-reception` + `server/reception-backend.mjs`):**
  - Record & edit **Patient Details**, **Illnesses / Diagnosis Notes**, **Prescribed Medicines**, and **Assigned Doctors**
  - Visual **Bed & Room Matrix** (General Ward, Semi-Private, Private Suite, ICU) with 1-click patient assignment, cleaning status, and discharge + bed release
  - **Doctor Roster & Appointment Queue** (confirm, reschedule, mark checkup done, or accept patient-booked appointments)
  - Live **Nurse Call Requests** & **Patient Inquiries** desk queue with inline replies and resolution tracking
- **One-Click Phone & WhatsApp Notifier (`view-notifier`):**
  - Click once to notify patients via **Phone (SMS/Voice)** and **WhatsApp** for **Medicine**, **Doctor Appointment**, **Checkup**, **Discharge**, **Bed Allotment**, or custom notices
  - Works out-of-the-box with WhatsApp (`wa.me`), device Phone/SMS (`tel:`/`sms:`), and In-App Patient Inbox, or automatically sends live API messages via **Twilio / Meta WhatsApp Cloud / Exotel** when configured on `server/reception-backend.mjs`
- **Alexa Voice Desk & Amazon Alexa Skill (`POST /api/alexa` & `POST /api/alexa/ask`):**
  - Built-in Reception **Alexa Voice Desk** (`view-reception`) with browser speech recognition, optional `"Alexa"` wake-word listening, spoken `hi-IN` / `en-IN` answers, and instant local/server patient, bed, appointment, and nurse-call counts (supports Hinglish & Hindi queries such as *"Alexa is time mere paas kitne patient hain?"*)
  - Real Amazon Alexa Custom Skill webhook (`POST /api/alexa`) with request signature verification and ready-to-import `en-IN` and `hi-IN` Interaction Model JSON files in `alexa/`
- First-aid awareness cards with safety warnings and 112 call link
- Daily, weekday, and one-time medicine reminders saved in browser `localStorage` with live status tags and notification support
- India emergency number 112 section with tap-to-call link

## Run locally

1. Clone or extract the repository files.
2. Open `index.html` in a modern browser.
3. For the best voice, notification, and live API support, serve it over `localhost` or HTTPS (for example, VS Code **Live Server** or `npx serve`).

## Connect a Live AI API (Optional)

By default, HealthSakhi AI runs using the built-in **Smart Local AI** engine. When you are ready to connect an API:

- **Option 1 (In-app UI):** Open **AI Assistant** -> click the **Configure AI API** / key button -> choose `OpenAI-Compatible API`, `Google Gemini API`, or `Custom Backend Proxy URL` -> enter your key/endpoint -> click **Test connection** and **Save settings**.
- **Option 2 (Code config):** Set `window.HEALTHSAKHI_AI_CONFIG` before `ai.js` loads, or update `DEFAULT_CONFIG` at the top of `ai.js`.

> For public deployments, prefer a **Custom Backend Proxy URL** so API keys are not exposed in browser storage.

## Publish with GitHub Pages

1. Create a GitHub repository named `HealthSakhi-AI`.
2. Upload `index.html`, `styles.css`, `ai.js`, `app.js`, and `README.md`.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save.
5. Open the Pages URL shown by GitHub and test across desktop and mobile viewports.

## Important safety & prototype limitations

- HealthSakhi AI provides general educational health awareness only. It is **not** a medical expert, diagnostic tool, or prescribing service.
- Do not use it to diagnose symptoms, select medicines, or calculate doses. Personal medical questions should go to a qualified healthcare professional.
- First-aid cards are limited awareness reminders, not professional training. In an emergency in India, call **112** and follow the operator's directions.
- Reminders and chat history are stored in the current browser on that device only. Browser notifications depend on device/OS permissions and active page state.

## Educational references used

- India Ministry of Home Affairs — [Emergency Response Support System (ERSS)](https://www.mha.gov.in/emergency-response-support-system-erss)
- NHS — [Burns and scalds: first aid](https://www.nhs.uk/conditions/burns-and-scalds/)

## Files

- `index.html` — application layout, dual-role login, reception/notifier/patient-desk views, SVG icons, and modals
- `styles.css` — responsive visual design, role-adaptive layouts, bed matrix, and health animations
- `ai.js` — bilingual local AI engine, emergency triage, and OpenAI/Gemini/custom API adapters
- `app.js` — core UI navigation, language switching, habits, breathing guide, speech, library, and reminders
- `portal.js` — dual-role auth, receptionist backend client, bed/room manager, patient care desk, Alexa Voice Desk, and 1-click Phone & WhatsApp notifier
- `alexa/interaction-model-en-IN.json` — Amazon Alexa Custom Skill interaction model (`health sakhi`) for English (India) and Hinglish utterances
- `alexa/interaction-model-hi-IN.json` — Amazon Alexa Custom Skill interaction model (`हेल्थ सखी`) for Hindi utterances
- `server/reception-backend.mjs` — unified zero-dependency Node.js (18+) server serving the app, JSON database persistence (`server/data/hospital-db.json`), role-based REST API, Twilio/Exotel/Meta WhatsApp dispatch, and Amazon Alexa Custom Skill webhook (`/api/alexa`)
- `server/click-to-call-server.mjs` — standalone Click-to-Call telephony bridge for connecting `+91-8299529290` to target numbers via Exotel or Twilio

## Receptionist Backend & Notifier Setup (Optional Live Server)

HealthSakhi AI works immediately in any browser using local storage and device `wa.me` / `tel:` / `sms:` links. For multi-device database sync and automated server-side Phone/WhatsApp delivery:

1. Start the unified backend with Node.js 18+:
   `node server/reception-backend.mjs`
2. Open `http://localhost:3001` in your browser.
3. Optional environment variables for live API dispatch:
   - **Admin Credentials:** `ADMIN_USER`, `ADMIN_PASS`, `RECEPTION_PASS`, `AUTH_SECRET`
   - **Twilio (Voice + SMS + WhatsApp):** `TELEPHONY_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_CALLER_ID`, `TWILIO_WHATSAPP_FROM`
   - **Meta WhatsApp Cloud API:** `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`
   - **Exotel Click-to-Call (India):** `TELEPHONY_PROVIDER=exotel`, `EXOTEL_SID`, `EXOTEL_API_KEY`, `EXOTEL_API_TOKEN`, `EXOTEL_CALLER_ID`
   - **Amazon Alexa Skill Webhook (`/api/alexa`):** `ALEXA_SKILL_ID`, `ALEXA_REQUIRE_SIGNATURE=true` (enforces Amazon X.509 signature validation), `ALEXA_DEV_OPEN=true` (local webhook testing without Alexa headers or Admin token)

## Connect Physical Amazon Echo / Alexa Phone App

1. Start `node server/reception-backend.mjs` and expose port `3001` via an HTTPS tunnel (for example `ngrok http 3001` or Cloudflare Tunnel).
2. In the Amazon Alexa Developer Console, create a Custom Skill (English India `en-IN` and/or Hindi `hi-IN`).
3. Import `alexa/interaction-model-en-IN.json` and `alexa/interaction-model-hi-IN.json` in the **JSON Editor**, save, and click **Build Model**.
4. Set the skill endpoint to `https://<your-https-domain>/api/alexa` and verify on your Echo device or Alexa phone app by asking *"Alexa, ask Health Sakhi is time mere paas kitne patient hain"*.
