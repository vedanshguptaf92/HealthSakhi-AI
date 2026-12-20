import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

/**
 * HealthSakhi AI — Receptionist, Patient Care & Multi-Channel Notifier Backend
 * Zero external dependencies (Node.js 18+)
 *
 * Serves both the static HealthSakhi AI web app and the REST API:
 *   - Role-based Authentication (Patient Portal + Administrative/Receptionist Portal)
 *   - Patient Registry (details, illnesses/diagnosis, allergies, medications)
 *   - Bed & Room Management (General Ward, Semi-Private, Private Room, ICU)
 *   - Doctor Roster & Appointments (admin-booked + patient-booked)
 *   - Patient Inquiries & Nurse Call Alerts (live desk queue)
 *   - One-Click Phone (Voice/SMS) & WhatsApp Notifier (Twilio / Exotel / Meta WhatsApp Cloud + deep-link fallback)
 *   - Click-to-Call Telephony Bridge (/api/click-to-call)
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'hospital-db.json');

const PORT = Number(process.env.PORT || 3001);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const DEFAULT_DESK_NUMBER = process.env.DESK_NUMBER || '+918299529290';
const PROVIDER = (process.env.TELEPHONY_PROVIDER || '').toLowerCase();
const ALEXA_SKILL_ID = (process.env.ALEXA_SKILL_ID || '').trim();
const ALEXA_REQUIRE_SIGNATURE = process.env.ALEXA_REQUIRE_SIGNATURE === 'true';
const ALEXA_DEV_OPEN = process.env.ALEXA_DEV_OPEN === 'true';
const AUTH_SECRET = process.env.AUTH_SECRET || crypto.createHash('sha256').update(`healthsakhi-${ROOT_DIR}`).digest('hex');

const ADMIN_ACCOUNTS = [
  {
    username: (process.env.ADMIN_USER || 'admin').toLowerCase(),
    password: process.env.ADMIN_PASS || 'HealthSakhi@2026',
    name: 'Chief Reception Desk',
    title: 'Hospital Administrator'
  },
  {
    username: 'reception',
    password: process.env.RECEPTION_PASS || '1234',
    name: 'Front Desk Reception',
    title: 'Receptionist'
  }
];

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

const emergencyGeoCache = new Map();
const alexaCertCache = new Map();
const EMERGENCY_CACHE_TTL_MS = 5 * 60 * 1000;
const OSM_USER_AGENT = 'HealthSakhi-AI/1.0 (Emergency Care Locator)';

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function setEmergencyCache(key, value) {
  if (emergencyGeoCache.size >= 80) {
    const oldest = emergencyGeoCache.keys().next().value;
    if (oldest) emergencyGeoCache.delete(oldest);
  }
  emergencyGeoCache.set(key, { ts: Date.now(), value });
}

function getEmergencyCache(key) {
  const hit = emergencyGeoCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.ts > EMERGENCY_CACHE_TTL_MS) {
    emergencyGeoCache.delete(key);
    return null;
  }
  return hit.value;
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...options, signal: controller.signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

function normalizeOsmHospitals(elements, originLat, originLon) {
  const list = [];
  for (const el of Array.isArray(elements) ? elements : []) {
    const lat = Number(el.lat ?? el.center?.lat);
    const lon = Number(el.lon ?? el.center?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const tags = el.tags || {};
    const nameEn = String(tags['name:en'] || tags.name || '').trim();
    const nameHi = String(tags['name:hi'] || '').trim();
    const primaryName = nameEn || nameHi;
    if (!primaryName) continue;

    const kind = (tags.amenity === 'hospital' || tags.healthcare === 'hospital') ? 'hospital' : 'clinic';
    const rawPhone = String(tags['contact:phone'] || tags.phone || tags['contact:mobile'] || tags.mobile || tags['phone:emergency'] || '').trim();
    const phone = rawPhone.split(/[;,/]/)[0].trim();
    const addrParts = [
      tags['addr:housenumber'],
      tags['addr:street'],
      tags['addr:suburb'] || tags['addr:neighbourhood'] || tags['addr:locality'],
      tags['addr:city'] || tags['addr:town'] || tags['addr:district'],
      tags['addr:postcode']
    ].map(v => String(v || '').trim()).filter(Boolean);
    const address = String(tags['addr:full'] || addrParts.join(', ')).trim();
    const openingHours = String(tags.opening_hours || '').trim();
    const specialty = String(tags['healthcare:speciality'] || '').replace(/;/g, ', ').trim();
    const hasEmergency = tags.emergency === 'yes' || /emergency|trauma|casualty|24.?7/i.test(`${primaryName} ${openingHours} ${specialty}`);
    const is24x7 = openingHours === '24/7' || /24\s*\/\s*7|24\s*hours|24x7/i.test(openingHours);
    const operatorType = String(tags['operator:type'] || '').toLowerCase();

    list.push({
      id: `${el.type || 'node'}-${el.id}`,
      name: primaryName,
      nameHi,
      kind,
      lat,
      lon,
      distanceKm: haversineKm(originLat, originLon, lat, lon),
      phone,
      address,
      openingHours,
      specialty,
      hasEmergency,
      is24x7,
      operatorType,
      wheelchair: tags.wheelchair === 'yes'
    });
  }

  list.sort((a, b) => {
    const diff = a.distanceKm - b.distanceKm;
    if (Math.abs(diff) < 0.05 && a.kind !== b.kind) return a.kind === 'hospital' ? -1 : 1;
    return diff;
  });

  const deduped = [];
  for (const item of list) {
    const normName = item.name.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, '');
    const dup = deduped.find(existing => {
      const exNorm = existing.name.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, '');
      return exNorm && normName && exNorm === normName && haversineKm(existing.lat, existing.lon, item.lat, item.lon) < 0.25;
    });
    if (dup) {
      if (!dup.phone && item.phone) dup.phone = item.phone;
      if (!dup.address && item.address) dup.address = item.address;
      if (!dup.hasEmergency && item.hasEmergency) dup.hasEmergency = true;
      if (dup.kind !== 'hospital' && item.kind === 'hospital') dup.kind = 'hospital';
      continue;
    }
    deduped.push(item);
    if (deduped.length >= 30) break;
  }
  return deduped;
}

async function queryNearbyHospitalsOverpass(lat, lon, radiusMeters) {
  const radius = Math.min(Math.max(Number(radiusMeters) || 5000, 1000), 25000);
  const cacheKey = `hosp:${lat.toFixed(3)}:${lon.toFixed(3)}:${radius}`;
  const cached = getEmergencyCache(cacheKey);
  if (cached) return cached;

  const query = `[out:json][timeout:12];(node["amenity"="hospital"](around:${radius},${lat},${lon});way["amenity"="hospital"](around:${radius},${lat},${lon});relation["amenity"="hospital"](around:${radius},${lat},${lon});node["healthcare"="hospital"](around:${radius},${lat},${lon});way["healthcare"="hospital"](around:${radius},${lat},${lon});node["amenity"="clinic"](around:${radius},${lat},${lon});way["amenity"="clinic"](around:${radius},${lat},${lon}););out center tags 90;`;
  const mirrors = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
  ];

  let lastErr = null;
  for (const endpoint of mirrors) {
    try {
      const json = await fetchJsonWithTimeout(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': OSM_USER_AGENT
        },
        body: `data=${encodeURIComponent(query)}`
      }, 9000);
      const items = normalizeOsmHospitals(json?.elements, lat, lon);
      setEmergencyCache(cacheKey, items);
      return items;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Hospital map lookup unavailable.');
}

async function geocodePlaceServer({ q = '', lat = null, lon = null }) {
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    const cacheKey = `rev:${lat.toFixed(3)}:${lon.toFixed(3)}`;
    const cached = getEmergencyCache(cacheKey);
    if (cached) return cached;
    try {
      const nom = await fetchJsonWithTimeout(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=14`,
        { headers: { 'User-Agent': OSM_USER_AGENT, 'Accept-Language': 'en' } },
        5000
      );
      const addr = nom?.address || {};
      const label = [addr.suburb || addr.neighbourhood || addr.town || addr.village || addr.city_district, addr.city || addr.state_district || addr.state].filter(Boolean).slice(0, 2).join(', ') || nom?.display_name || '';
      const result = { lat, lon, label };
      setEmergencyCache(cacheKey, result);
      return result;
    } catch {
      return { lat, lon, label: '' };
    }
  }

  const trimmed = String(q || '').trim();
  if (!trimmed) throw new Error('Location query is required.');
  const cacheKey = `fwd:${trimmed.toLowerCase()}`;
  const cached = getEmergencyCache(cacheKey);
  if (cached) return cached;

  try {
    const nomList = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&q=${encodeURIComponent(trimmed)}`,
      { headers: { 'User-Agent': OSM_USER_AGENT, 'Accept-Language': 'en' } },
      6000
    );
    if (Array.isArray(nomList) && nomList[0]) {
      const hit = nomList[0];
      const result = {
        lat: Number(hit.lat),
        lon: Number(hit.lon),
        label: String(hit.display_name || trimmed).split(',').slice(0, 3).join(', ').trim()
      };
      setEmergencyCache(cacheKey, result);
      return result;
    }
  } catch {
    // Fallback to Photon
  }

  const photon = await fetchJsonWithTimeout(
    `https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}&limit=1&lat=22.5&lon=79.0`,
    { headers: { 'User-Agent': OSM_USER_AGENT } },
    6000
  );
  const feat = photon?.features?.[0];
  if (feat?.geometry?.coordinates) {
    const [pLon, pLat] = feat.geometry.coordinates;
    const p = feat.properties || {};
    const label = [p.name, p.city || p.district || p.county, p.state].filter(Boolean).slice(0, 3).join(', ') || trimmed;
    const result = { lat: Number(pLat), lon: Number(pLon), label };
    setEmergencyCache(cacheKey, result);
    return result;
  }
  throw new Error('Location not found.');
}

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

function makeId(prefix = 'ID') {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function signToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url');
  if (sig !== expected) return null;
  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (data.exp && Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function getInitialDb() {
  const today = new Date().toISOString().slice(0, 10);
  return {
    doctors: [
      { id: 'DOC-1', name: 'Dr. Ananya Verma', specialty: 'General Medicine', room: 'OPD 102', schedule: '09:00 AM - 02:00 PM', phone: '+918299529290' },
      { id: 'DOC-2', name: 'Dr. Rajeshwar Rao', specialty: 'Cardiology & Vitals', room: 'OPD 204', schedule: '10:30 AM - 04:00 PM', phone: '+918299529290' },
      { id: 'DOC-3', name: 'Dr. Meera Nair', specialty: 'Pediatrics & Care', room: 'OPD 108', schedule: '09:30 AM - 03:30 PM', phone: '+918299529290' },
      { id: 'DOC-4', name: 'Dr. Vikram Sethi', specialty: 'Orthopedics', room: 'OPD 210', schedule: '11:00 AM - 05:00 PM', phone: '+918299529290' }
    ],
    beds: [
      { id: 'BED-101', ward: 'General Ward A', room: 'Ward A', bedNumber: 'Bed 101', type: 'General', status: 'occupied', patientId: 'PT-1001', notes: 'Oxygen support standby' },
      { id: 'BED-102', ward: 'General Ward A', room: 'Ward A', bedNumber: 'Bed 102', type: 'General', status: 'available', patientId: null, notes: '' },
      { id: 'BED-103', ward: 'General Ward A', room: 'Ward A', bedNumber: 'Bed 103', type: 'General', status: 'available', patientId: null, notes: '' },
      { id: 'BED-201', ward: 'Semi-Private', room: 'Room 201', bedNumber: 'Bed A', type: 'Semi-Private', status: 'occupied', patientId: 'PT-1002', notes: 'Post-fever monitoring' },
      { id: 'BED-202', ward: 'Semi-Private', room: 'Room 201', bedNumber: 'Bed B', type: 'Semi-Private', status: 'cleaning', patientId: null, notes: 'Sanitization in progress' },
      { id: 'BED-301', ward: 'Private Suite', room: 'Room 301', bedNumber: 'Suite 1', type: 'Private', status: 'occupied', patientId: 'PT-1003', notes: 'Quiet care requested' },
      { id: 'BED-302', ward: 'Private Suite', room: 'Room 302', bedNumber: 'Suite 2', type: 'Private', status: 'available', patientId: null, notes: '' },
      { id: 'BED-ICU1', ward: 'ICU Care', room: 'ICU Bay 1', bedNumber: 'ICU-01', type: 'ICU', status: 'available', patientId: null, notes: 'Ventilator & monitor ready' }
    ],
    patients: [
      {
        id: 'PT-1001',
        name: 'Aarav Sharma',
        age: 34,
        gender: 'Male',
        bloodGroup: 'B+',
        phone: '+919876543210',
        whatsapp: '+919876543210',
        emergencyContact: '+919811112233',
        pin: '1234',
        ills: 'High viral fever & dehydration',
        diagnosisNotes: 'IV fluids + fever chart every 4 hours. Hydration monitoring.',
        allergies: 'None reported',
        medicines: 'Paracetamol 500mg (SOS / 8h), ORS Sachet (Morning & Evening)',
        doctorId: 'DOC-1',
        doctorName: 'Dr. Ananya Verma',
        admissionType: 'admitted',
        bedId: 'BED-101',
        wardRoom: 'General Ward A · Bed 101',
        admittedAt: today,
        updatedAt: new Date().toISOString()
      },
      {
        id: 'PT-1002',
        name: 'Priya Deshmukh',
        age: 29,
        gender: 'Female',
        bloodGroup: 'O+',
        phone: '+919822334455',
        whatsapp: '+919822334455',
        emergencyContact: '+919822001122',
        pin: '1234',
        ills: 'Migraine & elevated blood pressure',
        diagnosisNotes: 'BP checkup twice daily. Rest in quiet room.',
        allergies: 'Sulfa drugs',
        medicines: 'Prescribed BP tab (08:00 AM), Vitamin B-Complex (After lunch)',
        doctorId: 'DOC-2',
        doctorName: 'Dr. Rajeshwar Rao',
        admissionType: 'admitted',
        bedId: 'BED-201',
        wardRoom: 'Semi-Private · Room 201 · Bed A',
        admittedAt: today,
        updatedAt: new Date().toISOString()
      },
      {
        id: 'PT-1003',
        name: 'Rohan Kulkarni',
        age: 52,
        gender: 'Male',
        bloodGroup: 'A+',
        phone: '+919811223344',
        whatsapp: '+919811223344',
        emergencyContact: '+919811229900',
        pin: '1234',
        ills: 'Knee recovery & physiotherapy',
        diagnosisNotes: 'Scheduled for discharge review tomorrow morning.',
        allergies: 'None',
        medicines: 'Calcium + D3 (09:00 AM), Evening pain relief gel',
        doctorId: 'DOC-4',
        doctorName: 'Dr. Vikram Sethi',
        admissionType: 'admitted',
        bedId: 'BED-301',
        wardRoom: 'Private Suite · Room 301',
        admittedAt: today,
        updatedAt: new Date().toISOString()
      }
    ],
    appointments: [
      {
        id: 'APT-2001',
        patientId: 'PT-1001',
        patientName: 'Aarav Sharma',
        patientPhone: '+919876543210',
        doctorId: 'DOC-1',
        doctorName: 'Dr. Ananya Verma',
        department: 'General Medicine',
        date: today,
        time: '11:30',
        reason: 'Morning fever & hydration follow-up round',
        status: 'confirmed',
        bookedBy: 'admin',
        createdAt: new Date().toISOString()
      },
      {
        id: 'APT-2002',
        patientId: 'PT-1002',
        patientName: 'Priya Deshmukh',
        patientPhone: '+919822334455',
        doctorId: 'DOC-2',
        doctorName: 'Dr. Rajeshwar Rao',
        department: 'Cardiology & Vitals',
        date: today,
        time: '15:00',
        reason: 'BP monitoring & ECG review',
        status: 'pending',
        bookedBy: 'patient',
        createdAt: new Date().toISOString()
      }
    ],
    inquiries: [
      {
        id: 'INQ-3001',
        patientId: 'PT-1001',
        patientName: 'Aarav Sharma',
        patientPhone: '+919876543210',
        wardRoom: 'General Ward A · Bed 101',
        category: 'Reports & Diet',
        subject: 'Blood test report timing',
        message: 'Could reception confirm when the morning CBC lab report will arrive?',
        status: 'open',
        reply: '',
        createdAt: new Date().toISOString()
      }
    ],
    nurseCalls: [
      {
        id: 'NRS-4001',
        patientId: 'PT-1002',
        patientName: 'Priya Deshmukh',
        patientPhone: '+919822334455',
        wardRoom: 'Semi-Private · Room 201 · Bed A',
        requestType: 'Medicine / IV Help',
        urgency: 'normal',
        note: 'Need fresh drinking water and evening vitals check.',
        status: 'requested',
        createdAt: new Date().toISOString()
      }
    ],
    notifications: [
      {
        id: 'NTF-5001',
        patientId: 'PT-1001',
        patientName: 'Aarav Sharma',
        phone: '+919876543210',
        whatsapp: '+919876543210',
        category: 'medicine',
        channel: 'both',
        title: 'Morning Medicine & ORS Reminder',
        message: 'Namaste Aarav Sharma, please take your prescribed Paracetamol 500mg & ORS hydration sip as scheduled.',
        status: 'logged',
        providerResult: 'Seeded initial alert',
        createdAt: new Date().toISOString()
      }
    ]
  };
}

let dbWriteChain = Promise.resolve();

async function ensureDb() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    const seed = getInitialDb();
    await fs.writeFile(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
}

async function readDb() {
  return ensureDb();
}

function writeDb(mutator) {
  dbWriteChain = dbWriteChain.then(async () => {
    const db = await ensureDb();
    const updated = (await mutator(db)) || db;
    await fs.writeFile(DB_FILE, JSON.stringify(updated, null, 2), 'utf8');
    return updated;
  });
  return dbWriteChain;
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(payload));
}

function readRawBody(req, limitBytes = 131072) {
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
      const rawBuffer = Buffer.concat(chunks);
      const text = rawBuffer.toString('utf8');
      try {
        resolve({ rawBuffer, json: text ? JSON.parse(text) : {} });
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });
    req.on('error', reject);
  });
}

async function readJsonBody(req, limitBytes = 65536) {
  const { json } = await readRawBody(req, limitBytes);
  return json;
}

function computeHospitalStats(db) {
  const patients = Array.isArray(db?.patients) ? db.patients : [];
  const beds = Array.isArray(db?.beds) ? db.beds : [];
  const appointments = Array.isArray(db?.appointments) ? db.appointments : [];
  const nurseCalls = Array.isArray(db?.nurseCalls) ? db.nurseCalls : [];
  const inquiries = Array.isArray(db?.inquiries) ? db.inquiries : [];

  const admittedCount = patients.filter(p => p.admissionType === 'admitted').length;
  const opdCount = patients.filter(p => p.admissionType === 'opd').length;
  const dischargedCount = patients.filter(p => p.admissionType === 'discharged').length;

  return {
    totalPatients: patients.length,
    admittedCount,
    opdCount,
    dischargedCount,
    activePatients: admittedCount + opdCount,
    totalBeds: beds.length,
    occupiedBeds: beds.filter(b => b.status === 'occupied').length,
    availableBeds: beds.filter(b => b.status === 'available').length,
    cleaningBeds: beds.filter(b => b.status === 'cleaning').length,
    activeNurseCalls: nurseCalls.filter(n => n.status !== 'resolved').length,
    urgentNurseCalls: nurseCalls.filter(n => n.status !== 'resolved' && n.urgency === 'urgent').length,
    pendingAppointments: appointments.filter(a => a.status === 'pending').length,
    confirmedAppointments: appointments.filter(a => a.status === 'confirmed').length,
    openInquiries: inquiries.filter(i => i.status !== 'resolved').length
  };
}

function detectAlexaIntentFromText(query, db, preferredLocale = '') {
  const raw = String(query || '').trim();
  const lower = raw.toLowerCase();
  const hasDevanagari = /[\u0900-\u097F]/.test(raw);
  const hasHinglish = /\b(kitne|kitna|kitena|mere|paas|pas|abhi|is time|ise time|batao|batai|khali|khaali|mareez|mariz|pasent|pesent|bharti|kul|aaj|koi)\b/i.test(lower);
  const locale = (hasDevanagari || hasHinglish || preferredLocale.startsWith('hi')) ? 'hi-IN' : 'en-IN';

  const matchedPatient = (db?.patients || []).find(p => {
    const name = String(p.name || '').trim().toLowerCase();
    const id = String(p.id || '').trim().toLowerCase();
    if (!name && !id) return false;
    return (id && lower.includes(id)) || (name && name.split(/\s+/).some(part => part.length > 2 && lower.includes(part)));
  }) || null;

  let intentName = 'GetPatientCountIntent';
  if (/\b(help|kya kar|what can you do|commands|madad)\b/i.test(lower) || /मदद|क्या कर/.test(raw)) {
    intentName = 'AMAZON.HelpIntent';
  } else if (/\b(bed|beds|room|rooms|ward|icu|khali|khaali|empty|available)\b/i.test(lower) || /बेड|रूम|खाली/.test(raw)) {
    intentName = 'GetBedStatusIntent';
  } else if (/\b(nurse|call|urgent|inquiry|inquiries|query|alert)\b/i.test(lower) || /नर्स|कॉल|पूछताछ|अलर्ट/.test(raw)) {
    intentName = 'GetNurseCallStatusIntent';
  } else if (/\b(appointment|appointments|doctor|opd round|schedule)\b/i.test(lower) || /अपॉइंटमेंट|डॉक्टर/.test(raw)) {
    intentName = 'GetAppointmentStatusIntent';
  } else if (/\b(summary|overview|hospital status|full report|sab batao|haal)\b/i.test(lower) || /पूरा स्टेटस|रिपोर्ट/.test(raw)) {
    intentName = 'GetHospitalSummaryIntent';
  } else if (matchedPatient && !/\b(kitne|kitna|kitena|how many|count|total|kul)\b/i.test(lower) && !/कितने|कुल/.test(raw)) {
    intentName = 'GetPatientLookupIntent';
  }

  return { intentName, locale, matchedPatient };
}

function buildAlexaResponse({ intentName, locale = 'en-IN', db, matchedPatient = null, isLaunch = false }) {
  const stats = computeHospitalStats(db);
  const isHi = String(locale).toLowerCase().startsWith('hi');
  let speech = '';
  let cardTitle = isHi ? 'HealthSakhi Alexa डेस्क' : 'HealthSakhi Alexa Desk';
  let shouldEndSession = false;

  if (isLaunch) {
    speech = isHi
      ? `नमस्ते! HealthSakhi Alexa में आपका स्वागत है। इस समय आपके पास कुल ${stats.activePatients} सक्रिय मरीज़ हैं — ${stats.admittedCount} भर्ती और ${stats.opdCount} OPD में। ${stats.availableBeds} बेड खाली हैं। आप मरीज़ों, बेड, या अपॉइंटमेंट के बारे में पूछ सकते हैं।`
      : `Welcome to HealthSakhi Alexa Desk. Right now you have ${stats.activePatients} active patients: ${stats.admittedCount} admitted and ${stats.opdCount} in OPD, with ${stats.availableBeds} beds available. Ask me about patients, beds, appointments, or nurse calls.`;
  } else if (intentName === 'GetPatientLookupIntent' && matchedPatient) {
    speech = isHi
      ? `${matchedPatient.name} (${matchedPatient.id}) की स्थिति ${matchedPatient.admissionType} है। रूम या वार्ड: ${matchedPatient.wardRoom || 'OPD'}। डॉक्टर: ${matchedPatient.doctorName || 'Duty Doctor'}। समस्या: ${matchedPatient.ills || 'सामान्य जांच'}।`
      : `${matchedPatient.name} (${matchedPatient.id}) is currently ${matchedPatient.admissionType} at ${matchedPatient.wardRoom || 'OPD'} under ${matchedPatient.doctorName || 'Duty Doctor'}. Focus: ${matchedPatient.ills || 'General care'}.`;
    cardTitle = matchedPatient.name;
  } else if (intentName === 'GetBedStatusIntent') {
    speech = isHi
      ? `अभी कुल ${stats.totalBeds} बेड में से ${stats.availableBeds} बेड खाली हैं, ${stats.occupiedBeds} बेड भरे हुए हैं, और ${stats.cleaningBeds} बेड सफाई में हैं।`
      : `Out of ${stats.totalBeds} total beds, ${stats.availableBeds} are available right now, ${stats.occupiedBeds} are occupied, and ${stats.cleaningBeds} are under cleaning.`;
    cardTitle = isHi ? 'बेड और वार्ड स्थिति' : 'Bed & Ward Status';
  } else if (intentName === 'GetAppointmentStatusIntent') {
    const totalApts = stats.confirmedAppointments + stats.pendingAppointments;
    speech = isHi
      ? `अभी कुल ${totalApts} सक्रिय अपॉइंटमेंट हैं — ${stats.confirmedAppointments} कन्फर्म और ${stats.pendingAppointments} पेंडिंग हैं।`
      : `You have ${totalApts} active doctor appointments: ${stats.confirmedAppointments} confirmed and ${stats.pendingAppointments} pending confirmation.`;
    cardTitle = isHi ? 'डॉक्टर अपॉइंटमेंट' : 'Doctor Appointments';
  } else if (intentName === 'GetNurseCallStatusIntent') {
    speech = isHi
      ? `इस समय ${stats.activeNurseCalls} सक्रिय नर्स कॉल${stats.urgentNurseCalls ? ` (जिनमें ${stats.urgentNurseCalls} अर्जेंट हैं)` : ''} और ${stats.openInquiries} खुले मरीज़ सवाल हैं।`
      : `There are ${stats.activeNurseCalls} active nurse calls${stats.urgentNurseCalls ? ` (${stats.urgentNurseCalls} urgent)` : ''} and ${stats.openInquiries} open patient inquiries.`;
    cardTitle = isHi ? 'नर्स कॉल व अलर्ट' : 'Nurse Calls & Alerts';
  } else if (intentName === 'GetHospitalSummaryIntent') {
    speech = isHi
      ? `HealthSakhi का पूरा स्टेटस: अभी ${stats.activePatients} सक्रिय मरीज़ हैं (${stats.admittedCount} भर्ती, ${stats.opdCount} OPD), कुल ${stats.totalPatients} रिकॉर्ड दर्ज हैं। ${stats.totalBeds} में से ${stats.availableBeds} बेड खाली हैं, ${stats.confirmedAppointments + stats.pendingAppointments} अपॉइंटमेंट हैं, और ${stats.activeNurseCalls} नर्स कॉल सक्रिय हैं।`
      : `HealthSakhi summary: ${stats.activePatients} active patients (${stats.admittedCount} admitted, ${stats.opdCount} OPD, ${stats.totalPatients} total records). ${stats.availableBeds} of ${stats.totalBeds} beds are free, ${stats.confirmedAppointments + stats.pendingAppointments} appointments are active, and ${stats.activeNurseCalls} nurse calls are open.`;
  } else if (intentName === 'AMAZON.HelpIntent') {
    speech = isHi
      ? `आप पूछ सकते हैं: इस टाइम मेरे पास कितने पेशेंट हैं, कितने बेड खाली हैं, आज कितने अपॉइंटमेंट हैं, या कोई नर्स कॉल है क्या?`
      : `You can ask: How many patients do I have right now, how many beds are available, pending appointments, or active nurse calls.`;
  } else if (intentName === 'AMAZON.CancelIntent' || intentName === 'AMAZON.StopIntent') {
    speech = isHi ? 'ठीक है, HealthSakhi Alexa बंद कर रहा हूँ। धन्यवाद!' : 'Okay, closing HealthSakhi Alexa Desk. Goodbye!';
    shouldEndSession = true;
  } else {
    // Default & GetPatientCountIntent
    if (stats.activePatients === 0) {
      speech = isHi
        ? `इस समय आपके पास कोई सक्रिय मरीज़ नहीं है। कुल ${stats.totalPatients} रिकॉर्ड में से सभी डिस्चार्ज हैं, और ${stats.availableBeds} बेड खाली हैं।`
        : `Right now you have no active patients. All ${stats.availableBeds} of ${stats.totalBeds} beds are available.`;
    } else {
      speech = isHi
        ? `इस समय आपके पास कुल ${stats.activePatients} सक्रिय मरीज़ हैं — ${stats.admittedCount} भर्ती और ${stats.opdCount} OPD में। कुल ${stats.totalBeds} में से ${stats.availableBeds} बेड खाली हैं, और ${stats.activeNurseCalls} सक्रिय नर्स कॉल है।`
        : `Right now you have ${stats.activePatients} active patients: ${stats.admittedCount} admitted and ${stats.opdCount} in OPD. ${stats.availableBeds} of ${stats.totalBeds} beds are available, with ${stats.activeNurseCalls} active nurse calls.`;
    }
    cardTitle = isHi ? 'लाइव मरीज़ संख्या' : 'Live Patient Count';
  }

  const alexaPayload = {
    version: '1.0',
    sessionAttributes: { lastIntent: intentName },
    response: {
      outputSpeech: { type: 'PlainText', text: speech },
      card: { type: 'Simple', title: cardTitle, content: speech },
      reprompt: shouldEndSession
        ? undefined
        : {
            outputSpeech: {
              type: 'PlainText',
              text: isHi ? 'क्या आप बेड या अपॉइंटमेंट के बारे में भी जानना चाहेंगे?' : 'Would you like to check beds or appointments as well?'
            }
          },
      shouldEndSession
    }
  };

  return { intentName, locale, speech, cardTitle, stats, alexaPayload };
}

async function verifyAlexaRequest(req, rawBuffer, body) {
  const certUrlStr = String(req.headers['signaturecertchainurl'] || '');
  const sig256 = req.headers['signature-256'];
  const sig1 = req.headers['signature'];
  const signatureB64 = String(sig256 || sig1 || '');
  const alg = sig256 ? 'RSA-SHA256' : 'RSA-SHA1';

  if (!certUrlStr || !signatureB64) {
    throw new Error('Missing Alexa signature headers.');
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(certUrlStr);
  } catch {
    throw new Error('Invalid SignatureCertChainUrl.');
  }
  const normalizedPath = path.posix.normalize(parsedUrl.pathname);
  if (
    parsedUrl.protocol !== 'https:' ||
    parsedUrl.hostname.toLowerCase() !== 's3.amazonaws.com' ||
    (parsedUrl.port !== '' && parsedUrl.port !== '443') ||
    !normalizedPath.startsWith('/echo.api/')
  ) {
    throw new Error('Untrusted Alexa certificate URL.');
  }

  const ts = Date.parse(body?.request?.timestamp || '');
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 150000) {
    throw new Error('Expired or invalid Alexa request timestamp.');
  }

  const appId = body?.session?.application?.applicationId || body?.context?.System?.application?.applicationId || '';
  if (ALEXA_SKILL_ID && appId !== ALEXA_SKILL_ID) {
    throw new Error('Alexa Skill ID mismatch.');
  }

  let pem = alexaCertCache.get(certUrlStr);
  if (!pem) {
    const resp = await fetch(certUrlStr);
    if (!resp.ok) throw new Error('Unable to fetch Alexa signing certificate.');
    pem = await resp.text();
    alexaCertCache.set(certUrlStr, pem);
  }

  const leafMatch = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/);
  if (!leafMatch) throw new Error('Invalid PEM certificate chain.');
  const cert = new crypto.X509Certificate(leafMatch[0]);
  const now = Date.now();
  if (now < Date.parse(cert.validFrom) || now > Date.parse(cert.validTo)) {
    throw new Error('Alexa certificate expired.');
  }
  if (!String(cert.subjectAltName || '').includes('DNS:echo-api.amazon.com')) {
    throw new Error('Alexa certificate SAN mismatch.');
  }

  const verifier = crypto.createVerify(alg);
  verifier.update(rawBuffer);
  const ok = verifier.verify(cert.publicKey, Buffer.from(signatureB64, 'base64'));
  if (!ok) {
    throw new Error('Alexa request signature verification failed.');
  }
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
  const form = new URLSearchParams({ From: from, To: to, CallerId: callerId });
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
  if (!resp.ok) throw new Error(data?.RestException?.Message || `Exotel API error (${resp.status})`);
  return { provider: 'exotel', callSid: data?.Call?.Sid || null, status: data?.Call?.Status || 'queued' };
}

async function connectViaTwilio({ from, to }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const callerId = process.env.TWILIO_CALLER_ID;
  if (!sid || !token || !callerId) {
    throw new Error('Missing Twilio credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_CALLER_ID).');
  }
  const twiml = `<Response><Dial callerId="${escapeXml(callerId)}">${escapeXml(to)}</Dial></Response>`;
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const form = new URLSearchParams({ To: from, From: callerId, Twiml: twiml });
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
  if (!resp.ok) throw new Error(data?.message || `Twilio API error (${resp.status})`);
  return { provider: 'twilio', callSid: data?.sid || null, status: data?.status || 'queued' };
}

async function sendTwilioMessage({ to, body, channel = 'sms' }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = channel === 'whatsapp'
    ? (process.env.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886')
    : process.env.TWILIO_CALLER_ID;

  if (!sid || !token || !from) return null;

  const formattedTo = channel === 'whatsapp' ? `whatsapp:${to}` : to;
  const formattedFrom = channel === 'whatsapp' && !from.startsWith('whatsapp:') ? `whatsapp:${from}` : from;
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const form = new URLSearchParams({ To: formattedTo, From: formattedFrom, Body: body });
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;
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
    throw new Error(data?.message || `Twilio ${channel} error (${resp.status})`);
  }
  return { provider: `twilio-${channel}`, sid: data?.sid || null, status: data?.status || 'queued' };
}

async function sendTwilioVoiceAnnouncement({ to, message }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const callerId = process.env.TWILIO_CALLER_ID;
  if (!sid || !token || !callerId) return null;

  const twiml = `<Response><Say language="en-IN">${escapeXml(message)}</Say></Response>`;
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const form = new URLSearchParams({ To: to, From: callerId, Twiml: twiml });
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
  if (!resp.ok) throw new Error(data?.message || `Twilio voice notify error (${resp.status})`);
  return { provider: 'twilio-voice', sid: data?.sid || null, status: data?.status || 'queued' };
}

async function sendMetaWhatsApp({ to, message }) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  if (!token || !phoneId) return null;

  const digits = to.replace(/[^\d]/g, '');
  const resp = await fetch(`https://graph.facebook.com/v19.0/${encodeURIComponent(phoneId)}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: digits,
      type: 'text',
      text: { body: message }
    })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data?.error?.message || `Meta WhatsApp API error (${resp.status})`);
  return { provider: 'meta-whatsapp', messageId: data?.messages?.[0]?.id || null, status: 'sent' };
}

async function dispatchNotification({ phone, whatsapp, patientName = '', room = '', title = '', message, makeVoiceCall = false }) {
  const results = [];
  const cleanPhone = normalizePhone(phone);
  const cleanWa = normalizePhone(whatsapp || phone);

  if (cleanWa) {
    try {
      const metaRes = await sendMetaWhatsApp({ to: cleanWa, message });
      if (metaRes) {
        results.push(metaRes);
      } else {
        const twilioWa = await sendTwilioMessage({ to: cleanWa, body: message, channel: 'whatsapp' });
        if (twilioWa) {
          results.push(twilioWa);
        } else {
          // Forward to local whatsapp-web.js background notifier when running
          const notifierBase = (process.env.NOTIFIER_URL || 'http://localhost:3001').replace(/\/+$/, '');
          const bgResp = await fetch(`${notifierBase}/api/send-now`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              patientName,
              room,
              phone: cleanWa,
              subject: title || 'HealthSakhi WhatsApp Alert',
              message
            })
          });
          const bgData = await bgResp.json().catch(() => ({}));
          if (bgResp.ok && bgData.ok) {
            results.push({ provider: 'whatsapp-web.js', status: 'sent' });
          } else {
            results.push({ provider: 'whatsapp-web.js', status: 'error', error: bgData.error || 'Background WhatsApp notifier not ready' });
          }
        }
      }
    } catch (err) {
      results.push({ provider: 'whatsapp', status: 'error', error: err.message });
    }
  }

  if (makeVoiceCall && cleanPhone) {
    try {
      const voiceRes = await sendTwilioVoiceAnnouncement({ to: cleanPhone, message });
      if (voiceRes) results.push(voiceRes);
    } catch (err) {
      results.push({ provider: 'voice', status: 'error', error: err.message });
    }
  }

  return {
    dispatchedLive: results.some(r => r.status !== 'error'),
    results,
    telUrl: cleanPhone ? `tel:${cleanPhone}` : null
  };
}

function getAuthSession(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return verifyToken(header.slice(7).trim());
}

function syncPatientBedLink(db, patient, bedId) {
  for (const bed of db.beds) {
    if (bed.patientId === patient.id && bed.id !== bedId) {
      bed.patientId = null;
      bed.status = 'available';
    }
  }
  if (!bedId) {
    patient.bedId = '';
    patient.wardRoom = patient.admissionType === 'discharged' ? 'Discharged' : 'OPD / Outpatient';
    return;
  }
  const targetBed = db.beds.find(b => b.id === bedId);
  if (targetBed) {
    if (targetBed.patientId && targetBed.patientId !== patient.id) {
      const prev = db.patients.find(p => p.id === targetBed.patientId);
      if (prev) {
        prev.bedId = '';
        prev.wardRoom = 'OPD / Unassigned';
      }
    }
    targetBed.patientId = patient.id;
    targetBed.status = 'occupied';
    patient.bedId = targetBed.id;
    patient.wardRoom = `${targetBed.ward} · ${targetBed.room} · ${targetBed.bedNumber}`;
    if (patient.admissionType === 'discharged') patient.admissionType = 'admitted';
  }
}

async function serveStatic(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = path.resolve(ROOT_DIR, `.${cleanPath}`);
  if (!resolved.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  try {
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const content = await fs.readFile(resolved);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end();
    return;
  }

  const reqPath = (req.url || '/').split('?')[0];

  if (!reqPath.startsWith('/api/') && reqPath !== '/health') {
    await serveStatic(reqPath, res);
    return;
  }

  try {
    if (req.method === 'GET' && reqPath === '/health') {
      sendJson(res, 200, {
        ok: true,
        service: 'HealthSakhi Reception & Notifier Backend',
        provider: PROVIDER || 'browser-deeplink-ready',
        whatsappLive: Boolean(process.env.WHATSAPP_TOKEN || process.env.TWILIO_ACCOUNT_SID),
        voiceSmsLive: Boolean(process.env.TWILIO_ACCOUNT_SID || process.env.EXOTEL_SID),
        fromNumber: DEFAULT_DESK_NUMBER
      });
      return;
    }

    // PUBLIC EMERGENCY NEARBY HOSPITALS & GEOCODING
    if (req.method === 'GET' && reqPath === '/api/emergency/geocode') {
      const parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const q = (parsed.searchParams.get('q') || '').trim();
      const latParam = parsed.searchParams.get('lat');
      const lonParam = parsed.searchParams.get('lon');
      const lat = latParam !== null ? Number(latParam) : null;
      const lon = lonParam !== null ? Number(lonParam) : null;
      try {
        const result = await geocodePlaceServer({ q, lat, lon });
        sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        sendJson(res, 404, { ok: false, error: err?.message || 'Unable to locate place.' });
      }
      return;
    }

    if (req.method === 'GET' && reqPath === '/api/emergency/nearby-hospitals') {
      const parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const lat = Number(parsed.searchParams.get('lat'));
      const lon = Number(parsed.searchParams.get('lon'));
      const radius = Number(parsed.searchParams.get('radius') || 5000);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        sendJson(res, 400, { ok: false, error: 'Valid lat and lon parameters are required.' });
        return;
      }
      try {
        let items = await queryNearbyHospitalsOverpass(lat, lon, radius);
        let usedRadius = Math.min(Math.max(radius || 5000, 1000), 25000);
        if (items.length === 0 && usedRadius < 20000) {
          usedRadius = 20000;
          items = await queryNearbyHospitalsOverpass(lat, lon, usedRadius);
        }
        sendJson(res, 200, { ok: true, lat, lon, radius: usedRadius, items });
      } catch (err) {
        sendJson(res, 502, { ok: false, error: err?.message || 'Nearby hospital lookup failed.' });
      }
      return;
    }

    // AMAZON ALEXA SKILL FULFILLMENT WEBHOOK (POST /api/alexa)
    if (req.method === 'POST' && reqPath === '/api/alexa') {
      const { rawBuffer, json: body } = await readRawBody(req);
      const hasAlexaSigHeaders = Boolean(req.headers['signaturecertchainurl'] && (req.headers['signature-256'] || req.headers['signature']));
      if (hasAlexaSigHeaders) {
        try {
          await verifyAlexaRequest(req, rawBuffer, body);
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err?.message || 'Invalid Alexa signature.' });
          return;
        }
      } else {
        const adminSession = getAuthSession(req);
        if (ALEXA_REQUIRE_SIGNATURE || (!ALEXA_DEV_OPEN && adminSession?.role !== 'admin')) {
          sendJson(res, 401, { ok: false, error: 'Alexa signature headers or Admin authentication required.' });
          return;
        }
      }

      const db = await readDb();
      const reqType = body?.request?.type || 'LaunchRequest';
      const locale = body?.request?.locale || 'en-IN';
      if (reqType === 'SessionEndedRequest') {
        sendJson(res, 200, { version: '1.0', response: { shouldEndSession: true } });
        return;
      }
      const intentName = reqType === 'IntentRequest' ? (body?.request?.intent?.name || 'GetPatientCountIntent') : 'LaunchRequest';
      const result = buildAlexaResponse({
        intentName,
        locale,
        db,
        isLaunch: reqType === 'LaunchRequest'
      });
      sendJson(res, 200, result.alexaPayload);
      return;
    }

    // AUTHENTICATION
    if (req.method === 'POST' && reqPath === '/api/auth/login') {
      const body = await readJsonBody(req);
      const role = body.role === 'admin' ? 'admin' : 'patient';

      if (role === 'admin') {
        const username = String(body.username || '').trim().toLowerCase();
        const password = String(body.password || '').trim();
        const match = ADMIN_ACCOUNTS.find(a => a.username === username && a.password === password);
        if (!match) {
          sendJson(res, 401, { ok: false, error: 'Invalid staff username or password.' });
          return;
        }
        const token = signToken({ role: 'admin', username: match.username, name: match.name, exp: Date.now() + 7 * 86400000 });
        sendJson(res, 200, { ok: true, role: 'admin', token, user: { username: match.username, name: match.name, title: match.title } });
        return;
      }

      const identifier = String(body.identifier || '').trim();
      const pin = String(body.pin || '').trim();
      const db = await readDb();
      const normalized = normalizePhone(identifier);
      const patient = db.patients.find(p =>
        p.id.toLowerCase() === identifier.toLowerCase() ||
        (normalized && normalizePhone(p.phone) === normalized)
      );
      if (!patient || (patient.pin && pin && patient.pin !== pin)) {
        sendJson(res, 401, { ok: false, error: 'Patient ID/Phone or PIN did not match.' });
        return;
      }
      const token = signToken({ role: 'patient', patientId: patient.id, name: patient.name, exp: Date.now() + 7 * 86400000 });
      const { pin: _hiddenPin, ...safePatient } = patient;
      sendJson(res, 200, { ok: true, role: 'patient', token, user: safePatient });
      return;
    }

    if (req.method === 'POST' && reqPath === '/api/auth/register-patient') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const phone = normalizePhone(body.phone);
      if (!name || !phone) {
        sendJson(res, 400, { ok: false, error: 'Full name and a valid phone number are required.' });
        return;
      }
      let createdPatient = null;
      await writeDb(db => {
        const existing = db.patients.find(p => normalizePhone(p.phone) === phone);
        if (existing) {
          createdPatient = existing;
          return db;
        }
        const newId = `PT-${1001 + db.patients.length + Math.floor(Math.random() * 80)}`;
        createdPatient = {
          id: newId,
          name,
          age: Number(body.age) || 30,
          gender: String(body.gender || 'Other'),
          bloodGroup: String(body.bloodGroup || 'Unknown'),
          phone,
          whatsapp: normalizePhone(body.whatsapp) || phone,
          emergencyContact: normalizePhone(body.emergencyContact) || '',
          pin: String(body.pin || '1234').slice(0, 8),
          ills: String(body.ills || 'General consultation'),
          diagnosisNotes: '',
          allergies: String(body.allergies || 'None'),
          medicines: '',
          doctorId: db.doctors[0]?.id || 'DOC-1',
          doctorName: db.doctors[0]?.name || 'Dr. Ananya Verma',
          admissionType: 'opd',
          bedId: '',
          wardRoom: 'OPD / Outpatient',
          admittedAt: new Date().toISOString().slice(0, 10),
          updatedAt: new Date().toISOString()
        };
        db.patients.unshift(createdPatient);
        return db;
      });
      const token = signToken({ role: 'patient', patientId: createdPatient.id, name: createdPatient.name, exp: Date.now() + 7 * 86400000 });
      const { pin: _pin, ...safe } = createdPatient;
      sendJson(res, 201, { ok: true, role: 'patient', token, user: safe });
      return;
    }

    // CLICK TO CALL (backwards compatible)
    if (req.method === 'POST' && reqPath === '/api/click-to-call') {
      const body = await readJsonBody(req);
      const from = normalizePhone(body.from || DEFAULT_DESK_NUMBER);
      const to = normalizePhone(body.to);
      if (!from || !to) {
        sendJson(res, 400, { ok: false, error: 'Valid E.164 "from" and "to" phone numbers are required.' });
        return;
      }
      if (from === to) {
        sendJson(res, 400, { ok: false, error: 'Source and target phone numbers must be different.' });
        return;
      }
      if (PROVIDER === 'exotel') {
        const result = await connectViaExotel({ from, to });
        sendJson(res, 200, { ok: true, from, to, ...result });
        return;
      }
      if (PROVIDER === 'twilio') {
        const result = await connectViaTwilio({ from, to });
        sendJson(res, 200, { ok: true, from, to, ...result });
        return;
      }
      sendJson(res, 503, { ok: false, error: 'Set TELEPHONY_PROVIDER=exotel or twilio with credentials.' });
      return;
    }

    const session = getAuthSession(req);
    if (!session) {
      sendJson(res, 401, { ok: false, error: 'Authentication required.' });
      return;
    }

    // BOOTSTRAP
    if (req.method === 'GET' && reqPath === '/api/bootstrap') {
      const db = await readDb();
      if (session.role === 'admin') {
        sendJson(res, 200, { ok: true, role: 'admin', ...db });
        return;
      }
      const me = db.patients.find(p => p.id === session.patientId) || null;
      const myBed = me?.bedId ? db.beds.find(b => b.id === me.bedId) || null : null;
      sendJson(res, 200, {
        ok: true,
        role: 'patient',
        doctors: db.doctors,
        patient: me,
        bed: myBed,
        appointments: db.appointments.filter(a => a.patientId === session.patientId),
        inquiries: db.inquiries.filter(i => i.patientId === session.patientId),
        nurseCalls: db.nurseCalls.filter(n => n.patientId === session.patientId),
        notifications: db.notifications.filter(n => n.patientId === session.patientId)
      });
      return;
    }

    // PATIENTS CRUD (Admin)
    if (reqPath === '/api/patients' && req.method === 'POST') {
      if (session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Admin access required.' });
      const body = await readJsonBody(req);
      const phone = normalizePhone(body.phone);
      if (!body.name || !phone) return sendJson(res, 400, { ok: false, error: 'Patient name and valid phone are required.' });
      let saved = null;
      await writeDb(db => {
        const doc = db.doctors.find(d => d.id === body.doctorId);
        saved = {
          id: body.id || makeId('PT'),
          name: String(body.name).trim(),
          age: Number(body.age) || 30,
          gender: String(body.gender || 'Other'),
          bloodGroup: String(body.bloodGroup || 'Unknown'),
          phone,
          whatsapp: normalizePhone(body.whatsapp) || phone,
          emergencyContact: normalizePhone(body.emergencyContact) || '',
          pin: String(body.pin || '1234'),
          ills: String(body.ills || '').trim(),
          diagnosisNotes: String(body.diagnosisNotes || '').trim(),
          allergies: String(body.allergies || 'None').trim(),
          medicines: String(body.medicines || '').trim(),
          doctorId: doc?.id || body.doctorId || '',
          doctorName: doc?.name || String(body.doctorName || 'Duty Doctor'),
          admissionType: String(body.admissionType || 'admitted'),
          bedId: '',
          wardRoom: 'OPD / Unassigned',
          admittedAt: body.admittedAt || new Date().toISOString().slice(0, 10),
          updatedAt: new Date().toISOString()
        };
        syncPatientBedLink(db, saved, body.bedId || '');
        db.patients.unshift(saved);
        return db;
      });
      sendJson(res, 201, { ok: true, patient: saved });
      return;
    }

    if (reqPath.startsWith('/api/patients/') && (req.method === 'PUT' || req.method === 'DELETE')) {
      if (session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Admin access required.' });
      const patientId = decodeURIComponent(reqPath.slice('/api/patients/'.length));
      if (req.method === 'DELETE') {
        await writeDb(db => {
          db.patients = db.patients.filter(p => p.id !== patientId);
          db.beds.forEach(b => {
            if (b.patientId === patientId) {
              b.patientId = null;
              b.status = 'available';
            }
          });
          return db;
        });
        sendJson(res, 200, { ok: true });
        return;
      }
      const body = await readJsonBody(req);
      let updatedPatient = null;
      await writeDb(db => {
        const idx = db.patients.findIndex(p => p.id === patientId);
        if (idx === -1) return db;
        const current = db.patients[idx];
        const doc = db.doctors.find(d => d.id === (body.doctorId ?? current.doctorId));
        updatedPatient = {
          ...current,
          ...body,
          phone: body.phone ? (normalizePhone(body.phone) || current.phone) : current.phone,
          whatsapp: body.whatsapp ? (normalizePhone(body.whatsapp) || current.whatsapp) : current.whatsapp,
          doctorId: doc?.id || body.doctorId || current.doctorId,
          doctorName: doc?.name || body.doctorName || current.doctorName,
          updatedAt: new Date().toISOString()
        };
        const bedToSync = body.admissionType === 'discharged' ? '' : (body.bedId !== undefined ? body.bedId : current.bedId);
        syncPatientBedLink(db, updatedPatient, bedToSync);
        db.patients[idx] = updatedPatient;
        return db;
      });
      if (!updatedPatient) return sendJson(res, 404, { ok: false, error: 'Patient not found.' });
      sendJson(res, 200, { ok: true, patient: updatedPatient });
      return;
    }

    // BEDS MANAGEMENT (Admin)
    if (reqPath === '/api/beds' && req.method === 'POST') {
      if (session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Admin access required.' });
      const body = await readJsonBody(req);
      let newBed = null;
      await writeDb(db => {
        newBed = {
          id: makeId('BED'),
          ward: String(body.ward || 'General Ward'),
          room: String(body.room || 'Room 101'),
          bedNumber: String(body.bedNumber || 'Bed 1'),
          type: String(body.type || 'General'),
          status: 'available',
          patientId: null,
          notes: String(body.notes || '')
        };
        db.beds.push(newBed);
        return db;
      });
      sendJson(res, 201, { ok: true, bed: newBed });
      return;
    }

    if (reqPath.startsWith('/api/beds/') && req.method === 'PATCH') {
      if (session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Admin access required.' });
      const bedId = decodeURIComponent(reqPath.slice('/api/beds/'.length));
      const body = await readJsonBody(req);
      let updatedBed = null;
      await writeDb(db => {
        const bed = db.beds.find(b => b.id === bedId);
        if (!bed) return db;
        if (body.action === 'discharge' || body.status === 'available' || body.status === 'cleaning') {
          if (bed.patientId) {
            const pt = db.patients.find(p => p.id === bed.patientId);
            if (pt) {
              pt.bedId = '';
              pt.admissionType = body.action === 'discharge' ? 'discharged' : pt.admissionType;
              pt.wardRoom = body.action === 'discharge' ? 'Discharged' : 'Unassigned';
              pt.updatedAt = new Date().toISOString();
            }
          }
          bed.patientId = null;
          bed.status = body.status || 'available';
        } else if (body.patientId) {
          const pt = db.patients.find(p => p.id === body.patientId);
          if (pt) syncPatientBedLink(db, pt, bed.id);
        }
        if (body.notes !== undefined) bed.notes = String(body.notes);
        updatedBed = bed;
        return db;
      });
      if (!updatedBed) return sendJson(res, 404, { ok: false, error: 'Bed not found.' });
      sendJson(res, 200, { ok: true, bed: updatedBed });
      return;
    }

    // APPOINTMENTS
    if (reqPath === '/api/appointments' && req.method === 'POST') {
      const body = await readJsonBody(req);
      let apt = null;
      await writeDb(db => {
        const targetPatientId = session.role === 'patient' ? session.patientId : body.patientId;
        const patient = db.patients.find(p => p.id === targetPatientId);
        const doc = db.doctors.find(d => d.id === body.doctorId);
        apt = {
          id: makeId('APT'),
          patientId: patient?.id || targetPatientId || 'OPD',
          patientName: patient?.name || String(body.patientName || session.name || 'Patient'),
          patientPhone: patient?.phone || normalizePhone(body.patientPhone) || '',
          doctorId: doc?.id || body.doctorId || '',
          doctorName: doc?.name || String(body.doctorName || 'Duty Doctor'),
          department: doc?.specialty || String(body.department || 'General Medicine'),
          date: String(body.date || new Date().toISOString().slice(0, 10)),
          time: String(body.time || '10:00'),
          reason: String(body.reason || 'Consultation'),
          status: session.role === 'admin' ? (body.status || 'confirmed') : 'pending',
          bookedBy: session.role,
          createdAt: new Date().toISOString()
        };
        db.appointments.unshift(apt);
        return db;
      });
      sendJson(res, 201, { ok: true, appointment: apt });
      return;
    }

    if (reqPath.startsWith('/api/appointments/') && req.method === 'PATCH') {
      const aptId = decodeURIComponent(reqPath.slice('/api/appointments/'.length));
      const body = await readJsonBody(req);
      let updated = null;
      await writeDb(db => {
        const apt = db.appointments.find(a => a.id === aptId);
        if (!apt) return db;
        if (session.role === 'patient' && apt.patientId !== session.patientId) return db;
        if (body.status) apt.status = String(body.status);
        if (body.date) apt.date = String(body.date);
        if (body.time) apt.time = String(body.time);
        updated = apt;
        return db;
      });
      if (!updated) return sendJson(res, 404, { ok: false, error: 'Appointment not found.' });
      sendJson(res, 200, { ok: true, appointment: updated });
      return;
    }

    // INQUIRIES
    if (reqPath === '/api/inquiries' && req.method === 'POST') {
      const body = await readJsonBody(req);
      let inq = null;
      await writeDb(db => {
        const targetId = session.role === 'patient' ? session.patientId : body.patientId;
        const patient = db.patients.find(p => p.id === targetId);
        inq = {
          id: makeId('INQ'),
          patientId: patient?.id || targetId || 'GUEST',
          patientName: patient?.name || session.name || 'Patient',
          patientPhone: patient?.phone || '',
          wardRoom: patient?.wardRoom || 'OPD',
          category: String(body.category || 'General'),
          subject: String(body.subject || 'Patient Inquiry'),
          message: String(body.message || ''),
          status: 'open',
          reply: '',
          createdAt: new Date().toISOString()
        };
        db.inquiries.unshift(inq);
        return db;
      });
      sendJson(res, 201, { ok: true, inquiry: inq });
      return;
    }

    if (reqPath.startsWith('/api/inquiries/') && req.method === 'PATCH') {
      if (session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Admin access required.' });
      const inqId = decodeURIComponent(reqPath.slice('/api/inquiries/'.length));
      const body = await readJsonBody(req);
      let updated = null;
      await writeDb(db => {
        const inq = db.inquiries.find(i => i.id === inqId);
        if (!inq) return db;
        if (body.reply !== undefined) inq.reply = String(body.reply);
        if (body.status) inq.status = String(body.status);
        updated = inq;
        return db;
      });
      if (!updated) return sendJson(res, 404, { ok: false, error: 'Inquiry not found.' });
      sendJson(res, 200, { ok: true, inquiry: updated });
      return;
    }

    // NURSE CALLS
    if (reqPath === '/api/nurse-calls' && req.method === 'POST') {
      const body = await readJsonBody(req);
      let call = null;
      await writeDb(db => {
        const targetId = session.role === 'patient' ? session.patientId : body.patientId;
        const patient = db.patients.find(p => p.id === targetId);
        call = {
          id: makeId('NRS'),
          patientId: patient?.id || targetId || 'OPD',
          patientName: patient?.name || session.name || 'Patient',
          patientPhone: patient?.phone || '',
          wardRoom: body.wardRoom || patient?.wardRoom || 'Ward Desk',
          requestType: String(body.requestType || 'Nurse Assistance'),
          urgency: String(body.urgency || 'normal'),
          note: String(body.note || ''),
          status: 'requested',
          createdAt: new Date().toISOString()
        };
        db.nurseCalls.unshift(call);
        return db;
      });
      sendJson(res, 201, { ok: true, nurseCall: call });
      return;
    }

    if (reqPath.startsWith('/api/nurse-calls/') && req.method === 'PATCH') {
      if (session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Admin access required.' });
      const callId = decodeURIComponent(reqPath.slice('/api/nurse-calls/'.length));
      const body = await readJsonBody(req);
      let updated = null;
      await writeDb(db => {
        const item = db.nurseCalls.find(n => n.id === callId);
        if (!item) return db;
        if (body.status) item.status = String(body.status);
        updated = item;
        return db;
      });
      if (!updated) return sendJson(res, 404, { ok: false, error: 'Nurse call not found.' });
      sendJson(res, 200, { ok: true, nurseCall: updated });
      return;
    }

    // ONE-CLICK PHONE & WHATSAPP NOTIFIER (Admin)
    if (reqPath === '/api/notify' && req.method === 'POST') {
      if (session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Admin access required.' });
      const body = await readJsonBody(req);
      const db = await readDb();
      const patient = db.patients.find(p => p.id === body.patientId);
      const phone = normalizePhone(body.phone || patient?.phone);
      const whatsapp = normalizePhone(body.whatsapp || patient?.whatsapp || phone);
      const message = String(body.message || '').trim();
      const title = String(body.title || 'HealthSakhi WhatsApp Alert').trim();

      if (!message || (!phone && !whatsapp)) {
        sendJson(res, 400, { ok: false, error: 'Notification message and recipient WhatsApp number are required.' });
        return;
      }

      const dispatch = await dispatchNotification({
        phone,
        whatsapp,
        patientName: patient?.name || String(body.patientName || 'Patient'),
        room: patient?.wardRoom || String(body.room || ''),
        title,
        message,
        makeVoiceCall: Boolean(body.makeVoiceCall)
      });

      let logEntry = null;
      await writeDb(curDb => {
        logEntry = {
          id: makeId('NTF'),
          patientId: patient?.id || body.patientId || 'DIRECT',
          patientName: patient?.name || String(body.patientName || 'Patient'),
          phone: phone || '',
          whatsapp: whatsapp || '',
          category: String(body.category || 'general'),
          channel: 'whatsapp',
          title,
          message,
          status: dispatch.dispatchedLive ? 'delivered' : 'queued',
          providerResult: dispatch.results.map(r => `${r.provider}:${r.status}`).join(', ') || 'In-App Alert Queued',
          createdAt: new Date().toISOString()
        };
        curDb.notifications.unshift(logEntry);
        return curDb;
      });

      sendJson(res, 200, { ok: true, notification: logEntry, dispatch });
      return;
    }

    // ACKNOWLEDGE / READ IN-APP NOTIFICATION (Patient or Admin)
    if (reqPath.startsWith('/api/notifications/') && req.method === 'PATCH') {
      const ntfId = decodeURIComponent(reqPath.slice('/api/notifications/'.length));
      const body = await readJsonBody(req);
      let updated = null;
      await writeDb(curDb => {
        const item = curDb.notifications.find(n => n.id === ntfId);
        if (!item) return curDb;
        if (session.role === 'patient' && item.patientId !== session.patientId) return curDb;
        if (body.read !== undefined) item.read = Boolean(body.read);
        if (body.status) item.status = String(body.status);
        updated = item;
        return curDb;
      });
      if (!updated) return sendJson(res, 404, { ok: false, error: 'Notification not found.' });
      sendJson(res, 200, { ok: true, notification: updated });
      return;
    }

    // IN-APP ALEXA NATURAL VOICE QUERY (Admin)
    if (reqPath === '/api/alexa/ask' && req.method === 'POST') {
      if (session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Admin access required.' });
      const body = await readJsonBody(req);
      const db = await readDb();
      const detected = detectAlexaIntentFromText(body.query || '', db, body.locale || '');
      const result = buildAlexaResponse({
        intentName: detected.intentName,
        locale: detected.locale,
        db,
        matchedPatient: detected.matchedPatient,
        isLaunch: false
      });
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    // DEMO WARD SEEDER & RESET (Admin)
    if (reqPath === '/api/demo/seed' && req.method === 'POST') {
      if (session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Admin access required.' });
      const body = await readJsonBody(req);
      let savedDb = null;
      await writeDb(() => {
        savedDb = body && Array.isArray(body.patients) && Array.isArray(body.beds) ? body : getInitialDb();
        return savedDb;
      });
      sendJson(res, 200, { ok: true, ...savedDb });
      return;
    }

    if (reqPath === '/api/demo/reset' && req.method === 'POST') {
      if (session.role !== 'admin') return sendJson(res, 403, { ok: false, error: 'Admin access required.' });
      let freshDb = null;
      await writeDb(() => {
        freshDb = getInitialDb();
        return freshDb;
      });
      sendJson(res, 200, { ok: true, ...freshDb });
      return;
    }

    sendJson(res, 404, { ok: false, error: 'API endpoint not found.' });
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err?.message || 'Server error.' });
  }
});

server.listen(PORT, () => {
  console.log(`HealthSakhi AI Reception & Notifier Server running at http://localhost:${PORT}`);
});
