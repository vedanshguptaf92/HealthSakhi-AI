(() => {
  'use strict';

  const DB_KEY = 'healthsakhi.hospital.db.v1';
  const SESSION_KEY = 'healthsakhi.portal.session.v1';
  const BACKEND_CFG_KEY = 'healthsakhi.backend.config.v1';
  const syncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('healthsakhi_sync') : null;
  let audioCtx = null;
  let receiptTimers = [];
  let inAppBannerTimer = null;
  let alexaListening = false;
  let alexaWakeMode = false;
  let alexaRecognition = null;
  let alexaSpeechPausedWake = false;
  let alexaRestartTimer = null;
  let alexaLastSpeech = '';
  let alexaLastLocale = 'hi-IN';
  let alexaHasQueried = false;

  function playClinicalChime(kind = 'nurse') {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtx) audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const notes = kind === 'nurse' ? [880, 1174.66] : [659.25, 880];
      notes.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.13);
        gain.gain.setValueAtTime(0.001, now + idx * 0.13);
        gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.13 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.24);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + idx * 0.13);
        osc.stop(now + idx * 0.13 + 0.26);
      });
    } catch {
      // ignore if audio context blocked
    }
  }

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const ui = () => window.HealthSakhiUI || {
    navigate: () => {},
    showToast: msg => alert(msg),
    getLanguage: () => 'en',
    escapeHtml: v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    enterMainWebsite: () => {},
    lockToIntro: () => {}
  };
  const esc = v => ui().escapeHtml(v);

  function todayStr() {
    return new Date().toISOString().slice(0, 10);
  }

  function makeId(prefix) {
    return `${prefix}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  }

  function normalizePhone(raw) {
    const cleaned = String(raw || '').trim().replace(/[\s\-().]/g, '');
    if (!cleaned) return '';
    if (/^[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned}`;
    if (/^0[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned.slice(1)}`;
    if (/^91[6-9]\d{9}$/.test(cleaned)) return `+${cleaned}`;
    if (/^\+[1-9]\d{7,14}$/.test(cleaned)) return cleaned;
    return cleaned;
  }

  function formatTimeAgo(iso) {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return iso;
    }
  }

  function defaultSeedDb() {
    const today = todayStr();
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
        { id: 'BED-ICU1', ward: 'ICU Care', room: 'ICU Bay 1', bedNumber: 'ICU-01', type: 'ICU', status: 'available', patientId: null, notes: 'Monitor & ventilator ready' }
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
          wardRoom: 'General Ward A · Ward A · Bed 101',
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
          wardRoom: 'Private Suite · Room 301 · Suite 1',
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
          wardRoom: 'General Ward A · Ward A · Bed 101',
          category: 'Reports & Lab',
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
          status: 'dispatched-link',
          providerResult: 'Initial ward reminder',
          createdAt: new Date().toISOString()
        }
      ]
    };
  }

  function loadLocalDb() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.patients) && Array.isArray(parsed.beds)) {
          return parsed;
        }
      }
    } catch {
      // fall through to seed
    }
    const seed = defaultSeedDb();
    localStorage.setItem(DB_KEY, JSON.stringify(seed));
    return seed;
  }

  function buildDemoWardDataset() {
    const today = todayStr();
    const nowIso = new Date().toISOString();
    return {
      doctors: [
        { id: 'DOC-1', name: 'Dr. Ananya Verma', specialty: 'General Medicine', room: 'OPD 102', schedule: '09:00 AM - 02:00 PM', phone: '+918299529290' },
        { id: 'DOC-2', name: 'Dr. Rajeshwar Rao', specialty: 'Cardiology & Vitals', room: 'OPD 204', schedule: '10:30 AM - 04:00 PM', phone: '+918299529290' },
        { id: 'DOC-3', name: 'Dr. Meera Nair', specialty: 'Pediatrics & Care', room: 'OPD 108', schedule: '09:30 AM - 03:30 PM', phone: '+918299529290' },
        { id: 'DOC-4', name: 'Dr. Vikram Sethi', specialty: 'Orthopedics', room: 'OPD 210', schedule: '11:00 AM - 05:00 PM', phone: '+918299529290' }
      ],
      beds: [
        { id: 'BED-101', ward: 'General Ward A', room: 'Ward A', bedNumber: 'Bed 101', type: 'General', status: 'occupied', patientId: 'PT-1001', notes: 'IV fluids standby' },
        { id: 'BED-102', ward: 'General Ward A', room: 'Ward A', bedNumber: 'Bed 102', type: 'General', status: 'occupied', patientId: 'PT-1004', notes: 'Dengue platelet monitoring' },
        { id: 'BED-103', ward: 'General Ward A', room: 'Ward A', bedNumber: 'Bed 103', type: 'General', status: 'occupied', patientId: 'PT-1005', notes: 'Nebulization every 6h' },
        { id: 'BED-104', ward: 'General Ward A', room: 'Ward A', bedNumber: 'Bed 104', type: 'General', status: 'available', patientId: null, notes: '' },
        { id: 'BED-201', ward: 'Semi-Private', room: 'Room 201', bedNumber: 'Bed A', type: 'Semi-Private', status: 'occupied', patientId: 'PT-1002', notes: 'BP monitoring' },
        { id: 'BED-202', ward: 'Semi-Private', room: 'Room 201', bedNumber: 'Bed B', type: 'Semi-Private', status: 'occupied', patientId: 'PT-1006', notes: 'Post-appendectomy recovery' },
        { id: 'BED-301', ward: 'Private Suite', room: 'Room 301', bedNumber: 'Suite 1', type: 'Private', status: 'occupied', patientId: 'PT-1003', notes: 'Discharge review' },
        { id: 'BED-302', ward: 'Private Suite', room: 'Room 302', bedNumber: 'Suite 2', type: 'Private', status: 'occupied', patientId: 'PT-1007', notes: 'Maternity & rest care' },
        { id: 'BED-ICU1', ward: 'ICU Care', room: 'ICU Bay 1', bedNumber: 'ICU-01', type: 'ICU', status: 'occupied', patientId: 'PT-1008', notes: 'Continuous ECG + SpO2' },
        { id: 'BED-ICU2', ward: 'ICU Care', room: 'ICU Bay 2', bedNumber: 'ICU-02', type: 'ICU', status: 'available', patientId: null, notes: 'Ventilator standby' }
      ],
      patients: [
        { id: 'PT-1001', name: 'Aarav Sharma', age: 34, gender: 'Male', bloodGroup: 'B+', phone: '+919876543210', whatsapp: '+919876543210', emergencyContact: '+919811112233', pin: '1234', ills: 'High viral fever & dehydration', diagnosisNotes: 'IV fluids + fever chart every 4h.', allergies: 'None', medicines: 'Paracetamol 500mg (8 AM, 8 PM), ORS Sachet', doctorId: 'DOC-1', doctorName: 'Dr. Ananya Verma', admissionType: 'admitted', bedId: 'BED-101', wardRoom: 'General Ward A · Ward A · Bed 101', admittedAt: today, updatedAt: nowIso },
        { id: 'PT-1002', name: 'Priya Deshmukh', age: 29, gender: 'Female', bloodGroup: 'O+', phone: '+919822334455', whatsapp: '+919822334455', emergencyContact: '+919822001122', pin: '1234', ills: 'Migraine & elevated BP', diagnosisNotes: 'BP checkup twice daily.', allergies: 'Sulfa drugs', medicines: 'Prescribed BP tab (08:00 AM), Vitamin B-Complex', doctorId: 'DOC-2', doctorName: 'Dr. Rajeshwar Rao', admissionType: 'admitted', bedId: 'BED-201', wardRoom: 'Semi-Private · Room 201 · Bed A', admittedAt: today, updatedAt: nowIso },
        { id: 'PT-1003', name: 'Rohan Kulkarni', age: 52, gender: 'Male', bloodGroup: 'A+', phone: '+919811223344', whatsapp: '+919811223344', emergencyContact: '+919811229900', pin: '1234', ills: 'Knee recovery & physiotherapy', diagnosisNotes: 'Scheduled for discharge tomorrow.', allergies: 'None', medicines: 'Calcium + D3 (09:00 AM), Relief gel', doctorId: 'DOC-4', doctorName: 'Dr. Vikram Sethi', admissionType: 'admitted', bedId: 'BED-301', wardRoom: 'Private Suite · Room 301 · Suite 1', admittedAt: today, updatedAt: nowIso },
        { id: 'PT-1004', name: 'Neha Singh', age: 24, gender: 'Female', bloodGroup: 'AB+', phone: '+919845012345', whatsapp: '+919845012345', emergencyContact: '+919845099999', pin: '1234', ills: 'Dengue fever & low platelets', diagnosisNotes: 'Daily CBC check at 7 AM.', allergies: 'None', medicines: 'Hydration drip, Papaya leaf extract syrup (BD)', doctorId: 'DOC-1', doctorName: 'Dr. Ananya Verma', admissionType: 'admitted', bedId: 'BED-102', wardRoom: 'General Ward A · Ward A · Bed 102', admittedAt: today, updatedAt: nowIso },
        { id: 'PT-1005', name: 'Kabir Mehta', age: 11, gender: 'Male', bloodGroup: 'O+', phone: '+919833445566', whatsapp: '+919833445566', emergencyContact: '+919833001122', pin: '1234', ills: 'Acute bronchitis & wheezing', diagnosisNotes: 'Pediatric respiratory monitoring.', allergies: 'Dust / Cold air', medicines: 'Nebulizer session (6h), Pediatric syrup (TDS)', doctorId: 'DOC-3', doctorName: 'Dr. Meera Nair', admissionType: 'admitted', bedId: 'BED-103', wardRoom: 'General Ward A · Ward A · Bed 103', admittedAt: today, updatedAt: nowIso },
        { id: 'PT-1006', name: 'Suresh Iyer', age: 46, gender: 'Male', bloodGroup: 'B-', phone: '+919840112233', whatsapp: '+919840112233', emergencyContact: '+919840998877', pin: '1234', ills: 'Post-op abdominal recovery', diagnosisNotes: 'Soft diet started today.', allergies: 'Penicillin', medicines: 'Antibiotic course (12h), Pantoprazole (Before breakfast)', doctorId: 'DOC-1', doctorName: 'Dr. Ananya Verma', admissionType: 'admitted', bedId: 'BED-202', wardRoom: 'Semi-Private · Room 201 · Bed B', admittedAt: today, updatedAt: nowIso },
        { id: 'PT-1007', name: 'Ananya Chatterjee', age: 31, gender: 'Female', bloodGroup: 'A+', phone: '+919830556677', whatsapp: '+919830556677', emergencyContact: '+919830112200', pin: '1234', ills: 'Anemia & fatigue observation', diagnosisNotes: 'Iron infusion scheduled at 4 PM.', allergies: 'None', medicines: 'Folic acid + Iron tab (After lunch)', doctorId: 'DOC-3', doctorName: 'Dr. Meera Nair', admissionType: 'admitted', bedId: 'BED-302', wardRoom: 'Private Suite · Room 302 · Suite 2', admittedAt: today, updatedAt: nowIso },
        { id: 'PT-1008', name: 'Harish Tiwari', age: 64, gender: 'Male', bloodGroup: 'O-', phone: '+919899776655', whatsapp: '+919899776655', emergencyContact: '+919899110022', pin: '1234', ills: 'Chest tightness & cardiac observation', diagnosisNotes: 'ICU telemetry + Troponin review.', allergies: 'Aspirin sensitivity', medicines: 'ICU cardiac protocol + O2 support', doctorId: 'DOC-2', doctorName: 'Dr. Rajeshwar Rao', admissionType: 'admitted', bedId: 'BED-ICU1', wardRoom: 'ICU Care · ICU Bay 1 · ICU-01', admittedAt: today, updatedAt: nowIso },
        { id: 'PT-1009', name: 'Kavita Joshi', age: 39, gender: 'Female', bloodGroup: 'B+', phone: '+919810223344', whatsapp: '+919810223344', emergencyContact: '', pin: '1234', ills: 'Routine thyroid & vitamin checkup', diagnosisNotes: 'OPD follow-up', allergies: 'None', medicines: 'Thyroxine 50mcg (Empty stomach morning)', doctorId: 'DOC-1', doctorName: 'Dr. Ananya Verma', admissionType: 'opd', bedId: '', wardRoom: 'OPD / Outpatient', admittedAt: today, updatedAt: nowIso }
      ],
      appointments: [
        { id: 'APT-2001', patientId: 'PT-1001', patientName: 'Aarav Sharma', patientPhone: '+919876543210', doctorId: 'DOC-1', doctorName: 'Dr. Ananya Verma', department: 'General Medicine', date: today, time: '11:30', reason: 'Morning fever & hydration follow-up round', status: 'confirmed', bookedBy: 'admin', createdAt: nowIso },
        { id: 'APT-2002', patientId: 'PT-1002', patientName: 'Priya Deshmukh', patientPhone: '+919822334455', doctorId: 'DOC-2', doctorName: 'Dr. Rajeshwar Rao', department: 'Cardiology & Vitals', date: today, time: '15:00', reason: 'BP monitoring & ECG review', status: 'pending', bookedBy: 'patient', createdAt: nowIso },
        { id: 'APT-2003', patientId: 'PT-1009', patientName: 'Kavita Joshi', patientPhone: '+919810223344', doctorId: 'DOC-1', doctorName: 'Dr. Ananya Verma', department: 'General Medicine', date: today, time: '17:00', reason: 'Thyroid lab report consultation', status: 'confirmed', bookedBy: 'patient', createdAt: nowIso }
      ],
      inquiries: [
        { id: 'INQ-3001', patientId: 'PT-1001', patientName: 'Aarav Sharma', patientPhone: '+919876543210', wardRoom: 'General Ward A · Ward A · Bed 101', category: 'Reports & Lab', subject: 'Blood test report timing', message: 'Could reception confirm when the morning CBC lab report will arrive?', status: 'open', reply: '', createdAt: nowIso },
        { id: 'INQ-3002', patientId: 'PT-1003', patientName: 'Rohan Kulkarni', patientPhone: '+919811223344', wardRoom: 'Private Suite · Room 301 · Suite 1', category: 'Discharge Process', subject: 'Discharge summary & billing', message: 'Please share estimated discharge timing for tomorrow morning.', status: 'open', reply: '', createdAt: nowIso }
      ],
      nurseCalls: [
        { id: 'NRS-4001', patientId: 'PT-1008', patientName: 'Harish Tiwari', patientPhone: '+919899776655', wardRoom: 'ICU Care · ICU Bay 1 · ICU-01', requestType: 'Urgent Nurse Help', urgency: 'urgent', note: 'Monitor alarm check & breathing comfort check requested.', status: 'requested', createdAt: nowIso },
        { id: 'NRS-4002', patientId: 'PT-1002', patientName: 'Priya Deshmukh', patientPhone: '+919822334455', wardRoom: 'Semi-Private · Room 201 · Bed A', requestType: 'Medicine / IV Help', urgency: 'normal', note: 'Need fresh drinking water and evening vitals check.', status: 'requested', createdAt: nowIso }
      ],
      notifications: [
        { id: 'NTF-5001', patientId: 'PT-1001', patientName: 'Aarav Sharma', phone: '+919876543210', whatsapp: '+919876543210', category: 'medicine', channel: 'both', title: 'Morning Medicine & ORS Reminder', message: 'Namaste Aarav Sharma, please take your prescribed Paracetamol 500mg & ORS hydration sip as scheduled.', status: 'delivered', read: false, providerResult: 'Delivered + In-App', createdAt: nowIso }
      ]
    };
  }

  function saveLocalDb(nextDb, broadcastEvent = null) {
    localStorage.setItem(DB_KEY, JSON.stringify(nextDb));
    if (broadcastEvent && syncChannel) {
      try {
        syncChannel.postMessage({ type: 'db_updated', event: broadcastEvent, ts: Date.now() });
      } catch {
        // ignore
      }
    }
  }

  function getBackendConfig() {
    const defaultUrl = window.location.protocol.startsWith('http') && window.location.port === '3001'
      ? window.location.origin
      : 'http://localhost:3001';
    try {
      const raw = JSON.parse(localStorage.getItem(BACKEND_CFG_KEY) || '{}');
      return {
        mode: raw.mode || 'hybrid',
        url: (raw.url || defaultUrl).replace(/\/+$/, ''),
        deskPhone: raw.deskPhone || '+918299529290'
      };
    } catch {
      return { mode: 'hybrid', url: defaultUrl, deskPhone: '+918299529290' };
    }
  }

  function saveBackendConfig(cfg) {
    localStorage.setItem(BACKEND_CFG_KEY, JSON.stringify(cfg));
  }

  function loadSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function saveSession(session) {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  }

  let db = loadLocalDb();
  let session = loadSession();
  let serverOnline = false;

  let activeRecTab = 'patients';
  let patientSearchQuery = '';
  let patientFilter = 'all';
  let bedFilter = 'all';
  let aptFilter = 'all';
  let notifierTemplateKey = 'medicine';
  let qnTemplateKey = 'medicine';

  async function apiRequest(path, options = {}) {
    const cfg = getBackendConfig();
    if (cfg.mode === 'local') return { ok: false, offline: true };
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (session?.token) headers.Authorization = `Bearer ${session.token}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3800);
    try {
      const resp = await fetch(`${cfg.url}${path}`, {
        ...options,
        headers,
        signal: controller.signal
      });
      const data = await resp.json().catch(() => ({}));
      clearTimeout(timer);
      serverOnline = true;
      updateSyncBadge();
      return { ok: resp.ok, status: resp.status, data };
    } catch {
      clearTimeout(timer);
      serverOnline = false;
      updateSyncBadge();
      return { ok: false, offline: true };
    }
  }

  function detectAndAlertNewEvents(prevNurseIds, prevNotifIds) {
    if (session?.role === 'admin') {
      const freshCalls = db.nurseCalls.filter(n => !prevNurseIds.has(n.id) && n.status !== 'resolved');
      if (freshCalls.length > 0) {
        playClinicalChime('nurse');
        const newest = freshCalls[0];
        ui().showToast(`New Nurse Call: ${newest.patientName} (${newest.wardRoom}) — ${newest.requestType}`);
      }
    } else if (session?.role === 'patient') {
      const pt = getActivePatient();
      const freshAlerts = db.notifications.filter(n => n.patientId === pt.id && !prevNotifIds.has(n.id));
      if (freshAlerts.length > 0) {
        playClinicalChime('alert');
        showInAppPatientAlert(freshAlerts[0]);
      }
    }
  }

  function handleExternalDbSync() {
    const prevNurseIds = new Set(db.nurseCalls.map(n => n.id));
    const prevNotifIds = new Set(db.notifications.map(n => n.id));
    const latest = loadLocalDb();
    db = latest;
    renderAll();
    detectAndAlertNewEvents(prevNurseIds, prevNotifIds);
  }

  async function syncFromServerIfAvailable() {
    if (!session || !session.token || session.isGuest) return;
    const prevNurseIds = new Set(db.nurseCalls.map(n => n.id));
    const prevNotifIds = new Set(db.notifications.map(n => n.id));
    const res = await apiRequest('/api/bootstrap');
    if (res.ok && res.data?.ok) {
      if (session.role === 'admin') {
        db = {
          doctors: res.data.doctors || db.doctors,
          beds: res.data.beds || db.beds,
          patients: res.data.patients || db.patients,
          appointments: res.data.appointments || db.appointments,
          inquiries: res.data.inquiries || db.inquiries,
          nurseCalls: res.data.nurseCalls || db.nurseCalls,
          notifications: res.data.notifications || db.notifications
        };
      } else {
        if (res.data.patient) {
          const idx = db.patients.findIndex(p => p.id === res.data.patient.id);
          if (idx >= 0) db.patients[idx] = res.data.patient;
          else db.patients.unshift(res.data.patient);
        }
        if (res.data.doctors) db.doctors = res.data.doctors;
        if (res.data.appointments) {
          db.appointments = [
            ...res.data.appointments,
            ...db.appointments.filter(a => a.patientId !== session.patientId)
          ];
        }
        if (res.data.inquiries) {
          db.inquiries = [
            ...res.data.inquiries,
            ...db.inquiries.filter(i => i.patientId !== session.patientId)
          ];
        }
        if (res.data.nurseCalls) {
          db.nurseCalls = [
            ...res.data.nurseCalls,
            ...db.nurseCalls.filter(n => n.patientId !== session.patientId)
          ];
        }
        if (res.data.notifications) {
          db.notifications = [
            ...res.data.notifications,
            ...db.notifications.filter(n => n.patientId !== session.patientId)
          ];
        }
      }
      saveLocalDb(db);
      renderAll();
      detectAndAlertNewEvents(prevNurseIds, prevNotifIds);
    }
  }

  function updateSyncBadge() {
    const textEl = $('#backendSyncText');
    if (!textEl) return;
    const cfg = getBackendConfig();
    if (cfg.mode === 'local') {
      textEl.textContent = ui().getLanguage() === 'hi' ? 'लोकल स्टोरेज मोड' : 'Local Browser Mode';
    } else if (serverOnline) {
      textEl.textContent = ui().getLanguage() === 'hi' ? 'सर्वर सिंक लाइव' : 'Live Node Server Synced';
    } else {
      textEl.textContent = ui().getLanguage() === 'hi' ? 'लोकल रेडी (ऑफ़लाइन फ़ॉलबैक)' : 'Local Sync Ready';
    }
  }

  function getActivePatient() {
    if (!session || session.role !== 'patient') return null;
    return db.patients.find(p => p.id === session.patientId) || {
      id: session.patientId || 'GUEST',
      name: session.name || 'Guest Patient',
      phone: session.phone || '',
      whatsapp: session.phone || '',
      ills: 'General Wellness Visitor',
      wardRoom: 'OPD / Guest',
      doctorName: 'Duty Doctor',
      medicines: 'No hospital medication schedule linked',
      allergies: 'None recorded',
      admissionType: 'opd'
    };
  }

  function syncBedToPatientLocal(patient, bedId) {
    db.beds.forEach(bed => {
      if (bed.patientId === patient.id && bed.id !== bedId) {
        bed.patientId = null;
        bed.status = 'available';
      }
    });
    if (!bedId) {
      patient.bedId = '';
      patient.wardRoom = patient.admissionType === 'discharged' ? 'Discharged' : 'OPD / Outpatient';
      return;
    }
    const bed = db.beds.find(b => b.id === bedId);
    if (bed) {
      if (bed.patientId && bed.patientId !== patient.id) {
        const prev = db.patients.find(p => p.id === bed.patientId);
        if (prev) {
          prev.bedId = '';
          prev.wardRoom = 'OPD / Unassigned';
        }
      }
      bed.patientId = patient.id;
      bed.status = 'occupied';
      patient.bedId = bed.id;
      patient.wardRoom = `${bed.ward} · ${bed.room} · ${bed.bedNumber}`;
      if (patient.admissionType === 'discharged') patient.admissionType = 'admitted';
    }
  }

  // ---------------------------------------------------------------------------
  // Notification Template Builder & One-Click Dispatch Engine
  // ---------------------------------------------------------------------------
  function buildNotificationTemplateForLang(tplKey, patient, lang = 'en', extra = {}) {
    const pName = patient?.name || 'Patient';
    const room = patient?.wardRoom || 'OPD';
    const doc = extra.doctorName || patient?.doctorName || 'Duty Doctor';
    const meds = patient?.medicines || 'your scheduled prescribed medicine';
    const aptDate = extra.date || todayStr();
    const aptTime = extra.time || '10:30 AM';

    const templates = {
      medicine: {
        title: lang === 'hi' ? 'दवा लेने का समय' : 'Medicine Schedule Reminder',
        message: lang === 'hi'
          ? `नमस्ते ${pName}, HealthSakhi अस्पताल की ओर से सूचना: कृपया अपनी निर्धारित दवा (${meds}) समय पर लें। (${room})`
          : `Namaste ${pName}, HealthSakhi Care reminder: Please take your scheduled medicine (${meds}). Room/Care: ${room}.`
      },
      appointment: {
        title: lang === 'hi' ? 'डॉक्टर अपॉइंटमेंट सूचना' : 'Doctor Appointment Confirmation',
        message: lang === 'hi'
          ? `नमस्ते ${pName}, ${doc} के साथ आपका अपॉइंटमेंट ${aptDate} को ${aptTime} बजे निर्धारित है। कृपया समय पर पहुँचें।`
          : `Namaste ${pName}, your appointment with ${doc} is scheduled for ${aptDate} at ${aptTime}. Please arrive 10 mins early.`
      },
      checkup: {
        title: lang === 'hi' ? 'चेकअप और जांच अलर्ट' : 'Checkup & Vitals Round Alert',
        message: lang === 'hi'
          ? `नमस्ते ${pName}, आपका नियमित स्वास्थ्य चेकअप / लैब जांच (${room}) शीघ्र होने वाला है। कृपया तैयार रहें।`
          : `Namaste ${pName}, your routine vitals checkup / lab review at ${room} with ${doc} is scheduled shortly.`
      },
      discharge: {
        title: lang === 'hi' ? 'डिस्चार्ज और छुट्टी की सूचना' : 'Discharge Clearance & Summary',
        message: lang === 'hi'
          ? `नमस्ते ${pName}, आपका डिस्चार्ज सारांश (${room}) तैयार है। कृपया रिसेप्शन डेस्क से अपनी रिपोर्ट और दवा गाइड प्राप्त करें।`
          : `Namaste ${pName}, your discharge clearance for ${room} is ready. Please collect your discharge summary & follow-up instructions from Reception.`
      },
      bed: {
        title: lang === 'hi' ? 'बेड और रूम आवंटन' : 'Bed & Room Allotment Update',
        message: lang === 'hi'
          ? `नमस्ते ${pName}, आपको ${room} आवंटित किया गया है। देखभाल के लिए ${doc} उपलब्ध हैं।`
          : `Namaste ${pName}, your room & bed allotment is confirmed at ${room} under ${doc}. Tap Call Nurse anytime if you need assistance.`
      },
      custom: {
        title: lang === 'hi' ? 'अस्पताल रिसेप्शन संदेश' : 'Hospital Reception Notice',
        message: lang === 'hi'
          ? `नमस्ते ${pName}, HealthSakhi रिसेप्शन डेस्क से महत्वपूर्ण सूचना: कृपया डेस्क (+91-82995-29290) से संपर्क करें।`
          : `Namaste ${pName}, important update from HealthSakhi Reception Desk (${room}). Contact +91-82995-29290 for details.`
      }
    };
    return templates[tplKey] || templates.custom;
  }

  function buildNotificationTemplate(tplKey, patient, extra = {}) {
    return buildNotificationTemplateForLang(tplKey, patient, ui().getLanguage(), extra);
  }

  function updateLiveNotifierPreview() {
    const selVal = $('#notifierPatientSelect')?.value;
    const pt = db.patients.find(p => p.id === selVal) || { name: 'Valued Patient', wardRoom: 'OPD', phone: $('#notifierPhoneInput')?.value || '' };
    const phoneDisplay = $('#notifierPhoneInput')?.value.trim() || pt.phone || '—';
    const labelEl = $('#previewRecipientLabel');
    if (labelEl) labelEl.textContent = `${pt.name} · ${phoneDisplay}`;

    const enTpl = buildNotificationTemplateForLang(notifierTemplateKey, pt, 'en');
    const hiTpl = buildNotificationTemplateForLang(notifierTemplateKey, pt, 'hi');
    const customMsg = $('#notifierMessageInput')?.value.trim();
    const uiLang = ui().getLanguage();

    if ($('#previewEnText')) {
      $('#previewEnText').textContent = (uiLang === 'en' && customMsg) ? customMsg : enTpl.message;
    }
    if ($('#previewHiText')) {
      $('#previewHiText').textContent = (uiLang === 'hi' && customMsg) ? customMsg : hiTpl.message;
    }
  }

  function setReceiptStep(activeStep) {
    const order = ['queued', 'sent', 'delivered'];
    const targetIdx = order.indexOf(activeStep);
    $$('#notifierDeliveryReceipt [data-receipt-step]').forEach(el => {
      const idx = order.indexOf(el.dataset.receiptStep);
      el.classList.toggle('is-active', idx === targetIdx);
      el.classList.toggle('is-done', idx < targetIdx || (activeStep === 'delivered' && idx === targetIdx));
    });
  }

  function runClosedLoopReceiptProgression(entry) {
    receiptTimers.forEach(t => clearTimeout(t));
    receiptTimers = [];
    setReceiptStep('queued');

    receiptTimers.push(setTimeout(() => {
      setReceiptStep('sent');
      const target = db.notifications.find(n => n.id === entry.id);
      if (target) {
        target.status = 'sent';
        target.providerResult = 'Sent via Background WhatsApp';
        saveLocalDb(db, 'notify_progress');
        renderNotifierLog();
      }
    }, 450));

    receiptTimers.push(setTimeout(() => {
      setReceiptStep('delivered');
      const target = db.notifications.find(n => n.id === entry.id);
      if (target) {
        target.status = 'delivered';
        target.providerResult = 'Delivered + Patient In-App Inbox';
        saveLocalDb(db, 'notify_delivered');
        renderNotifierLog();
        renderPatientNotifications();
      }
    }, 1050));
  }

  function showInAppPatientAlert(notif) {
    if (!notif || session?.role !== 'patient') return;
    const banner = $('#inAppAlertBanner');
    if (!banner) return;
    $('#inAppAlertTitle').textContent = notif.title || 'New Hospital Notification';
    $('#inAppAlertMsg').textContent = notif.message || '';
    banner.dataset.notifId = notif.id;
    banner.hidden = false;
    clearTimeout(inAppBannerTimer);
    inAppBannerTimer = setTimeout(() => {
      banner.hidden = true;
    }, 9500);
  }

  function getNotifierBaseUrl() {
    const raw = (getBackendConfig().url || 'http://localhost:3001').trim().replace(/\/+$/, '');
    return raw || 'http://localhost:3001';
  }

  async function dispatchPatientNotification({ patientId, patientName, room, phone, whatsapp, category, channel = 'whatsapp', title, message, makeVoiceCall = false }) {
    const cleanPhone = normalizePhone(phone);
    const cleanWa = normalizePhone(whatsapp || phone);
    const patient = db.patients.find(p => p.id === patientId);
    const targetName = patientName || patient?.name || 'Patient';
    const targetRoom = room || patient?.wardRoom || 'OPD';

    let dispatchedLive = false;
    let entry = null;
    let bgError = '';

    // 1) Zero-Click Background WhatsApp Notifier (whatsapp-web.js via server/notifier.mjs)
    if (cleanWa || cleanPhone) {
      try {
        const bgRes = await fetch(`${getNotifierBaseUrl()}/api/send-now`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            patientName: targetName,
            room: targetRoom,
            phone: cleanWa || cleanPhone,
            subject: title || 'HealthSakhi AI WhatsApp Alert',
            message
          })
        });
        const bgData = await bgRes.json().catch(() => ({}));
        if (bgRes.ok && bgData.ok) {
          dispatchedLive = true;
          entry = {
            id: makeId('NTF'),
            patientId: patient?.id || patientId || 'DIRECT',
            patientName: targetName,
            room: targetRoom,
            phone: cleanPhone,
            whatsapp: cleanWa || cleanPhone,
            category: category || 'general',
            channel: 'whatsapp',
            title: title || 'HealthSakhi WhatsApp Notification',
            message,
            status: 'delivered',
            read: false,
            providerResult: 'Background WhatsApp Sent',
            createdAt: bgData.sentAt || new Date().toISOString()
          };
          db.notifications.unshift(entry);
        } else if (bgData?.error) {
          bgError = bgData.error;
        }
      } catch {
        // Fallback to reception backend / In-App Inbox below if notifier.mjs is offline
      }
    }

    // 2) Reception backend /api/notify fallback (Meta / Twilio / shared DB log) — never opens external wa.me links
    if (!dispatchedLive) {
      const serverRes = await apiRequest('/api/notify', {
        method: 'POST',
        body: JSON.stringify({
          patientId,
          patientName: targetName,
          room: targetRoom,
          phone: cleanPhone,
          whatsapp: cleanWa || cleanPhone,
          category,
          channel: 'whatsapp',
          title,
          message,
          makeVoiceCall
        })
      });

      if (serverRes.ok && serverRes.data?.ok) {
        dispatchedLive = Boolean(serverRes.data.dispatch?.dispatchedLive);
        if (serverRes.data.notification) {
          entry = { ...serverRes.data.notification, read: false };
          db.notifications.unshift(entry);
        }
      }
    }

    if (!entry) {
      entry = {
        id: makeId('NTF'),
        patientId: patient?.id || patientId || 'DIRECT',
        patientName: targetName,
        room: targetRoom,
        phone: cleanPhone,
        whatsapp: cleanWa || cleanPhone,
        category: category || 'general',
        channel: 'whatsapp',
        title: title || 'HealthSakhi WhatsApp Notification',
        message,
        status: 'queued',
        read: false,
        providerResult: bgError ? `In-App Saved (${bgError})` : 'Saved to Patient In-App Inbox',
        createdAt: new Date().toISOString()
      };
      db.notifications.unshift(entry);
    }

    saveLocalDb(db, 'notify_created');
    renderNotifierLog();
    renderPatientNotifications();
    if (dispatchedLive) {
      setReceiptStep('delivered');
    } else {
      runClosedLoopReceiptProgression(entry);
    }

    ui().showToast(
      dispatchedLive
        ? `WhatsApp sent in background to ${targetName}`
        : (bgError
            ? `${bgError} — Saved to Patient In-App Alerts`
            : `Saved to Patient In-App Alerts (start node server/notifier.mjs & scan WhatsApp QR for live background delivery)`)
    );
  }

  // ---------------------------------------------------------------------------
  // Dual Role Auth & Website Adaptation
  // ---------------------------------------------------------------------------
  function applyRoleExperience() {
    const isAdmin = session?.role === 'admin';
    const isPatient = session?.role === 'patient';

    document.body.classList.toggle('role-admin', isAdmin);
    document.body.classList.toggle('role-patient', isPatient);

    const ptStrip = $('#patientOverviewStrip');
    const adStrip = $('#adminOverviewStrip');
    if (ptStrip) ptStrip.hidden = !isPatient;
    if (adStrip) adStrip.hidden = !isAdmin;

    const rolePillLabel = $('#roleSessionLabel');
    if (rolePillLabel) {
      if (isAdmin) {
        rolePillLabel.textContent = `Admin · ${session.name || 'Reception Desk'}`;
      } else if (isPatient) {
        const pt = getActivePatient();
        rolePillLabel.textContent = `Patient · ${pt?.name || session.name || 'Guest'}`;
      }
    }

    const lang = ui().getLanguage();
    const overviewNav = $('#navOverviewLabel');
    const wsLabel = $('#sidebarWorkspaceLabel');
    const ovEyebrow = $('#overviewEyebrowText');
    const ovTitle = $('#overviewTitleText');
    const ovLead = $('#overviewLeadText');

    if (isAdmin) {
      if (overviewNav) overviewNav.textContent = lang === 'hi' ? 'रिसेप्शन डैशबोर्ड' : 'Reception Dashboard';
      if (wsLabel) wsLabel.textContent = lang === 'hi' ? 'प्रशासन व रिसेप्शन' : 'RECEPTION & ADMIN';
      if (ovEyebrow) ovEyebrow.textContent = lang === 'hi' ? 'लाइव अस्पताल नियंत्रण केंद्र' : 'LIVE RECEPTION & WARD COMMAND';
      if (ovTitle) ovTitle.innerHTML = lang === 'hi' ? 'रिसेप्शन डेस्क, <em>रीयल-टाइम नियंत्रण।</em>' : 'Reception overview, <em>everything in sync.</em>';
      if (ovLead) ovLead.textContent = lang === 'hi'
        ? 'मरीज़ रिकॉर्ड, बेड/रूम स्थिति, डॉक्टर अपॉइंटमेंट, नर्स कॉल और 1-क्लिक फोन/व्हाट्सएप सूचनाएँ देखें।'
        : 'Monitor admitted patients, bed occupancy, doctor appointments, nurse calls, and trigger 1-click Phone & WhatsApp alerts.';
    } else {
      if (overviewNav) overviewNav.textContent = lang === 'hi' ? 'मुख्य पृष्ठ' : 'Overview';
      if (wsLabel) wsLabel.textContent = lang === 'hi' ? 'मरीज़ पोर्टल' : 'PATIENT PORTAL';
      if (ovEyebrow) ovEyebrow.textContent = lang === 'hi' ? 'आपका स्वास्थ्य और देखभाल पोर्टल' : 'YOUR PERSONAL CARE & WELLNESS PORTAL';
      if (ovTitle) ovTitle.innerHTML = lang === 'hi' ? 'बेहतर सेहत की ओर, <em>एक कदम हर दिन।</em>' : 'A healthier you, <em>one step at a time.</em>';
      if (ovLead) ovLead.textContent = lang === 'hi'
        ? 'आसान स्वास्थ्य जानकारी, डॉक्टर अपॉइंटमेंट, नर्स कॉल और दवा रिमाइंडर — एक ही सुरक्षित स्थान पर।'
        : 'Track your room & doctor care, call a nurse, book appointments, raise inquiries, and explore everyday wellness.';
    }

    // Ensure current active view is allowed for this role
    const activeView = $('.view.active');
    const allowedAttr = activeView?.getAttribute('data-roles');
    if (allowedAttr && !allowedAttr.split(',').includes(session?.role || 'patient')) {
      ui().navigate('overview');
    }
  }

  function completeLogin(newSession, targetView = 'overview') {
    session = newSession;
    saveSession(session);
    applyRoleExperience();
    renderAll();
    ui().enterMainWebsite(targetView);
    syncFromServerIfAvailable();
  }

  function loginAsGuest(targetView = 'assistant') {
    completeLogin({
      role: 'patient',
      patientId: 'PT-1001',
      name: 'Guest Patient',
      isGuest: true
    }, targetView);
  }

  // ---------------------------------------------------------------------------
  // Rendering Functions
  // ---------------------------------------------------------------------------
  function renderOverviewRoleStrips() {
    const activeNurseCalls = db.nurseCalls.filter(n => n.status !== 'resolved');
    const openInquiries = db.inquiries.filter(i => i.status !== 'resolved');
    const queueTotal = activeNurseCalls.length + openInquiries.length;

    const queueBadge = $('#navDeskQueueBadge');
    if (queueBadge) {
      queueBadge.hidden = queueTotal === 0;
      queueBadge.textContent = String(queueTotal);
    }
    const recSubBadge = $('#recQueueCountBadge');
    if (recSubBadge) recSubBadge.textContent = String(queueTotal);

    if (session?.role === 'admin') {
      const occupiedBeds = db.beds.filter(b => b.status === 'occupied').length;
      const availableBeds = db.beds.filter(b => b.status === 'available').length;
      const pendingApts = db.appointments.filter(a => a.status === 'pending' || a.status === 'confirmed').length;
      const admittedCount = db.patients.filter(p => p.admissionType === 'admitted').length;

      const adminKpis = $('#adminOverviewKpis');
      if (adminKpis) {
        adminKpis.innerHTML = `
          <div class="kpi-card">
            <span class="kpi-kicker">PATIENTS RECORDED</span>
            <span class="kpi-value">${db.patients.length}</span>
            <span class="kpi-sub">${admittedCount} admitted · ${db.patients.length - admittedCount} OPD/discharged</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-kicker">BED &amp; ROOM MATRIX</span>
            <span class="kpi-value">${occupiedBeds} / ${db.beds.length}</span>
            <span class="kpi-sub">${availableBeds} beds available now</span>
          </div>
          <div class="kpi-card kpi-highlight">
            <span class="kpi-kicker">APPOINTMENTS</span>
            <span class="kpi-value">${pendingApts} Active</span>
            <span class="kpi-sub">${db.appointments.filter(a => a.status === 'pending').length} awaiting confirmation</span>
          </div>
          <div class="kpi-card ${queueTotal > 0 ? 'kpi-alert' : ''}">
            <span class="kpi-kicker">NURSE CALLS &amp; QUERIES</span>
            <span class="kpi-value">${activeNurseCalls.length} Calls · ${openInquiries.length} Queries</span>
            <span class="kpi-sub">${db.notifications.length} Phone/WhatsApp alerts sent</span>
          </div>
        `;
      }

      const alertStrip = $('#adminLiveAlertStrip');
      if (alertStrip) {
        if (activeNurseCalls.length > 0) {
          const top = activeNurseCalls[0];
          alertStrip.innerHTML = `
            <div class="live-alert-banner">
              <div>
                <strong>Active Nurse Call: ${esc(top.patientName)} (${esc(top.wardRoom)})</strong>
                <span> — ${esc(top.requestType)}${top.note ? `: ${esc(top.note)}` : ''}</span>
              </div>
              <div class="rec-card-actions">
                <button type="button" class="btn btn-primary btn-small" data-nurse-resolve="${esc(top.id)}" data-next-status="acknowledged">Acknowledge</button>
                <button type="button" class="btn btn-outline btn-small" data-go="reception" data-rec-tab="desk-queue">Open Queue</button>
              </div>
            </div>
          `;
        } else {
          alertStrip.innerHTML = '';
        }
      }
    }

    if (session?.role === 'patient') {
      const pt = getActivePatient();
      const myApts = db.appointments.filter(a => a.patientId === pt.id);
      const nextApt = myApts.find(a => a.status !== 'cancelled' && a.status !== 'completed');
      const myAlerts = db.notifications.filter(n => n.patientId === pt.id);
      const myCalls = db.nurseCalls.filter(n => n.patientId === pt.id && n.status !== 'resolved');

      const ptBadge = $('#navPatientAlertBadge');
      if (ptBadge) {
        ptBadge.hidden = myAlerts.length === 0;
        ptBadge.textContent = String(myAlerts.length);
      }

      const ptKpis = $('#patientOverviewKpis');
      if (ptKpis) {
        ptKpis.innerHTML = `
          <div class="kpi-card">
            <span class="kpi-kicker">MY BED / ROOM</span>
            <span class="kpi-value">${esc(pt.wardRoom || 'OPD Care')}</span>
            <span class="kpi-sub">ID: ${esc(pt.id)} · ${esc(pt.admissionType.toUpperCase())}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-kicker">ATTENDING DOCTOR</span>
            <span class="kpi-value">${esc(pt.doctorName || 'Duty Doctor')}</span>
            <span class="kpi-sub">${esc(pt.ills || 'General Wellness')}</span>
          </div>
          <div class="kpi-card kpi-highlight">
            <span class="kpi-kicker">NEXT APPOINTMENT</span>
            <span class="kpi-value">${nextApt ? `${esc(nextApt.date)} · ${esc(nextApt.time)}` : 'None booked'}</span>
            <span class="kpi-sub">${nextApt ? `${esc(nextApt.doctorName)} (${esc(nextApt.status)})` : 'Book anytime in Care Desk'}</span>
          </div>
          <div class="kpi-card ${myCalls.length > 0 ? 'kpi-alert' : ''}">
            <span class="kpi-kicker">NURSE &amp; ALERTS</span>
            <span class="kpi-value">${myAlerts.length} Alerts</span>
            <span class="kpi-sub">${myCalls.length} active nurse request(s)</span>
          </div>
        `;
      }
    }
  }

  function populateSelectOptions() {
    // Doctor dropdowns
    const docOptions = db.doctors.map(d =>
      `<option value="${esc(d.id)}">${esc(d.name)} — ${esc(d.specialty)} (${esc(d.room)})</option>`
    ).join('');
    if ($('#recPtDoctor')) $('#recPtDoctor').innerHTML = docOptions;
    if ($('#adminAptDoctor')) $('#adminAptDoctor').innerHTML = docOptions;
    if ($('#ptAptDoctor')) $('#ptAptDoctor').innerHTML = docOptions;

    // Bed dropdown on patient form
    const editId = $('#recPatientEditId')?.value || '';
    const bedOptions = [`<option value="">No Bed (OPD / Discharged)</option>`].concat(
      db.beds.map(b => {
        const takenByOther = b.patientId && b.patientId !== editId;
        const occupant = takenByOther ? db.patients.find(p => p.id === b.patientId)?.name : '';
        return `<option value="${esc(b.id)}">${esc(b.ward)} · ${esc(b.room)} · ${esc(b.bedNumber)} (${takenByOther ? `Occupied: ${esc(occupant)}` : esc(b.status)})</option>`;
      })
    ).join('');
    if ($('#recPtBed')) $('#recPtBed').innerHTML = bedOptions;

    // Patient dropdowns (Appointments & Notifier)
    const ptOptions = db.patients.map(p =>
      `<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.id)} · ${esc(p.wardRoom || 'OPD')})</option>`
    ).join('');
    if ($('#adminAptPatient')) $('#adminAptPatient').innerHTML = ptOptions;

    const notifySelect = $('#notifierPatientSelect');
    if (notifySelect) {
      const prev = notifySelect.value;
      notifySelect.innerHTML = ptOptions + `<option value="CUSTOM">Manual Phone / WhatsApp Number</option>`;
      if (prev && [...notifySelect.options].some(o => o.value === prev)) {
        notifySelect.value = prev;
      }
      syncNotifierComposerFromPatient();
    }

    // Doctor roster mini list
    const rosterEl = $('#adminDoctorRosterList');
    if (rosterEl) {
      rosterEl.innerHTML = db.doctors.map(d => `
        <div class="doctor-mini-item">
          <strong>${esc(d.name)} · ${esc(d.room)}</strong>
          <span>${esc(d.specialty)} | ${esc(d.schedule)}</span>
        </div>
      `).join('');
    }
  }

  function renderPatientsList() {
    const listEl = $('#recPatientList');
    if (!listEl) return;
    const q = patientSearchQuery.trim().toLowerCase();
    const filtered = db.patients.filter(p => {
      if (patientFilter !== 'all' && p.admissionType !== patientFilter) return false;
      if (!q) return true;
      return [p.id, p.name, p.ills, p.phone, p.wardRoom, p.doctorName, p.medicines]
        .some(val => String(val || '').toLowerCase().includes(q));
    });

    if (!filtered.length) {
      listEl.innerHTML = '<div class="panel empty-mini">No patient records match the current filter.</div>';
      return;
    }

    listEl.innerHTML = filtered.map(p => `
      <div class="rec-card">
        <div class="rec-card-top">
          <div class="rec-card-title">
            <strong>${esc(p.name)}</strong>
            <span class="rec-id-tag">${esc(p.id)}</span>
            <span class="status-badge status-${esc(p.admissionType)}">${esc(p.admissionType)}</span>
          </div>
          <span class="rec-id-tag">${esc(p.age)} yrs · ${esc(p.gender)} · ${esc(p.bloodGroup || 'Unknown')}</span>
        </div>

        <div class="rec-meta-grid">
          <div><b>Illness / Complaint:</b> ${esc(p.ills || '—')}</div>
          <div><b>Bed / Room:</b> ${esc(p.wardRoom || 'OPD')}</div>
          <div><b>Doctor:</b> ${esc(p.doctorName || '—')}</div>
          <div><b>Phone / WhatsApp:</b> ${esc(p.phone)}</div>
          <div><b>Medicines / Allergies:</b> ${esc(p.medicines || 'None noted')}</div>
          <div><b>Notes:</b> ${esc(p.diagnosisNotes || '—')}</div>
        </div>

        <div class="rec-card-actions">
          <button type="button" class="btn btn-primary btn-small" data-open-quick-notify="${esc(p.id)}" data-qn-default="medicine">Notify Phone/WhatsApp</button>
          <button type="button" class="btn btn-outline btn-small" data-instant-notify="${esc(p.id)}" data-tpl="checkup">1-Click Checkup Alert</button>
          <button type="button" class="btn btn-outline btn-small" data-edit-patient="${esc(p.id)}">Edit</button>
          ${p.admissionType !== 'discharged' ? `<button type="button" class="btn btn-outline btn-small" data-discharge-patient="${esc(p.id)}">Discharge + Notify</button>` : ''}
          <button type="button" class="btn btn-outline btn-small" data-delete-patient="${esc(p.id)}">Remove</button>
        </div>
      </div>
    `).join('');
  }

  function renderBedsGrid() {
    const summaryEl = $('#bedOccupancySummary');
    if (summaryEl) {
      const occ = db.beds.filter(b => b.status === 'occupied').length;
      const avail = db.beds.filter(b => b.status === 'available').length;
      const clean = db.beds.filter(b => b.status === 'cleaning').length;
      summaryEl.innerHTML = `
        <span class="status-badge status-occupied">${occ} Occupied</span>
        <span class="status-badge status-available">${avail} Available</span>
        <span class="status-badge status-cleaning">${clean} Cleaning</span>
      `;
    }
    const gridEl = $('#recBedGrid');
    if (!gridEl) return;
    const filtered = db.beds.filter(b => bedFilter === 'all' || b.type === bedFilter);
    const assignCandidates = db.patients.filter(p => p.admissionType !== 'discharged');

    gridEl.innerHTML = filtered.map(b => {
      const occupant = b.patientId ? db.patients.find(p => p.id === b.patientId) : null;
      return `
        <div class="bed-card is-${esc(b.status)}">
          <div class="bed-card-head">
            <div>
              <strong>${esc(b.room)} · ${esc(b.bedNumber)}</strong>
              <small>${esc(b.ward)} (${esc(b.type)})</small>
            </div>
            <span class="status-badge status-${esc(b.status)}">${esc(b.status)}</span>
          </div>

          ${occupant ? `
            <div class="rec-meta-grid">
              <div><b>Patient:</b> ${esc(occupant.name)} (${esc(occupant.id)})</div>
              <div><b>Illness:</b> ${esc(occupant.ills)}</div>
              <div><b>Doctor:</b> ${esc(occupant.doctorName)}</div>
            </div>
            <div class="rec-card-actions">
              <button type="button" class="btn btn-primary btn-small" data-open-quick-notify="${esc(occupant.id)}" data-qn-default="medicine">Notify</button>
              <button type="button" class="btn btn-outline btn-small" data-bed-action="discharge" data-bed-id="${esc(b.id)}">Discharge &amp; Free</button>
            </div>
          ` : `
            <div class="bed-assign-row">
              <select data-bed-assign-select="${esc(b.id)}">
                <option value="">Select patient to assign…</option>
                ${assignCandidates.map(p => `<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.id)})</option>`).join('')}
              </select>
              <button type="button" class="btn btn-primary btn-small" data-bed-action="assign" data-bed-id="${esc(b.id)}">Assign</button>
            </div>
            <div class="rec-card-actions">
              ${b.status === 'cleaning'
                ? `<button type="button" class="btn btn-outline btn-small" data-bed-action="available" data-bed-id="${esc(b.id)}">Mark Ready</button>`
                : `<button type="button" class="btn btn-outline btn-small" data-bed-action="cleaning" data-bed-id="${esc(b.id)}">Mark Cleaning</button>`
              }
            </div>
          `}
        </div>
      `;
    }).join('');
  }

  function renderAdminAppointments() {
    const listEl = $('#adminAppointmentList');
    if (!listEl) return;
    const items = db.appointments.filter(a => aptFilter === 'all' || a.status === aptFilter);
    if (!items.length) {
      listEl.innerHTML = '<div class="panel empty-mini">No appointments in this filter.</div>';
      return;
    }

    listEl.innerHTML = items.map(a => `
      <div class="rec-card">
        <div class="rec-card-top">
          <div class="rec-card-title">
            <strong>${esc(a.patientName)}</strong>
            <span class="rec-id-tag">${esc(a.id)}</span>
            <span class="status-badge status-${esc(a.status)}">${esc(a.status)}</span>
          </div>
          <span class="rec-id-tag">${esc(a.date)} · ${esc(a.time)}</span>
        </div>
        <div class="rec-meta-grid">
          <div><b>Doctor:</b> ${esc(a.doctorName)} (${esc(a.department)})</div>
          <div><b>Reason:</b> ${esc(a.reason)}</div>
          <div><b>Booked By:</b> ${esc(a.bookedBy)}</div>
        </div>
        <div class="rec-card-actions">
          ${a.status === 'pending' ? `<button type="button" class="btn btn-primary btn-small" data-apt-status="${esc(a.id)}" data-status="confirmed">Confirm</button>` : ''}
          ${a.status !== 'completed' && a.status !== 'cancelled' ? `<button type="button" class="btn btn-outline btn-small" data-apt-status="${esc(a.id)}" data-status="completed">Checkup Done</button>` : ''}
          ${a.status !== 'cancelled' && a.status !== 'completed' ? `<button type="button" class="btn btn-outline btn-small" data-apt-status="${esc(a.id)}" data-status="cancelled">Cancel</button>` : ''}
          <button type="button" class="btn btn-outline btn-small" data-notify-apt="${esc(a.id)}">1-Click Notify Appointment</button>
        </div>
      </div>
    `).join('');
  }

  function renderAdminQueue() {
    const nurseEl = $('#adminNurseCallList');
    if (nurseEl) {
      if (!db.nurseCalls.length) {
        nurseEl.innerHTML = '<div class="empty-mini">No nurse call requests right now.</div>';
      } else {
        nurseEl.innerHTML = db.nurseCalls.map(n => `
          <div class="queue-item ${n.urgency === 'urgent' && n.status !== 'resolved' ? 'is-urgent' : ''}">
            <div class="queue-item-head">
              <strong>${esc(n.patientName)} · ${esc(n.wardRoom)}</strong>
              <span class="status-badge status-${esc(n.status)}">${esc(n.status)}</span>
            </div>
            <p><b>${esc(n.requestType)}</b> (${esc(n.urgency)}) — ${esc(n.note || 'Bedside request')} · <small>${esc(formatTimeAgo(n.createdAt))}</small></p>
            <div class="rec-card-actions">
              ${n.status === 'requested' ? `<button type="button" class="btn btn-primary btn-small" data-nurse-resolve="${esc(n.id)}" data-next-status="acknowledged">Acknowledge</button>` : ''}
              ${n.status !== 'resolved' ? `<button type="button" class="btn btn-outline btn-small" data-nurse-resolve="${esc(n.id)}" data-next-status="resolved">Mark Resolved</button>` : ''}
              <button type="button" class="btn btn-outline btn-small" data-open-quick-notify="${esc(n.patientId)}" data-qn-default="checkup">Notify Patient</button>
            </div>
          </div>
        `).join('');
      }
    }

    const inqEl = $('#adminInquiryList');
    if (inqEl) {
      if (!db.inquiries.length) {
        inqEl.innerHTML = '<div class="empty-mini">No patient inquiries right now.</div>';
      } else {
        inqEl.innerHTML = db.inquiries.map(i => `
          <div class="queue-item">
            <div class="queue-item-head">
              <strong>${esc(i.subject)}</strong>
              <span class="status-badge status-${esc(i.status)}">${esc(i.status)}</span>
            </div>
            <p><b>${esc(i.patientName)}</b> (${esc(i.wardRoom)}) · ${esc(i.category)}: ${esc(i.message)}</p>
            ${i.reply ? `<div class="queue-reply-box"><b>Reception Reply:</b> ${esc(i.reply)}</div>` : ''}
            <form class="inline-reply-form" data-inquiry-reply-form="${esc(i.id)}">
              <input type="text" required placeholder="Type reply to patient…" value="${esc(i.reply || '')}" />
              <button type="submit" class="btn btn-primary btn-small">Reply &amp; Resolve</button>
            </form>
          </div>
        `).join('');
      }
    }
  }

  function syncNotifierComposerFromPatient() {
    const sel = $('#notifierPatientSelect');
    if (!sel) return;
    const pt = db.patients.find(p => p.id === sel.value);
    if (pt) {
      if ($('#notifierPhoneInput')) $('#notifierPhoneInput').value = pt.phone || '';
      if ($('#notifierWhatsappInput')) $('#notifierWhatsappInput').value = pt.whatsapp || pt.phone || '';
      const tpl = buildNotificationTemplate(notifierTemplateKey, pt);
      if ($('#notifierTitleInput')) $('#notifierTitleInput').value = tpl.title;
      if ($('#notifierMessageInput')) $('#notifierMessageInput').value = tpl.message;

      // Sync Schedule Reminder defaults when patient selection updates
      if ($('#schedPatientName')) $('#schedPatientName').value = pt.name || '';
      if ($('#schedRoom')) $('#schedRoom').value = pt.wardRoom || 'OPD';
      if ($('#schedPhone')) $('#schedPhone').value = pt.whatsapp || pt.phone || '';
      if ($('#schedSubject')) $('#schedSubject').value = tpl.title || 'HealthSakhi Medication Reminder';
      if ($('#schedMessage')) $('#schedMessage').value = tpl.message || '';
    } else if (sel.value === 'CUSTOM') {
      const tpl = buildNotificationTemplate(notifierTemplateKey, { name: 'Valued Patient', wardRoom: 'OPD' });
      if ($('#notifierTitleInput')) $('#notifierTitleInput').value = tpl.title;
      if ($('#notifierMessageInput')) $('#notifierMessageInput').value = tpl.message;
    }
    updateLiveNotifierPreview();
  }

  function renderQuickNotifyMatrix() {
    const el = $('#quickNotifyMatrix');
    if (!el) return;
    el.innerHTML = db.patients.map(p => `
      <div class="quick-notify-row">
        <div class="quick-notify-row-head">
          <div>
            <strong>${esc(p.name)}</strong> <small>(${esc(p.id)} · ${esc(p.wardRoom || 'OPD')})</small>
          </div>
          <small>${esc(p.phone)}</small>
        </div>
        <div class="quick-notify-btns">
          <button type="button" class="btn btn-primary btn-small" data-instant-notify="${esc(p.id)}" data-tpl="medicine">Notify Medicine</button>
          <button type="button" class="btn btn-outline btn-small" data-instant-notify="${esc(p.id)}" data-tpl="appointment">Notify Appointment</button>
          <button type="button" class="btn btn-outline btn-small" data-instant-notify="${esc(p.id)}" data-tpl="checkup">Notify Checkup</button>
          <button type="button" class="btn btn-outline btn-small" data-instant-notify="${esc(p.id)}" data-tpl="discharge">Notify Discharge</button>
        </div>
      </div>
    `).join('');
  }

  function renderNotifierLog() {
    const el = $('#notifierLogList');
    if (!el) return;
    if (!db.notifications.length) {
      el.innerHTML = '<div class="empty-mini">No notifications dispatched yet.</div>';
      return;
    }
    el.innerHTML = db.notifications.slice(0, 30).map(n => `
      <div class="notify-log-item">
        <div class="queue-item-head">
          <strong>${esc(n.patientName)} · ${esc(n.title)}</strong>
          <span class="status-badge status-${esc(n.status)}">${esc(n.channel)} · ${esc(n.category)}</span>
        </div>
        <p>${esc(n.message)}</p>
        <div class="rec-card-actions">
          <small>${esc(n.phone)} · ${esc(formatTimeAgo(n.createdAt))} · ${esc(n.providerResult || '')}</small>
          <button type="button" class="btn btn-outline btn-small" data-resend-notify="${esc(n.id)}">Re-Send</button>
        </div>
      </div>
    `).join('');
  }

  function renderPatientDesk() {
    if (session?.role !== 'patient') return;
    const pt = getActivePatient();

    const banner = $('#patientCareBanner');
    if (banner) {
      banner.innerHTML = `
        <div class="patient-care-grid">
          <div class="patient-care-item">
            <strong>Patient ID &amp; Name</strong>
            <span>${esc(pt.name)} (${esc(pt.id)})</span>
          </div>
          <div class="patient-care-item">
            <strong>Assigned Bed / Room</strong>
            <span>${esc(pt.wardRoom || 'OPD / Outpatient')}</span>
          </div>
          <div class="patient-care-item">
            <strong>Attending Doctor</strong>
            <span>${esc(pt.doctorName || 'Duty Doctor')}</span>
          </div>
          <div class="patient-care-item">
            <strong>Illness / Care Focus</strong>
            <span>${esc(pt.ills || 'Everyday wellness')}</span>
          </div>
          <div class="patient-care-item">
            <strong>Prescribed Medicines</strong>
            <span>${esc(pt.medicines || 'No active prescription recorded')}</span>
          </div>
        </div>
      `;
    }

    const myCalls = db.nurseCalls.filter(n => n.patientId === pt.id);
    const nurseList = $('#patientNurseCallList');
    if (nurseList) {
      nurseList.innerHTML = myCalls.length ? myCalls.map(n => `
        <div class="queue-item">
          <div class="queue-item-head">
            <strong>${esc(n.requestType)}</strong>
            <span class="status-badge status-${esc(n.status)}">${esc(n.status)}</span>
          </div>
          <p>${esc(n.note || 'Sent to nursing station')} · <small>${esc(formatTimeAgo(n.createdAt))}</small></p>
        </div>
      `).join('') : '<div class="empty-mini">No nurse calls requested yet. Tap any button above if you need assistance.</div>';
    }

    const myApts = db.appointments.filter(a => a.patientId === pt.id);
    const aptList = $('#patientAppointmentList');
    if (aptList) {
      aptList.innerHTML = myApts.length ? myApts.map(a => `
        <div class="queue-item">
          <div class="queue-item-head">
            <strong>${esc(a.doctorName)} (${esc(a.department)})</strong>
            <span class="status-badge status-${esc(a.status)}">${esc(a.status)}</span>
          </div>
          <p>${esc(a.date)} at ${esc(a.time)} — ${esc(a.reason)}</p>
        </div>
      `).join('') : '<div class="empty-mini">No appointments scheduled yet.</div>';
    }

    const myInqs = db.inquiries.filter(i => i.patientId === pt.id);
    const inqList = $('#patientInquiryList');
    if (inqList) {
      inqList.innerHTML = myInqs.length ? myInqs.map(i => `
        <div class="queue-item">
          <div class="queue-item-head">
            <strong>${esc(i.subject)}</strong>
            <span class="status-badge status-${esc(i.status)}">${esc(i.status)}</span>
          </div>
          <p>${esc(i.category)}: ${esc(i.message)}</p>
          ${i.reply ? `<div class="queue-reply-box"><b>Reception Reply:</b> ${esc(i.reply)}</div>` : ''}
        </div>
      `).join('') : '<div class="empty-mini">No inquiries submitted yet.</div>';
    }

    renderPatientNotifications();
  }

  function renderPatientNotifications() {
    if (session?.role !== 'patient') return;
    const pt = getActivePatient();
    const myNotifs = db.notifications.filter(n => n.patientId === pt.id);
    const unreadCount = myNotifs.filter(n => !n.read).length;

    const alertsCountBadge = $('#ptAlertsCountBadge');
    if (alertsCountBadge) alertsCountBadge.textContent = String(myNotifs.length);

    const topBellBadge = $('#patientTopBellBadge');
    if (topBellBadge) {
      topBellBadge.hidden = unreadCount === 0;
      topBellBadge.textContent = String(unreadCount);
    }

    const navAlertBadge = $('#navPatientAlertBadge');
    if (navAlertBadge) {
      navAlertBadge.hidden = unreadCount === 0;
      navAlertBadge.textContent = String(unreadCount);
    }

    const drawerList = $('#patientInAppDrawerList');
    if (drawerList) {
      drawerList.innerHTML = myNotifs.length ? myNotifs.slice(0, 6).map(n => `
        <div class="inapp-drawer-item ${n.read ? '' : 'is-unread'}">
          <div class="queue-item-head">
            <strong>${esc(n.title)}</strong>
            <span class="status-badge status-${n.read ? 'completed' : 'confirmed'}">${n.read ? 'Read' : 'New'}</span>
          </div>
          <p>${esc(n.message)}</p>
          <div class="rec-card-actions">
            <small>${esc(formatTimeAgo(n.createdAt))}</small>
            ${!n.read ? `<button type="button" class="btn btn-outline btn-small" data-mark-alert-read="${esc(n.id)}">Mark Read</button>` : ''}
          </div>
        </div>
      `).join('') : '<div class="empty-mini">No notifications received yet.</div>';
    }

    const listEl = $('#patientNotificationList');
    if (!listEl) return;
    listEl.innerHTML = myNotifs.length ? myNotifs.map(n => `
      <div class="notify-log-item ${n.read ? '' : 'is-unread'}">
        <div class="queue-item-head">
          <strong>${esc(n.title)}</strong>
          <span class="status-badge status-${n.read ? 'completed' : 'confirmed'}">${esc(n.category)} · ${esc(n.channel)} ${n.read ? '· Read' : '· New'}</span>
        </div>
        <p>${esc(n.message)}</p>
        <div class="rec-card-actions">
          <small>${esc(formatTimeAgo(n.createdAt))} · ${esc(n.providerResult || 'In-App Alert')}</small>
          ${!n.read ? `<button type="button" class="btn btn-outline btn-small" data-mark-alert-read="${esc(n.id)}">Acknowledge</button>` : ''}
        </div>
      </div>
    `).join('') : '<div class="empty-mini">No alerts received from reception yet.</div>';
  }

  let activeEmergencyPatientPhone = '';

  function syncEmergencyWardAutofill(forceOverwrite = false) {
    const nameInput = $('#emAlertPatient');
    const roomInput = $('#emAlertRoom');
    const datalist = $('#emAlertPatientList');
    if (!nameInput || !roomInput) return;

    if (datalist) {
      datalist.innerHTML = db.patients.map(p => `<option value="${esc(p.name)}">${esc(p.wardRoom || 'OPD')}</option>`).join('');
    }

    const activePt = session?.role === 'patient'
      ? getActivePatient()
      : (db.patients.find(p => p.admissionType === 'admitted') || db.patients[0]);

    if (activePt) {
      if (forceOverwrite || !nameInput.value.trim()) {
        nameInput.value = activePt.name || '';
        roomInput.value = activePt.wardRoom || 'Emergency Ward';
        activeEmergencyPatientPhone = activePt.whatsapp || activePt.phone || '';
        return;
      }
      const matched = db.patients.find(p => p.name.toLowerCase() === nameInput.value.trim().toLowerCase());
      if (matched) {
        if (forceOverwrite || !roomInput.value.trim()) {
          roomInput.value = matched.wardRoom || 'Emergency Ward';
        }
        activeEmergencyPatientPhone = matched.whatsapp || matched.phone || '';
      }
    }
  }

  function renderAll() {
    updateSyncBadge();
    renderOverviewRoleStrips();
    populateSelectOptions();
    renderPatientsList();
    renderBedsGrid();
    renderAdminAppointments();
    renderAdminQueue();
    renderQuickNotifyMatrix();
    renderNotifierLog();
    renderPatientDesk();
    syncEmergencyWardAutofill(false);
  }

  // ---------------------------------------------------------------------------
  // Receptionist Actions & Modals
  // ---------------------------------------------------------------------------
  function switchRecTab(tabName) {
    activeRecTab = tabName;
    $$('.rec-subtab[data-rec-tab]').forEach(b => b.classList.toggle('active', b.dataset.recTab === tabName));
    $$('.rec-panel').forEach(p => {
      p.hidden = p.id !== `recPanel-${tabName}`;
    });
  }

  function switchDeskTab(tabName) {
    $$('[data-desk-tab]').forEach(b => b.classList.toggle('active', b.dataset.deskTab === tabName));
    $$('[data-desk-panel]').forEach(p => {
      p.hidden = p.dataset.deskPanel !== tabName;
    });
  }

  function loadPatientIntoForm(patientId) {
    const p = db.patients.find(pt => pt.id === patientId);
    if (!p) return;
    $('#recPatientEditId').value = p.id;
    populateSelectOptions();
    $('#recPtName').value = p.name || '';
    $('#recPtAge').value = p.age || 30;
    $('#recPtGender').value = p.gender || 'Male';
    $('#recPtBlood').value = p.bloodGroup || 'O+';
    $('#recPtPhone').value = p.phone || '';
    $('#recPtWhatsapp').value = p.whatsapp || '';
    $('#recPtPin').value = p.pin || '1234';
    $('#recPtAdmission').value = p.admissionType || 'admitted';
    $('#recPtIlls').value = p.ills || '';
    $('#recPtNotes').value = p.diagnosisNotes || '';
    $('#recPtMedicines').value = p.medicines || '';
    if (p.doctorId) $('#recPtDoctor').value = p.doctorId;
    if (p.bedId) $('#recPtBed').value = p.bedId;
    const moreDetails = $('#receptionPatientForm .form-more-details');
    if (moreDetails) moreDetails.open = Boolean(p.medicines || p.diagnosisNotes);
    $('#recPtSubmitLabel').textContent = `Update ${p.name}`;
    $('#recPtName').focus();
  }

  function resetPatientForm() {
    $('#recPatientEditId').value = '';
    $('#receptionPatientForm')?.reset();
    $('#recPtPin').value = '1234';
    $('#recPtSubmitLabel').textContent = 'Save Patient Record';
    populateSelectOptions();
  }

  function openQuickNotifyModal(patientId, tplKey = 'medicine') {
    const p = db.patients.find(pt => pt.id === patientId);
    if (!p) return;
    qnTemplateKey = tplKey;
    $('#qnPatientId').value = p.id;
    $('#qnCategory').value = tplKey;
    $('#qnPhoneInput').value = p.phone || '';
    $('#qnWhatsappInput').value = p.whatsapp || p.phone || '';
    $('#quickNotifyRecipientMeta').textContent = `${p.name} (${p.id}) · ${p.wardRoom || 'OPD'} · ${p.doctorName || ''}`;
    $$('#qnTemplatePills .filter-pill').forEach(btn => btn.classList.toggle('active', btn.dataset.qnTpl === tplKey));
    const tpl = buildNotificationTemplate(tplKey, p);
    $('#qnMessageInput').value = tpl.message;
    $('#quickNotifyModal').hidden = false;
  }

  function closeQuickNotifyModal() {
    const m = $('#quickNotifyModal');
    if (m) m.hidden = true;
  }

  function openBackendModal() {
    const cfg = getBackendConfig();
    $('#backendModeSelect').value = cfg.mode;
    $('#backendUrlInput').value = cfg.url;
    $('#backendDeskPhoneInput').value = cfg.deskPhone;
    $('#backendTestStatus').hidden = true;
    $('#backendSettingsModal').hidden = false;
  }

  function closeBackendModal() {
    const m = $('#backendSettingsModal');
    if (m) m.hidden = true;
  }

  // ---------------------------------------------------------------------------
  // Alexa Voice Desk & Amazon Echo Skill Helpers
  // ---------------------------------------------------------------------------
  function computeLocalHospitalStats() {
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

  function detectAlexaIntentLocal(query, preferredLocale = '') {
    const raw = String(query || '').trim();
    const cleaned = raw.replace(/^\s*(?:hey\s+|ok\s+)?(?:alexa|अलेक्सा|एलेक्सा)[\s,.:!?-]*/i, '').trim() || raw;
    const lower = cleaned.toLowerCase();
    const hasDevanagari = /[\u0900-\u097F]/.test(cleaned);
    const hasHinglish = /\b(kitne|kitna|kitena|mere|paas|pas|abhi|is time|ise time|batao|batai|khali|khaali|mareez|mariz|pasent|pesent|bharti|kul|aaj|koi)\b/i.test(lower);
    const locale = (hasDevanagari || hasHinglish || String(preferredLocale).startsWith('hi')) ? 'hi-IN' : 'en-IN';

    const matchedPatient = (db?.patients || []).find(p => {
      const name = String(p.name || '').trim().toLowerCase();
      const id = String(p.id || '').trim().toLowerCase();
      if (!name && !id) return false;
      return (id && lower.includes(id)) || (name && name.split(/\s+/).some(part => part.length > 2 && lower.includes(part)));
    }) || null;

    let intentName = 'GetPatientCountIntent';
    if (/\b(help|kya kar|what can you do|commands|madad)\b/i.test(lower) || /मदद|क्या कर/.test(cleaned)) {
      intentName = 'AMAZON.HelpIntent';
    } else if (/\b(bed|beds|room|rooms|ward|icu|khali|khaali|empty|available)\b/i.test(lower) || /बेड|रूम|खाली/.test(cleaned)) {
      intentName = 'GetBedStatusIntent';
    } else if (/\b(nurse|call|urgent|inquiry|inquiries|query|alert)\b/i.test(lower) || /नर्स|कॉल|पूछताछ|अलर्ट/.test(cleaned)) {
      intentName = 'GetNurseCallStatusIntent';
    } else if (/\b(appointment|appointments|doctor|opd round|schedule)\b/i.test(lower) || /अपॉइंटमेंट|डॉक्टर/.test(cleaned)) {
      intentName = 'GetAppointmentStatusIntent';
    } else if (/\b(summary|overview|hospital status|full report|sab batao|haal)\b/i.test(lower) || /पूरा स्टेटस|रिपोर्ट/.test(cleaned)) {
      intentName = 'GetHospitalSummaryIntent';
    } else if (matchedPatient && !/\b(kitne|kitna|kitena|how many|count|total|kul)\b/i.test(lower) && !/कितने|कुल/.test(cleaned)) {
      intentName = 'GetPatientLookupIntent';
    }

    return { intentName, locale, matchedPatient, cleaned };
  }

  function buildLocalAlexaReply(query, preferredLocale = '') {
    const { intentName, locale, matchedPatient } = detectAlexaIntentLocal(query, preferredLocale);
    const stats = computeLocalHospitalStats();
    const isHi = locale.startsWith('hi');
    let speech = '';

    if (intentName === 'GetPatientLookupIntent' && matchedPatient) {
      speech = isHi
        ? `${matchedPatient.name} (${matchedPatient.id}) की स्थिति ${matchedPatient.admissionType} है। रूम या वार्ड: ${matchedPatient.wardRoom || 'OPD'}। डॉक्टर: ${matchedPatient.doctorName || 'Duty Doctor'}। समस्या: ${matchedPatient.ills || 'सामान्य जांच'}।`
        : `${matchedPatient.name} (${matchedPatient.id}) is currently ${matchedPatient.admissionType} at ${matchedPatient.wardRoom || 'OPD'} under ${matchedPatient.doctorName || 'Duty Doctor'}. Focus: ${matchedPatient.ills || 'General care'}.`;
    } else if (intentName === 'GetBedStatusIntent') {
      speech = isHi
        ? `अभी कुल ${stats.totalBeds} बेड में से ${stats.availableBeds} बेड खाली हैं, ${stats.occupiedBeds} बेड भरे हुए हैं, और ${stats.cleaningBeds} बेड सफाई में हैं।`
        : `Out of ${stats.totalBeds} total beds, ${stats.availableBeds} are available right now, ${stats.occupiedBeds} are occupied, and ${stats.cleaningBeds} are under cleaning.`;
    } else if (intentName === 'GetAppointmentStatusIntent') {
      const totalApts = stats.confirmedAppointments + stats.pendingAppointments;
      speech = isHi
        ? `अभी कुल ${totalApts} सक्रिय अपॉइंटमेंट हैं — ${stats.confirmedAppointments} कन्फर्म और ${stats.pendingAppointments} पेंडिंग हैं।`
        : `You have ${totalApts} active doctor appointments: ${stats.confirmedAppointments} confirmed and ${stats.pendingAppointments} pending confirmation.`;
    } else if (intentName === 'GetNurseCallStatusIntent') {
      speech = isHi
        ? `इस समय ${stats.activeNurseCalls} सक्रिय नर्स कॉल${stats.urgentNurseCalls ? ` (जिनमें ${stats.urgentNurseCalls} अर्जेंट हैं)` : ''} और ${stats.openInquiries} खुले मरीज़ सवाल हैं।`
        : `There are ${stats.activeNurseCalls} active nurse calls${stats.urgentNurseCalls ? ` (${stats.urgentNurseCalls} urgent)` : ''} and ${stats.openInquiries} open patient inquiries.`;
    } else if (intentName === 'GetHospitalSummaryIntent') {
      speech = isHi
        ? `HealthSakhi का पूरा स्टेटस: अभी ${stats.activePatients} सक्रिय मरीज़ हैं (${stats.admittedCount} भर्ती, ${stats.opdCount} OPD), कुल ${stats.totalPatients} रिकॉर्ड दर्ज हैं। ${stats.totalBeds} में से ${stats.availableBeds} बेड खाली हैं, ${stats.confirmedAppointments + stats.pendingAppointments} अपॉइंटमेंट हैं, और ${stats.activeNurseCalls} नर्स कॉल सक्रिय हैं।`
        : `HealthSakhi summary: ${stats.activePatients} active patients (${stats.admittedCount} admitted, ${stats.opdCount} OPD, ${stats.totalPatients} total records). ${stats.availableBeds} of ${stats.totalBeds} beds are free, ${stats.confirmedAppointments + stats.pendingAppointments} appointments are active, and ${stats.activeNurseCalls} nurse calls are open.`;
    } else if (intentName === 'AMAZON.HelpIntent') {
      speech = isHi
        ? 'आप पूछ सकते हैं: इस टाइम मेरे पास कितने पेशेंट हैं, कितने बेड खाली हैं, आज कितने अपॉइंटमेंट हैं, या कोई नर्स कॉल है क्या?'
        : 'You can ask: How many patients do I have right now, how many beds are available, pending appointments, or active nurse calls.';
    } else if (stats.activePatients === 0) {
      speech = isHi
        ? `इस समय आपके पास कोई सक्रिय मरीज़ नहीं है। कुल ${stats.totalPatients} रिकॉर्ड में से सभी डिस्चार्ज हैं, और ${stats.availableBeds} बेड खाली हैं।`
        : `Right now you have no active patients. All ${stats.availableBeds} of ${stats.totalBeds} beds are available.`;
    } else {
      speech = isHi
        ? `इस समय आपके पास कुल ${stats.activePatients} सक्रिय मरीज़ हैं — ${stats.admittedCount} भर्ती और ${stats.opdCount} OPD में। कुल ${stats.totalBeds} में से ${stats.availableBeds} बेड खाली हैं, और ${stats.activeNurseCalls} सक्रिय नर्स कॉल है।`
        : `Right now you have ${stats.activePatients} active patients: ${stats.admittedCount} admitted and ${stats.opdCount} in OPD. ${stats.availableBeds} of ${stats.totalBeds} beds are available, with ${stats.activeNurseCalls} active nurse calls.`;
    }

    return { intentName, locale, speech, stats };
  }

  function renderAlexaStatPills(stats = computeLocalHospitalStats()) {
    const box = $('#alexaStatPills');
    if (!box) return;
    const isHi = ui().getLanguage() === 'hi';
    const items = isHi
      ? [
          `${stats.activePatients} सक्रिय मरीज़`,
          `${stats.admittedCount} भर्ती`,
          `${stats.opdCount} OPD`,
          `${stats.availableBeds}/${stats.totalBeds} बेड खाली`,
          `${stats.activeNurseCalls} नर्स कॉल`
        ]
      : [
          `${stats.activePatients} Active Patients`,
          `${stats.admittedCount} Admitted`,
          `${stats.opdCount} OPD`,
          `${stats.availableBeds}/${stats.totalBeds} Beds Free`,
          `${stats.activeNurseCalls} Nurse Calls`
        ];
    box.innerHTML = items.map(label => `<span class="alexa-stat-pill">${esc(label)}</span>`).join('');
  }

  function updateAlexaUiLabels() {
    const isHi = ui().getLanguage() === 'hi';
    const ring = $('#alexaRingDot');
    const speakBtn = $('#alexaSpeakNowBtn');
    const speakLabel = $('#alexaSpeakBtnLabel');
    const wakeBtn = $('#alexaWakeToggleBtn');
    const inputEl = $('#alexaTextInput');

    if (ring) {
      ring.classList.toggle('is-listening', alexaListening);
    }
    if (speakBtn) {
      speakBtn.classList.toggle('is-listening', alexaListening && !alexaWakeMode);
    }
    if (speakLabel) {
      if (alexaListening && !alexaWakeMode) {
        speakLabel.textContent = isHi ? 'सुन रही है… रुकें' : 'Listening… Stop';
      } else {
        speakLabel.textContent = isHi ? 'एलेक्सा से बोलें' : 'Speak to Alexa';
      }
    }
    if (wakeBtn) {
      wakeBtn.classList.toggle('is-active', alexaWakeMode);
      wakeBtn.setAttribute('aria-pressed', alexaWakeMode ? 'true' : 'false');
      const span = wakeBtn.querySelector('span');
      const label = alexaWakeMode
        ? (isHi ? 'वेक वर्ड "Alexa": चालू' : 'Wake Word "Alexa": On')
        : (isHi ? '"Alexa" वेक मोड' : 'Say "Alexa" Wake Mode');
      if (span) span.textContent = label;
      else wakeBtn.textContent = label;
    }
    if (inputEl) {
      inputEl.placeholder = isHi
        ? 'बोल कर या लिख कर पूछें: Alexa इस टाइम मेरे पास कितने पेशेंट हैं?'
        : 'Bol kar ya likh kar poochein: Alexa is time mere paas kitne patient hain?';
    }
  }

  function renderAlexaDeskState() {
    const stats = computeLocalHospitalStats();
    renderAlexaStatPills(stats);
    updateAlexaUiLabels();
    if (!alexaHasQueried && $('#alexaReplyText')) {
      const isHi = ui().getLanguage() === 'hi';
      $('#alexaReplyText').textContent = isHi
        ? `इस समय कुल ${stats.activePatients} सक्रिय मरीज़ हैं (${stats.admittedCount} भर्ती, ${stats.opdCount} OPD) और ${stats.availableBeds} बेड खाली हैं। "एलेक्सा से बोलें" दबाएं या कोई सवाल चुनें।`
        : `Live status: ${stats.activePatients} active patients (${stats.admittedCount} admitted, ${stats.opdCount} OPD) and ${stats.availableBeds} beds free. Tap "Speak to Alexa" or pick a prompt above.`;
      if ($('#alexaIntentTag')) {
        $('#alexaIntentTag').textContent = isHi ? 'तैयार' : 'Ready';
      }
    }
  }

  function formatIntentBadge(intentName) {
    const labels = {
      GetPatientCountIntent: 'Patient Count',
      GetBedStatusIntent: 'Bed Status',
      GetAppointmentStatusIntent: 'Appointments',
      GetNurseCallStatusIntent: 'Nurse Calls',
      GetHospitalSummaryIntent: 'Full Summary',
      GetPatientLookupIntent: 'Patient Lookup',
      'AMAZON.HelpIntent': 'Alexa Help'
    };
    return labels[intentName] || intentName || 'Alexa Reply';
  }

  function speakAlexaReply(text, locale = 'hi-IN') {
    if (!text) return;
    const ring = $('#alexaRingDot');
    if (typeof window.speechSynthesis === 'undefined') {
      if (ring) ring.classList.remove('is-speaking');
      return;
    }

    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel failures on restricted browsers
    }

    // Pause continuous wake-word recognition while Alexa speaks so it does not hear itself
    if (alexaWakeMode && alexaRecognition) {
      alexaSpeechPausedWake = true;
      try {
        alexaRecognition.stop();
      } catch {
        // Ignore stop race
      }
    }

    const utter = new SpeechSynthesisUtterance(text);
    const targetLang = String(locale || 'hi-IN').startsWith('hi') ? 'hi-IN' : 'en-IN';
    utter.lang = targetLang;
    utter.rate = 1.0;
    utter.pitch = 1.02;

    const voices = window.speechSynthesis.getVoices() || [];
    const exactVoice = voices.find(v => String(v.lang).toLowerCase() === targetLang.toLowerCase());
    const familyVoice = voices.find(v => String(v.lang).toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase()));
    if (exactVoice || familyVoice) {
      utter.voice = exactVoice || familyVoice;
    }

    const finishSpeaking = () => {
      if (ring) ring.classList.remove('is-speaking');
      if (alexaWakeMode && alexaSpeechPausedWake) {
        alexaSpeechPausedWake = false;
        clearTimeout(alexaRestartTimer);
        alexaRestartTimer = setTimeout(() => {
          if (alexaWakeMode && !alexaListening) startAlexaRecognition('wake');
        }, 320);
      }
    };

    utter.onstart = () => {
      if (ring) ring.classList.add('is-speaking');
    };
    utter.onend = finishSpeaking;
    utter.onerror = finishSpeaking;

    window.speechSynthesis.speak(utter);
  }

  async function askHealthSakhiAlexa(rawQuery, { speak = true } = {}) {
    const query = String(rawQuery || '').trim() || 'is time mere paas kitne patient hain';
    if ($('#alexaTextInput')) {
      $('#alexaTextInput').value = query;
    }

    const uiLang = ui().getLanguage() === 'hi' ? 'hi-IN' : 'en-IN';
    let result = null;

    if (session?.role === 'admin' && getBackendConfig().mode !== 'local') {
      const apiRes = await apiRequest('/api/alexa/ask', {
        method: 'POST',
        body: JSON.stringify({ query, locale: uiLang })
      });
      if (apiRes.ok && apiRes.data?.speech) {
        result = apiRes.data;
      }
    }

    if (!result) {
      result = buildLocalAlexaReply(query, uiLang);
    }

    alexaHasQueried = true;
    alexaLastSpeech = result.speech;
    alexaLastLocale = result.locale || 'hi-IN';

    if ($('#alexaIntentTag')) {
      $('#alexaIntentTag').textContent = formatIntentBadge(result.intentName);
    }
    if ($('#alexaReplyText')) {
      $('#alexaReplyText').textContent = result.speech;
    }
    renderAlexaStatPills(result.stats || computeLocalHospitalStats());

    if (speak) {
      speakAlexaReply(result.speech, alexaLastLocale);
    }
    return result;
  }

  function stopAlexaListening({ disableWake = false } = {}) {
    if (disableWake) alexaWakeMode = false;
    alexaSpeechPausedWake = false;
    alexaListening = false;
    clearTimeout(alexaRestartTimer);
    if (alexaRecognition) {
      const rec = alexaRecognition;
      alexaRecognition = null;
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.abort();
      } catch {
        // Ignore abort errors
      }
    }
    updateAlexaUiLabels();
  }

  function startAlexaRecognition(mode = 'single') {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      ui().showToast('Voice recognition is unavailable in this browser. Type your question or click a prompt below.');
      stopAlexaListening({ disableWake: true });
      return;
    }

    stopAlexaListening({ disableWake: mode !== 'wake' });
    if (mode === 'wake') alexaWakeMode = true;

    const rec = new SpeechRec();
    alexaRecognition = rec;
    alexaListening = true;
    rec.continuous = mode === 'wake';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    // hi-IN reliably captures Hindi, Hinglish ("is time mere paas kitne patient hain"), and Latin words
    rec.lang = ui().getLanguage() === 'hi' ? 'hi-IN' : 'en-IN';
    updateAlexaUiLabels();

    rec.onresult = event => {
      const latest = event.results[event.results.length - 1];
      const transcript = String(latest?.[0]?.transcript || '').trim();
      if (!transcript) return;

      if (mode === 'wake') {
        const wakeRegex = /(?:^|\b)(?:hey\s+|ok\s+)?(?:alexa|अलेक्सा|एलेक्सा)(?:\b|[\s,.:!?-]*)(.*)$/i;
        const match = transcript.match(wakeRegex);
        if (!match) return;
        const followUp = String(match[1] || '').trim() || 'is time mere paas kitne patient hain';
        playClinicalChime('notify');
        askHealthSakhiAlexa(followUp, { speak: true });
      } else {
        alexaListening = false;
        updateAlexaUiLabels();
        askHealthSakhiAlexa(transcript, { speak: true });
      }
    };

    rec.onerror = evt => {
      const errCode = evt?.error || '';
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        stopAlexaListening({ disableWake: true });
        ui().showToast('Microphone permission denied. Please allow mic access or type your query.');
        return;
      }
      if (mode !== 'wake') {
        alexaListening = false;
        updateAlexaUiLabels();
      }
    };

    rec.onend = () => {
      alexaListening = false;
      alexaRecognition = null;
      updateAlexaUiLabels();
      if (alexaWakeMode && !alexaSpeechPausedWake) {
        clearTimeout(alexaRestartTimer);
        alexaRestartTimer = setTimeout(() => {
          if (alexaWakeMode && !alexaListening && !alexaSpeechPausedWake) {
            startAlexaRecognition('wake');
          }
        }, 380);
      }
    };

    try {
      rec.start();
    } catch {
      alexaListening = false;
      alexaRecognition = null;
      updateAlexaUiLabels();
    }
  }

  function buildFallbackAlexaModel(langTag) {
    const isHi = langTag === 'hi-IN';
    return {
      interactionModel: {
        languageModel: {
          invocationName: isHi ? 'हेल्थ सखी' : 'health sakhi',
          intents: [
            {
              name: 'GetPatientCountIntent',
              slots: [],
              samples: isHi
                ? [
                    'इस टाइम मेरे पास कितने पेशेंट हैं',
                    'अभी मेरे पास कितने पेशेंट हैं',
                    'अभी मेरे पास कितने मरीज़ हैं',
                    'कुल कितने मरीज़ हैं',
                    'कितने पेशेंट एडमिट हैं',
                    'मरीज़ों की संख्या बताओ',
                    'पेशेंट काउंट बताओ'
                  ]
                : [
                    'how many patients do I have right now',
                    'how many patients are there right now',
                    'how many patients are admitted',
                    'total patient count',
                    'patient count',
                    'tell me my patient count',
                    'is time mere paas kitne patient hain',
                    'abhi mere paas kitne patient hain',
                    'kitne patient hain'
                  ]
            },
            {
              name: 'GetBedStatusIntent',
              slots: [],
              samples: isHi
                ? ['कितने बेड खाली हैं', 'बेड का स्टेटस बताओ', 'अस्पताल में कौन से बेड खाली हैं']
                : ['how many beds are available', 'bed availability', 'ward and bed status', 'check empty beds', 'kitne bed khali hain']
            },
            {
              name: 'GetAppointmentStatusIntent',
              slots: [],
              samples: isHi
                ? ['आज कितने अपॉइंटमेंट हैं', 'पेंडिंग अपॉइंटमेंट बताओ', 'डॉक्टर अपॉइंटमेंट का स्टेटस बताओ']
                : ['how many appointments today', 'pending appointments', 'check doctor appointments', 'aaj kitne appointment hain']
            },
            {
              name: 'GetNurseCallStatusIntent',
              slots: [],
              samples: isHi
                ? ['कोई नर्स कॉल है क्या', 'नर्स कॉल और पूछताछ बताओ', 'वार्ड में कोई अलर्ट है']
                : ['any active nurse calls', 'check nurse calls and inquiries', 'urgent ward alerts', 'koi nurse call hai kya']
            },
            {
              name: 'GetHospitalSummaryIntent',
              slots: [],
              samples: isHi
                ? ['अस्पताल का पूरा स्टेटस बताओ', 'रिसेप्शन रिपोर्ट बताओ', 'आज का हाल बताओ']
                : ['hospital status', 'clinic summary', 'give me full reception update', 'status report']
            },
            { name: 'AMAZON.HelpIntent', samples: [] },
            { name: 'AMAZON.CancelIntent', samples: [] },
            { name: 'AMAZON.StopIntent', samples: [] },
            { name: 'AMAZON.FallbackIntent', samples: [] }
          ],
          types: []
        }
      }
    };
  }

  async function copyTextToClipboard(text, toastMsg) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      ui().showToast(toastMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        ui().showToast(toastMsg);
      } catch {
        ui().showToast('Copy failed. Please copy from the dialog manually.');
      } finally {
        ta.remove();
      }
    }
  }

  async function copyAlexaModelJson(langTag) {
    let modelObj = null;
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      try {
        const resp = await fetch(`./alexa/interaction-model-${langTag}.json`);
        if (resp.ok) modelObj = await resp.json();
      } catch {
        // Fallback to inline model below
      }
    }
    const payload = JSON.stringify(modelObj || buildFallbackAlexaModel(langTag), null, 2);
    await copyTextToClipboard(payload, `Copied Alexa ${langTag} Skill JSON to clipboard.`);
  }

  function openAlexaSetupModal() {
    const cfg = getBackendConfig();
    const codeEl = $('#alexaWebhookUrlCode');
    if (codeEl) {
      codeEl.textContent = `${(cfg.url || 'http://localhost:3001').replace(/\/+$/, '')}/api/alexa`;
    }
    const modal = $('#alexaSetupModal');
    if (modal) modal.hidden = false;
  }

  function closeAlexaSetupModal() {
    const modal = $('#alexaSetupModal');
    if (modal) modal.hidden = true;
  }

  // ---------------------------------------------------------------------------
  // Event Bindings
  // ---------------------------------------------------------------------------
  // Intro Dual Login Tabs
  $$('.auth-role-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.authTab;
      $$('.auth-role-tab').forEach(tBtn => {
        const isSel = tBtn === tab;
        tBtn.classList.toggle('active', isSel);
        tBtn.setAttribute('aria-selected', String(isSel));
      });
      $('#patientLoginForm').hidden = target !== 'patient';
      $('#patientRegisterForm').hidden = true;
      $('#adminLoginForm').hidden = target !== 'admin';
      $('#patientAuthError').hidden = true;
      $('#adminAuthError').hidden = true;
    });
  });

  $('#togglePatientRegisterBtn')?.addEventListener('click', () => {
    $('#patientLoginForm').hidden = true;
    $('#patientRegisterForm').hidden = false;
    $('#patientRegError').hidden = true;
  });

  $('#backToPatientLoginBtn')?.addEventListener('click', () => {
    $('#patientRegisterForm').hidden = true;
    $('#patientLoginForm').hidden = false;
  });

  // Demo patient chips
  $('#fillSamplePatientBtn')?.addEventListener('click', () => {
    const pt = db.patients[0] || { id: 'PT-1001', pin: '1234' };
    $('#patientLoginIdentifier').value = pt.id;
    $('#patientLoginPin').value = pt.pin || '1234';
    $('#patientLoginForm').requestSubmit();
  });

  $$('[data-demo-patient]').forEach(btn => {
    btn.addEventListener('click', () => {
      const pt = db.patients.find(p => p.id === btn.dataset.demoPatient);
      if (!pt) return;
      $('#patientLoginIdentifier').value = pt.id;
      $('#patientLoginPin').value = pt.pin || '1234';
      $('#patientLoginForm').requestSubmit();
    });
  });

  // Demo admin chips
  $('#fillDemoAdminBtn')?.addEventListener('click', () => {
    $('#adminLoginUser').value = 'admin';
    $('#adminLoginPass').value = 'HealthSakhi@2026';
    $('#adminLoginForm').requestSubmit();
  });
  $('#fillDemoReceptionBtn')?.addEventListener('click', () => {
    $('#adminLoginUser').value = 'reception';
    $('#adminLoginPass').value = '1234';
    $('#adminLoginForm').requestSubmit();
  });

  // Patient Login Submit
  $('#patientLoginForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const identifier = $('#patientLoginIdentifier').value.trim();
    const pin = $('#patientLoginPin').value.trim();
    const errBox = $('#patientAuthError');
    errBox.hidden = true;

    const serverRes = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ role: 'patient', identifier, pin })
    });
    if (serverRes.ok && serverRes.data?.ok) {
      completeLogin({
        role: 'patient',
        token: serverRes.data.token,
        patientId: serverRes.data.user.id,
        name: serverRes.data.user.name
      }, 'overview');
      ui().showToast(`Welcome, ${serverRes.data.user.name}`);
      return;
    }
    if (!serverRes.offline && serverRes.status === 401) {
      errBox.textContent = serverRes.data?.error || 'Invalid Patient ID/Phone or PIN.';
      errBox.hidden = false;
      return;
    }

    // Local fallback verification
    const norm = normalizePhone(identifier);
    const match = db.patients.find(p =>
      p.id.toLowerCase() === identifier.toLowerCase() ||
      (norm && normalizePhone(p.phone) === norm)
    );
    if (!match || (match.pin && pin !== match.pin)) {
      errBox.textContent = 'Patient ID/Phone or PIN did not match. Try PT-1001 with PIN 1234 or register as a new patient.';
      errBox.hidden = false;
      return;
    }
    completeLogin({
      role: 'patient',
      patientId: match.id,
      name: match.name
    }, 'overview');
    ui().showToast(`Welcome back, ${match.name}`);
  });

  // New Patient Self-Registration Submit
  $('#patientRegisterForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('#regPatientName').value.trim();
    const age = Number($('#regPatientAge').value) || 28;
    const phone = normalizePhone($('#regPatientPhone').value);
    const pin = $('#regPatientPin').value.trim() || '1234';
    const ills = $('#regPatientIlls').value.trim() || 'General consultation';
    const errBox = $('#patientRegError');
    errBox.hidden = true;

    if (!name || !phone || phone.length < 10) {
      errBox.textContent = 'Please enter your full name and a valid 10+ digit phone number.';
      errBox.hidden = false;
      return;
    }

    const serverRes = await apiRequest('/api/auth/register-patient', {
      method: 'POST',
      body: JSON.stringify({ name, age, phone, pin, ills })
    });

    if (serverRes.ok && serverRes.data?.ok) {
      const pt = serverRes.data.user;
      if (!db.patients.some(p => p.id === pt.id)) {
        db.patients.unshift(pt);
        saveLocalDb(db, 'hospital_update');
      }
      completeLogin({
        role: 'patient',
        token: serverRes.data.token,
        patientId: pt.id,
        name: pt.name
      }, 'patient-desk');
      ui().showToast(`Registered! Your Patient ID is ${pt.id}`);
      return;
    }

    // Local create
    const newPt = {
      id: `PT-${1001 + db.patients.length}`,
      name,
      age,
      gender: 'Other',
      bloodGroup: 'Unknown',
      phone,
      whatsapp: phone,
      emergencyContact: '',
      pin,
      ills,
      diagnosisNotes: 'Self-registered via Patient Portal',
      allergies: 'None',
      medicines: '',
      doctorId: db.doctors[0]?.id || 'DOC-1',
      doctorName: db.doctors[0]?.name || 'Dr. Ananya Verma',
      admissionType: 'opd',
      bedId: '',
      wardRoom: 'OPD / Outpatient',
      admittedAt: todayStr(),
      updatedAt: new Date().toISOString()
    };
    db.patients.unshift(newPt);
    saveLocalDb(db, 'hospital_update');
    completeLogin({
      role: 'patient',
      patientId: newPt.id,
      name: newPt.name
    }, 'patient-desk');
    ui().showToast(`Registered! Your Patient ID is ${newPt.id}`);
  });

  // Admin / Receptionist Login Submit
  $('#adminLoginForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const username = $('#adminLoginUser').value.trim().toLowerCase();
    const password = $('#adminLoginPass').value.trim();
    const errBox = $('#adminAuthError');
    errBox.hidden = true;

    const serverRes = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ role: 'admin', username, password })
    });

    if (serverRes.ok && serverRes.data?.ok) {
      completeLogin({
        role: 'admin',
        token: serverRes.data.token,
        username: serverRes.data.user.username,
        name: serverRes.data.user.name
      }, 'reception');
      ui().showToast(`Signed in to ${serverRes.data.user.name}`);
      return;
    }
    if (!serverRes.offline && serverRes.status === 401) {
      errBox.textContent = serverRes.data?.error || 'Invalid staff credentials.';
      errBox.hidden = false;
      return;
    }

    const validLocal =
      (username === 'admin' && password === 'HealthSakhi@2026') ||
      (username === 'reception' && password === '1234');
    if (!validLocal) {
      errBox.textContent = 'Invalid username or password. Demo: admin / HealthSakhi@2026 or reception / 1234.';
      errBox.hidden = false;
      return;
    }
    completeLogin({
      role: 'admin',
      username,
      name: username === 'admin' ? 'Chief Reception Desk' : 'Front Desk Reception'
    }, 'reception');
    ui().showToast('Signed in to Receptionist Backend');
  });

  // Topbar Logout / Switch Portal
  $('#switchPortalBtn')?.addEventListener('click', () => {
    stopAlexaListening({ disableWake: true });
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore speech cancel errors
    }
    closeAlexaSetupModal();
    session = null;
    saveSession(null);
    if ($('#adminLoginPass')) $('#adminLoginPass').value = '';
    if ($('#patientAuthError')) $('#patientAuthError').hidden = true;
    if ($('#adminAuthError')) $('#adminAuthError').hidden = true;
    if ($('#patientRegError')) $('#patientRegError').hidden = true;
    ui().lockToIntro();
  });

  // Alexa Voice Desk & Amazon Alexa Echo Setup Modal
  $('#alexaAskForm')?.addEventListener('submit', e => {
    e.preventDefault();
    askHealthSakhiAlexa($('#alexaTextInput')?.value || '', { speak: true });
  });
  $$('[data-alexa-prompt]').forEach(chip => {
    chip.addEventListener('click', () => {
      askHealthSakhiAlexa(chip.dataset.alexaPrompt || '', { speak: true });
    });
  });
  $('#alexaSpeakNowBtn')?.addEventListener('click', () => {
    if (alexaListening && !alexaWakeMode) {
      stopAlexaListening({ disableWake: true });
    } else {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // Ignore speech cancel errors
      }
      alexaWakeMode = false;
      startAlexaRecognition('single');
    }
  });
  $('#alexaWakeToggleBtn')?.addEventListener('click', () => {
    if (alexaWakeMode) {
      stopAlexaListening({ disableWake: true });
      ui().showToast('Alexa wake-word listening turned off.');
    } else {
      startAlexaRecognition('wake');
      ui().showToast('Wake mode active. Say "Alexa is time mere paas kitne patient hain".');
    }
  });
  $('#alexaReplayBtn')?.addEventListener('click', () => {
    if (alexaLastSpeech) {
      speakAlexaReply(alexaLastSpeech, alexaLastLocale);
    } else {
      askHealthSakhiAlexa('is time mere paas kitne patient hain', { speak: true });
    }
  });
  $('#openAlexaSetupBtn')?.addEventListener('click', openAlexaSetupModal);
  $('#alexaSetupInlineBtn')?.addEventListener('click', openAlexaSetupModal);
  $('#closeAlexaSetupModal')?.addEventListener('click', closeAlexaSetupModal);
  $('#alexaSetupModal')?.addEventListener('click', e => {
    if (e.target === $('#alexaSetupModal')) closeAlexaSetupModal();
  });
  $('#copyAlexaEndpointBtn')?.addEventListener('click', () => {
    const urlText = $('#alexaWebhookUrlCode')?.textContent || 'http://localhost:3001/api/alexa';
    copyTextToClipboard(urlText, 'Copied Alexa webhook URL.');
  });
  $('#copyAlexaEnModelBtn')?.addEventListener('click', () => copyAlexaModelJson('en-IN'));
  $('#copyAlexaHiModelBtn')?.addEventListener('click', () => copyAlexaModelJson('hi-IN'));

  // Backend Settings Modal
  $('#openBackendModalBtn')?.addEventListener('click', openBackendModal);
  $('#closeBackendModal')?.addEventListener('click', closeBackendModal);
  $('#backendSettingsModal')?.addEventListener('click', e => {
    if (e.target === $('#backendSettingsModal')) closeBackendModal();
  });
  $('#testBackendConnBtn')?.addEventListener('click', async () => {
    const statusBox = $('#backendTestStatus');
    const url = $('#backendUrlInput').value.trim().replace(/\/+$/, '');
    statusBox.hidden = false;
    statusBox.className = 'ai-test-status';
    statusBox.textContent = 'Checking backend server…';
    try {
      const resp = await fetch(`${url}/health`);
      const data = await resp.json();
      if (resp.ok && data.ok) {
        statusBox.className = 'ai-test-status ok';
        statusBox.textContent = `Connected! Provider: ${data.provider} · WhatsApp Live: ${data.whatsappLive ? 'Yes' : 'Deep-link fallback'} · Desk: ${data.fromNumber}`;
      } else {
        throw new Error('Unexpected response');
      }
    } catch {
      statusBox.className = 'ai-test-status err';
      statusBox.textContent = 'Server not reachable at this URL. App will continue using local browser storage + Phone/WhatsApp links.';
    }
  });
  $('#backendSettingsForm')?.addEventListener('submit', e => {
    e.preventDefault();
    saveBackendConfig({
      mode: $('#backendModeSelect').value,
      url: $('#backendUrlInput').value.trim().replace(/\/+$/, '') || 'http://localhost:3001',
      deskPhone: $('#backendDeskPhoneInput').value.trim() || '+918299529290'
    });
    closeBackendModal();
    updateSyncBadge();
    syncFromServerIfAvailable();
    ui().showToast('Backend settings saved.');
  });

  // Reception Subtabs, Workflow Steps & Patient Desk Tabs
  $$('.rec-subtab[data-rec-tab], .wf-step[data-rec-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchRecTab(btn.dataset.recTab));
  });
  $$('[data-desk-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchDeskTab(btn.dataset.deskTab));
  });

  // Sync subtabs/desk tabs when clicking [data-go] shortcuts (navigation itself runs in app.js)
  document.addEventListener('click', e => {
    const goBtn = e.target.closest('[data-go]');
    if (!goBtn) return;
    if (goBtn.dataset.recTab) switchRecTab(goBtn.dataset.recTab);
    if (goBtn.dataset.deskFocus) switchDeskTab(goBtn.dataset.deskFocus);
    if (goBtn.dataset.go === 'emergency') {
      syncEmergencyWardAutofill(false);
      pollJobsAndStatus();
    }
  });

  // Patient Form (Admin)
  $('#resetPatientFormBtn')?.addEventListener('click', resetPatientForm);
  $('#receptionPatientForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const editId = $('#recPatientEditId').value.trim();
    const docId = $('#recPtDoctor').value;
    const doc = db.doctors.find(d => d.id === docId);
    const phone = normalizePhone($('#recPtPhone').value);
    const whatsapp = normalizePhone($('#recPtWhatsapp').value) || phone;
    const admissionType = $('#recPtAdmission').value;
    const bedId = admissionType === 'discharged' ? '' : $('#recPtBed').value;

    const payload = {
      name: $('#recPtName').value.trim(),
      age: Number($('#recPtAge').value) || 30,
      gender: $('#recPtGender').value,
      bloodGroup: $('#recPtBlood').value,
      phone,
      whatsapp,
      pin: $('#recPtPin').value.trim() || '1234',
      admissionType,
      ills: $('#recPtIlls').value.trim(),
      diagnosisNotes: $('#recPtNotes').value.trim(),
      medicines: $('#recPtMedicines').value.trim(),
      doctorId: docId,
      doctorName: doc?.name || 'Duty Doctor',
      bedId
    };

    if (editId) {
      await apiRequest(`/api/patients/${encodeURIComponent(editId)}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      const idx = db.patients.findIndex(p => p.id === editId);
      if (idx >= 0) {
        db.patients[idx] = { ...db.patients[idx], ...payload, updatedAt: new Date().toISOString() };
        syncBedToPatientLocal(db.patients[idx], bedId);
      }
      ui().showToast(`Updated patient ${payload.name}`);
    } else {
      const res = await apiRequest('/api/patients', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const created = (res.ok && res.data?.patient) ? res.data.patient : {
        id: `PT-${1001 + db.patients.length + Math.floor(Math.random() * 50)}`,
        ...payload,
        emergencyContact: '',
        allergies: 'None',
        wardRoom: 'OPD / Outpatient',
        admittedAt: todayStr(),
        updatedAt: new Date().toISOString()
      };
      syncBedToPatientLocal(created, bedId);
      db.patients.unshift(created);
      ui().showToast(`Recorded patient ${created.name} (${created.id})`);
    }

    saveLocalDb(db, 'hospital_update');
    resetPatientForm();
    renderAll();
  });

  // Patient Search & Filter
  $('#recPatientSearch')?.addEventListener('input', e => {
    patientSearchQuery = e.target.value;
    renderPatientsList();
  });
  $$('[data-pt-filter]').forEach(btn => btn.addEventListener('click', () => {
    patientFilter = btn.dataset.ptFilter;
    $$('[data-pt-filter]').forEach(b => b.classList.toggle('active', b === btn));
    renderPatientsList();
  }));

  // Bed Filter & Add Bed
  $$('[data-bed-filter]').forEach(btn => btn.addEventListener('click', () => {
    bedFilter = btn.dataset.bedFilter;
    $$('[data-bed-filter]').forEach(b => b.classList.toggle('active', b === btn));
    renderBedsGrid();
  }));
  $('#addBedForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const payload = {
      ward: $('#newBedWard').value.trim(),
      room: $('#newBedRoom').value.trim(),
      bedNumber: $('#newBedNum').value.trim(),
      type: $('#newBedType').value
    };
    const res = await apiRequest('/api/beds', { method: 'POST', body: JSON.stringify(payload) });
    const newBed = (res.ok && res.data?.bed) ? res.data.bed : {
      id: makeId('BED'),
      ...payload,
      status: 'available',
      patientId: null,
      notes: ''
    };
    db.beds.push(newBed);
    saveLocalDb(db, 'hospital_update');
    e.target.reset();
    renderAll();
    ui().showToast(`Added ${newBed.room} · ${newBed.bedNumber}`);
  });

  // Admin Appointments
  if ($('#adminAptDate')) $('#adminAptDate').value = todayStr();
  if ($('#ptAptDate')) $('#ptAptDate').value = todayStr();

  $('#adminAppointmentForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const pt = db.patients.find(p => p.id === $('#adminAptPatient').value);
    const doc = db.doctors.find(d => d.id === $('#adminAptDoctor').value);
    if (!pt || !doc) return;
    const payload = {
      patientId: pt.id,
      patientName: pt.name,
      patientPhone: pt.phone,
      doctorId: doc.id,
      doctorName: doc.name,
      department: doc.specialty,
      date: $('#adminAptDate').value,
      time: $('#adminAptTime').value,
      reason: $('#adminAptReason').value.trim(),
      status: 'confirmed'
    };
    const res = await apiRequest('/api/appointments', { method: 'POST', body: JSON.stringify(payload) });
    const apt = (res.ok && res.data?.appointment) ? res.data.appointment : {
      id: makeId('APT'),
      ...payload,
      bookedBy: 'admin',
      createdAt: new Date().toISOString()
    };
    db.appointments.unshift(apt);
    saveLocalDb(db, 'hospital_update');
    $('#adminAptReason').value = '';
    renderAll();
    ui().showToast(`Appointment confirmed for ${pt.name} with ${doc.name}`);
  });

  $$('[data-apt-filter]').forEach(btn => btn.addEventListener('click', () => {
    aptFilter = btn.dataset.aptFilter;
    $$('[data-apt-filter]').forEach(b => b.classList.toggle('active', b === btn));
    renderAdminAppointments();
  }));

  // Delegated clicks inside Reception & Overview (Edit/Delete/Discharge Patient, Bed actions, Apt status, Nurse calls, 1-Click Notify)
  document.addEventListener('click', async e => {
    const editBtn = e.target.closest('[data-edit-patient]');
    if (editBtn) {
      loadPatientIntoForm(editBtn.dataset.editPatient);
      return;
    }

    const delBtn = e.target.closest('[data-delete-patient]');
    if (delBtn) {
      const id = delBtn.dataset.deletePatient;
      await apiRequest(`/api/patients/${encodeURIComponent(id)}`, { method: 'DELETE' });
      db.patients = db.patients.filter(p => p.id !== id);
      db.beds.forEach(b => {
        if (b.patientId === id) {
          b.patientId = null;
          b.status = 'available';
        }
      });
      saveLocalDb(db, 'hospital_update');
      renderAll();
      ui().showToast('Patient record removed.');
      return;
    }

    const dischargeBtn = e.target.closest('[data-discharge-patient]');
    if (dischargeBtn) {
      const pt = db.patients.find(p => p.id === dischargeBtn.dataset.dischargePatient);
      if (!pt) return;
      if (pt.bedId) {
        await apiRequest(`/api/beds/${encodeURIComponent(pt.bedId)}`, {
          method: 'PATCH',
          body: JSON.stringify({ action: 'discharge' })
        });
      }
      pt.admissionType = 'discharged';
      syncBedToPatientLocal(pt, '');
      saveLocalDb(db, 'hospital_update');
      renderAll();
      openQuickNotifyModal(pt.id, 'discharge');
      return;
    }

    const bedBtn = e.target.closest('[data-bed-action]');
    if (bedBtn) {
      const bedId = bedBtn.dataset.bedId;
      const action = bedBtn.dataset.bedAction;
      const bed = db.beds.find(b => b.id === bedId);
      if (!bed) return;

      if (action === 'assign') {
        const sel = $(`[data-bed-assign-select="${bedId}"]`);
        const patientId = sel?.value;
        if (!patientId) {
          ui().showToast('Please select a patient first.');
          return;
        }
        const pt = db.patients.find(p => p.id === patientId);
        if (pt) {
          await apiRequest(`/api/beds/${encodeURIComponent(bedId)}`, {
            method: 'PATCH',
            body: JSON.stringify({ patientId })
          });
          syncBedToPatientLocal(pt, bedId);
          saveLocalDb(db, 'hospital_update');
          renderAll();
          ui().showToast(`Assigned ${pt.name} to ${bed.room} · ${bed.bedNumber}`);
        }
      } else {
        await apiRequest(`/api/beds/${encodeURIComponent(bedId)}`, {
          method: 'PATCH',
          body: JSON.stringify({ action: action === 'discharge' ? 'discharge' : 'status', status: action === 'discharge' ? 'available' : action })
        });
        if (bed.patientId) {
          const pt = db.patients.find(p => p.id === bed.patientId);
          if (pt) {
            if (action === 'discharge') pt.admissionType = 'discharged';
            syncBedToPatientLocal(pt, '');
          }
        }
        bed.patientId = null;
        bed.status = action === 'discharge' ? 'available' : action;
        saveLocalDb(db, 'hospital_update');
        renderAll();
        ui().showToast(`Bed ${bed.bedNumber} updated (${bed.status}).`);
      }
      return;
    }

    const aptStatusBtn = e.target.closest('[data-apt-status]');
    if (aptStatusBtn) {
      const id = aptStatusBtn.dataset.aptStatus;
      const status = aptStatusBtn.dataset.status;
      await apiRequest(`/api/appointments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      const apt = db.appointments.find(a => a.id === id);
      if (apt) apt.status = status;
      saveLocalDb(db, 'hospital_update');
      renderAll();
      ui().showToast(`Appointment ${status}.`);
      return;
    }

    const notifyAptBtn = e.target.closest('[data-notify-apt]');
    if (notifyAptBtn) {
      const apt = db.appointments.find(a => a.id === notifyAptBtn.dataset.notifyApt);
      if (!apt) return;
      const pt = db.patients.find(p => p.id === apt.patientId) || { id: apt.patientId, name: apt.patientName, phone: apt.patientPhone, whatsapp: apt.patientPhone };
      const tpl = buildNotificationTemplate('appointment', pt, { doctorName: apt.doctorName, date: apt.date, time: apt.time });
      await dispatchPatientNotification({
        patientId: pt.id,
        patientName: pt.name,
        room: pt.wardRoom || 'OPD',
        phone: pt.phone || apt.patientPhone,
        whatsapp: pt.whatsapp || pt.phone || apt.patientPhone,
        category: 'appointment',
        channel: 'whatsapp',
        title: tpl.title,
        message: tpl.message
      });
      return;
    }

    const nurseBtn = e.target.closest('[data-nurse-resolve]');
    if (nurseBtn) {
      const id = nurseBtn.dataset.nurseResolve;
      const nextStatus = nurseBtn.dataset.nextStatus;
      await apiRequest(`/api/nurse-calls/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });
      const item = db.nurseCalls.find(n => n.id === id);
      if (item) item.status = nextStatus;
      saveLocalDb(db, 'hospital_update');
      renderAll();
      ui().showToast(`Nurse call marked ${nextStatus}.`);
      return;
    }

    const openQnBtn = e.target.closest('[data-open-quick-notify]');
    if (openQnBtn) {
      openQuickNotifyModal(openQnBtn.dataset.openQuickNotify, openQnBtn.dataset.qnDefault || 'medicine');
      return;
    }

    const instantBtn = e.target.closest('[data-instant-notify]');
    if (instantBtn) {
      const pt = db.patients.find(p => p.id === instantBtn.dataset.instantNotify);
      if (!pt) return;
      const tplKey = instantBtn.dataset.tpl || 'medicine';
      const tpl = buildNotificationTemplate(tplKey, pt);
      await dispatchPatientNotification({
        patientId: pt.id,
        patientName: pt.name,
        room: pt.wardRoom || 'OPD',
        phone: pt.phone,
        whatsapp: pt.whatsapp || pt.phone,
        category: tplKey,
        channel: 'whatsapp',
        title: tpl.title,
        message: tpl.message
      });
      return;
    }

    const resendBtn = e.target.closest('[data-resend-notify]');
    if (resendBtn) {
      const log = db.notifications.find(n => n.id === resendBtn.dataset.resendNotify);
      if (!log) return;
      const pt = db.patients.find(p => p.id === log.patientId);
      await dispatchPatientNotification({
        patientId: log.patientId,
        patientName: log.patientName,
        room: log.room || pt?.wardRoom || 'OPD',
        phone: log.phone,
        whatsapp: log.whatsapp || log.phone,
        category: log.category,
        channel: log.channel,
        title: log.title,
        message: log.message
      });
    }
  });

  // Admin Inquiry Reply Submit
  document.addEventListener('submit', async e => {
    const form = e.target.closest('[data-inquiry-reply-form]');
    if (!form) return;
    e.preventDefault();
    const id = form.dataset.inquiryReplyForm;
    const reply = form.querySelector('input')?.value.trim();
    if (!reply) return;
    await apiRequest(`/api/inquiries/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ reply, status: 'resolved' })
    });
    const inq = db.inquiries.find(i => i.id === id);
    if (inq) {
      inq.reply = reply;
      inq.status = 'resolved';
    }
    saveLocalDb(db, 'hospital_update');
    renderAll();
    ui().showToast('Inquiry reply sent to patient.');
  });

  // In-App Notification Bell, Drawer & Floating Banner
  $('#patientInAppBellBtn')?.addEventListener('click', e => {
    e.stopPropagation();
    const drawer = $('#patientInAppDrawer');
    if (!drawer) return;
    const willOpen = drawer.hidden;
    drawer.hidden = !willOpen;
    $('#patientInAppBellBtn').setAttribute('aria-expanded', String(willOpen));
  });

  document.addEventListener('click', e => {
    const drawer = $('#patientInAppDrawer');
    if (drawer && !drawer.hidden && !e.target.closest('.inapp-bell-wrap')) {
      drawer.hidden = true;
      $('#patientInAppBellBtn')?.setAttribute('aria-expanded', 'false');
    }
  });

  $('#markAllAlertsReadBtn')?.addEventListener('click', async () => {
    const pt = getActivePatient();
    if (!pt) return;
    const unread = db.notifications.filter(n => n.patientId === pt.id && !n.read);
    unread.forEach(n => { n.read = true; });
    saveLocalDb(db, 'alerts_read');
    renderPatientNotifications();
    renderOverviewRoleStrips();
    await Promise.all(unread.map(n => apiRequest(`/api/notifications/${encodeURIComponent(n.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ read: true })
    })));
  });

  $('#openFullAlertsBtn')?.addEventListener('click', () => {
    const drawer = $('#patientInAppDrawer');
    if (drawer) drawer.hidden = true;
  });

  $('#inAppAlertDismissBtn')?.addEventListener('click', () => {
    const banner = $('#inAppAlertBanner');
    if (banner) banner.hidden = true;
  });

  $('#inAppAlertViewBtn')?.addEventListener('click', () => {
    const banner = $('#inAppAlertBanner');
    const nId = banner?.dataset.notifId;
    if (banner) banner.hidden = true;
    if (nId) {
      const target = db.notifications.find(n => n.id === nId);
      if (target && !target.read) {
        target.read = true;
        saveLocalDb(db, 'alerts_read');
        renderPatientNotifications();
        renderOverviewRoleStrips();
      }
    }
  });

  // One-Click Demo Ward Seeder & Reset
  $('#seedDemoWardBtn')?.addEventListener('click', async () => {
    const demo = buildDemoWardDataset();
    db = demo;
    await apiRequest('/api/demo/seed', { method: 'POST', body: JSON.stringify(demo) });
    saveLocalDb(db, 'demo_seeded');
    renderAll();
    playClinicalChime('nurse');
    ui().showToast('Loaded 9 sample patients across General, Private & ICU beds + 2 active nurse calls!');
  });

  $('#resetDemoWardBtn')?.addEventListener('click', async () => {
    const fresh = defaultSeedDb();
    db = fresh;
    await apiRequest('/api/demo/reset', { method: 'POST', body: JSON.stringify({}) });
    saveLocalDb(db, 'demo_reset');
    resetPatientForm();
    renderAll();
    ui().showToast('Hospital data reset to clean baseline.');
  });

  // Notifier Hub Controls
  $$('#notifierTemplatePills [data-tpl]').forEach(btn => {
    btn.addEventListener('click', () => {
      notifierTemplateKey = btn.dataset.tpl;
      $$('#notifierTemplatePills [data-tpl]').forEach(b => b.classList.toggle('active', b === btn));
      syncNotifierComposerFromPatient();
    });
  });

  $('#notifierPatientSelect')?.addEventListener('change', syncNotifierComposerFromPatient);
  $('#notifierMessageInput')?.addEventListener('input', updateLiveNotifierPreview);
  $('#notifierPhoneInput')?.addEventListener('input', updateLiveNotifierPreview);

  $('#notifierHubForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const selVal = $('#notifierPatientSelect').value;
    const pt = db.patients.find(p => p.id === selVal);
    const channel = document.querySelector('input[name="notifyChannel"]:checked')?.value || 'whatsapp';
    await dispatchPatientNotification({
      patientId: pt?.id || 'DIRECT',
      patientName: pt?.name || 'Patient',
      room: pt?.wardRoom || 'OPD',
      phone: ($('#notifierPhoneInput')?.value || '').trim(),
      whatsapp: ($('#notifierWhatsappInput')?.value || '').trim(),
      category: notifierTemplateKey,
      channel,
      title: ($('#notifierTitleInput')?.value || '').trim(),
      message: ($('#notifierMessageInput')?.value || '').trim()
    });
  });

  $('#notifierDirectCallBtn')?.addEventListener('click', async () => {
    const to = normalizePhone($('#notifierPhoneInput').value);
    if (!to) {
      ui().showToast('Enter a valid phone number first.');
      return;
    }
    const cfg = getBackendConfig();
    const res = await apiRequest('/api/click-to-call', {
      method: 'POST',
      body: JSON.stringify({ from: cfg.deskPhone, to })
    });
    if (res.ok && res.data?.ok) {
      ui().showToast(`Bridge calling ${to} from desk ${cfg.deskPhone}…`);
    } else {
      window.location.href = `tel:${to}`;
    }
  });

  // Quick Notify Modal Controls
  $$('#qnTemplatePills [data-qn-tpl]').forEach(btn => {
    btn.addEventListener('click', () => {
      qnTemplateKey = btn.dataset.qnTpl;
      $('#qnCategory').value = qnTemplateKey;
      $$('#qnTemplatePills [data-qn-tpl]').forEach(b => b.classList.toggle('active', b === btn));
      const pt = db.patients.find(p => p.id === $('#qnPatientId').value);
      const tpl = buildNotificationTemplate(qnTemplateKey, pt);
      $('#qnMessageInput').value = tpl.message;
    });
  });
  $('#closeQuickNotifyModal')?.addEventListener('click', closeQuickNotifyModal);
  $('#cancelQuickNotifyBtn')?.addEventListener('click', closeQuickNotifyModal);
  $('#quickNotifyModal')?.addEventListener('click', e => {
    if (e.target === $('#quickNotifyModal')) closeQuickNotifyModal();
  });
  $('#quickNotifyModalForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const ptId = $('#qnPatientId').value;
    const pt = db.patients.find(p => p.id === ptId);
    const tpl = buildNotificationTemplate(qnTemplateKey, pt);
    await dispatchPatientNotification({
      patientId: ptId,
      patientName: pt?.name || 'Patient',
      room: pt?.wardRoom || 'OPD',
      phone: $('#qnPhoneInput').value.trim(),
      whatsapp: $('#qnWhatsappInput').value.trim(),
      category: qnTemplateKey,
      channel: $('#qnChannelSelect')?.value || 'whatsapp',
      title: tpl.title,
      message: $('#qnMessageInput').value.trim()
    });
    closeQuickNotifyModal();
  });

  // Patient Care Desk Controls (Call Nurse, Book Appointment, Raise Inquiry)
  async function submitNurseCall(requestType, urgency, note) {
    const pt = getActivePatient();
    const payload = {
      patientId: pt.id,
      patientName: pt.name,
      patientPhone: pt.phone,
      wardRoom: pt.wardRoom || 'OPD / Bedside',
      requestType,
      urgency,
      note
    };
    const res = await apiRequest('/api/nurse-calls', { method: 'POST', body: JSON.stringify(payload) });
    const call = (res.ok && res.data?.nurseCall) ? res.data.nurseCall : {
      id: makeId('NRS'),
      ...payload,
      status: 'requested',
      createdAt: new Date().toISOString()
    };
    db.nurseCalls.unshift(call);
    saveLocalDb(db, 'nurse_call_created');
    renderAll();
    ui().showToast(`Nurse call sent (${requestType})!`);
  }

  $$('.nurse-action-btn[data-nurse-req]').forEach(btn => {
    btn.addEventListener('click', () => {
      submitNurseCall(btn.dataset.nurseReq, btn.dataset.urgency || 'normal', $('#patientNurseNoteInput')?.value.trim() || '');
      if ($('#patientNurseNoteInput')) $('#patientNurseNoteInput').value = '';
    });
  });

  $('#patientNurseNoteForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const note = $('#patientNurseNoteInput').value.trim();
    if (!note) return;
    submitNurseCall('Nurse Assistance', 'normal', note);
    $('#patientNurseNoteInput').value = '';
  });

  $('#patientAppointmentForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const pt = getActivePatient();
    const doc = db.doctors.find(d => d.id === $('#ptAptDoctor').value);
    if (!doc) return;
    const payload = {
      patientId: pt.id,
      patientName: pt.name,
      patientPhone: pt.phone,
      doctorId: doc.id,
      doctorName: doc.name,
      department: doc.specialty,
      date: $('#ptAptDate').value,
      time: $('#ptAptTime').value,
      reason: $('#ptAptReason').value.trim()
    };
    const res = await apiRequest('/api/appointments', { method: 'POST', body: JSON.stringify(payload) });
    const apt = (res.ok && res.data?.appointment) ? res.data.appointment : {
      id: makeId('APT'),
      ...payload,
      status: 'pending',
      bookedBy: 'patient',
      createdAt: new Date().toISOString()
    };
    db.appointments.unshift(apt);
    saveLocalDb(db, 'appointment_created');
    $('#ptAptReason').value = '';
    renderAll();
    ui().showToast(`Appointment requested with ${doc.name}! Reception will confirm shortly.`);
  });

  $('#patientInquiryForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const pt = getActivePatient();
    const payload = {
      patientId: pt.id,
      patientName: pt.name,
      patientPhone: pt.phone,
      wardRoom: pt.wardRoom || 'OPD',
      category: $('#ptInqCategory').value,
      subject: $('#ptInqSubject').value.trim(),
      message: $('#ptInqMessage').value.trim()
    };
    const res = await apiRequest('/api/inquiries', { method: 'POST', body: JSON.stringify(payload) });
    const inq = (res.ok && res.data?.inquiry) ? res.data.inquiry : {
      id: makeId('INQ'),
      ...payload,
      status: 'open',
      reply: '',
      createdAt: new Date().toISOString()
    };
    db.inquiries.unshift(inq);
    saveLocalDb(db, 'inquiry_created');
    $('#ptInqSubject').value = '';
    $('#ptInqMessage').value = '';
    renderAll();
    ui().showToast('Inquiry submitted to reception desk.');
  });

  // Delegated Mark-Read for In-App Alerts
  document.addEventListener('click', async e => {
    const readBtn = e.target.closest('[data-mark-alert-read]');
    if (!readBtn) return;
    const id = readBtn.dataset.markAlertRead;
    const target = db.notifications.find(n => n.id === id);
    if (target) {
      target.read = true;
      saveLocalDb(db, 'alerts_read');
      renderPatientNotifications();
      renderOverviewRoleStrips();
      await apiRequest(`/api/notifications/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ read: true })
      });
    }
  });

  // Zero-Refresh Cross-Tab Sync (BroadcastChannel + storage event + 2s server poll)
  if (syncChannel) {
    syncChannel.onmessage = msg => {
      if (msg?.data?.type === 'db_updated') {
        handleExternalDbSync();
      }
    };
  }
  window.addEventListener('storage', e => {
    if (e.key === DB_KEY) {
      handleExternalDbSync();
    }
  });
  setInterval(() => {
    if (session && !session.isGuest && !document.hidden) {
      syncFromServerIfAvailable();
    }
  }, 2000);

  document.addEventListener('healthsakhi:langchange', () => {
    applyRoleExperience();
    syncNotifierComposerFromPatient();
    updateSyncBadge();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeQuickNotifyModal();
      closeBackendModal();
      const drawer = $('#patientInAppDrawer');
      if (drawer) drawer.hidden = true;
    }
  });

  // ---------------------------------------------------------------------------
  // Zero-Click Background Notifier & Scheduled Alerts Queue (server/notifier.mjs)
  // ---------------------------------------------------------------------------
  function ensureDefaultScheduleTime() {
    const input = $('#schedRunAt');
    if (!input || input.value) return;
    const target = new Date(Date.now() + 15 * 60 * 1000);
    const pad = n => String(n).padStart(2, '0');
    input.value = `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
  }

  function updateWaStatusBadges({ online, waReady }) {
    const badges = [
      { el: $('#waStatusBadge'), readyText: 'WhatsApp: Ready' },
      { el: $('#emergencyWaStatusBadge'), readyText: 'WhatsApp & Alexa Ready' }
    ].filter(item => item.el);

    badges.forEach(({ el: badge, readyText }) => {
      badge.classList.remove('is-ready', 'is-waiting', 'is-offline');
      const labelEl = badge.querySelector('span:last-child') || badge;
      if (!online) {
        badge.classList.add('is-offline');
        labelEl.textContent = 'Server Offline';
      } else if (waReady) {
        badge.classList.add('is-ready');
        labelEl.textContent = readyText;
      } else {
        badge.classList.add('is-waiting');
        labelEl.textContent = 'WhatsApp: Waiting for QR';
      }
    });
  }

  function formatJobDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function renderScheduledJobsTable(jobs = []) {
    const tbody = $('#scheduledJobsTableBody');
    if (!tbody) return;
    if (!jobs.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="jobs-empty-cell">No scheduled WhatsApp alerts yet. Use the Schedule WhatsApp Reminder form above to queue alerts.</td></tr>';
      return;
    }

    const labelMap = {
      scheduled: 'Scheduled',
      sent: 'Sent',
      failed: 'Failed',
      cancelled: 'Cancelled'
    };

    tbody.innerHTML = jobs.map(job => {
      const status = ['scheduled', 'sent', 'failed', 'cancelled'].includes(job.status) ? job.status : 'scheduled';
      const statusLabel = labelMap[status] || status;
      const previewMsg = (job.message || '').length > 90
        ? `${esc(job.message.slice(0, 90))}…`
        : esc(job.message || '');

      return `
        <tr>
          <td data-label="Patient & Room">
            <strong>${esc(job.patientName || 'Patient')}</strong>
            <span class="job-sub-meta">${esc(job.room || 'General')}</span>
          </td>
          <td data-label="WhatsApp Number">${job.phone ? esc(job.phone) : '<span class="job-sub-meta">—</span>'}</td>
          <td data-label="Alert Message">
            <div>${esc(job.subject || 'HealthSakhi Reminder')}</div>
            <span class="job-sub-meta">${previewMsg}</span>
            ${job.error ? `<span class="job-error-note">${esc(job.error)}</span>` : ''}
          </td>
          <td data-label="Scheduled Time">
            <div>${esc(formatJobDateTime(job.runAt))}</div>
            ${job.executedAt ? `<span class="job-sub-meta">Ran: ${esc(formatJobDateTime(job.executedAt))}</span>` : ''}
          </td>
          <td data-label="Status">
            <span class="status-badge status-${esc(status)}">${esc(statusLabel)}</span>
          </td>
          <td data-label="Action">
            ${status === 'scheduled'
              ? `<button type="button" class="btn btn-outline btn-small" data-cancel-job="${esc(job.id)}">Cancel</button>`
              : '<span class="job-sub-meta">—</span>'}
          </td>
        </tr>
      `;
    }).join('');
  }

  async function pollJobsAndStatus() {
    try {
      const res = await fetch(`${getNotifierBaseUrl()}/api/jobs`, {
        method: 'GET',
        headers: { Accept: 'application/json' }
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        updateWaStatusBadges({ online: true, waReady: Boolean(data.waReady) });
        renderScheduledJobsTable(Array.isArray(data.jobs) ? data.jobs : []);
        return data;
      }
      updateWaStatusBadges({ online: false, waReady: false });
    } catch {
      updateWaStatusBadges({ online: false, waReady: false });
    }
    return null;
  }

  function formatEmergencyChannelChip(label, result) {
    if (!result) return `❌ ${label}`;
    if (result.ok || result === 'triggered' || result === 'sent') {
      return `✅ ${label}`;
    }
    const reason = result.error || result.status || 'failed';
    return `❌ ${label} (${reason})`;
  }

  $('#emAlertPatient')?.addEventListener('input', () => {
    const typed = ($('#emAlertPatient')?.value || '').trim().toLowerCase();
    const matched = db.patients.find(p => p.name.toLowerCase() === typed);
    if (matched) {
      if ($('#emAlertRoom')) $('#emAlertRoom').value = matched.wardRoom || 'Emergency Ward';
      activeEmergencyPatientPhone = matched.whatsapp || matched.phone || '';
    } else {
      activeEmergencyPatientPhone = '';
    }
  });

  $('#emergencyInstantAlertForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('#emergencySendNowBtn');
    const btnLabel = btn?.querySelector('span');
    const origBtnText = btnLabel ? btnLabel.textContent : '';
    const statusText = $('#emergencySendStatusText');
    const patientName = ($('#emAlertPatient')?.value || '').trim() || 'Unspecified Patient';
    const ward = ($('#emAlertRoom')?.value || '').trim() || 'Emergency Ward';
    const rawMsg = ($('#emAlertMessage')?.value || '').trim();
    const message = rawMsg && !rawMsg.toLowerCase().includes(ward.toLowerCase())
      ? `${rawMsg} (Ward No: ${ward})`
      : rawMsg;
    const matched = db.patients.find(p => p.name.toLowerCase() === patientName.toLowerCase());
    const patientPhone = matched ? (matched.whatsapp || matched.phone || '') : activeEmergencyPatientPhone;

    if (!rawMsg) {
      ui().showToast('Enter an emergency alert message.');
      return;
    }

    if (btn) btn.disabled = true;
    if (btnLabel) btnLabel.textContent = 'Sending Alert…';
    if (statusText) statusText.textContent = `Alerting Patient, Receptionist, Duty Doctor & Alexa for Ward No: ${ward}...`;

    try {
      const res = await fetch(`${getNotifierBaseUrl()}/api/emergency-alert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patientName, ward, room: ward, patientPhone, message })
      });
      const data = await res.json().catch(() => ({}));
      const r = data.results || {};
      const hasResults = Boolean(data.results);

      if (hasResults) {
        const chips = [];
        if (r.patient && !r.patient.skipped) chips.push(formatEmergencyChannelChip('Patient', r.patient));
        chips.push(formatEmergencyChannelChip('Receptionist', r.receptionist));
        if (r.doctor && !r.doctor.skipped) chips.push(formatEmergencyChannelChip('Doctor', r.doctor));
        chips.push(formatEmergencyChannelChip('Alexa', r.alexa));
        const line = chips.join(' · ');
        if (statusText) statusText.textContent = line;

        db.notifications.unshift({
          id: makeId('NTF'),
          patientId: matched?.id || 'EMERGENCY',
          patientName,
          phone: patientPhone,
          whatsapp: patientPhone,
          category: 'emergency',
          channel: 'emergency',
          title: `Emergency Alert · ${ward}`,
          message,
          status: data.ok ? 'delivered' : 'failed',
          read: false,
          providerResult: line,
          createdAt: new Date().toISOString()
        });
        saveLocalDb(db, 'emergency_alert_sent');
        renderNotifierLog();
        ui().showToast(data.ok ? `Emergency alert sent: ${line}` : `Emergency alert failed: ${line}`);
        pollJobsAndStatus();
      } else {
        const errMsg = data.error || `Emergency alert failed (${res.status})`;
        if (statusText) statusText.textContent = errMsg;
        ui().showToast(errMsg);
      }
    } catch {
      if (statusText) statusText.textContent = 'Server Offline — start node server/notifier.mjs first.';
      ui().showToast('Notifier server offline. Start node server/notifier.mjs first.');
    } finally {
      if (btn) btn.disabled = false;
      if (btnLabel) btnLabel.textContent = origBtnText || 'Send Emergency Alert';
    }
  });

  $('#scheduleReminderForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('#scheduleReminderBtn');
    const patientName = ($('#schedPatientName')?.value || '').trim() || 'Patient';
    const room = ($('#schedRoom')?.value || '').trim() || 'OPD';
    const phone = ($('#schedPhone')?.value || '').trim();
    const subject = ($('#schedSubject')?.value || '').trim() || 'HealthSakhi Medication & Follow-Up Reminder';
    const runAtRaw = $('#schedRunAt')?.value || '';
    const message = ($('#schedMessage')?.value || '').trim();

    if (!phone) {
      ui().showToast('Provide a WhatsApp number with country code.');
      return;
    }
    if (!runAtRaw) {
      ui().showToast('Pick a future date and time for the reminder.');
      return;
    }
    const runAtDate = new Date(runAtRaw);
    if (Number.isNaN(runAtDate.getTime()) || runAtDate.getTime() <= Date.now()) {
      ui().showToast('Scheduled date & time must be in the future.');
      return;
    }
    if (!message) {
      ui().showToast('Enter a WhatsApp reminder message.');
      return;
    }

    if (btn) btn.disabled = true;
    try {
      const res = await fetch(`${getNotifierBaseUrl()}/api/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientName,
          room,
          phone,
          subject,
          message,
          runAt: runAtDate.toISOString()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        ui().showToast(`Scheduled WhatsApp reminder for ${patientName} at ${formatJobDateTime(data.job?.runAt)}`);
        await pollJobsAndStatus();
      } else {
        ui().showToast(data.error || 'Could not schedule reminder.');
      }
    } catch {
      ui().showToast('Notifier server offline. Start node server/notifier.mjs first.');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('#scheduledJobsTableBody')?.addEventListener('click', async e => {
    const cancelBtn = e.target.closest('[data-cancel-job]');
    if (!cancelBtn) return;
    const jobId = cancelBtn.getAttribute('data-cancel-job');
    if (!jobId) return;

    cancelBtn.disabled = true;
    try {
      const res = await fetch(`${getNotifierBaseUrl()}/api/jobs/${encodeURIComponent(jobId)}`, {
        method: 'DELETE'
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        ui().showToast(`Cancelled scheduled alert for ${data.job?.patientName || jobId}`);
        await pollJobsAndStatus();
      } else {
        ui().showToast(data.error || 'Failed to cancel alert.');
        cancelBtn.disabled = false;
      }
    } catch {
      ui().showToast('Notifier server offline.');
      cancelBtn.disabled = false;
    }
  });

  $('#refreshJobsBtn')?.addEventListener('click', () => {
    pollJobsAndStatus();
  });

  ensureDefaultScheduleTime();
  pollJobsAndStatus();
  setInterval(() => {
    if (!document.hidden) {
      pollJobsAndStatus();
    }
  }, 5000);

  function getPatientAiContext() {
    if (!session || session.isGuest) return null;
    if (session.role === 'patient') {
      const pt = getActivePatient();
      if (!pt) return null;
      return {
        role: 'patient',
        name: pt.name || 'Patient',
        wardRoom: pt.wardRoom || 'OPD',
        ills: pt.ills || ''
      };
    }
    return null;
  }

  window.HealthSakhiPortal = {
    loginAsGuest,
    openQuickNotifyModal,
    pollJobsAndStatus,
    syncEmergencyWardAutofill,
    getPatientAiContext,
    isServerOnline: () => serverOnline,
    getBackendUrl: () => getBackendConfig().url,
    refresh: renderAll
  };

  // Restore active session automatically on reload, or show Dual Login screen
  if (session && session.role) {
    applyRoleExperience();
    renderAll();
    ui().enterMainWebsite(session.role === 'admin' ? 'reception' : 'overview');
    syncFromServerIfAvailable();
  } else {
    renderAll();
  }
})();
