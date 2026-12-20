import http from 'node:http';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pkg from 'whatsapp-web.js';
import qrcode from 'qrcode-terminal';
import schedule from 'node-schedule';

const { Client, LocalAuth } = pkg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const JOBS_FILE = path.join(__dirname, 'jobs.json');
const WA_AUTH_DIR = path.resolve(ROOT_DIR, '.wwebjs_auth');

// Load .env from project root (fallback to process cwd)
dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const PORT = Number(process.env.PORT || 3001);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const DEFAULT_COUNTRY_CODE = String(process.env.DEFAULT_COUNTRY_CODE || '91').replace(/\D/g, '') || '91';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

// ---------------------------------------------------------------------------
// State & Serialized File Persistence (server/jobs.json)
// ---------------------------------------------------------------------------
let waReady = false;
let waStatus = 'initializing'; // 'initializing' | 'qr' | 'ready' | 'disconnected' | 'auth_failure' | 'error'
const activeTimers = new Map();
let jobsWriteChain = Promise.resolve();

async function ensureJobsFile() {
  try {
    await fs.access(JOBS_FILE);
  } catch {
    await fs.writeFile(JOBS_FILE, '[]\n', 'utf8');
  }
}

async function readJobs() {
  await ensureJobsFile();
  try {
    const raw = await fs.readFile(JOBS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('[jobs.json] Failed to parse jobs.json, resetting to empty array:', err.message);
    return [];
  }
}

function mutateJobs(mutator) {
  const next = jobsWriteChain.then(async () => {
    const jobs = await readJobs();
    const result = await mutator(jobs);
    const updatedJobs = Array.isArray(result?.jobs) ? result.jobs : jobs;
    const tempFile = `${JOBS_FILE}.tmp`;
    await fs.writeFile(tempFile, JSON.stringify(updatedJobs, null, 2) + '\n', 'utf8');
    await fs.rename(tempFile, JOBS_FILE);
    return result?.payload !== undefined ? result.payload : updatedJobs;
  });
  jobsWriteChain = next.catch(() => {});
  return next;
}

// ---------------------------------------------------------------------------
// Phone Formatting
// ---------------------------------------------------------------------------
function normalizePhoneDigits(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    digits = `${DEFAULT_COUNTRY_CODE}${digits}`;
  }
  return digits;
}

function formatWhatsAppChatId(rawPhone) {
  const digits = normalizePhoneDigits(rawPhone);
  return digits.length >= 10 ? `${digits}@c.us` : '';
}

