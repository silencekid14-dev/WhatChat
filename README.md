<div align="center">

# WhatChat™

**Text your people. No phone number needed.**

Version 1.0.0 · Created by **Lyan Angelus**

© 2026 Lyan Angelus. All rights reserved. Licensed under the [Ars License](LICENSE.md).

</div>

---

## What is WhatChat?

WhatChat is a fast, lightweight messaging app that runs in any browser and installs like a normal app on Windows, Android and iPhone. You sign up with just a `@username` and a password, so no phone number and no email are needed. It is built to stay small, quick and private.

## Features

**Accounts**
- Sign up and log in with a unique `@username` (letters, numbers, underscores)
- Stay logged in across refreshes, with a Log out button
- Guest chat links, with a limited number of messages until the guest claims a username

**Chatting**
- Private 1-on-1 chats, started by a chat request the other person accepts
- Group chats with member tags, a member list and the sender shown on each message
- Real-time delivery, with permanent message history saved in the cloud
- Exact date and time on every message
- Emoji reactions, in 1-on-1 chats and groups
- Voice notes
- Pictures and videos (Send Pic / Send Video buttons): pictures are shrunk automatically, videos up to 25 MB, stored privately so only people in the chat can open them
- Edit and delete your own messages
- Text formatting: **bold**, _italic_, ~~strikethrough~~ and `code`
- Typing indicator, online dot and unread counters
- Message ticks: one tick saved, two ticks delivered, blue ticks seen
- Time-locked messages with a countdown (the text stays locked on the server until the time arrives)
- Smart search across all chats, filtered by words, chat, person and dates, with jump-to-message
- Starred messages: private bookmarks from every chat in one place
- **WhatChat Updates**: a read-only official chat where every user receives news about new features
- **WhatChat AI**: a built-in assistant (Google Gemini) that chats in your language and remembers your conversations, with a button to make it forget everything

**Profiles**
- Profile picture, bio and changeable username
- Old messages always show a person's current username
- Tap a chat header to see someone's profile and local time

**Notifications**
- Push notifications that work even when the app is closed
- Unread-message badge on the app icon
- Tap a notification to jump straight to that chat

**App experience**
- Installable app (PWA) for Windows, Android and iPhone
- 15 languages (including Kiswahili and English) with a 🌐 button on the login screen and in the chat list; the choice is remembered
- Updates itself with no reinstall
- Light and dark mode, and a layout that fits phones and desktops
- Minimal memory use, with no heavy frameworks

## Built with

- Plain HTML, CSS and JavaScript (no frontend framework)
- [Supabase](https://supabase.com): PostgreSQL, Auth, Realtime, Storage and Edge Functions
- Web Push (VAPID) and a Service Worker for notifications and offline support

## Get it running

See **[Make_your_own.md](Make_your_own.md)** for the full setup guide. Read the [Ars License](LICENSE.md) first, because it decides what you may and may not do with this code.

## License at a glance

WhatChat is **source-visible, not open source**. This table is a short summary only. The full text in [LICENSE.md](LICENSE.md) is what counts.

| You want to… | Allowed? |
|---|---|
| Read the code | Yes |
| Fork on GitHub to send a contribution | Yes |
| Send a pull request or report a bug | Yes, welcome |
| Run one private copy only to test a contribution you are preparing (delete it within 30 days after) | Yes |
| Run it just to try it, study it, show it or use it with friends | **No** |
| Copy, reuse or take parts of the code | **No** |
| Host a public copy, mirror it or share it | **No** |
| Rebrand it, re-skin it or build a lookalike | **No** |
| Use it to train AI models | **No** |
| Use the WhatChat name or logo | **No** |
| Use it commercially in any way | **Only with a written deal with Lyan Angelus** |

Breaking the license has serious consequences, including a stated US$3,000,000 in agreed damages (plus US$10,000 for each further day), takedowns, deletion of all copies and possible referral to law enforcement. See the license for details.

## Contributing

Contributions are welcome.

Read **[CONTRIBUTING.md](CONTRIBUTING.md)** first. In short:

1. Fork the repository on GitHub.
2. Make your change in your fork and test it in a private copy.
3. Open a pull request with a signed-off commit and the sign-off sentence.

By submitting a contribution you agree to the contribution terms in [Section 7 of the Ars License](LICENSE.md). It must be your own original work, it becomes the property of Lyan Angelus, and you must delete your fork and test copy within 30 days after the pull request closes. Do not copy code from other projects into a contribution.

Found a security problem? Please report it privately to Lyan Angelus rather than posting it publicly.

## Commercial and business enquiries

Want to use WhatChat commercially, license it, partner on it or invest in it? **Talk to the creator first.** Contact Lyan Angelus through the contact details on the GitHub profile that owns this repository. No commercial right exists until a written agreement is signed by both sides.

## Trademarks

**WhatChat™**, the WhatChat chat-bubble logo and **Ars License** are trademarks and brand names of Lyan Angelus. You may not use them, or anything confusingly similar, for your own products, domains, social media accounts or app store listings. See [Section 8 of the license](LICENSE.md).

## Third-party software

WhatChat uses third-party components, such as `@supabase/supabase-js` and `web-push`, and the Google Gemini API (used through your own API key), which keep their own licenses and terms. The Ars License does not change those.

## Version history

| Version | What's new |
|---|---|
| **1.4.0** | Send pictures and videos |
| **1.3.0** | 15 languages with a 🌐 language switcher |
| **1.2.0** | WhatChat AI, an assistant with memory powered by Google Gemini |
| **1.1.0** | Message ticks, time-locked messages, tidier emoji picker, smart search, starred messages, the WhatChat Updates chat |
| **1.0.0** | First full release: accounts, 1-on-1 and group chats, realtime messages, reactions, profiles and pictures, voice notes, edit/delete, push notifications with unread badge, installable app |

---

<div align="center">

**WhatChat™** is made by **Lyan Angelus**. © 2026 All rights reserved.

</div>
