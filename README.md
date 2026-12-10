# Trivaan Entertainment — Full-Stack Landing Page

A full-stack event management landing page for **Trivaan Entertainment (Kolkata)**.
The frontend is the animated landing page (`public/index.html`) and the backend is a small Express app that serves the site locally and runs as a Vercel serverless function when deployed.

## Features

- Animated landing page (hero canvas, scroll reveals, counters, gallery, testimonials, modals)
- Full-stack enquiry flow: "Get a Quote" form posts to `/api/enquiry`
- **Automatic WhatsApp:** on submit, the enquiry also opens `wa.me` to the business WhatsApp number with all form details pre-filled in a structured message — see "Form → WhatsApp" below
- **Automatic email:** every enquiry is also emailed immediately to `trivaan.info@gmail.com` via Gmail SMTP (Nodemailer) — see "Form → Email" below and [`GUIDE-EMAIL-SETUP.md`](GUIDE-EMAIL-SETUP.md)
- Enquiries are saved locally to `data/enquiries.json`
- Local dev server with hot reload (`node --watch`)
- Works as a static page too (form falls back to local browser storage if API is unavailable)
- **Deploys to Vercel** (GitHub-connected): `vercel.json` routes `/api/*` to the serverless function in `api/index.js`; static files in `public/` are served by the Vercel CDN

## Project structure

```text
.
├── public/               # Static site (served by Express locally, by Vercel CDN in prod)
│   ├── index.html        # Main landing page (all HTML, CSS, and JS inline)
│   └── admin.html        # Local enquiry viewer (?key=… when ADMIN_KEY is set)
├── api/
│   └── index.js          # Vercel serverless entry — exports the Express app
├── data/
│   └── enquiries.json    # Local enquiry backup (created at runtime; NOT persisted on Vercel)
├── server.js             # Express app + API (listens locally, exported on Vercel)
├── vercel.json           # Vercel routing: /api/* → api/index.js, clean URLs
└── package.json
```

## Run locally

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the dev server:
   ```bash
   npm run dev
   ```

3. Open:
   - Site: http://localhost:3210
   - Health check: http://localhost:3210/api/health
   - Saved enquiries (local): http://localhost:3210/api/enquiries

   The port is set in `server.js` (`PORT` defaults to `3210`). Override it with an
   environment variable if needed, e.g. `$env:PORT=4000; npm start` in PowerShell.

## API

### `POST /api/enquiry`
Saves a quote/enquiry request.

Example body:

```json
{
  "name": "Your Name",
  "phone": "9830012345",
  "email": "you@example.com",
  "type": "wedding",
  "date": "2026-12-20",
  "guests": "250",
  "city": "Kolkata",
  "budget": "3-8",
  "message": "Looking for full production."
}
```

### `GET /api/enquiries`
Returns saved enquiries (local backup only — empty on Vercel, where nothing is
persisted to disk; enquiries arrive via WhatsApp). If the `ADMIN_KEY` env var is
set, this endpoint requires it (`?key=YOUR_KEY` or `x-admin-key` header) so
enquiry data is never publicly readable.

## Form → WhatsApp

## Form → Email

Every enquiry is also emailed immediately to `trivaan.info@gmail.com`
(env `ENQUIRY_NOTIFY_EMAIL`) via Gmail SMTP — subject
`New enquiry TVQ-XXXXX — Name (type)`, with name, phone, email, event
type/date/guests, city, budget and message. The visitor's email is set as
Reply-To. **Setup is documented step-by-step in
[`GUIDE-EMAIL-SETUP.md`](GUIDE-EMAIL-SETUP.md)** — in short: create a Gmail
App Password, then set `GMAIL_USER` + `GMAIL_APP_PASSWORD` in `.env` (local)
and in Vercel's Environment Variables (live). If email isn't configured or
fails, the enquiry is still saved and WhatsApp still opens.

## Form → WhatsApp

When someone submits the "Get a Quote" form:

1. The enquiry is saved to `data/enquiries.json` (backup, as before) and emailed (above).
2. WhatsApp opens (`wa.me`) addressed to the business number with a structured
   message pre-filled — the visitor just taps **Send** in WhatsApp:

   ```text
   🎉 *New Quote Request — Trivaan Website*
   Reference: TVQ-XXXXX

   👤 *Name:* …
   📞 *Phone:* …
   ✉️ *Email:* …        (only if filled)
   🎊 *Event Type:* Wedding
   📅 *Date:* 2026-12-20
   👥 *Guests:* 250
   📍 *City:* Kolkata
   💰 *Budget:* ₹3–8 Lakh

   💬 *Message:*
   …                    (only if filled)

   _Sent from the Trivaan Entertainment website form_
   ```

   WhatsApp doesn't allow websites to send messages silently — the visitor's
   tap on Send is the confirmation step. Fully automatic (no-tap) sending
   requires the WhatsApp Business API with Meta business verification.

### Changing the WhatsApp number

The number lives in one place — `WA_NUMBER` near the quote flow in
`public/index.html` (currently `917797185338`, i.e. +91 77971 85338).

### Hosting note

The form posts to `/api/enquiry` first (saved to `data/enquiries.json` locally;
on Vercel the endpoint validates and returns the enquiry ID without persisting —
the visitor's details reach the business via the WhatsApp message), then opens
WhatsApp. On a purely static host without the API, the form falls back to browser
storage and WhatsApp still opens with the full message.

## Deploy to Vercel (GitHub)

This repo is set up to deploy on Vercel with zero build steps:

1. Push to GitHub (`main` branch). The project is already linked
   (`.vercel/project.json`, project `trivaan-entertainment`).
2. In the Vercel dashboard, import/connect the GitHub repo
   `Digital-Doctorz/Event-Management`. Framework preset: **Other** (leave
   defaults — `vercel.json` handles routing; there is no build command).
3. (Recommended) Set the `ADMIN_KEY` environment variable in Vercel
   (Project → Settings → Environment Variables) to any random string. This
   locks `/api/enquiries` so enquiry data is never public. The form itself
   does not need it — only the admin page (`/admin?key=YOUR_KEY`) uses it.
4. Deploy. Every push to `main` auto-deploys.

Verified locally in both modes: `npm run dev` (Express serving `public/` +
`data/enquiries.json` backup) and the serverless handler (`VERCEL=1` import via
`api/index.js` — `/api/health` reports `"platform":"vercel"`, enquiry POST
returns 201 without touching disk).

**Important:** enquiries are **not persisted** on Vercel (serverless filesystem
is ephemeral/read-only). The business receives every enquiry through the
visitor's WhatsApp message. If you later need a durable server-side record,
add a database (low-effort option: Vercel KV / Upstash Redis) and save there
in `POST /api/enquiry` instead of the filesystem.

## Make changes

- **Page content / layout / styles / main JS:** edit `public/index.html`
- **Backend / API / form handling:** edit `server.js`

The dev server restarts automatically when you change server files (`npm run dev` uses `node --watch`). For frontend changes, refresh the browser.

## Notes

- `data/enquiries.json` is ignored by git (local data). On Vercel nothing is persisted server-side — see "Deploy to Vercel" above.
- The canonical local dev URL is http://localhost:3210 (`npm run dev`); for a faithful Vercel emulation use `npx vercel dev`.
