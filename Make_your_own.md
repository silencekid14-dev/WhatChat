# Make Your Own WhatChat

> **Read [LICENSE.md](LICENSE.md) (the Ars License) first.**
> WhatChat is © 2026 Lyan Angelus. This guide is only for (1) contributors setting up **one private development copy to test a contribution**, as described in [CONTRIBUTING.md](CONTRIBUTING.md), and (2) people who hold **written permission** from Lyan Angelus. Running it just to try it, hosting it publicly, sharing it, or any commercial use without a signed agreement is not allowed, and breaking the license has serious legal and financial consequences.

---

Lightweight text messaging with @usernames. No phone number needed.

Live example (after you deploy): `https://YOURNAME.github.io/whatchat/`

---

## Features

- Sign up / log in with just a username + password
- Private 1-on-1 chats (send a request first) and group chats
- Real-time messages, permanent history, emoji reactions
- Profiles: picture, bio, username change (old messages show the new name)
- Online dot, "is typing...", unread counters and app badge
- Notifications, including when the app is closed (Web Push)
- Installable app (Windows, Android, iPhone) that updates itself

---

## Setup

### 1. Create a free Supabase project

1. Go to [supabase.com](https://supabase.com) → sign up → **New project**
2. Open **SQL Editor** → **New query**
3. Paste all of `schema.sql` → **Run**
4. New query again → paste all of `schema-update.sql` → **Run** (always **after** `schema.sql`; safe to run again)
   Then run these, one new query each, **in this order** (all safe to run again): `shc.sql`, `media.sql`, `ticks_and_locks.sql`, `search_stars_updates.sql`
   (`whatchat_ai.sql` comes later, in the WhatChat AI section below)
5. **Authentication → Sign In / Providers → Email**: keep **Enable email provider** ON and turn **Confirm email** OFF → **Save**
6. (Recommended) Turn **Enable magic links and email OTP** OFF
7. **Project Settings → API**: copy the **Project URL** and the **publishable key** (the older **anon public** key also works)

> Why turn Confirm email off? WhatChat uses fake emails (`username@whatchat.app`), so no confirmation email can ever arrive.

### 2. Paste your keys

At the top of `app.js`:

```js
const SUPABASE_URL = 'https://YOUR_PROJECT.supabase.co';
const SUPABASE_ANON_KEY = 'your-publishable-key-here';
```

Never put the `service_role` key, the database password or the VAPID private key in any file you upload.

### 3. Host on GitHub Pages (free)

1. Create a **Public** repository on GitHub named `whatchat`
2. Upload: `index.html`, `style.css`, `app.js`, `i18n.js`, `manifest.json`, `sw.js`, `icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`
3. **Settings → Pages** → Source = **Deploy from a branch**, Branch = `main`, folder `/ (root)` → Save
4. After about a minute the app is live at `https://YOURNAME.github.io/whatchat/`
5. Supabase → **Authentication → URL Configuration**: set **Site URL** to that address and add it under **Redirect URLs**

**Updating later:** upload the changed files to the same repository. Open apps pick up the new version by themselves (a reload happens when you are not typing). You do not need to edit `sw.js`.

---

## Notifications when the app is closed (push)

Without this, alerts only appear while WhatChat is open or running in the background. Setting it up takes about 10 minutes and uses only the Supabase website.

**A. Push keys.** `app.js` already contains a public key (`VAPID_PUBLIC_KEY`). You need its matching private key. If you do not have it, run `node generate-vapid.js` on your PC, then:
- put the new **public** key into `VAPID_PUBLIC_KEY` in `app.js`
- keep the private key and the webhook secret for step B (they are never uploaded to GitHub)

**B. Secrets.** Supabase → **Edge Functions → Secrets** → add:

| Name | Value |
|---|---|
| `VAPID_PUBLIC_KEY` | the public key from `app.js` |
| `VAPID_PRIVATE_KEY` | the matching private key |
| `VAPID_SUBJECT` | `mailto:you@example.com` (your real email) |
| `WEBHOOK_SECRET` | any long random text |

**C. Function.** **Edge Functions → Deploy a new function → Via Editor**. Name it `push`, paste all of `supabase/functions/push/index.ts`, and deploy. Open the function's settings and turn **Verify JWT** OFF (the function checks its own `WEBHOOK_SECRET` instead).
With the CLI instead: `supabase functions deploy push --no-verify-jwt`

**D. Webhooks.** **Database → Webhooks → Create a new hook**, twice:
1. Name `push_messages`, table `messages`, event **Insert**, type **Supabase Edge Functions**, function `push`, add HTTP header `x-webhook-secret` = your `WEBHOOK_SECRET`
2. Same again with name `push_requests` and table `requests`

**E. Turn it on in the app.** Each person taps the 🔕 bell once on each device and allows notifications. Test: close the app fully, then send yourself a message from a second account.

Notes:
- **iPhone:** push only works after **Add to Home Screen** (iOS 16.4 or newer), then open it from the home screen and tap the bell.
- Dead devices (uninstalled, blocked) are removed automatically.

---

## Posting news to everyone (WhatChat Updates)

Every account sees a read-only chat called **WhatChat Updates**. Only you can write to it, from the Supabase **SQL Editor** (nobody can write to it from the app). Use a new `slug` each time (the slug stops the same news from being posted twice):

```sql
insert into public.app_updates (slug, body) values
('my-new-feature', $b$Hey! WhatChat now has ... 💚$b$);
```

Everyone sees it instantly with an unread badge. `**bold**` and line breaks work.

---

## WhatChat AI (Google Gemini)

Every account gets a chat called **WhatChat AI** that replies using Google's Gemini and remembers earlier conversations. The Gemini key stays on the server as a secret and is **never** put in `app.js`.

1. Create a key at [Google AI Studio](https://aistudio.google.com/apikey).
2. Supabase → **Edge Functions → Secrets** → add `GEMINI_API_KEY` = your key. Optional: `GEMINI_MODEL` (default `gemini-flash-latest`) and `ALLOWED_ORIGIN` (for example `https://YOURNAME.github.io`).
3. **Edge Functions → Deploy a new function → Via Editor**. Name it `ai-chat`, paste all of `supabase/functions/ai-chat/index.ts`, deploy. In its settings turn **Verify JWT** OFF (the function checks the login itself).
4. SQL Editor → run `whatchat_ai.sql` (after `search_stars_updates.sql`). It also posts a welcome note in WhatChat Updates, so do this last.
5. Test: open **WhatChat AI** in the chat list and say hello.

Good to know:
- Guests cannot use it. Each person is limited to 30 messages an hour and 200 a day (change `CFG` in the function).
- Long chats are folded into short memory notes so the AI keeps remembering without sending everything every time.
- The 🧹 button deletes a person's messages and notes.
- Messages go to Google. On Google's free tier they may be used to improve Google products; a paid Gemini plan keeps them out. Check Google's current terms and tell your users.

---

## Install as an app

- **Windows / Chrome / Edge**: open the site → install icon in the address bar
- **Android**: Chrome menu → **Install app** / **Add to Home screen**
- **iPhone**: Safari → Share → **Add to Home Screen**

## Testing

1. Create two accounts (use a private window for the second one)
2. Type the other `@username`, send a request, accept it on the other account
3. Chat, react to a message, change a username and check the old messages show the new name

## Notes

- Messages are stored in your Supabase database and are never deleted by the app
- Free Supabase projects pause after a week of inactivity; click **Restore** in the dashboard
- Profile pictures are limited to 50 MB; smaller pictures load faster for everyone
- "Email rate limit exceeded" means **Confirm email** is still ON

## Files

| File | Purpose |
|---|---|
| `index.html`, `style.css`, `app.js` | The app (put your Supabase keys in `app.js`) |
| `i18n.js` | The 15 languages (words for every button and message, English is the master copy) |
| `manifest.json`, `sw.js` | Installable app, offline cache, notifications |
| `icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | App icon (iPhone and Android need the PNGs) |
| `schema.sql` | Database tables and security (run first) |
| `schema-update.sql` | Profiles, avatars, unread counts, push tables (run second) |
| `shc.sql` | Edit, voice notes, guests (run third) |
| `media.sql` | Pictures and videos: private file storage and its rules (run after `shc.sql`, before uploading the app files) |
| `ticks_and_locks.sql` | Message ticks and time-locked messages (run fourth) |
| `search_stars_updates.sql` | Search index, starred messages, the WhatChat Updates chat (run fifth) |
| `whatchat_ai.sql` | WhatChat AI history, memory and the announcement (run sixth) |
| `supabase/functions/ai-chat/index.ts` | The WhatChat AI function that talks to Gemini (not uploaded to GitHub Pages) |
| `supabase/functions/push/index.ts` | Sends push when the app is closed (not uploaded to GitHub Pages) |
| `generate-vapid.js` | Makes push keys on your PC if you need new ones |
