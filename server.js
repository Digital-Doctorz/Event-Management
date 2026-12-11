const express = require('express');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

// Local dev only: load .env if present. On Vercel these vars come from the
// dashboard (Project â†’ Settings â†’ Environment Variables) â€” no file needed.
if (!process.env.VERCEL) {
  try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* no .env â€” fine */ }
}

const app = express();
const PORT = process.env.PORT || 3210;
const isVercel = Boolean(process.env.VERCEL);
const DATA_DIR = path.join(__dirname, 'data');
const ENQUIRIES_FILE = path.join(DATA_DIR, 'enquiries.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: true }));

// On Vercel, static files in public/ are served by the CDN (see vercel.json),
// so Express only handles API routes there. Locally it serves the site too.
if (!isVercel) {
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));
}

// --- Enquiry storage -------------------------------------------------------
// Locally this persists to data/enquiries.json. On Vercel the filesystem is
// read-only/ephemeral, so writes are skipped gracefully â€” the enquiry still
// returns success (and the visitor's details go to WhatsApp regardless).
function ensureStore() {
  if (isVercel) return;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(ENQUIRIES_FILE)) fs.writeFileSync(ENQUIRIES_FILE, '[]', 'utf8');
}

function readEnquiries() {
  ensureStore();
  if (isVercel) return [];
  try {
    const raw = fs.readFileSync(ENQUIRIES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeEnquiries(list) {
  if (isVercel) return;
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

// --- Email notifications ---------------------------------------------------
// Every new enquiry is emailed straight away to ENQUIRY_NOTIFY_EMAIL
// (trivaan.info@gmail.com by default) via Gmail SMTP. Credentials come from
// env vars only â€” never commit them. If email is not configured or fails, the
// enquiry is still saved and the visitor still gets WhatsApp + confirmation.
const NOTIFY_EMAIL = process.env.ENQUIRY_NOTIFY_EMAIL || 'trivaan.info@gmail.com';
const GMAIL_USER = process.env.GMAIL_USER || '';
const GMAIL_APP_PASSWORD = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');

const mailTransporter = (GMAIL_USER && GMAIL_APP_PASSWORD)
  ? nodemailer.createTransport({
      service: 'gmail',
      auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }
    })
  : null;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatBudget(value) {
  if (!value) return 'â€”';
  const known = { '<1': 'Under â‚¹1 Lakh', '1-3': 'â‚¹1â€“3 Lakh', '3-8': 'â‚¹3â€“8 Lakh', '8+': 'â‚¹8 Lakh+', 'ns': 'Not sure yet' };
  return known[value] || value;
}

async function sendEnquiryEmail(enquiry) {
  if (!mailTransporter) {
    console.warn('[email] Skipped â€” set GMAIL_USER and GMAIL_APP_PASSWORD (see GUIDE-EMAIL-SETUP.md).');
    return false;
  }
  const rows = [
    ['Enquiry ID', enquiry.id],
    ['Name', enquiry.name],
    ['Phone', enquiry.phone],
    ['Email', enquiry.email || 'â€”'],
    ['Event type', enquiry.type],
    ['Event date', enquiry.date || 'â€”'],
    ['Guests', enquiry.guests || 'â€”'],
    ['City', enquiry.city],
    ['Budget', formatBudget(enquiry.budget)],
    ['Submitted at', enquiry.receivedAt]
  ];
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n')
    + `\n\nMessage:\n${enquiry.message || 'â€”'}`
    + `\n\nSource: ${enquiry.source}`;
  const html = '<h2 style="font-family:Arial,sans-serif">New enquiry from the Trivaan website</h2>'
    + '<table style="font-family:Arial,sans-serif;border-collapse:collapse">'
    + rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#666"><b>${escapeHtml(k)}</b></td><td style="padding:6px 0">${escapeHtml(v)}</td></tr>`).join('')
    + '</table>'
    + `<p style="font-family:Arial,sans-serif"><b>Message:</b><br>${escapeHtml(enquiry.message || 'â€”').replaceAll('\n', '<br>')}</p>`
    + `<p style="font-family:Arial,sans-serif;color:#888">Source: ${escapeHtml(enquiry.source)} Â· ID: ${escapeHtml(enquiry.id)}</p>`;

  await mailTransporter.sendMail({
    from: `"Trivaan Website" <${GMAIL_USER}>`,
    to: NOTIFY_EMAIL,
    replyTo: enquiry.email || undefined,
    subject: `New enquiry ${enquiry.id} â€” ${enquiry.name} (${enquiry.type})`,
    text,
    html
  });
  console.log(`[email] Enquiry ${enquiry.id} emailed to ${NOTIFY_EMAIL}`);
  return true;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'trivaan-entertainment-site',
    platform: isVercel ? 'vercel' : 'local',
    emailConfigured: Boolean(mailTransporter),
    notifyEmail: NOTIFY_EMAIL,
    time: new Date().toISOString()
  });
});