function formatIstTimestamp(date = new Date()) {
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

function isAlexaConfigured() {
  return Boolean((process.env.VOICEMONKEY_TOKEN || '').trim() && (process.env.VOICEMONKEY_DEVICE || '').trim());
}

// ---------------------------------------------------------------------------
// Auto-detect installed Google Chrome on Windows for Puppeteer
// ---------------------------------------------------------------------------
function detectChromeExecutablePath() {
  if (process.env.CHROME_PATH && fsSync.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  if (process.platform === 'win32') {
    const candidates = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      process.env.LOCALAPPDATA
        ? path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')
        : ''
    ].filter(Boolean);
    for (const candidate of candidates) {
      if (fsSync.existsSync(candidate)) {
        return candidate;
      }
    }
  }
  return undefined;
}

const chromeExecutablePath = detectChromeExecutablePath();
if (chromeExecutablePath) {
  console.log(`[WhatsApp] Using Chrome executable: ${chromeExecutablePath}`);
}

// ---------------------------------------------------------------------------
// WhatsApp Web Client (LocalAuth -> scan QR once)
// ---------------------------------------------------------------------------
const puppeteerOptions = {
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
};
if (chromeExecutablePath) {
  puppeteerOptions.executablePath = chromeExecutablePath;
}

const waClient = new Client({
  authStrategy: new LocalAuth({
    dataPath: WA_AUTH_DIR
  }),
  puppeteer: puppeteerOptions
});

waClient.on('qr', qr => {
  waReady = false;
  waStatus = 'qr';
  console.log('\n[WhatsApp] Scan this QR code once with WhatsApp -> Linked Devices:');
  qrcode.generate(qr, { small: true });
});

waClient.on('authenticated', () => {
  console.log('[WhatsApp] Session authenticated (saved to ./.wwebjs_auth).');
});

waClient.on('ready', () => {
  waReady = true;
  waStatus = 'ready';
  console.log('[WhatsApp] Client is READY for background messaging.');
});

waClient.on('auth_failure', msg => {
  waReady = false;
  waStatus = 'auth_failure';
  console.error('[WhatsApp] Authentication failure:', msg);
});

waClient.on('disconnected', reason => {
  waReady = false;
  waStatus = 'disconnected';
  console.warn('[WhatsApp] Client disconnected:', reason);
});

waClient.initialize().catch(err => {
  waReady = false;
  waStatus = 'error';
  console.error('[WhatsApp] Initialization failed:', err?.message || err);
});

// ---------------------------------------------------------------------------
// Background Delivery Engine (WhatsApp + Voice Monkey Alexa Alert)
// ---------------------------------------------------------------------------
async function triggerAlexaAlert() {
  const token = (process.env.VOICEMONKEY_TOKEN || '').trim();
  const device = (process.env.VOICEMONKEY_DEVICE || '').trim();
  if (!token || !device) return 'not_configured';

  const res = await fetch('https://api-v3.voicemonkey.io/trigger', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, device })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new Error(data.error || `Voice Monkey HTTP ${res.status}`);
  }
  return 'triggered';
}

async function sendWhatsAppToNumber(rawPhone, body) {
  const chatId = formatWhatsAppChatId(rawPhone);
  if (!chatId) {
    return { ok: false, status: 'not_configured', error: 'Recipient phone number not configured or invalid.' };
  }
  if (!waReady) {
    return { ok: false, status: 'not_ready', error: `WhatsApp not ready (status: ${waStatus}).` };
  }
  await waClient.sendMessage(chatId, body);
  return { ok: true, status: 'sent', error: null };
}

function formatSettledResult(settled, fallbackLabel) {
  if (settled.status === 'fulfilled') {
    const val = settled.value;
    if (typeof val === 'string') {
      return {
        ok: val === 'triggered' || val === 'sent',
        status: val,
        error: val === 'not_configured' ? `${fallbackLabel} not configured in .env` : null
      };
    }
    return val;
  }
  return {
    ok: false,
    status: 'failed',
    error: settled.reason?.message || `${fallbackLabel} failed`
  };
}

async function deliverWhatsAppAlert({ patientName = '', room = '', phone = '', subject = '', message = '' }) {
  const cleanMessage = String(message || '').trim();
  const cleanSubject = String(subject || '').trim() || 'HealthSakhi AI Care Alert';
  const chatId = formatWhatsAppChatId(phone);

  if (!cleanMessage) {
    throw new Error('Alert message is required.');
  }
  if (!chatId) {
    throw new Error('A valid WhatsApp phone number (with country code) is required.');
  }

  const results = {
    whatsapp: { requested: true, sent: false, error: null },
    alexa: 'not_configured'
  };

  try {
    results.alexa = await triggerAlexaAlert();
  } catch (err) {
    results.alexa = `failed: ${err.message}`;
  }

  if (!waReady) {
    results.whatsapp.error = `WhatsApp client not ready (status: ${waStatus}). Scan the QR code in the terminal first.`;
    return {
      ok: false,
      results,
      error: results.whatsapp.error
    };
  }

  try {
    const headerParts = [];
    if (patientName) headerParts.push(`*${patientName}*`);
    if (room) headerParts.push(`(${room})`);
    const prefix = headerParts.length ? `${headerParts.join(' ')}\n` : '';
    const body = cleanSubject && !cleanMessage.toLowerCase().includes(cleanSubject.toLowerCase())
      ? `*${cleanSubject}*\n${prefix}${cleanMessage}`
      : `${prefix}${cleanMessage}`;

    await waClient.sendMessage(chatId, body);
    results.whatsapp.sent = true;
    return { ok: true, results, error: null };
  } catch (err) {
    results.whatsapp.error = err?.message || 'WhatsApp send failed';
    return { ok: false, results, error: results.whatsapp.error };
  }
}

