# HealthSakhi AI

HealthSakhi AI is a responsive bilingual healthcare awareness and hospital operations web application. It combines an English/Hindi/Hinglish AI companion, patient and receptionist portals, first-aid guidance, nearby-hospital discovery, browser reminders, and optional WhatsApp, voice, and Alexa integrations.

The project is implemented as a static frontend (`index.html`, `styles.css`, `app.js`, `ai.js`, `portal.js`) with one of two Node.js backend modes. It runs directly in the browser for awareness and guest features, and can use a server for persistent hospital data, scheduling, and third-party integrations.

## Main Features

### Health awareness and AI assistant

- English and Hindi interface with automatic Hinglish understanding.
- Built-in **Smart Local AI** mode that works without an API key.
- Structured educational responses for 20+ topics, including hydration, heat safety, hygiene, nutrition, sleep, stress, fever, cough and cold, women's health, diabetes awareness, hypertension, and medication safety.
- Multi-turn follow-up context and emergency red-flag guidance.
- OpenAI-compatible, Google Gemini, and custom proxy API support through **AI Settings**.
- Optional browser speech recognition and text-to-speech.
- API keys and chat preferences are stored in browser `localStorage` in live-provider mode; use a backend proxy for a public deployment.

### Patient portal

- Patient sign-in with Patient ID or phone number and PIN.
- New-patient registration.
- View assigned doctor, bed/room, diagnoses, medicines, and allergies.
- Send a nurse bedside call with urgency and notes.
- Book appointments and view appointment status.
- Submit inquiries and receive receptionist replies.
- View in-app notifications and alerts.

### Administrative and receptionist portal

- Staff sign-in for `admin` or `reception` roles.
- Create, edit, and remove patient records.
- Manage diagnosis notes, medicines, allergies, doctor assignment, and admission status.
- Visual bed and room matrix for General, Semi-Private, Private, and ICU areas.
- Assign beds, mark cleaning states, discharge patients, and maintain ward records.
- Manage doctor appointments, nurse calls, and patient inquiries.
- Browser sync through `BroadcastChannel` and server-backed persistence through the reception backend.

### WhatsApp notifier and scheduler

- Zero-click WhatsApp delivery through `whatsapp-web.js`; no public `wa.me` link is required.
- Persistent WhatsApp LocalAuth session: scan the QR code once in the terminal.
- One-time and scheduled alerts for medicine, appointment, checkup, discharge, bed/room, or custom messages.
- Scheduled jobs are stored in `server/jobs.json` and restored after a restart.
- Status and queue polling keeps the UI synchronized.
- Optional simultaneous emergency messages to configured doctor and receptionist phone numbers.
- Optional Voice Monkey trigger for an Alexa Echo routine.

### Nearby hospitals and emergency guidance

- Browser geolocation or place-name lookup.
- OpenStreetMap/Overpass hospital and clinic search.
- Nominatim/Photon geocoding.
- Leaflet map, distance, emergency, 24-hour, wheelchair, and phone details.
- Search radius and live-location tracking controls.
- Cached nearby-hospital results for faster repeat searches.
- Direct India emergency actions for `112` and `108`.
- First-aid and emergency awareness cards.

### Wellness tools

- Daily hydration, handwashing, and movement habit checks.
- 4-4-4 guided breathing with inhale, hold, and exhale states.
- Health library with topic search and filtering.
- Browser-stored medicine reminders and optional notification permission.
- Intro/start screen and responsive mobile navigation.

## Technology

| Area | Implementation |
| --- | --- |
| Frontend | HTML, CSS, browser JavaScript, inline SVG |
| AI engine | Built-in bilingual knowledge base plus OpenAI-compatible, Gemini, and custom adapters |
| Browser storage | `localStorage`, `BroadcastChannel` |
| Maps | Leaflet, OpenStreetMap, Overpass, Nominatim, Photon |
| WhatsApp | `whatsapp-web.js`, `qrcode-terminal`, `LocalAuth` |
| Scheduling | `node-schedule` |
| Full backend | Dependency-free Node.js HTTP server |
| Telephony | Optional Twilio or Exotel integration |
| Voice | Browser Web Speech APIs and Alexa Custom Skill webhook |

