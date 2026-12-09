# Trivaan Entertainment — Full-Stack Landing Page

A full-stack event management landing page for **Trivaan Entertainment (Kolkata)**.
The frontend is the animated landing page (`public/index.html`) and the backend is a small Express server that serves the site and handles enquiry/quote form submissions.

## Features

- Animated landing page (hero canvas, scroll reveals, counters, gallery, testimonials, modals)
- Full-stack enquiry flow: "Get a Quote" form posts to `/api/enquiry`
- Enquiries are saved locally to `data/enquiries.json`
- Local dev server with hot reload (`node --watch`)
- Works as a static page too (form falls back to local browser storage if API is unavailable)

## Project structure

```text
.
├── public/
│   ├── index.html        # Main landing page (all HTML, CSS, and JS inline)
│   └── hero-banner.jpg   # Hero backdrop image
├── data/
│   └── enquiries.json    # Saved quote/enquiry submissions (created at runtime)
├── server.js             # Express server + API
├── package.json
└── Event 2.html          # Standalone mirror (open directly in a browser)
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
Returns saved enquiries (for local development).

## Make changes

- **Page content / layout / styles / main JS:** edit `public/index.html`
- **Backend / API / form handling:** edit `server.js`

The dev server restarts automatically when you change server files (`npm run dev` uses `node --watch`). For frontend changes, refresh the browser.

## Notes

- `data/enquiries.json` is ignored by git (local data).
- `Event 2.html` is a standalone mirror of `public/index.html` with relative asset paths, so it renders the same arc gallery when opened directly from disk. The canonical dev URL is still http://localhost:3210.
