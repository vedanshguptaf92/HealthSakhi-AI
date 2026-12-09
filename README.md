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

- `index.html` — application layout, SVG icons, and modals
- `styles.css` — responsive visual design and health animations
- `ai.js` — bilingual local AI engine, emergency triage, and OpenAI/Gemini/custom API adapters
- `app.js` — UI interactions, language switching, habits, breathing guide, speech, library, and reminders