## Project Structure

```text
HealthSakhi AI/
├── index.html                       # UI shell and feature views
├── styles.css                       # Responsive layout, components, themes and animation
├── app.js                           # Navigation, i18n, AI chat, library, habits, reminders, emergency map
├── ai.js                            # Local knowledge engine and live AI provider adapters
├── portal.js                        # Auth, patient/reception data, bed and alert workflows
├── package.json                     # Node.js scripts and notifier dependencies
├── .env.example                     # WhatsApp/Alexa environment template
├── alexa/
│   ├── interaction-model-en-IN.json # English-India and Hinglish Alexa intents
│   └── interaction-model-hi-IN.json # Hindi Alexa intents
└── server/
    ├── notifier.mjs                  # Static server, WhatsApp client and persistent scheduler
    ├── reception-backend.mjs        # Hospital DB, auth, CRUD, maps, Alexa and telephony APIs
    ├── click-to-call-server.mjs     # Standalone two-leg call bridge
    └── jobs.json                    # Generated scheduled WhatsApp job queue
```

## Requirements

- Node.js 18 or newer.
- A modern browser for the frontend.
- Google Chrome or an available Chromium-compatible browser for `whatsapp-web.js`.
- A WhatsApp account and phone for first-time QR linking.
- Optional API credentials only for the corresponding integrations.

## Quick Start: Frontend and WhatsApp Notifier

This is the simplest setup for the awareness UI and background WhatsApp alerts.

1. Install dependencies:

```bash
npm install
```

2. Create the local environment file:

```bash
copy .env.example .env
```

Edit `.env` as needed:

```dotenv
PORT=3001
ALLOWED_ORIGIN=*
DEFAULT_COUNTRY_CODE=91

# Optional emergency recipients
DOCTOR_PHONE=+91XXXXXXXXXX
RECEPTIONIST_PHONE=+91XXXXXXXXXX

# Optional Voice Monkey Alexa trigger
VOICEMONKEY_DEVICE=your-device-id
VOICEMONKEY_TOKEN=your-voicemonkey-token
```

Never commit `.env`. It is excluded by `.gitignore` along with WhatsApp sessions and runtime database files.

3. Start the notifier:

```bash
npm start
```

The notifier starts `http://localhost:3001`, serves the frontend, initializes WhatsApp, and prints a QR code on first launch.

4. Open WhatsApp on the linked phone:

- Go to **Linked Devices**.
- Select **Link a Device**.
- Scan the QR code in the terminal.

The authenticated session is saved in `.wwebjs_auth/`. Normal restarts should not require another scan.

Keep the terminal process running for scheduled jobs and background delivery.

## Full Reception Backend

For server-backed authentication, multi-device patient data, appointments, bed management, inquiries, nearby-hospital APIs, and Alexa fulfillment:

```bash
npm run start:reception
```

This starts `server/reception-backend.mjs` at `http://localhost:3001` and creates `server/data/hospital-db.json` on first use.

Do not run the notifier and reception backend on the same port at the same time. Use separate terminals and ports if both are required, and configure notifier forwarding.

### Reception environment variables

