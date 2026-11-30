# WhatChat: setup in 3 parts

## 1. Supabase (free)
1. Go to supabase.com, sign up, click **New project** (pick any name/password/region).
2. Open **SQL Editor** > **New query**, paste everything from `schema.sql`, click **Run**.
3. Open **Authentication > Providers > Email** and turn **OFF "Confirm email"**. (WhatChat uses `username@whatchat.app` as a hidden login email, so no real email is ever needed.)
4. Open **Project Settings > API**. Copy the **Project URL** and the **anon public** key.

## 2. Paste your keys
Open `app.js` in Notepad. At the top, replace `YOUR_SUPABASE_URL` and `YOUR_SUPABASE_ANON_KEY` (keep the quotes). Save.
Only use the anon key. Never paste the service_role key.

## 3. Host free on GitHub Pages
1. Create a free account at github.com > **New repository** (name it `whatchat`, Public).
2. **Add file > Upload files**, drag in: `index.html style.css app.js manifest.json sw.js icon.svg`. Commit.
3. **Settings > Pages**: Source = *Deploy from a branch*, Branch = `main`, folder `/ (root)`. Save.
4. After ~1 minute your app is live at `https://YOURNAME.github.io/whatchat/`.
5. Back in Supabase, **Authentication > URL Configuration**: set Site URL to that address.

## Install it as an app (no more pasting links)
- **Windows/Chrome/Edge:** open the link, click the install icon in the address bar.
- **Android:** Chrome menu > *Install app* / *Add to Home screen*.
- **iPhone:** Safari > Share > *Add to Home Screen*.

## Notes
- Test with two accounts (second one in a private window): search `@other`, accept the request, chat.
- Messages are never deleted by the app; they live in your Supabase database.
- Free Supabase projects pause after a week of no activity; just click Restore in the dashboard.
