# Limy: Market Research

> **Date:** 2026-11-13 · **Scope:** couples diary / memory apps, journaling apps, print-on-demand.
> **Method:** desk research from App Store listings (US storefront unless noted), vendor help/pricing pages, press, survey publishers, and forums.
> **Read with care:**
> - App Store prices change and vary by region. Several listings show many price tiers (A/B tests or legacy plans).
> - Reddit blocks automated access, so I reached only one Reddit thread, through a mirror. Most "USER OPINION" items come from App Store reviews, the Day One forum, Product Hunt and Substack. **Doing your own interviews with 10–15 couples would be worth more than more desk research.**
> - Labels used in §2: **VERIFIED FACT**, **USER OPINION**, **ASSUMPTION**, **HYPOTHESIS**.

---

## 0. TL;DR

- **The gap is real.** No incumbent couples app combines (a) a private diary for each partner, (b) a shared space, and (c) audited end-to-end encryption, on iOS, Android **and** web. Day One has E2EE shared journals but is built for solo journaling. Between, Paired, Locket, Couple Joy, Agapé and Lovewick only claim "encrypted" storage, and several track users for ads ([Between](https://apps.apple.com/us/app/between-the-app-couples-love/id458035189), [Couple Joy](https://apps.apple.com/us/app/couple-joy-relationship-app/id1624758651), [Locket](https://apps.apple.com/us/app/locket-widget/id1600525061)).
- **The category is crowded at the low end.** Since 2025, dozens of small "shared couple diary" apps have launched: PairDiary, avec., Usie, Gachi, Memkeep, Couples Relief and others. Some already claim E2EE. Being "a couple diary" will not set Limy apart. Execution quality, web plus Android, and the memory book might ([search results](https://apps.apple.com/us/app/id6761013008), [Memkeep](https://memkeep.pages.dev/privacy/), [Gachi](https://apps.apple.com/app/id6739531272)).
- **Monetization norms are paywall-heavy, and users resent them.** In a review analysis of five couples apps, "Everything worth using is locked behind the paywall" was the top 1–3★ complaint (28%) ([Unstar](https://unstar.app/vi/blog/paired-lasting-love-nudge-evergreen-cupla-couples-apps-ranked-2026)). A generous free tier is a real positioning lever.
- **Printed keepsakes are wanted.** In a YouGov poll for Mixbook, 73% of US adults named family photos or albums as their most treasured keepsake ([Mixbook/YouGov 2025](https://www.mixbook.com/inspiration/grateful-for-memories-survey)). A designed PDF book with optional printing fits Limy's values and can be monetized without touching diary content.

---

## 1. Competitor landscape

### 1a. Core table

| App | Core features | Platforms | Pricing (US, published) | Encryption / privacy claims | Strengths | Weaknesses / recurring complaints |
|---|---|---|---|---|---|---|
| **Locket Widget** | Photo goes straight to friends' home-screen widget; history/recaps; up to 20 friends; "Crush/Best Friend" single-person widgets ([App Store](https://apps.apple.com/us/app/locket-widget/id1600525061)) | iOS, Android ([Google Play](https://play.google.com/store/apps/details?id=com.locket.Locket)) | Free + "Locket Gold" IAPs $1.99–$36.00 ([App Store](https://apps.apple.com/us/app/locket-widget/id1600525061)); Gold reported ≈ $4/mo, with ads making up about half of revenue ([TechCrunch, Nov 2025](https://techcrunch.com/2025/11/03/lockets-social-app-is-picking-up-steam-with-gen-alpha)) | No E2EE claim found. Privacy label: identifiers **used to track you**; contacts, location and photos linked to you ([App Store](https://apps.apple.com/us/app/locket-widget/id1600525061)) | Massive habit loop: ~9M DAU, 80M+ downloads ([TechCrunch, Aug 2025](https://techcrunch.com/2025/08/06/photo-sharing-app-locket-is-banking-on-a-new-celebrity-focused-feature-to-fuel-its-growth)). Started as an app for the founder's girlfriend ([TechCrunch 2022](https://techcrunch.com/2022/01/11/locket-an-app-for-sharing-photos-to-friends-homescreens-hits-the-top-of-the-app-store)) | Now aimed at Gen Z/Alpha friends and celebrities, not couples. Can't delete sent photos ([App Store review](https://apps.apple.com/us/app/locket-widget/id1600525061)). No organized archive of shared photos ([WhistleOut](https://www.whistleout.com/CellPhones/Apps/locket-widget-photo-sharing-app)) |
| **Between** | Private messenger for two, shared albums/notes, calendar + D-day countdown, calls, PC version ([App Store](https://apps.apple.com/us/app/between-the-app-couples-love/id458035189)) | iOS, Android, PC | Plus: $2.99/mo, $24.99/yr, $26.99 lifetime (listing also shows $13.99/yr); "heart" packs $0.99–$8.99 ([App Store](https://apps.apple.com/us/app/between-the-app-couples-love/id458035189)). No refunds ([Help](https://help.between.us/hc/th/articles/360016496273-What-is-the-difference-between-a-subscription-and-a-Couple-Lifetime-Plan)) | "All data is encrypted" (not E2EE). Purchases, identifiers and usage **used to track you**; ad data linked to you ([App Store](https://apps.apple.com/us/app/between-the-app-couples-love/id458035189)) | Incumbent since 2012, 13M+ downloads by 2015 ([e27](https://e27.co/korean-app-helps-spread-love-couples-20150923/)), strong in Asia | After disconnecting, data is recoverable for 31 days free (90 with Plus). Chat and album backups are **sold** to users ([Help](https://help.between.us/hc/en-us/articles/115006148087)). Reviews: messages fail silently, Plus "didn't change my experience", notes hard to find ([App Store](https://apps.apple.com/us/app/between-the-app-couples-love/id458035189)) |
| **Paired** | Daily question (answers unlock partner's), quizzes, games, expert "journeys", important dates ([App Store](https://apps.apple.com/us/app/paired-couples-relationship/id1469609343)) | iOS, Android ([FAQ](https://www.paired.com/frequently-asked-questions)) | Free = 1 daily question. Premium $79.99/couple/yr per FAQ; App Store tiers $14.99/mo, $29.99–$74.99/yr ([FAQ](https://www.paired.com/frequently-asked-questions), [App Store](https://apps.apple.com/us/app/paired-couples-relationship/id1469609343)) | "Encrypted and protected by safeguards"; doesn't sell data. Still tracks purchases/identifiers/usage ([FAQ](https://www.paired.com/frequently-asked-questions), [App Store](https://apps.apple.com/us/app/paired-couples-relationship/id1469609343)) | 4.7★ / 211K ratings; VC-funded ([TechCrunch](https://techcrunch.com/2021/05/27/paired-pulls-in-3-6m-to-encourage-more-couples-to-get-cosy-with-app-based-relationship-care)) | "Very costly"; answers locked when trial ended; narrow values in content ([App Store](https://apps.apple.com/us/app/paired-couples-relationship/id1469609343)). Named as the most aggressive paywall in a 5-app review analysis ([Unstar](https://unstar.app/vi/blog/paired-lasting-love-nudge-evergreen-cupla-couples-apps-ranked-2026)) |
| **Day One** | Best-in-class solo journal; Shared Journals (≤30 members, comments, reactions); book printing; opt-in AI ([Shared Journals](https://dayoneapp.com/shared-journals/)) | iOS, Mac, Android, Web (Shared Journals not on Mac yet) ([Shared Journals](https://dayoneapp.com/shared-journals/)) | Basic free (1 photo/entry). Silver $49.99/yr, Gold $74.99/yr, annual only. Book discounts of 25%/35% ([Pricing guide](https://dayoneapp.com/guides/premium-subscription/day-one-pricing-features-guide/)) | **Real E2EE.** On by default for new journals on iOS/Mac. Each shared journal has its own key, and Day One "can't access" content. Lost key = lost data ([E2EE FAQ](https://dayoneapp.com/guides/security/end-to-end-encryption/), [Shared Journals](https://dayoneapp.com/shared-journals/)). AI processing temporarily breaks E2EE ([AI features](https://dayoneapp.com/guides/labs/ai-features/)) | Trust, polish, E2EE, web; markets a "couples journal" use case ([blog](https://dayoneapp.com/blog/couples-journal/)) | Not couple-native: no pairing, widgets, prompts for two, or private/shared split by design. Price and AI pushback on its forum ([forum](https://forums.dayoneapp.com/forums/topic/please-keep-ai-out-of-day-one)) |
| **Journey** | Journal with mood, "throwback" memories, calendar/map/timeline, export DOCX/PDF, Shared Journal ([App Store](https://apps.apple.com/us/app/journey-diary-journal/id1300202543)) | iOS, Mac, Android, Web, Windows ([App Store](https://apps.apple.com/us/app/journey-diary-journal/id1300202543), [blog](https://blog.journey.cloud/journey-cloud-sync-on-demand-sync-on-android)) | Journey.Cloud $6.99/mo or $49.99/yr; lifetime $199 ([App Store](https://apps.apple.com/us/app/journey-diary-journal/id1300202543)) | Optional E2EE (RSA+AES, passphrase not stored), only with Journey Cloud. Search is lost on Android when on ([Help](https://support.journey.cloud/categories/synchronization-cloud/articles/how-does-encryption-work-in-journey), [blog](https://blog.journey.cloud/journey-cloud-sync-on-demand-sync-on-android)) | Cross-platform incl. web; PDF export | E2EE is opt-in and has trade-offs. Complaints about paywalled export/location, billing and support ([App Store](https://apps.apple.com/us/app/journey-diary-journal/id1300202543)) |

### 1b. Couple-journaling / memory / scrapbook apps

| App | Core features | Platforms | Pricing (US) | Privacy claims | Notable strengths / complaints |
|---|---|---|---|---|---|
| **Twig** (closest to Limy's shared space) | Shared memories: photo plus a note from **each** partner; passcode lock in Plus ([App Store](https://apps.apple.com/app/id1453545808)) | iOS/iPadOS | Plus $2.99/mo, $23.99/yr, $34.99 lifetime | "Just for the two of you". No E2EE claim; data "not linked to you" | 4.6★ / 540. Clunky photo display, wants date stamps and cover photos |
| **Couple Joy** | Widgets (distance, days-together, stories), daily streak, questions/quizzes, shared photo journal, mood ([App Store](https://apps.apple.com/us/app/couple-joy-relationship-app/id1624758651)) | iOS | Premium $12.99/$29.99/$39.99; **"Streak Repair" $0.99–$3.99** | Tracks purchases/identifiers/usage; precise location linked to user | 4.9★ / 40K. "Basically a demo" behind a "tall paywall"; dislikes AI-generated imagery |
| **Agapé** | Daily question per connection, answers hidden until both reply; recently added memories, love notes, photos ([App Store](https://apps.apple.com/app/id1507907556)) | iOS (+Mac/Vision) | Premium $9.99–$14.99/mo, $19.99–$99.99/yr, $199.99 lifetime | Linked data includes "sensitive info" | 4.8★ / 26K. Expensive; repetitive questions; dropped within a year |
| **Lovewick** | 1,000+ questions, date ideas, "Forget-me-nots" reminders, Memories timeline ([App Store](https://apps.apple.com/us/app/id1516199115)) | iOS | Plus $9.99/mo, $14.99/qtr, $29.99/yr | Identifiers used to track | Users angry the free tier was cut from ~10 questions/day to 1 |
| **Usie** | Split-screen "Usies", **time capsules with unlock date**, love notes with a song, widgets, streaks ([App Store](https://apps.apple.com/app/id6757501446)) | iOS | Pro $3.99/mo, $29.99/yr | "Private. Secure." (no E2EE claim) | New (16 ratings). Very close to Limy's post-MVP roadmap |
| **avec. – Shared Diary** | Collaborative diary, map, **On This Day**, **keepsake PDF / photobook export** ([App Store](https://apps.apple.com/app/id6761059275), [AppGoblin](https://appgoblin.info/apps/6761059275)) | iOS | Reported free, no IAP (third-party) | Unverified | Launched Apr 2026 with ~9 ratings. **The most direct feature overlap with Limy** |
| **Memkeep / Gachi / Couples Relief** | Shared couple diaries that **claim E2EE** ([Memkeep](https://memkeep.pages.dev/privacy/), [Gachi](https://apps.apple.com/app/id6739531272), [Couples Relief](https://www.producthunt.com/products/couples-relief)) | Mostly iOS (Memkeep on Android) | Various | E2EE claimed, unaudited | Tiny. Shows E2EE alone won't differentiate. Users already ask how recovery works under E2EE ([Product Hunt](https://www.producthunt.com/products/couples-relief)) |
| **Widgetable** | Couple/bestie widgets, pets, notes ([App Store](https://apps.apple.com/us/app/widgetable-besties-couples/id1641107226)) | iOS, Android | Premium $4.99/mo, $19.99/yr | n/a | Widget-first engagement; not a memory archive |
| **Chatbooks** (photobook) | Auto photo books from camera roll; "Monthly Minis" subscription ([store](https://store.chatbooks.com/lp/minis)) | iOS, Android, web | Minis $10/mo incl. shipping after intro offers ([store](https://store.chatbooks.com/lp/minis)) | n/a | Shows people will pay a **recurring fee for print**. Not couple-specific |
| **Apple Journal** (platform threat) | Free system journal, multiple journals, now on iPad/Mac ([9to5Mac](https://9to5mac.com/2025/06/17/apples-journal-app-is-coming-to-ipad-and-mac-with-big-upgrades/)) | Apple only | Free | E2EE iCloud sync (reported) | Free and default on Apple devices, but no sharing with a partner |

**Takeaways**
- Couple apps fall into three groups: **connection/prompts** (Paired, Agapé, Lovewick), **presence/widgets** (Locket, Widgetable, Couple Joy) and **memory archive** (Twig, avec., Between albums). Few combine **memory archive + privacy + cross-platform**.
- **Only Day One** (and, with caveats, Journey) has documented, default-on E2EE in a mainstream product. Couple-native apps say "encrypted", which in practice means encryption at rest.

---

## 2. User research themes

### 2.1 What couples want to preserve
- **VERIFIED FACT:** In Nov 2025, 73% of US adults named family photos or old albums as the keepsakes they are most grateful for. Letters and journals came in at 34%. That was 80% for boomers and 65% for Gen Z (n=2,516, YouGov for Mixbook) ([Mixbook](https://www.mixbook.com/inspiration/grateful-for-memories-survey)).
- **VERIFIED FACT:** 47% printed or preserved everyday-moment photos in the past year, against 37% for milestones (same source).
- **USER OPINION:** Twig users want each memory to hold photos *plus both partners' notes*, with dates, cover photos and titles ([Twig reviews](https://apps.apple.com/app/id1453545808)).
- **HYPOTHESIS:** Couples value *everyday* moments and inside jokes as much as milestones. A low-friction "small moment" capture matters more than long-form entries.

### 2.2 How often people journal and why they stop
- **VERIFIED FACT (thin data):** I found no large national survey on journaling frequency. In a 2018 Princeton survey (n=158), over half had tried a journaling habit and given up, mostly because they forgot or lacked time ([Daily Princetonian](https://www.dailyprincetonian.com/article/2018/02/journal-entries)). In a Waterloo student poll, 72.7% cited lack of time ([iWarrior](https://iwarrior.uwaterloo.ca/?p=51148)).
- **VERIFIED FACT:** Average app day-30 retention is about 2.1% on Android and 3.7% on iOS ([Business of Apps](https://www.businessofapps.com/?p=90156)). 30% of annual subscribers cancel in month one ([RevenueCat 2025](https://www.revenuecat.com/state-of-subscription-apps-2025)).
- **USER OPINION:** People "evaporate" from journaling rather than quitting on purpose. The trigger disappears ([Product Hunt thread](https://www.producthunt.com/p/reflct/what-made-you-finally-stick-with-journaling-or-what-always-made-you-quit)).
- **ASSUMPTION:** A couples diary might keep people longer than a solo diary because a partner's entry creates a social reason to open the app. This is unproven. The partner can also churn and pull the other one out.

### 2.3 What brings couples back (widgets, prompts, streaks)
- **VERIFIED FACT:** Widgets drive habit at scale. Locket claims ~9M DAU ([TechCrunch](https://techcrunch.com/2025/08/06/photo-sharing-app-locket-is-banking-on-a-new-celebrity-focused-feature-to-fuel-its-growth)). Its founder and his partner sent about 5 photos a day ([TechCrunch 2022](https://techcrunch.com/2022/01/11/locket-an-app-for-sharing-photos-to-friends-homescreens-hits-the-top-of-the-app-store)).
- **VERIFIED FACT:** Daily questions are the core loop of Paired, Agapé and Lovewick, all at 4.7–4.8★ with tens of thousands of ratings or more (App Store links in §1).
- **VERIFIED FACT:** Couple Joy sells **"Streak Repair"** IAPs at $0.99–$3.99 ([App Store](https://apps.apple.com/us/app/couple-joy-relationship-app/id1624758651)), so streaks are being monetized as anxiety.
- **USER OPINION:** "As soon as I realise I am entering streak mode I deliberately break it" (Day One user) ([MPU forum](https://talk.macpowerusers.com/t/stopped-the-journaling-streak/32740)). A Substack writer describes turning streaks off because seeing them was stressful ([Substack](https://caitlinmccoll.substack.com/p/streaks-yay-or-nay)).
- **USER OPINION:** Questions "repeat and content runs dry". This was 22% of 1–3★ complaints across five couple apps ([Unstar](https://unstar.app/vi/blog/paired-lasting-love-nudge-evergreen-cupla-couples-apps-ranked-2026)). Agapé users say they dropped it within a year ([App Store](https://apps.apple.com/app/id1507907556)).
- **HYPOTHESIS:** Gentle, guilt-free return triggers will retain better than streaks for a diary product, and fit Limy's calm brand. Examples: "On This Day", "your partner wrote something", a weekly recap.

### 2.4 Private vs shared journaling
- **VERIFIED FACT:** Day One defaults to the author-only editing of shared entries and keeps personal and shared journals under separate keys ([Shared Journals](https://dayoneapp.com/shared-journals/)). The model of private space plus shared space already exists in the market.
- **USER OPINION:** In r/Journaling, a user found their partner "reading my journal as if it's just any other book". Commenters called it a betrayal ([Reddit](https://www.reddit.com/r/Journaling/comments/1eawmn0/my_journal_got_read/)). A widely shared story: "My husband read my journal… said married people shouldn't have secrets" ([AOL](https://www.aol.com/articles/husband-read-journal-argument-said-201025360.html)).
- **HYPOTHESIS:** Users need a **per-entry, explicit "share" action**, never a toggle that shares by default. A "draft to share" flow (write privately, then publish to partner) will feel safer than writing directly in a shared space.

### 2.5 How couples keep photos and memories today
- **VERIFIED FACT:** The built-in options are Google Photos Partner Sharing (1:1, automatic) and iCloud Shared Photo Library (≤6 people, Apple-only). The cross-platform gap is real ([Ente comparison](https://ente.com/articles/google-photos-partner-sharing-vs-icloud-shared-photo-library/)).
- **VERIFIED FACT:** Google says more than 500M people a month use its Memories resurfacing feature ([TechCrunch](https://techcrunch.com/2023/08/15/google-photos-adds-a-scrapbook-like-memories-view-feature-aided-by-ai)). Resurfacing memories is a proven, mass behavior.
- **VERIFIED FACT:** 26% of US adults have more than 2,500 photos on their phone ([Mixbook](https://www.mixbook.com/inspiration/grateful-for-memories-survey)). Popsa research headlines that most phone photos are never revisited ([Dead Pixels Society](https://thedeadpixelssociety.com/popsa-research-reveals-most-smartphone-photos-are-never-revisited/)).
- **ASSUMPTION:** Couples split their memories across camera rolls, chat apps (WhatsApp/iMessage), Locket and shared albums, and have no single curated "our story". Limy should *curate* rather than *store everything*.

### 2.6 Physical vs digital memory books
- **VERIFIED FACT:** The photobook/album market is about $3.4–3.5B (2024–25), growing about 5% a year ([Fortune Business Insights](https://www.fortunebusinessinsights.com/press-release/global-10791)). Photo-book *services* were about $1.66B in 2025 ([WiseGuy](https://www.wiseguyreports.com/reports/photo-book-services-market)).
- **VERIFIED FACT:** 70% of US consumers print photos in some form (Rise Above Research 2025, n=1,289) ([Dead Pixels Society](https://thedeadpixelssociety.com/people-of-all-ages-print-photos-says-new-rise-above-research-study/)). Chatbooks sustains a $10/mo print subscription ([Chatbooks](https://store.chatbooks.com/lp/minis)).
- **USER OPINION:** Gift guides consistently recommend a relationship photo or memory book, often for a single year such as "our first year", as an anniversary gift ([PastBook](https://pastbook.com/en_nz/articles/what-is-a-meaningful-gift-for-a-couples-anniversary/)).
- **HYPOTHESIS:** Anniversary and Valentine's are the conversion moments for a printed book. A free PDF builds demand, and the printed book captures it.

### 2.7 Privacy, encryption, snooping, breakups
- **VERIFIED FACT:** 81% of US adults are concerned about how companies use their data (Pew, 2023, n=5,101) ([Pew](https://www.pewresearch.org/short-reads/2023/10/18/key-findings-about-americans-and-data-privacy/)).
- **VERIFIED FACT:** Most couples apps declare ad-tracking identifiers in their privacy labels: Locket, Between, Couple Joy, Paired, Lovewick (§1).
- **VERIFIED FACT (breakup):** At Between, disconnecting hides shared data from both partners. It can be recovered free for 31 days, and after that chat and album backups are a **paid** product ([Between Help](https://help.between.us/hc/en-us/articles/115006148087)). Paired's FAQ doesn't address what happens on unpairing ([FAQ](https://www.paired.com/frequently-asked-questions)).
- **USER OPINION:** Day One users push back on AI touching journals ("Please Keep 'AI' Out of Day One") ([forum](https://forums.dayoneapp.com/forums/topic/please-keep-ai-out-of-day-one)). Day One admits that E2EE content is temporarily decrypted for server AI ([AI features](https://dayoneapp.com/guides/labs/ai-features/)).
- **USER OPINION:** Under E2EE, users immediately ask "how does account recovery work?" ([Product Hunt](https://www.producthunt.com/products/couples-relief)). Day One warns that a lost key means permanent loss ([E2EE FAQ](https://dayoneapp.com/guides/security/end-to-end-encryption/)).
- **HYPOTHESIS:** A clear, free **breakup/unpair policy** would be a trust feature competitors lack. For example, each partner keeps a copy of the shared space up to the unpair date and can export it, with no paid ransom. A coercive-control safe mode (quick lock, hidden notifications) is a responsible addition ([Substack on diary snooping in abuse](https://shadowsofcontrol.substack.com/p/the-devastating-impact-of-privacy)).

### 2.8 Long-distance couples (LDR) as a segment
- **VERIFIED FACT:** About 14M people in the US considered themselves in an LDR (2018 estimate) ([Wikipedia](https://en.wikipedia.org/wiki/Long-distance_relationship)). Among 761 Americans planning to move in together, 48% were long-distance, with about 3 months between visits on average ([Mayflower/Talker 2026](https://www.mayflower.com/research/long-distance-couples-moving-in-together-2026)).
- **VERIFIED FACT:** Several apps target LDR explicitly: Agapé ("Feel Close When Apart"), Couple Joy's distance widget, and Lovewick's LDR date filters (§1).
- **USER OPINION:** LDR users on Lovewick want clearer indicators of when the partner has answered, and ways to keep discussing answers ([App Store](https://apps.apple.com/us/app/id1516199115)).
- **HYPOTHESIS:** LDR couples are the best **beachhead**. They write more, care about presence (widgets), and have a natural "closing the distance" story arc for a memory book. The risk is that the segment churns or merges into cohabiting couples, who then need fewer presence features.

---

## 3. Feature discovery

Complexity: S ≤ 1 dev-week · M 2–4 weeks · L > 1 month. Infra cost is relative to Limy's E2EE baseline (encrypted blob storage plus push).

| Feature | User problem | Audience | Expected value | Dev | Infra cost | Privacy implications (E2EE) | Priority |
|---|---|---|---|---|---|---|---|
| **Locket-style photo widget** | "I want to feel my partner's presence without opening an app" | LDR, young couples | High engagement; proven by Locket | M (iOS WidgetKit + Android Glance; background decrypt) | Low–Med (thumbnails, push) | Widget must decrypt on-device; key in App Group/Keystore. Content shows on the lock/home screen, so add a "blur on lock screen" option | **P1** |
| **Daily couple questions** | "We don't know what to write" / blank page | All, esp. new couples | Strong habit loop; feeds the memory book | S–M (prompt bank client-side) | Very low | Ship the prompt bank in the app so the server never learns which prompt was answered; answers E2EE; "reveal when both answered" by client logic | **P1** |
| **On This Day** | Memories are never revisited | All | High delight; guilt-free return trigger | S (client-side date query) | None (local index) | Computed on-device, no server knowledge. Notification text must be generic ("You have a memory from today") | **P1** |
| **Milestones & anniversary reminders** | Forgetting dates; wanting a counter | All | Medium; table stakes | S | Very low | Store dates encrypted and schedule local notifications client-side. Server-side push would leak dates | **P1** |
| **Love notes** (quick short message/doodle) | Small affection without a full entry | All, LDR | Medium; lightweight daily touch | S | Low | Same as entries. Push payloads must not include plaintext | **P2** |
| **Secret / scheduled letters (time capsule)** | "Write something to open on our anniversary" | Engaged/married, LDR | High emotional value; anniversary hook | M | Low | Real time-locking under E2EE is hard: the recipient's client holds the key, so "locked until date" is UI-enforced only. Be honest in copy, or use sender-held key released on the date (needs sender online) | **P2** |
| **Shared albums** | Photos scattered everywhere | All | Medium; overlaps with entries+photos | M | **High** (photo storage dominates cost) | Encrypt each photo with per-album keys. No server-side thumbnails or face/scene search | **P2** (as a view over entry photos, not a separate store) |
| **Mood calendar** | Understand emotional patterns; check in | Couples who journal regularly | Low–Med; can feel clinical | S | None | Mood is sensitive data (health-adjacent). Keep it E2EE and private by default, sharing opt-in | **P3** |
| **AI memory organization** | Auto-tag, summarize the year, pick book highlights | Power users | Potentially high for book creation | L | Med–High (on-device models) or server GPU | **Conflicts with E2EE** unless on-device (Apple Intelligence / Gemini Nano). Day One shows server AI breaks E2EE ([Day One](https://dayoneapp.com/guides/labs/ai-features/)). Only on-device, opt-in | **P3** (on-device only); server AI = **Don't build** |
| **Physical photobook ordering** | "Hold our story in our hands"; gift | Anniversaries, weddings | High revenue/value per order; low frequency | M–L (print-ready PDF, POD API, payments, address, support) | Pay-per-order (no fixed) | **Decrypted content must leave the device to the printer.** Needs an explicit consent screen, a direct client→POD upload, and deletion after print. Never route plaintext via Limy servers | **P2** |
| **Premium PDF templates** | Want a beautiful book without design effort | All | Clean, privacy-preserving revenue | S–M per template (rendering already exists in MVP) | None (client-side render) | Fully client-side, zero exposure | **P1** (as the monetization vehicle) |

### Post-MVP roadmap (proposal)
1. **Now+1 (retention):** On This Day · anniversary/milestone reminders · daily couple questions (with skip, and no streak guilt).
2. **Now+2 (presence):** Home-screen photo/entry widget (iOS first, then Android) · love notes.
3. **Now+3 (delight + revenue groundwork):** Premium PDF book templates · time-capsule letters timed to anniversaries.
4. **Later:** Physical book ordering through a POD API (consented client upload) · shared-album view · on-device AI "year in review" highlights.
5. **Not planned:** server-side AI over content, ads, public/social feeds.

---

## 4. Monetization

### 4.1 What comparables charge

| App | Model | Price points (US) | Free-tier limit |
|---|---|---|---|
| Day One | Annual-only subscription | $49.99 / $74.99 per year ([guide](https://dayoneapp.com/guides/premium-subscription/day-one-pricing-features-guide/)) | 1 photo/entry, 1 synced device |
| Journey | Sub + lifetime | $6.99/mo, $49.99/yr, $199 lifetime ([App Store](https://apps.apple.com/us/app/journey-diary-journal/id1300202543)) | Cloud/web features gated |
| Paired | Sub per couple | $79.99/yr per couple; $14.99/mo ([FAQ](https://www.paired.com/frequently-asked-questions)) | 1 question/day |
| Agapé | Sub + lifetime | $9.99–14.99/mo; up to $99.99/yr; $199.99 lifetime ([App Store](https://apps.apple.com/app/id1507907556)) | Daily question; partner sync gated |
| Lovewick | Sub | $9.99/mo, $29.99/yr ([App Store](https://apps.apple.com/us/app/id1516199115)) | 1 question/day (cut from ~10) |
| Between | Sub + lifetime + consumables + **paid data backup** | $2.99/mo, $24.99/yr, $26.99 lifetime ([App Store](https://apps.apple.com/us/app/between-the-app-couples-love/id458035189)) | Ads; themes, long videos gated |
| Twig | Sub + lifetime | $2.99/mo, $23.99/yr, $34.99 lifetime ([App Store](https://apps.apple.com/app/id1453545808)) | Core free |
| Couple Joy | Sub + **streak repair** IAP | $12.99–$39.99; repairs $0.99–$3.99 ([App Store](https://apps.apple.com/us/app/couple-joy-relationship-app/id1624758651)) | One set per category |
| Locket | Sub + **ads** | Gold ≈ $4/mo; ads ≈ half of revenue ([TechCrunch](https://techcrunch.com/2025/11/03/lockets-social-app-is-picking-up-steam-with-gen-alpha)) | Widget core free |
| Chatbooks | Print subscription | $10/mo Minis ([store](https://store.chatbooks.com/lp/minis)) | n/a |

**Patterns**
- **One subscription covers both partners** is the norm (Paired, Cupla) ([Paired FAQ](https://www.paired.com/frequently-asked-questions), [Cupla](https://www.cupla.app/help/en/articles/15051409-how-does-my-subscription-work)).
- **Lifetime options are common** among smaller apps: Between, Twig, Journey, Agapé.
- **Revenue is fragile.** RevenueCat: cheap annual plans retain up to 36% at one year, while expensive monthly plans retain 6.7% ([RevenueCat 2025 via Subscription Insider](https://subscriptioninsider.com/article-type/news/revenuecats-state-of-subscription-apps-2025-report-ais-dominance-retention-challenges-and-the-shift-away-from-pure-subscriptions)). Freemium and hard-paywall annual plans retain about the same, 28% vs 27% ([RevenueCat 2026](https://www.revenuecat.com/state-of-subscription-apps)).
- **Backlash triggers:** shrinking a free tier (Lovewick), paywalling already-written content (Paired trial), and silent trial-to-subscription conversion, which was 19% of 1–3★ complaints ([Unstar](https://unstar.app/vi/blog/paired-lasting-love-nudge-evergreen-cupla-couples-apps-ranked-2026)).

### 4.2 Print-on-demand options

| Provider | API model | Published cost signals | Notes |
|---|---|---|---|
| **Lulu Print API** | No setup or subscription fee; pay print + shipping + fulfillment ([Lulu help](https://help.api.lulu.com/en/support/solutions/articles/64000254631-are-there-fees-to-use-lulu-s-print-api-)) | Hardcover premium-color photo book "starting at $14.76" ([Lulu](https://www.lulu.com/create/photo-books)) | US-strong; good docs; book-oriented |
| **Gelato** | API/integrations; Gelato+ gives up to 25% off ([BestReviews](https://bestreviews.net/gelato-reviews/)) | Reported from ~$6.92 softcover / ~$11.85 hardcover per unit, specs unknown ([BestReviews](https://bestreviews.net/gelato-reviews/)) | Global local-production network; verify in the partner portal |
| **Peecho** (now part of Prodigi) | Free API; pay per product; platform sets markup ([Peecho](https://peecho.com/)) | Only "From €X" on product pages; volume pricing on request | Photo-book specialist: 1M books sold, ~60% repurchase ([Prodigi](https://www.prodigi.com/blog/photo-books-now-available/)) |
| **Prodigi** | Print API + dashboard; acquired Peecho ([Prodigi](https://www.prodigi.com/blog/photo-books-now-available/)) | No public price; hardcover 24–504 pp, layflat 24–122 pp | UK/EU-strong; 50% off the first sample |

**Retail benchmarks:** Shutterfly charges $56.23 for a 10×10 hardcover with 20 pages ([Shutterfly](https://www.shutterfly.com/ideas/how-much-do-photo-books-cost-pricing-guide/)). **ASSUMPTION:** at a POD base of about $15–25 for a 24–40 page hardcover plus about $5–10 shipping, retailing at $39–59 leaves a gross margin of roughly $10–25 per book before payment fees. Validate with real quotes for Limy's chosen trim and page count.

### 4.3 Recommended future model ("MVP free · no ads · never monetize diary content")
1. **Free forever:** private diaries, shared space, timeline, E2EE, basic PDF export (1–2 templates), and fair storage (for example, several GB per couple).
2. **"Limy Plus" per couple (both partners covered), price-anchored low:** around $2.99/mo or $24.99/yr, plus a **lifetime option** around $59–79. It sells *craft and capacity*, never access to past memories:
   - Premium PDF book templates and layouts, an annual "Our Year" book auto-draft, more storage and video, extra widget styles and themes, time-capsule letters.
3. **Printed books (transactional):** a margin of about $10–25 per book through a POD API, with explicit consent to send decrypted pages to the printer. Promote it around anniversaries and Valentine's.
4. **Guardrails (state them publicly):** never paywall reading or exporting what you wrote, and never shrink the free tier retroactively. Breakup export is free. Trials need no payment method, as Agapé already does ([search result](https://apps.apple.com/app/id1507907556)). No streak-repair-style anxiety monetization.

---

## 5. Differentiation and risks

### 5.1 Differentiation opportunities
1. **"Private by default, shared by choice":** a two-diary architecture where each entry is explicitly shared. No mainstream couples app is built this way. Day One is close but solo-first.
2. **Verifiable E2EE, explained in plain language:** a published threat model, open-source crypto, ideally a third-party audit. Many small rivals claim E2EE, so *proof* is the differentiator, not the claim.
3. **True cross-platform including web:** important for iPhone + Android couples. Between, Couple Joy, Twig, Lovewick, Usie and avec. are iOS-only or iOS-first (§1).
4. **Breakup-safe data ownership:** free, symmetric export on unpair, the opposite of Between's paid backups ([Between Help](https://help.between.us/hc/en-us/articles/115006148087)).
5. **The memory book as the "north star" output:** a beautiful PDF made on the client, with print as an option. Most couple apps end at an in-app feed.
6. **Calm engagement:** On This Day, partner-activity nudges and gentle prompts, with no streak guilt. This counter-positions against Couple Joy-style streak monetization.

### 5.2 Top 3 risks

| # | Risk | Evidence | Mitigation |
|---|---|---|---|
| 1 | **Low retention, doubled by the two-person dependency.** If one partner stops, the shared space dies | Day-30 retention ~2–4% ([Business of Apps](https://www.businessofapps.com/?p=90156)); journaling is abandoned through forgetting or lack of time ([Daily Princetonian](https://www.dailyprincetonian.com/article/2018/02/journal-entries)); "content runs dry" complaints ([Unstar](https://unstar.app/vi/blog/paired-lasting-love-nudge-evergreen-cupla-couples-apps-ranked-2026)) | Make the private diary valuable solo; widgets and On This Day as triggers; "partner wrote" nudges; prompts that rotate and can be skipped |
| 2 | **Crowded, fast-cloning market.** Many 2025–26 shared-diary launches, some with E2EE and PDF/photobook export | avec., Usie, Memkeep, Gachi, PairDiary (§1b) | Compete on quality, web/Android, audited privacy, and the book. Build an LDR community wedge |
| 3 | **Incumbent habit and distribution** (Locket's widget habit, Between's install base, Apple Journal as a free default). Also E2EE friction: key loss and no server search/AI | Locket ~9M DAU ([TechCrunch](https://techcrunch.com/2025/08/06/photo-sharing-app-locket-is-banking-on-a-new-celebrity-focused-feature-to-fuel-its-growth)); Apple Journal on all Apple devices ([9to5Mac](https://9to5mac.com/2025/06/17/apples-journal-app-is-coming-to-ipad-and-mac-with-big-upgrades/)); Day One lost-key warning ([Day One](https://dayoneapp.com/guides/security/end-to-end-encryption/)) | Complement rather than replace (import from camera roll, share-sheet capture). Recovery UX: a recovery code plus the partner-assisted re-share of the *shared* space. On-device search |

**Data gaps to close next:** a survey or interviews on private-vs-shared preference and willingness to pay for print; Reddit r/LongDistance and r/dayone qualitative mining by hand; real POD quotes (Lulu, Gelato, Prodigi) for a 7×7" or 8×8" hardcover with 40 pages.

---

## 6. Sources

**Competitors**
- Locket: [App Store](https://apps.apple.com/us/app/locket-widget/id1600525061) · [Google Play](https://play.google.com/store/apps/details?id=com.locket.Locket) · [TechCrunch 2022](https://techcrunch.com/2022/01/11/locket-an-app-for-sharing-photos-to-friends-homescreens-hits-the-top-of-the-app-store) · [TechCrunch Aug 2025](https://techcrunch.com/2025/08/06/photo-sharing-app-locket-is-banking-on-a-new-celebrity-focused-feature-to-fuel-its-growth) · [TechCrunch Nov 2025](https://techcrunch.com/2025/11/03/lockets-social-app-is-picking-up-steam-with-gen-alpha) · [WhistleOut](https://www.whistleout.com/CellPhones/Apps/locket-widget-photo-sharing-app)
- Between: [App Store](https://apps.apple.com/us/app/between-the-app-couples-love/id458035189) · [Disconnect help](https://help.between.us/hc/en-us/articles/115006148087) · [Plans help](https://help.between.us/hc/th/articles/360016496273-What-is-the-difference-between-a-subscription-and-a-Couple-Lifetime-Plan) · [e27](https://e27.co/korean-app-helps-spread-love-couples-20150923/)
- Paired: [App Store](https://apps.apple.com/us/app/paired-couples-relationship/id1469609343) · [FAQ](https://www.paired.com/frequently-asked-questions) · [TechCrunch 2021](https://techcrunch.com/2021/05/27/paired-pulls-in-3-6m-to-encourage-more-couples-to-get-cosy-with-app-based-relationship-care)
- Day One: [Pricing guide](https://dayoneapp.com/guides/premium-subscription/day-one-pricing-features-guide/) · [Shared Journals](https://dayoneapp.com/shared-journals/) · [E2EE FAQ](https://dayoneapp.com/guides/security/end-to-end-encryption/) · [AI features](https://dayoneapp.com/guides/labs/ai-features/) · [Forum: keep AI out](https://forums.dayoneapp.com/forums/topic/please-keep-ai-out-of-day-one) · [Couples journal blog](https://dayoneapp.com/blog/couples-journal/)
- Journey: [App Store](https://apps.apple.com/us/app/journey-diary-journal/id1300202543) · [Encryption help](https://support.journey.cloud/categories/synchronization-cloud/articles/how-does-encryption-work-in-journey) · [Android sync blog](https://blog.journey.cloud/journey-cloud-sync-on-demand-sync-on-android)
- Others: [Twig](https://apps.apple.com/app/id1453545808) · [Couple Joy](https://apps.apple.com/us/app/couple-joy-relationship-app/id1624758651) · [Agapé](https://apps.apple.com/app/id1507907556) · [Lovewick](https://apps.apple.com/us/app/id1516199115) · [Usie](https://apps.apple.com/app/id6757501446) · [avec.](https://apps.apple.com/app/id6761059275) / [AppGoblin](https://appgoblin.info/apps/6761059275) · [PairDiary](https://apps.apple.com/us/app/id6761013008) · [Memkeep privacy](https://memkeep.pages.dev/privacy/) · [Gachi](https://apps.apple.com/app/id6739531272) · [Couples Relief](https://www.producthunt.com/products/couples-relief) · [Widgetable](https://apps.apple.com/us/app/widgetable-besties-couples/id1641107226) · [Cupla subscription](https://www.cupla.app/help/en/articles/15051409-how-does-my-subscription-work) · [Chatbooks Minis](https://store.chatbooks.com/lp/minis) · [Apple Journal (9to5Mac)](https://9to5mac.com/2025/06/17/apples-journal-app-is-coming-to-ipad-and-mac-with-big-upgrades/)

**User research and market data**
- [Mixbook/YouGov 2025](https://www.mixbook.com/inspiration/grateful-for-memories-survey) · [Rise Above Research 2025](https://thedeadpixelssociety.com/people-of-all-ages-print-photos-says-new-rise-above-research-study/) · [Popsa research](https://thedeadpixelssociety.com/popsa-research-reveals-most-smartphone-photos-are-never-revisited/) · [Google Photos Memories (TechCrunch)](https://techcrunch.com/2023/08/15/google-photos-adds-a-scrapbook-like-memories-view-feature-aided-by-ai) · [Ente: Partner Sharing vs iCloud](https://ente.com/articles/google-photos-partner-sharing-vs-icloud-shared-photo-library/)
- [Pew 2023 privacy](https://www.pewresearch.org/short-reads/2023/10/18/key-findings-about-americans-and-data-privacy/) · [Reddit r/Journaling "My journal got read"](https://www.reddit.com/r/Journaling/comments/1eawmn0/my_journal_got_read/) · [AOL story](https://www.aol.com/articles/husband-read-journal-argument-said-201025360.html) · [Coercive control and diaries](https://shadowsofcontrol.substack.com/p/the-devastating-impact-of-privacy)
- [Daily Princetonian 2018](https://www.dailyprincetonian.com/article/2018/02/journal-entries) · [iWarrior (Waterloo)](https://iwarrior.uwaterloo.ca/?p=51148) · [Product Hunt: why people quit journaling](https://www.producthunt.com/p/reflct/what-made-you-finally-stick-with-journaling-or-what-always-made-you-quit) · [MPU forum streaks](https://talk.macpowerusers.com/t/stopped-the-journaling-streak/32740) · [Substack: streaks](https://caitlinmccoll.substack.com/p/streaks-yay-or-nay)
- [Business of Apps retention](https://www.businessofapps.com/?p=90156) · [RevenueCat 2025](https://www.revenuecat.com/state-of-subscription-apps-2025) · [RevenueCat 2026](https://www.revenuecat.com/state-of-subscription-apps) · [Subscription Insider on RevenueCat](https://subscriptioninsider.com/article-type/news/revenuecats-state-of-subscription-apps-2025-report-ais-dominance-retention-challenges-and-the-shift-away-from-pure-subscriptions) · [Unstar couples-app review analysis](https://unstar.app/vi/blog/paired-lasting-love-nudge-evergreen-cupla-couples-apps-ranked-2026)
- LDR: [Wikipedia](https://en.wikipedia.org/wiki/Long-distance_relationship) · [Mayflower/Talker 2026](https://www.mayflower.com/research/long-distance-couples-moving-in-together-2026)
- Photobook market: [Fortune Business Insights](https://www.fortunebusinessinsights.com/press-release/global-10791) · [WiseGuy Reports](https://www.wiseguyreports.com/reports/photo-book-services-market) · [PastBook gift guide](https://pastbook.com/en_nz/articles/what-is-a-meaningful-gift-for-a-couples-anniversary/)

**Print-on-demand**
- [Lulu API fees](https://help.api.lulu.com/en/support/solutions/articles/64000254631-are-there-fees-to-use-lulu-s-print-api-) · [Lulu photo books](https://www.lulu.com/create/photo-books) · [Peecho](https://peecho.com/) · [Prodigi photo books / Peecho acquisition](https://www.prodigi.com/blog/photo-books-now-available/) · [Gelato (BestReviews)](https://bestreviews.net/gelato-reviews/) · [Shutterfly pricing guide](https://www.shutterfly.com/ideas/how-much-do-photo-books-cost-pricing-guide/)