```dotenv
PORT=3001
ALLOWED_ORIGIN=*
DEFAULT_DESK_NUMBER=+918299529290
NOTIFIER_URL=http://localhost:3001

# Staff credentials
ADMIN_USER=admin
ADMIN_PASS=HealthSakhi@2026
RECEPTION_PASS=1234
AUTH_SECRET=replace-with-a-random-secret

# Optional Twilio
TELEPHONY_PROVIDER=twilio
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_CALLER_ID=

# Optional Exotel
TELEPHONY_PROVIDER=exotel
EXOTEL_SID=
EXOTEL_API_KEY=
EXOTEL_API_TOKEN=
EXOTEL_CALLER_ID=
EXOTEL_SUBDOMAIN=api.exotel.com

# Optional Meta/WhatsApp or other provider variables
TWILIO_WHATSAPP_FROM=
WHATSAPP_TOKEN=
WHATSAPP_PHONE_ID=

# Optional Alexa verification
ALEXA_SKILL_ID=
ALEXA_REQUIRE_SIGNATURE=true
ALEXA_DEV_OPEN=false
```

Admin credentials default to `admin` / `HealthSakhi@2026`. Reception credentials default to `reception` / `1234`. Change them before exposing the app to a network or the internet.

## Demo Accounts

The frontend seeds three sample patients in the browser database:

| Role | Identifier | PIN / Password |
| --- | --- | --- |
| Patient | `PT-1001` | `1234` |
| Patient | `PT-1002` | `1234` |
| Patient | `PT-1003` | `1234` |
| Admin | `admin` | `HealthSakhi@2026` |
| Reception | `reception` | `1234` |

The browser and server maintain separate demo data stores. The reception backend provides seeded hospital data on its first startup.

## Run Modes

### 1. Static or browser-only mode

Open `index.html` through a local web server. Guest AI chat, the health library, local reminders, breathing, habits, and nearby-hospital browser features are available. Login and reception workflows use browser `localStorage`.

### 2. WhatsApp notifier mode

Run `npm start`. The frontend is served together with immediate WhatsApp, scheduled WhatsApp, and optional Alexa alert endpoints.

### 3. Full reception mode

Run `npm run start:reception`. The server provides authentication and persistent JSON-backed hospital operations. The notifier can be used as a separate forwarding service.

## Notifier API

The WhatsApp notifier is served by `server/notifier.mjs`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | WhatsApp readiness, status, and active timer count |
| `POST` | `/api/emergency-alert` | Send configured doctor/receptionist WhatsApp emergency alerts and optionally trigger Alexa |
| `POST` | `/api/alexa-alert` | Trigger the configured Voice Monkey/Alexa routine |
| `POST` | `/api/send-now` | Send an immediate WhatsApp alert |
| `POST` | `/api/schedule` | Create a future, persisted WhatsApp job |
| `GET` | `/api/jobs` | List jobs and WhatsApp status |
| `DELETE` | `/api/jobs/:id` | Cancel a scheduled job |

Example immediate notification:

```json
{
  "patientName": "Aarav Sharma",
  "room": "Ward A · Bed 101",
  "phone": "+919876543210",
  "subject": "Medicine Reminder",
  "message": "Please take the prescribed medicine as directed."
}
```

Example scheduled notification:

```json
{
  "patientName": "Aarav Sharma",
  "room": "Ward A · Bed 101",
  "phone": "+919876543210",
  "subject": "Medicine Reminder",
  "message": "Prescription follow-up reminder.",
  "runAt": "2026-12-21T09:00:00+05:30"
}
```

## Reception Backend API

`server/reception-backend.mjs` provides these main routes:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Backend and provider status |
| `POST` | `/api/auth/login` | Patient or staff login |
| `POST` | `/api/auth/register-patient` | Register a patient |
| `GET` | `/api/bootstrap` | Load role-specific dashboard data |
| `POST`, `PUT`, `DELETE` | `/api/patients[/id]` | Patient management |
| `POST`, `PATCH` | `/api/beds[/id]` | Create and update beds |
| `POST`, `PATCH` | `/api/appointments[/id]` | Create and update appointments |
| `POST`, `PATCH` | `/api/inquiries[/id]` | Submit and reply to inquiries |
| `POST`, `PATCH` | `/api/nurse-calls[/id]` | Submit and resolve nurse calls |
| `POST`, `PATCH` | `/api/notifications[/id]` | Send and update notifications |
| `POST` | `/api/notify` | Forward notification requests to a notifier server |
| `GET` | `/api/emergency/geocode` | Forward/reverse geocode a location |
| `GET` | `/api/emergency/nearby-hospitals` | Find nearby hospital and clinic records |
| `POST` | `/api/alexa` | Alexa Custom Skill fulfillment |
| `POST` | `/api/alexa/ask` | Browser/Alexa query endpoint |
| `POST` | `/api/click-to-call` | Start a Twilio or Exotel two-leg call |