// ---------------------------------------------------------------------------
// Scheduler Management (node-schedule + jobs.json recovery)
// ---------------------------------------------------------------------------
function cancelTimerInMemory(jobId) {
  const existing = activeTimers.get(jobId);
  if (existing) {
    existing.cancel();
    activeTimers.delete(jobId);
    return true;
  }
  return false;
}

function registerJobTimer(job) {
  if (!job || job.status !== 'scheduled') return false;
  const runDate = new Date(job.runAt);
  if (Number.isNaN(runDate.getTime()) || runDate.getTime() <= Date.now()) {
    return false;
  }

  cancelTimerInMemory(job.id);

  const task = schedule.scheduleJob(job.id, runDate, async () => {
    activeTimers.delete(job.id);
    console.log(`[Scheduler] Executing WhatsApp job ${job.id} (${job.patientName || 'Patient'})...`);
    try {
      const delivery = await deliverWhatsAppAlert({
        patientName: job.patientName,
        room: job.room,
        phone: job.phone,
        subject: job.subject,
        message: job.message
      });

      await mutateJobs(jobs => {
        const target = jobs.find(j => j.id === job.id);
        if (!target || target.status === 'cancelled') return { jobs };
        target.status = delivery.ok ? 'sent' : 'failed';
        target.executedAt = new Date().toISOString();
        target.error = delivery.ok ? null : (delivery.error || 'WhatsApp delivery failed.');
        return { jobs };
      });
      console.log(`[Scheduler] Job ${job.id} finished -> ${delivery.ok ? 'sent' : 'failed'}`);
    } catch (err) {
      await mutateJobs(jobs => {
        const target = jobs.find(j => j.id === job.id);
        if (!target || target.status === 'cancelled') return { jobs };
        target.status = 'failed';
        target.executedAt = new Date().toISOString();
        target.error = err?.message || 'Unexpected WhatsApp delivery error';
        return { jobs };
      });
      console.error(`[Scheduler] Job ${job.id} error:`, err?.message || err);
    }
  });

  if (task) {
    activeTimers.set(job.id, task);
    return true;
  }
  return false;
}

async function restoreScheduledJobs() {
  const now = Date.now();
  let restoredCount = 0;
  let missedCount = 0;

  await mutateJobs(jobs => {
    for (const job of jobs) {
      if (job.status !== 'scheduled') continue;
      const runMs = new Date(job.runAt).getTime();
      if (!Number.isFinite(runMs) || runMs <= now) {
        job.status = 'failed';
        job.executedAt = new Date().toISOString();
        job.error = 'Missed while server was offline.';
        missedCount += 1;
        continue;
      }
      if (registerJobTimer(job)) {
        restoredCount += 1;
      }
    }
    return { jobs };
  });

  console.log(`[Scheduler] Restored ${restoredCount} scheduled WhatsApp job(s) from jobs.json${missedCount ? ` (${missedCount} past-due marked failed)` : ''}.`);
}

// ---------------------------------------------------------------------------
// HTTP Helpers & Static Fallback
// ---------------------------------------------------------------------------
function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 1024 * 1024) {
      throw new Error('Request payload too large.');
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Invalid JSON body.');
  }
}

