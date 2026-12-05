# Contributing to WhatChat™

Thank you for wanting to help build WhatChat. Contributions are welcome, but WhatChat is **not open source**. It is owned by **Lyan Angelus** and protected by the [Ars License](LICENSE.md). Please read this whole page before you start. It is short, and it protects both of us.

---

## 1. The rules in one minute

- **Read [LICENSE.md](LICENSE.md) first.** Contributing means You accept it.
- **Everything You contribute becomes Lyan Angelus's property** (License Section 7). You get no payment, ownership or exclusive rights. Credit is optional and decided by the owner.
- **Fork on GitHub only.** Do not download the code to reuse it, host it publicly, share it, post it elsewhere or give it to anyone.
- **A private copy is allowed only to test Your own contribution.** Never show it, demo it or put real people's data in it.
- **Delete Your fork and Your private copy within 30 days** after Your pull request is merged, closed or abandoned.
- **Do not use the WhatChat name or logo** for anything of Your own.
- **No commercial use of any kind.** Talk to the creator first about business ideas.
- **Breaking the license has serious legal and financial consequences** (see License Section 11).

## 2. Who can contribute

- You must be **18 or older**, or have a parent or guardian's consent.
- You need a GitHub account in Your real or consistent public identity, so Your sign-off means something.
- You must be free to contribute. If an employer or school could own what You write, get their permission first.

## 3. How to contribute

1. **Open an issue first** for anything bigger than a small fix. Describe the idea or bug so we can agree before You spend time.
2. **Fork** the repository on GitHub.
3. **Create a branch** with a clear name, such as `fix-typing-indicator` or `add-dark-avatar-ring`.
4. **Set up a private test copy** using [Make_your_own.md](Make_your_own.md), with Your own free Supabase project and **fake test data only**.
5. **Make Your change.** Keep it focused. One pull request should do one thing.
6. **Test it** on a phone-sized screen and a desktop screen, in Chrome and Safari if You can, and check the browser console for errors.
7. **Commit with a sign-off** (see Section 7) and a clear message, such as `Fix unread badge not clearing on iPhone`.
8. **Open a pull request** to the official repository. Explain what You changed, why, and how You tested it.
9. **Respond to review.** The owner may ask for changes, may decline, or may take time to reply.
10. **Clean up:** after the pull request is closed, delete Your fork and test copy within 30 days.

## 4. What we welcome

- Bug fixes and security fixes
- Performance improvements that keep WhatChat light
- Accessibility improvements
- Small, well-explained features that fit the project
- Clearer documentation and text corrections
- Reproducible bug reports with steps, device, browser and screenshots

## 5. What we will not accept

- Code, text, images or icons **copied from another project, website, tutorial or snippet collection**
- Code written or suggested by an **AI tool** that You have not **declared** in the pull request and personally checked. If You used AI help, say so, and You remain fully responsible for it being original and lawful
- Anything with a **copyleft or share-alike licence** (GPL, AGPL, CC BY-SA and similar), or any new dependency that is not clearly allowed
- **Trackers, analytics, adverts, crypto, hidden network calls or data collection**
- **Secrets**, passwords, tokens, keys or real user data anywhere in code, issues or screenshots
- Changes to the **licence, notices, the owner's name or the file headers**
- Big unrelated rewrites, renames or reformatting
- Changes that weaken security or privacy, or add a new table without row-level security
- Anything unlawful, harmful, discriminatory or abusive

## 6. Code standards

- **Plain HTML, CSS and JavaScript.** No frontend frameworks and no heavy libraries. WhatChat must stay light, under 100 MB of memory.
- **Never put user text into the page as raw HTML.** Use `textContent` or the existing `h()` helper. If You must format text, escape it first (see how `parseMarkdown` does it).
- **Every database table needs row-level security**, and every new permission must be as small as possible. Never expose the `service_role` key.
- Put **SQL changes in a new, re-runnable file** (use `if not exists` and `drop policy if exists`).
- Keep the **mobile layout, light and dark mode, and keyboard use** working.
- Add the **file header from Appendix A of the license** to every new source file.
- Comment unusual code in plain language. Keep names clear.
- Do not commit generated files, secrets or your own test keys.

## 7. Contribution agreement and sign-off

By opening a pull request You agree to **Section 7 of the Ars License**. In short:

1. The work is **yours and original**, and You have the right to give it.
2. You **assign it to Lyan Angelus**, who may use, change, sell and relicense it, including commercially.
3. You may **not reuse** it elsewhere afterwards.
4. You give up **moral rights** where the law allows.
5. You get **no payment or ownership**, and credit is optional.

**Sign every commit** with Your real name and email:

```
Signed-off-by: Your Name <you@example.com>
```

(Using `git commit -s` adds this for You.) Your pull request description must include this sentence:

> I have read the Ars License. This Contribution is my own original work. I assign it to Lyan Angelus under Section 7, and I understand that I gain no ownership, payment or credit by contributing.

Pull requests without the sign-off and the sentence will not be reviewed.

## 8. Pull request checklist

Copy this into Your pull request:

```
- [ ] I read LICENSE.md and CONTRIBUTING.md
- [ ] This is my own original work (no copied code)
- [ ] I declared any AI assistance: ______
- [ ] My commits are signed off (git commit -s)
- [ ] I tested on mobile and desktop and there are no console errors
- [ ] No secrets, keys or real user data are included
- [ ] New tables/SQL have row-level security and are re-runnable
- [ ] I added the Appendix A header to any new file
- [ ] I will delete my fork and test copy within 30 days of this PR closing
- [ ] I included the sign-off sentence from CONTRIBUTING.md Section 7
```

## 9. Security problems

If You find a vulnerability, **do not post it publicly** (no issues, no pull requests, no social media). Report it **privately** to Lyan Angelus through the contact details on the GitHub profile that owns this repository, and give reasonable time to fix it. Good-faith research that follows this rule, does not harm real users or their data, and stays within the license, will not be treated as a breach.

## 10. Behaviour

Be respectful and patient. No harassment, hate, spam or threats. The owner may remove comments, close pull requests and block accounts at any time.

## 11. Credit

Accepted contributors may be listed by name. Listing is a courtesy, can be removed, and never gives ownership, co-authorship or any right in WhatChat.

## 12. Business ideas

Want to use WhatChat in a business, add paid features, partner or invest? **Do not build it first.** Speak to the creator, and wait for a **signed written agreement**.

## 13. Questions

Open an issue labelled `question`. For anything private or commercial, contact Lyan Angelus through the GitHub profile that owns this repository.

---

*WhatChat™ · © 2026 Lyan Angelus. All rights reserved. Ars License v1.1.*
