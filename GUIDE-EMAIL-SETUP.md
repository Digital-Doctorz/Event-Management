# ✉️ Email Setup Guide — Form enquiries → trivaan.info@gmail.com

**What this does:** The moment someone submits the "Get a Quote" form and hits
**Submit**, the full enquiry (name, phone, email, event type/date/guests, city,
budget, message) is emailed to **trivaan.info@gmail.com**. WhatsApp still opens
too — you get both. If email is ever down, nothing is lost: the enquiry is
still saved and WhatsApp still works.

**The code is already done** (`server.js`, Nodemailer + Gmail SMTP). You only
need to create a Gmail **App Password** and set 3 values. ~10 minutes, once.

> ⚠️ **Never use your normal Gmail password** — Google blocks it. An App
> Password is a special 16-character code made for apps like this. It's free.

---

## Step 1 — Turn on 2-Step Verification (2 min)

App Passwords only exist if 2-Step Verification is ON.

1. Go to **https://myaccount.google.com/security** (make sure you're signed
   into `trivaan.info@gmail.com` — or whichever Gmail you'll send FROM).
2. Click **2-Step Verification** → follow the prompts (password + phone/code).
   Already on? You'll just click through.

## Step 2 — Create the App Password (2 min)

1. Go to **https://myaccount.google.com/apppasswords**
   *(If the page says "not available", your 2-Step Verification isn't finished —
   go back and complete Step 1.)*
2. App name: type `Trivaan website` → **Create**.
3. Google shows a 16-character password like `abcd efgh ijkl mnop`.
   **Copy it now** — Google won't show it again. (You can delete + recreate it
   anytime.)

## Step 3 — Test locally (optional but recommended, 3 min)

1. Open the file **`.env`** in the project folder (already created for you).
2. Paste the App Password and save:

   ```ini
   ENQUIRY_NOTIFY_EMAIL=trivaan.info@gmail.com
   GMAIL_USER=trivaan.info@gmail.com
   GMAIL_APP_PASSWORD=paste-your-16-char-password-here
   ```

   *(Spaces in the password are fine — the code removes them for you.)*
3. Run `npm run dev`, open http://localhost:3210, submit the quote form with
   test details.
4. You should see in the terminal:
   `Email: new enquiries will be sent to trivaan.info@gmail.com`
   and after submitting: `[email] Enquiry TVQ-XXXXX emailed to trivaan.info@gmail.com`
5. Check the inbox of **trivaan.info@gmail.com** — subject:
   `New enquiry TVQ-XXXXX — Your Name (wedding)`.
   *(First email ever might land in Spam — mark "Not spam" once.)*

✅ Local test passed? Continue. ❌ Something failed? See Troubleshooting below.

## Step 4 — Put it on the live site (Vercel, 3 min)

The live site reads settings from Vercel, **not** from the `.env` file:

1. Go to **https://vercel.com** → your project **trivaan-entertainment**.
2. **Settings → Environment Variables**.
3. Add these three (Production + Preview + Development all checked):

   | Key | Value |
   |---|---|
   | `ENQUIRY_NOTIFY_EMAIL` | `trivaan.info@gmail.com` |
   | `GMAIL_USER` | `trivaan.info@gmail.com` |
   | `GMAIL_APP_PASSWORD` | *(your App Password from Step 2)* |

4. **Redeploy** — Deployments tab → latest → ⋯ → Redeploy
   *(env var changes only apply to new deployments)*.
5. Open your live site, submit a test enquiry → email arrives within seconds,
   and WhatsApp still opens as before. 🎉

## Step 5 — Push the code (2 min)

```bash
git add server.js package.json package-lock.json .env.example GUIDE-EMAIL-SETUP.md README.md
git commit -m "feat: email form enquiries to trivaan.info@gmail.com"
git push
```

> `.env` is in `.gitignore` — it will **never** be committed. Double-check
> before pushing: `git status` should **not** list `.env`.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `535 BadCredentials` in Vercel logs | Wrong App Password — recreate it in Step 2 and update the env var (keep the spaces or not — both work). Make sure `GMAIL_USER` matches the account the App Password was created on. |
| Email not arriving, but logs say "emailed" | Check **Spam/Junk/Promotions** in trivaan.info@gmail.com; mark "Not spam" once. Also check you're looking at the right inbox (`ENQUIRY_NOTIFY_EMAIL`). |
| Health check shows `"emailConfigured": false` | Env vars missing on that deployment — re-check Step 4, then **Redeploy**. |
| `GET /api/health` fine but emails fail on Vercel only | Usually a typo'd env var name. Names are case-sensitive: `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `ENQUIRY_NOTIFY_EMAIL`. |
| "App Passwords not available" page | 2-Step Verification isn't fully enabled on that Google account (Step 1). |
| Local terminal still says "NOT configured" | The `.env` file must sit **next to `server.js`** (project root) and the server must be **restarted** after editing it. |

**Limits:** Gmail free sending ≈ 500 emails/day — far more than enough for
form enquiries.

**Want fully automatic sending later (no WhatsApp tap)?** That needs the
WhatsApp Business API with Meta verification — ask me when you're ready.