Authenticated routes use a signed local session token. Admin-only operations are additionally restricted to staff sessions.

## AI Configuration

Open **AI Assistant → AI Settings** to choose a provider:

- `local`: offline bilingual Smart Local AI.
- `openai`: OpenAI-compatible Chat Completions endpoint.
- `gemini`: Google Gemini API.
- `custom`: your own backend proxy.

The browser configuration is stored under `healthsakhi.ai.config.v1`.

For a public deployment, prefer `custom` with a backend proxy. Do not place production API secrets in frontend JavaScript or rely on browser `localStorage` as secure credential storage.

## Alexa Voice Desk

The app includes browser Alexa-style wake-word handling and an Amazon Alexa Custom Skill model.

- Supported invocation name: `health sakhi` in the English model.
- Hindi model invocation name: `हेल्थ सखी`.
- Intents cover patient count, bed availability, appointments, nurse calls, and full reception summary.
- The backend fulfills Alexa requests through `POST /api/alexa`.
- Browser queries can use `POST /api/alexa/ask`.

Signature verification should be enabled for production. Set `ALEXA_REQUIRE_SIGNATURE=true` and configure `ALEXA_SKILL_ID` when the skill is deployed.

## Standalone Click-to-Call Server

To run only the telephony bridge:

```bash
node server/click-to-call-server.mjs
```

Set `TELEPHONY_PROVIDER=twilio` or `TELEPHONY_PROVIDER=exotel`, fill the matching provider credentials, and optionally set `BRIDGE_AUTH_TOKEN`.

Call endpoint:

```http
POST /api/click-to-call
Authorization: Bearer <BRIDGE_AUTH_TOKEN>

{"from":"+918299529290","to":"+919876543210"}
```

## Local Browser Data

The frontend uses these browser-storage keys:

| Key | Purpose |
| --- | --- |
| `healthsakhi.hospital.db.v1` | Browser-only hospital demo database |
| `healthsakhi.portal.session.v1` | Restored patient/admin session |
| `healthsakhi.reminders.v1` | Medicine reminders |
| `healthsakhi.habits.v1` | Daily habit status |
| `healthsakhi.chat.v1` | Assistant conversation |
| `healthsakhi.language.v1` | Current interface language |
| `healthsakhi.ai.config.v1` | Live AI provider settings |
| `healthsakhi.nearby_hospitals.v1` | Cached nearby-hospital result |

Clearing browser storage resets browser-only demo data and preferences.

## Safety and Privacy Notes

- HealthSakhi AI provides general educational health awareness only. It is not a diagnosis, prescription, or replacement for a qualified healthcare professional.
- It should not be used to calculate medicine doses or interpret personal test reports definitively.
- In an immediate emergency in India, call `112`. For ambulance services, call `108`.
- For mental-health crisis support, the app's AI safety text references Tele-MANAS `14416`.
- WhatsApp delivery depends on a running Node process, Linked Devices authentication, and the recipient's valid phone number.
- Scheduled jobs are stored locally and run only while the notifier process is active.
- The full backend stores a local JSON file rather than a production database.
- Browser data is not shared with the user through a security boundary; staff credentials and API credentials must be changed before production deployment.

## Educational References

- India Emergency Response Support System: https://www.mha.gov.in/emergency-response-support-system-erss
- NHS burn and scald first aid: https://www.nhs.uk/conditions/burns-and-scalds/
- OpenStreetMap: https://www.openstreetmap.org/
