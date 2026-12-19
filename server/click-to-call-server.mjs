import http from 'node:http';

/**
 * HealthSakhi AI — Click-to-Call Telephony Bridge Server (Zero Dependencies, Node 18+)
 *
 * Initiates a two-leg call bridge from your desk number (default: +918299529290)
 * to a target phone number via Exotel or Twilio without exposing API keys in the browser.
 *
 * Environment variables:
 *   PORT=3001
 *   ALLOWED_ORIGIN=*
 *   DESK_NUMBER=+918299529290
 *   BRIDGE_AUTH_TOKEN=                 (optional Bearer token checked on POST /api/click-to-call)
 *   TELEPHONY_PROVIDER=exotel          (exotel | twilio)
 *
 *   For Exotel (India):
 *     EXOTEL_SID=your_account_sid
 *     EXOTEL_API_KEY=your_api_key
 *     EXOTEL_API_TOKEN=your_api_token
 *     EXOTEL_CALLER_ID=your_exophone   (e.g. 080XXXXXXXX)
 *     EXOTEL_SUBDOMAIN=api.exotel.com  (or api.in.exotel.com)
 *
 *   For Twilio:
 *     TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxx
 *     TWILIO_AUTH_TOKEN=your_auth_token
 *     TWILIO_CALLER_ID=+1XXXXXXXXXX    (verified Twilio caller ID)
 */

const PORT = Number(process.env.PORT || 3001);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const DEFAULT_FROM = process.env.DESK_NUMBER || '+918299529290';
const PROVIDER = (process.env.TELEPHONY_PROVIDER || '').toLowerCase();
const BRIDGE_AUTH_TOKEN = process.env.BRIDGE_AUTH_TOKEN || '';

function normalizePhone(raw) {
  const cleaned = String(raw || '').trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;
  if (/^[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned}`;
  if (/^0[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(cleaned)) return `+${cleaned}`;
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) return cleaned;
  return null;
}

function escapeXml(value) {
  return String(value).replace(/[<>&'"]/g, ch => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;'
  }[ch]));
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, limitBytes = 16384) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error('Request body too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });
    req.on('error', reject);
  });
}

async function connectViaExotel({ from, to }) {
  const sid = process.env.EXOTEL_SID;
  const apiKey = process.env.EXOTEL_API_KEY;
  const apiToken = process.env.EXOTEL_API_TOKEN;
  const callerId = process.env.EXOTEL_CALLER_ID;
  const subdomain = process.env.EXOTEL_SUBDOMAIN || 'api.exotel.com';

  if (!sid || !apiKey || !apiToken || !callerId) {
    throw new Error('Missing Exotel credentials (EXOTEL_SID, EXOTEL_API_KEY, EXOTEL_API_TOKEN, EXOTEL_CALLER_ID).');
  }

  const auth = Buffer.from(`${apiKey}:${apiToken}`).toString('base64');
  const form = new URLSearchParams({
    From: from,
    To: to,
    CallerId: callerId
  });

  const url = `https://${subdomain}/v1/Accounts/${encodeURIComponent(sid)}/Calls/connect.json`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: form.toString()
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.RestException?.Message || `Exotel API error (${resp.status})`);
  }

  return {
    provider: 'exotel',
    callSid: data?.Call?.Sid || null,
    status: data?.Call?.Status || 'queued'
  };
}

async function connectViaTwilio({ from, to }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const callerId = process.env.TWILIO_CALLER_ID;

  if (!sid || !token || !callerId) {
    throw new Error('Missing Twilio credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_CALLER_ID).');
  }

  // Twilio dials `from` (your desk phone +918299529290) first and bridges to `to` once answered.
  const twiml = `<Response><Dial callerId="${escapeXml(callerId)}">${escapeXml(to)}</Dial></Response>`;
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const form = new URLSearchParams({
    To: from,
    From: callerId,
    Twiml: twiml
  });

  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Calls.json`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: form.toString()
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.message || `Twilio API error (${resp.status})`);
  }

  return {
    provider: 'twilio',
    callSid: data?.sid || null,
    status: data?.status || 'queued'
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end();
    return;
  }

  const reqPath = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && reqPath === '/health') {
    sendJson(res, 200, {
      ok: true,
      provider: PROVIDER || 'unconfigured',
      fromNumber: DEFAULT_FROM
    });
    return;
  }

  if (req.method === 'POST' && reqPath === '/api/click-to-call') {
    if (BRIDGE_AUTH_TOKEN) {
      const authHeader = req.headers.authorization || '';
      if (authHeader !== `Bearer ${BRIDGE_AUTH_TOKEN}`) {
        sendJson(res, 401, { ok: false, error: 'Unauthorized request.' });
        return;
      }
    }

    try {
      const body = await readJsonBody(req);
      const from = normalizePhone(body.from || DEFAULT_FROM);
      const to = normalizePhone(body.to);

      if (!from || !to) {
        sendJson(res, 400, { ok: false, error: 'Valid E.164 "from" and "to" phone numbers are required.' });
        return;
      }

      if (from === to) {
        sendJson(res, 400, { ok: false, error: 'Source and target phone numbers must be different.' });
        return;
      }

      let result;
      if (PROVIDER === 'exotel') {
        result = await connectViaExotel({ from, to });
      } else if (PROVIDER === 'twilio') {
        result = await connectViaTwilio({ from, to });
      } else {
        sendJson(res, 503, {
          ok: false,
          error: 'Set TELEPHONY_PROVIDER=exotel or TELEPHONY_PROVIDER=twilio with provider credentials in environment variables.'
        });
        return;
      }

      sendJson(res, 200, {
        ok: true,
        from,
        to,
        ...result
      });
    } catch (err) {
      sendJson(res, 500, {
        ok: false,
        error: err?.message || 'Failed to initiate Click-to-Call bridge.'
      });
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`HealthSakhi Click-to-Call bridge listening on http://localhost:${PORT}`);
});