app.post('/api/enquiry', async (req, res) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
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

  try {
    const list = readEnquiries();
    if (list.some((e) => e.id === enquiry.id)) enquiry.id = makeId();
    list.unshift(enquiry);
    writeEnquiries(enforceMaxEnquiries(list));
  } catch (err) {
    // Storage is best-effort (e.g. read-only on Vercel) â€” never fail the visitor.
    console.error('[enquiry] storage failed:', err.message);
  }

  console.log(`[enquiry] ${enquiry.id} | ${enquiry.name} | ${enquiry.phone} | ${enquiry.type} | ${enquiry.city}`);

  // Email the enquiry to trivaan.info@gmail.com right away. Awaited so the
  // send completes before the serverless function freezes (Vercel). Failures
  // are logged only â€” the enquiry is already saved and the visitor proceeds.
  let emailed = false;
  try {
    emailed = await sendEnquiryEmail(enquiry);
    console.log('[enquiry] email send result:', emailed);
  } catch (err) {
    console.error(`[email] Failed to email enquiry ${enquiry.id} to ${NOTIFY_EMAIL}:`, err.message, err.stack);
  }

  res.status(201).json({ ok: true, id: enquiry.id, receivedAt: enquiry.receivedAt, emailed });
});

app.get('/api/enquiries', (req, res) => {
  // Local admin backup only. On Vercel nothing is persisted to disk, so this
  // returns an empty list â€” enquiries reach the business via WhatsApp.
  // When ADMIN_KEY is set (recommended on Vercel), require it so enquiry data
  // is never publicly readable: pass ?key=YOUR_KEY or header x-admin-key.
  const adminKey = process.env.ADMIN_KEY || '';
  if (adminKey) {
    const provided = req.get('x-admin-key') || req.query.key || '';
    if (provided !== adminKey) {
      return res.status(401).json({ ok: false, error: 'Unauthorized' });
    }
  }
  const list = readEnquiries();
  res.json({ ok: true, count: list.length, enquiries: list });
});

// Local-only conveniences (on Vercel these are served as static files instead):
// /admin â†’ public/admin.html, and any unmatched non-API path â†’ the landing page.
if (!isVercel) {
  app.get('/admin', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
  });

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  // Malformed JSON from body-parser should be a 400, not a 500.
  if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ ok: false, error: 'Invalid JSON in request body.' });
  }
  const status = (err && (err.status || err.statusCode)) || 500;
  if (status >= 500) console.error('[server] error:', err && err.message ? err.message : err);
  res.status(status).json({ ok: false, error: status === 400 ? (err.message || 'Bad request') : 'Internal server error' });
});

function startListening() {
  // Just try to listen. A pre-flight port probe can false-positive on a
  // dying/restarting (--watch) socket and exit without ever serving, which
  // left `npm run dev` looking started while localhost refused connections.
  // EADDRINUSE below is the reliable "already running" signal.
  const s = app.listen(PORT, () => {
    ensureStore();
    console.log(`Trivaan site running at http://localhost:${PORT}`);
    console.log(`API health: http://localhost:${PORT}/api/health`);
    if (mailTransporter) {
      console.log(`Email: new enquiries will be sent to ${NOTIFY_EMAIL}`);
    } else {
      console.log('Email: NOT configured â€” set GMAIL_USER + GMAIL_APP_PASSWORD (see GUIDE-EMAIL-SETUP.md). Enquiries still save + go to WhatsApp.');
    }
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

// Only listen when run directly (local dev). On Vercel the module is imported
// by api/index.js and exported as a serverless handler instead.
if (require.main === module) {
  startListening();
}

module.exports = app;
