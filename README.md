# WhatChat

Lightweight text messaging with @usernames.  
No phone number needed.

Live example (after you deploy): `https://YOURNAME.github.io/whatchat/`

---

## Features

- Sign up / log in with just a username + password
- Private 1-on-1 chats (send a request first)
- Group chats
- Real-time messages
- Emoji reactions
- Works as a Progressive Web App (installable on phone & desktop)

---

## Setup (3 steps)

### 1. Create a free Supabase project

1. Go to [supabase.com](https://supabase.com) → sign up → **New project**
2. Open **SQL Editor** → **New query**
3. Paste the entire contents of `schema.sql` and click **Run**
4. Go to **Authentication → Sign In / Providers**
5. Under **User Signups**, turn **Confirm email** **OFF** and click **Save changes**
6. (Recommended) Also turn **Enable magic links and email OTP** OFF
7. Go to **Project Settings → API**
8. Copy the **Project URL** and the **anon public** key

> Why turn Confirm email off?  
> WhatChat uses fake emails (`username@whatchat.app`). You never need real confirmation emails. Leaving it on causes rate-limit errors.

### 2. Paste your keys

Open `app.js` and replace the two lines at the top:

```js
const SUPABASE_URL = 'https://YOUR_PROJECT.supabase.co';
const SUPABASE_ANON_KEY = 'your-anon-key-here';
```

Save the file.  
**Never** use the `service_role` key in the frontend.

### 3. Host on GitHub Pages (free)

1. Create a new **Public** repository on GitHub named `whatchat`
2. Upload these files:
   - `index.html`
   - `style.css`
   - `app.js`
   - `manifest.json`
   - `sw.js`
   - `icon.svg`
3. Go to **Settings → Pages**
4. Source = **Deploy from a branch**
5. Branch = `main`, folder = `/ (root)` → Save
6. Wait ~1 minute. Your app is live at:
   ```
   https://YOURNAME.github.io/whatchat/
   ```
7. Back in Supabase → **Authentication → URL Configuration**
   - Set **Site URL** to your GitHub Pages address
   - Add the same URL under **Redirect URLs**
   - Save

---

## Install as an app

- **Windows / Chrome / Edge**: open the site → click the install icon in the address bar
- **Android**: Chrome menu → **Install app** / **Add to Home screen**
- **iPhone**: Safari → Share → **Add to Home Screen**

---

## Testing

1. Create two accounts (use a private/incognito window for the second one)
2. In one account type the other `@username` and send a request
3. Accept the request on the other account
4. Start chatting

---

## Notes

- Messages are stored in your Supabase database (they are never deleted by the app)
- Free Supabase projects pause after a week of inactivity — just click **Restore** in the dashboard
- If you ever hit “email rate limit exceeded”, it means Confirm email is still turned on

---

## Files

| File            | Purpose                        |
|-----------------|--------------------------------|
| `index.html`    | Main page                      |
| `style.css`     | Styles                         |
| `app.js`        | All the logic + Supabase keys  |
| `schema.sql`    | Database tables & security     |
| `manifest.json` | PWA settings                   |
| `sw.js`         | Service worker (offline cache) |
| `icon.svg`      | App icon                       |

---

Made for simple, private messaging without phone numbers.