async function serveStaticFile(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const normalized = path.normalize(safePath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(ROOT_DIR, normalized);
  if (!filePath.startsWith(ROOT_DIR)) {
    return sendJson(res, 403, { ok: false, error: 'Forbidden' });
  }
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) return sendJson(res, 404, { ok: false, error: 'Not found' });
    const ext = path.extname(filePath).toLowerCase();
    const content = await fs.readFile(filePath);
    setCorsHeaders(res);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  } catch {
    sendJson(res, 404, { ok: false, error: 'Not found' });
  }
}

// ---------------------------------------------------------------------------
// HTTP Server & REST API Routes
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const reqPath = reqUrl.pathname;

  try {
    // Health check
    if (reqPath === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        waReady,
        waStatus,
        alexaConfigured: isAlexaConfigured(),
        activeTimers: activeTimers.size
      });
    }

    // 0. POST /api/emergency-alert — Simultaneous Doctor + Receptionist WhatsApp + Alexa Echo Dot
    if (reqPath === '/api/emergency-alert' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const patientName = String(body.patientName || '').trim() || 'Unspecified Patient';
      const message = String(body.message || '').trim()
        || 'URGENT: Emergency Ward attention requested. Please report to Emergency Reception immediately.';
      const istTimestamp = formatIstTimestamp();

      const doctorPhone = (process.env.DOCTOR_PHONE || '').trim();
      const receptionistPhone = (process.env.RECEPTIONIST_PHONE || '').trim();

      const doctorMsg = [
        '🚨 *CODE BLUE — EMERGENCY WARD ALERT*',
        `*Patient:* ${patientName}`,
        `*Time (IST):* ${istTimestamp}`,
        `*Details:* ${message}`
      ].join('\n');

      const receptionistMsg = [
        '🏥 *EMERGENCY DESK — INTAKE ALERT*',
        `*Patient:* ${patientName}`,
        `*Time (IST):* ${istTimestamp}`,
        '*Intake:* Prepare Emergency Reception immediately and coordinate doctor handover.',
        `*Details:* ${message}`
      ].join('\n');

      const [doctorSettled, receptionistSettled, alexaSettled] = await Promise.allSettled([
        sendWhatsAppToNumber(doctorPhone, doctorMsg),
        sendWhatsAppToNumber(receptionistPhone, receptionistMsg),
        triggerAlexaAlert()
      ]);

      const results = {
        doctor: formatSettledResult(doctorSettled, 'Doctor WhatsApp'),
        receptionist: formatSettledResult(receptionistSettled, 'Receptionist WhatsApp'),
        alexa: formatSettledResult(alexaSettled, 'Alexa Voice Monkey')
      };

      const anyOk = results.doctor.ok || results.receptionist.ok || results.alexa.ok;
      return sendJson(res, anyOk ? 200 : 502, {
        ok: anyOk,
        timestamp: istTimestamp,
        results
      });
    }

    // Optional: standalone endpoint for a dedicated "Trigger Alexa" button
    if (reqPath === '/api/alexa-alert' && req.method === 'POST') {
      try {
        const status = await triggerAlexaAlert();
        return sendJson(res, 200, { ok: true, alexa: status });
      } catch (err) {
        return sendJson(res, 500, { ok: false, error: err?.message || 'Alexa alert failed.' });
      }
    }

    // 1. POST /api/send-now — Immediate zero-click background WhatsApp + Alexa delivery
    if (reqPath === '/api/send-now' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const patientName = String(body.patientName || '').trim();
      const room = String(body.room || '').trim();
      const phone = String(body.phone || '').trim();
      const subject = String(body.subject || 'HealthSakhi Urgent Care Alert').trim();
      const message = String(body.message || '').trim();

      const delivery = await deliverWhatsAppAlert({ patientName, room, phone, subject, message });
      if (!delivery.ok) {
        return sendJson(res, 502, {
          ok: false,
          waReady,
          waStatus,
          results: delivery.results,
          error: delivery.error || 'Failed to deliver WhatsApp notification.'
        });
      }

      return sendJson(res, 200, {
        ok: true,
        waReady,
        waStatus,
        results: delivery.results,
        error: null,
        sentAt: new Date().toISOString()
      });
    }

    // 2. POST /api/schedule — Persist WhatsApp job in server/jobs.json & register node-schedule timer
    if (reqPath === '/api/schedule' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const patientName = String(body.patientName || 'Patient').trim();
      const room = String(body.room || 'OPD').trim();
      const phone = String(body.phone || '').trim();
      const subject = String(body.subject || 'HealthSakhi Scheduled Reminder').trim();
      const message = String(body.message || '').trim();
      const runAtRaw = String(body.runAt || '').trim();

      if (!message) {
        return sendJson(res, 400, { ok: false, error: 'Notification message is required.' });
      }
      if (!formatWhatsAppChatId(phone)) {
        return sendJson(res, 400, { ok: false, error: 'Provide a valid WhatsApp phone number with country code.' });
      }

      const runDate = new Date(runAtRaw);
      if (Number.isNaN(runDate.getTime()) || runDate.getTime() <= Date.now()) {
        return sendJson(res, 400, { ok: false, error: 'runAt must be a valid future date and time.' });
      }

      const job = {
        id: `JOB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        patientName,
        room,
        phone,
        subject,
        message,
        runAt: runDate.toISOString(),
        status: 'scheduled',
        createdAt: new Date().toISOString(),
        executedAt: null,
        error: null
      };

      await mutateJobs(jobs => {
        jobs.unshift(job);
        return { jobs, payload: job };
      });

      const registered = registerJobTimer(job);
      if (!registered) {
        return sendJson(res, 500, { ok: false, error: 'Failed to register timer for job.' });
      }

      return sendJson(res, 201, { ok: true, waReady, job });
    }

    // 3. GET /api/jobs — Return live WhatsApp/Alexa status + all persisted jobs
    if (reqPath === '/api/jobs' && req.method === 'GET') {
      const jobs = await readJobs();
      return sendJson(res, 200, {
        ok: true,
        waReady,
        waStatus,
        alexaConfigured: isAlexaConfigured(),
        jobs
      });
    }

    // 4. DELETE /api/jobs/:id — Cancel active timer in memory & mark cancelled in jobs.json
    if (reqPath.startsWith('/api/jobs/') && req.method === 'DELETE') {
      const jobId = decodeURIComponent(reqPath.slice('/api/jobs/'.length)).trim();
      if (!jobId) {
        return sendJson(res, 400, { ok: false, error: 'Job ID is required.' });
      }

      cancelTimerInMemory(jobId);

      const updatedJob = await mutateJobs(jobs => {
        const target = jobs.find(j => j.id === jobId);
        if (!target) return { jobs, payload: null };
        if (target.status === 'scheduled') {
          target.status = 'cancelled';
          target.executedAt = new Date().toISOString();
          target.error = null;
        }
        return { jobs, payload: target };
      });

      if (!updatedJob) {
        return sendJson(res, 404, { ok: false, error: 'Scheduled job not found.' });
      }

      return sendJson(res, 200, { ok: true, job: updatedJob });
    }

    if (!reqPath.startsWith('/api/') && (req.method === 'GET' || req.method === 'HEAD')) {
      return await serveStaticFile(reqPath, res);
    }

    sendJson(res, 404, { ok: false, error: 'Endpoint not found.' });
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err?.message || 'Request failed.' });
  }
});

await restoreScheduledJobs();

server.listen(PORT, () => {
  console.log(`HealthSakhi Background WhatsApp Notifier & Scheduler running at http://localhost:${PORT}`);
});

async function shutdown() {
  console.log('\n[Server] Shutting down gracefully...');
  await schedule.gracefulShutdown();
  try {
    await waClient.destroy();
  } catch {
    // ignore cleanup error
  }
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
