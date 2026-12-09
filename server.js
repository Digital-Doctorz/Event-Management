const express = require('express');
const fs = require('fs');
const path = require('path');
const net = require('net');

const app = express();
const PORT = process.env.PORT || 3210;
const DATA_DIR = path.join(__dirname, 'data');
const ENQUIRIES_FILE = path.join(DATA_DIR, 'enquiries.json');

app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, 'public'), {
  extensions: ['html']
}));

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(ENQUIRIES_FILE)) fs.writeFileSync(ENQUIRIES_FILE, '[]', 'utf8');
}

function readEnquiries() {
  ensureStore();
  try {
    const raw = fs.readFileSync(ENQUIRIES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeEnquiries(list) {
  ensureStore();
  const tmp = ENQUIRIES_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf8');
  fs.renameSync(tmp, ENQUIRIES_FILE);
}

function makeId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'TVQ-';
  for (let i = 0; i < 5; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function clean(value, max = 500) {
  return String(value ?? '').trim().slice(0, max);
}

function isValidEmail(email) {
  return !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone) {
  return /^\d{10}$/.test(phone);
}

function stripPhone(value) {
  return String(value ?? '').replace(/\D/g, '');
}

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 10;
const rateLimitMap = new Map();

function rateLimit(ip) {
  const now = Date.now();
  const entry = rateLimitMap.get(ip) || { count: 0, windowStart: now };
  if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    entry.count = 1;
    entry.windowStart = now;
  } else {
    entry.count++;
  }
  rateLimitMap.set(ip, entry);
  return entry.count <= RATE_LIMIT_MAX;
}

function enforceMaxEnquiries(list, max = 5000) {
  if (list.length > max) {
    return list.slice(0, max);
  }
  return list;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'trivaan-entertainment-site', time: new Date().toISOString() });
});

app.post('/api/enquiry', (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (!rateLimit(ip)) {
    return res.status(429).json({ ok: false, errors: ['Too many requests. Please wait before submitting again.'] });
  }

  const body = req.body || {};
  const rawPhone = stripPhone(body.phone);
  if (rawPhone.length !== 10) {
    return res.status(400).json({ ok: false, errors: ['A valid 10-digit phone number is required.'] });
  }

  const enquiry = {
    id: clean(body.id, 40) || makeId(),
    name: clean(body.name, 120),
    phone: rawPhone,
    email: clean(body.email, 160).toLowerCase(),
    type: clean(body.type, 60),
    date: clean(body.date, 40),
    guests: clean(body.guests, 40),
    city: clean(body.city, 80) || 'Kolkata',
    budget: clean(body.budget, 60),
    message: clean(body.message || body.msg, 2000),
    source: clean(body.source, 60) || 'website',
    receivedAt: new Date().toISOString(),
    status: 'new'
  };

  const errors = [];
  if (enquiry.name.length < 2) errors.push('Name is required.');
  if (!enquiry.type) errors.push('Event type is required.');
  if (!isValidEmail(enquiry.email)) errors.push('Email is invalid.');

  if (errors.length) {
    return res.status(400).json({ ok: false, errors });
  }

  const list = readEnquiries();
  if (list.some((e) => e.id === enquiry.id)) enquiry.id = makeId();
  list.unshift(enquiry);
  writeEnquiries(enforceMaxEnquiries(list));

  console.log(`[enquiry] ${enquiry.id} | ${enquiry.name} | ${enquiry.phone} | ${enquiry.type} | ${enquiry.city}`);
  res.status(201).json({ ok: true, id: enquiry.id, receivedAt: enquiry.receivedAt });
});

app.get('/api/enquiries', (_req, res) => {
  const list = readEnquiries();
  res.json({ ok: true, count: list.length, enquiries: list });
});

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ ok: false, error: 'Internal server error' });
});

function portIsServing(port, timeoutMs = 600) {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    let done = false;
    const finish = (v) => { if (!done) { done = true; try { sock.destroy(); } catch (_) {} resolve(v); } };
    sock.once('connect', () => finish(true));
    sock.once('error', () => finish(false));
    sock.setTimeout(timeoutMs, () => finish(false));
    sock.connect(port, '127.0.0.1');
  });
}

async function startListening() {
  const already = await portIsServing(PORT);
  if (already) {
    console.log('');
    console.log(`Trivaan site already running at http://localhost:${PORT}`);
    console.log('Open that URL, or use a different port:  $env:PORT=3211; npm run dev');
    process.exit(0);
    return;
  }
  const s = app.listen(PORT, () => {
    ensureStore();
    console.log(`Trivaan site running at http://localhost:${PORT}`);
    console.log(`API health: http://localhost:${PORT}/api/health`);
  });
  s.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.error('');
      console.error(`Port ${PORT} is already in use.`);
      console.error(`Another copy of the site is probably still running at http://localhost:${PORT}.`);
      console.error('Open that URL, or free the port and try again:');
      console.error(`  Get-NetTCPConnection -LocalPort ${PORT} -State Listen | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force }`);
      console.error(`Or use a different port:  $env:PORT=3211; npm run dev`);
      process.exit(1);
      return;
    }
    console.error(err);
    process.exit(1);
  });
}

startListening();