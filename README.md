# EVORA

**Feel your rhythm. Understand your body.**

EVORA is a mobile-first, installable Progressive Web App for personal menstrual
cycle tracking, daily health journaling and genuinely gentle advance reminders.
It is built for one woman first — her name, her portrait, her rhythm — on an
architecture that scales to more accounts without changing the interface.

There is no sample or fictional content in this build. Every account is real, every
entry belongs to the person who wrote it, and sign-up is invite-only.

Two storage modes, one interface:

- **Supabase configured** — hosted auth, Postgres with row-level security,
  private storage and cross-device sync.
- **No Supabase configured** — the *device* backend: real accounts, real
  passwords (PBKDF2-SHA256, 210k iterations), real data held in this browser.
  It works offline and survives reloads, but it does not follow her to another
  phone. The interface says so, and moving to Supabase is configuration, not a
  rewrite.

---

## 1. What is inside

| Area | Status |
| --- | --- |
| Personal fade-in splash with her portrait (private + locally cached) | ✅ |
| Email/password auth, sign-up, sign-in, forgot password, validation | ✅ |
| Three-step onboarding with skip-anywhere support | ✅ |
| Personalised dashboard that recalculates from real records | ✅ |
| Period logging (first/last day, flow, spot bleeding, edit, delete) | ✅ |
| Interactive calendar: real vs predicted days, fertile window, ovulation | ✅ |
| Median-based cycle prediction with honest confidence labels | ✅ |
| Daily health journal with 10+ tracked dimensions, fully editable | ✅ |
| Real Web Push (VAPID) + scheduled 24h reminder engine | ✅ |
| Netlify scheduled function, duplicate-proof reminder ledger | ✅ |
| Insights with Recharts (cycle length, energy/pain, symptoms, mood, phases) | ✅ |
| Native bottom navigation, install prompt, offline app shell | ✅ |
| Supabase schema, RLS on every table, private avatar bucket | ✅ |
| Data export and full record deletion | ✅ |

**Stack:** React 18 · TypeScript · Vite · Tailwind CSS · Lucide React · Recharts ·
Supabase (auth, Postgres, storage) · Netlify Functions (incl. scheduled function) ·
`vite-plugin-pwa` (injectManifest service worker).

---

## 2. Quick start

```bash
npm install
cp .env.example .env      # set VITE_INVITE_CODE at minimum
npm run dev               # http://localhost:5173
```

You will land on the splash, then the sign-in screen. Create an account with the
invite code from your `.env`; nothing is pre-seeded, so the app starts genuinely
empty and fills as you use it.

```bash
# .env — sign-ups are closed without this
VITE_INVITE_CODE="choose-a-long-code"
```

Full walkthrough, including Netlify: [`docs/INVITE-SETUP.md`](docs/INVITE-SETUP.md).
Quick version: `npm run invite` generates a code and writes both variables.

The browser copy of the code is a convenience, not the gate. On a hosted deploy
`EVORA_INVITE_CODE` is checked server-side by `/api/invite-signup`, which creates
accounts with the admin API — so calling Supabase's public sign-up endpoint
directly gets you nothing.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server on `0.0.0.0:5173` |
| `npm run build` | Type-check (`tsc --noEmit`) then production build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Types only |
| `npm run invite` | Generate an invite code and write it to `.env` |
| `npm test` | Vitest: domain maths, invite gate, sharing boundary, UI suite (53 tests) |

---

## 3. Brand system

| Token | Hex | Where it appears |
| --- | --- | --- |
| Botanical green | `#455B49` | primary surfaces, headings, the ring |
| Sage | `#A7B49B` | secondary accents, fertility tint |
| Sage mist | `#E8EBDD` | quiet cards, chips, ambient wash |
| Warm cream | `#F8F5EC` | app background |
| Sand beige | `#CBBDA8` | informational accents, quiet states |
| White | `#FFFDFB` | card surfaces |
| Muted terracotta | `#C48E7B` | recorded flow — deliberately never a "pink" |

Typography pairs **Cormorant Garamond** (display, self-hosted via `@fontsource`)
with **Inter** (UI). Motion is 300–1200 ms on `cubic-bezier(0.22, 1, 0.36, 1)`
and is fully disabled under `prefers-reduced-motion`. There is no dashboard
chrome: no top app bar, no website footer, no table — only screens, sheets and a
fixed five-tab bottom bar.

---

## 4. The launch experience

1. `#boot` in `index.html` paints a botanical mark before any JavaScript runs.
2. **Screen A — Splash** (`src/screens/Splash.tsx`): full-bleed portrait, logo,
   time-aware greeting, ~2.1 s hold, then a 500 ms fade. If a session exists it
   fades straight to the dashboard; otherwise to authentication.
3. **Screen B — Authentication** (`src/screens/Auth.tsx`): sign in, create
   account, forgot password, password visibility toggle, inline validation and
   provider-agnostic error copy.

The photograph shown on the splash is resolved in this order — never from a public URL:

```
IndexedDB launch cache (device only)  →  signed private Supabase URL  →  branded portrait
```

Uploads are re-encoded in the browser (`src/lib/image.ts`) to ≤1400 px JPEG,
which strips EXIF metadata (including GPS) before the bytes ever leave the phone.
The portrait lives in the **private** `avatars` bucket under `<user_id>/…` and is
read through short-lived signed URLs.

To give a real user her own portrait: sign in → **Profile → Add portrait**. It is
saved privately to her account and cached for the next launch. Her photograph
must never be committed to this repository.

---

## 5. Prediction logic (and its honesty)

Implemented once in `shared/cycle.ts`, shared verbatim by the browser and the
scheduled function.

- Spotting never starts a cycle; only recorded flow starts count.
- Intervals outside 15–90 days are discarded as data-entry noise.
- Cycle length = **median** of observed intervals, so one unusual month cannot
  drag the estimate around. If there is no usable history it falls back to the
  length she reported, and only then to a clearly-labelled 28-day placeholder.
- Confidence is **high** (≥4 intervals, low spread), **medium** (≥2, or steady
  history with regularity unknown), **low** (a single reported length), and the
  UI always says "estimate", never "will".
- Ovulation is estimated 14 days before the *next* expected start; the fertile
  window is −5…+1 around it, and is labelled as unsuitable for contraception.
- Overdue cycles are surfaced as "N days late" rather than silently inventing a
  fresh date.

---

## 6. The 24-hour reminder engine

```
her saved cycle data
   └─ predictCycle()                      ← shared/cycle.ts
        └─ planReminder()                 ← netlify/functions/_lib/reminders.ts
             • send_at = start-of-estimated-day − lead_time (≥24 h, default 24)
             • moved past quiet hours when possible
             • one row per (user, kind, target_date) via UNIQUE dedupe_key
                  └─ check-cycle-reminders (cron every 30 min)
                       • 25-hour look-ahead window
                       • atomic claim:  UPDATE … SET status='sending'
                                        WHERE status='scheduled'
                       • re-verify the prediction is still current
                       • web-push with VAPID (private key server-only)
                       • status='sent' → never processed again
```

Why it cannot nag her twice:

1. `scheduled_notifications.dedupe_key` is `UNIQUE`
   (`period_reminder:<user>:<target_date>`).
2. Delivery is a conditional `UPDATE` — only the caller that actually flips
   `scheduled → sending` sends. A overlapping invocation sees no row.
3. `sent` rows are excluded from every subsequent query.
4. Every time she logs or corrects a period, `/api/schedule-reminders` runs and
   any reminder for a superseded date is marked `cancelled`.

**Privacy wording.** Default:

> **A gentle reminder from EVORA** — *Take a little time for yourself today.
> Your body is worth listening to.*

Period-specific text only appears if she explicitly chooses "Clear about the
period", and even then it says *estimated* and *never a promise*.

**Test it:** Profile → Reminders → **Test**. Connected deployments send a real
push through `send-test-notification.ts`; the device backend delivers through the
service worker locally, which still proves permission and display work on that
handset. Every attempt is written to the notification history.

---

## 7. Routes

| Route | Screen |
| --- | --- |
| `/` | Home dashboard (protected) |
| `/cycle` | Calendar, prediction, period history |
| `/journal` | Daily journal |
| `/insights` | Charts and patterns |
| `/profile` | Portrait, reminders, privacy, account |
| `/s/:token` | **Public** read-only companion view — no session, no splash |
| `/auth` | Splash → authentication |
| `/onboarding` | New-account setup |

SPA routing is handled by the catch-all redirect in `netlify.toml`, so a hard
refresh or deep link on any of these never 404s.

---

## 8. Supabase setup

1. Create a project at [supabase.com](https://supabase.com).
2. Run `supabase/migrations/0001_evora_schema.sql` in the SQL editor. It creates:
   `profiles`, `cycle_entries`, `daily_logs`, `notification_preferences`,
   `push_subscriptions`, `scheduled_notifications`, the new-user bootstrap
   trigger, **Row Level Security on every table**, and the private `avatars`
   bucket with owner-only storage policies.
3. Copy **Project URL** and **anon key** into `VITE_SUPABASE_URL` /
   `VITE_SUPABASE_ANON_KEY`. Copy the **service_role key** into
   `SUPABASE_SERVICE_ROLE_KEY` — Netlify Functions only. It must never carry a
   `VITE_` prefix and never reach the browser.
4. Authentication → URL Configuration → add your Netlify URL to *Site URL* and
   *Redirect URLs* (`https://your-site.netlify.app/auth`).

Deleting a user cascades through every table (`on delete cascade`).

## 9. Push credentials

```bash
npx web-push generate-vapid-keys
```

Put the **public** key in `VITE_VAPID_PUBLIC_KEY` **and** `VAPID_PUBLIC_KEY`;
put the **private** key in `VAPID_PRIVATE_KEY` only. Set `VAPID_SUBJECT` to a
`mailto:` address. If `VITE_VAPID_PUBLIC_KEY` is absent the app falls back to
`/api/vapid-public-key`, so keys can be rotated without rebuilding the frontend.

> iOS requires the PWA to be **installed to the Home Screen** (iOS 16.4+) before
> `PushManager` exists. Onboarding and Profile detect this and say so instead of
> failing silently.

---

## 10. Deploying to Netlify

1. Push this repository to GitHub.
2. Netlify → **Add new site** → **Import an existing project** → pick the repo.
3. Settings are read from `netlify.toml`:
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Functions directory: `netlify/functions`
   - `check-cycle-reminders` schedule: `*/30 * * * *`
4. Add environment variables (Site configuration → Environment variables):

| Variable | Scope | Required |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | build + runtime | for real accounts |
| `VITE_SUPABASE_ANON_KEY` | build + runtime | for real accounts |
| `VITE_VAPID_PUBLIC_KEY` | build | recommended |
| `SUPABASE_URL` | functions | yes |
| `SUPABASE_SERVICE_ROLE_KEY` | functions | yes |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | functions | yes for push |
| `EVORA_PUSH_TEST_TOKEN` | functions | optional |
| `EVORA_ALLOWED_ORIGIN` | functions | optional |

5. Deploy. Check **Functions → check-cycle-reminders → Run now** to trigger a
   sweep manually and inspect the JSON summary.

### Environment variable policy

- Anything prefixed `VITE_` is compiled into the public bundle. Only the
  Supabase anon key and the VAPID public key belong there.
- The service-role key and VAPID private key exist only in the function runtime.
- `.env` is git-ignored; `.env.example` carries names and comments, never values.

---

## 11. Security, privacy and safety

- **RLS everywhere.** `auth.uid() = user_id` (or `= id`) on every personal table;
  the browser can read its own notification history but never write it.
- **Private photographs.** The `avatars` bucket is `public = false`, path-scoped
  to the owner's folder, and read via short-lived signed URLs. No public image
  URLs anywhere.
- **No trackers.** No analytics, advertising SDKs, pixels or third-party scripts.
- **CSP** in `netlify.toml` allows only self, Supabase and blob/data images;
  `frame-ancestors 'self'`, no inline scripts.
- **Full control.** Every period and every entry can be edited or deleted; the
  whole record set can be exported as JSON or erased from Profile.
- **Notification opt-out** at any time, plus quiet hours and a privacy-first
  default wording.

**Companion links (`/s/:token`)**

A partner view is a *lens*, never an account. It is read-only from the database
upwards, and three independent layers must all agree before a field is sent:

1. **The link's own permissions** — she toggles each field individually.
2. **An allow-list in `projectSharedView`** — the payload is *built* from named
   fields, so nothing absent from the list can be serialised.
3. **The SQL the endpoint runs** — it does not even `select` notes, weight,
   severity scores or journal text. There is no code path that could include
   them, even after a future edit.

Also enforced:

- **Revocable and expiring.** Withdraw access instantly, or bound it to 7/30/90
  days. Expired and revoked tokens return `404`, not `403`, so a stranger
  probing tokens learns nothing.
- **Unguessable.** 80+ bits of `crypto.getRandomValues` output in a 32-character
  alphabet, with `share_links_token_shape` guarding the format in Postgres.
- **No anonymous SQL access.** `share_links` has RLS with policies for the owner
  only; the public path goes through a `SECURITY DEFINER` function callable by
  the service role alone, and the function is revoked from `anon` and
  `authenticated`.
- **Never cached or indexed.** `Cache-Control: no-store` and `X-Robots-Tag:
  noindex` on every response.
- **Notes and weight are not shareable at all** — the `SharePermissions` type
  pins `notes: false`, so the option cannot be turned on by accident.

**Medical disclaimers, repeated in the UI where it matters**

- EVORA is a wellness journal, **not a medical device**. It does not diagnose,
  treat or prevent any condition.
- Predicted dates are **estimates** derived from her own records — never
  guarantees that menstruation will begin.
- Fertile-window and ovulation estimates are for awareness only and are
  **not a method of contraception**.
- There is no bundled or seeded health data anywhere in this build. A new
  account starts empty by construction (`shared/defaults.ts`), and any legacy
  keys from the earlier build are erased from `localStorage` on first launch.

---

## 12. Daily life and exports

**The journal records more than symptoms.** Water, sleep hours and quality,
stress, movement, digestion, libido, supplements and an optional weight entry
live behind one `Optional` heading. Every field is nullable, so a missing day is
missing — never zero — and every average in Insights stays honest as a result.
See `shared/lifestyle.ts`; the columns and their range/enum constraints are in
`supabase/migrations/0002_daily_life.sql`.

**Two exports, two purposes.**

- *JSON* (`Profile → Export`) — the complete machine-readable record, built
  server-side on a connected deployment.
- *Printable summary* (`Profile → Summary for your doctor`) — a one-page A4
  document with cycle history, averages, symptom frequency and the last
  fourteen check-ins. It opens a styled window and calls `print()`, so the user
  saves it as a PDF through the system dialog.

The second deliberately avoids a PDF dependency: the bundle already carries a
service worker, and a PDF library would add ~300 KB to make the same artefact.
Generation happens entirely in the browser — nothing is uploaded, and the print
window is discarded afterwards.

---

## 13. Project map

```
shared/                 domain logic shared by app + functions
  cycle.ts              prediction, phases, confidence
  dates.ts              local-calendar date maths, timezone conversion
  notifications.ts      reminder timing rules + privacy wording
  journal.ts            moods, symptoms, flow, summaries
  insights.ts           chart/statistics derivations
  types.ts              domain model
  defaults.ts           the shape of an empty, real account
  invite.ts             invite gate + single-use ledger
  wellness.ts           editorial copy (no data)
src/
  App.tsx               routing + splash gating
  lib/backend.ts        Backend interface → SupabaseBackend | DeviceBackend
  lib/push.ts           Push API subscribe/unsubscribe/permission
  lib/idb.ts            private launch-photo cache
  screens/              Splash, Auth, Onboarding, Home, Cycle, Journal,
                        Insights, Profile
  components/           Brand, app/* (ring, calendar, sheets), ui/* primitives
  state/                AppContext (session + data), toasts
  sw.ts                 injectManifest service worker (+ web push handlers)
netlify/functions/
  check-cycle-reminders.ts   scheduled sweep (25h window, dedupe, deliver)
  schedule-reminders.ts      authenticated recalculation
  send-test-notification.ts  authenticated test push
  vapid-public-key.ts        public key only
  export-data.ts             her own data, as JSON
supabase/migrations/0001_evora_schema.sql
```

### Choosing a backend

`src/lib/backend.ts` defines one `Backend` interface with two implementations.
Every screen reads through `AppContext`, so enabling Supabase is a matter of
environment variables — no component changes. The device backend
is a single guard in `createBackend()`.

---

## 14. Verified behaviour

`npm test` runs 53 checks:

- **Domain** — local-calendar date maths across DST and month boundaries, median
  cycle estimation, outlier rejection, phase and ovulation estimation, confidence
  labelling, overdue detection, 24-hour lead timing, 25-hour look-ahead, privacy
  wording, that a new account starts empty, the invite gate (client and
  server, including the per-device use limit), and the companion-link boundary
  (token entropy, permission isolation, and proof that notes and weight cannot
  appear in a shared payload).
- **Interface** — splash → auth transition, invite-refused sign-up, restore of a
  real session to the personalised
  dashboard, session restore that skips authentication, navigation across all
  five tabs, recording a period with live recalculation, writing a journal
  check-in, opening reminder settings and notification history, full account
  creation through onboarding, spotting kept out of the cycle count, and a
  complete data wipe.
- **Reminder engine** — the real `check-cycle-reminders` handler is driven
  against an in-memory Supabase fake: it plans without sending too early, sends
  exactly once inside the 25-hour window, refuses duplicates across repeated
  sweeps, cancels superseded reminders when a period is logged, records
  failures, respects the opt-out, rejects unauthenticated invocations, and
  always preserves at least the promised lead time (including across quiet
  hours).

---

*EVORA — a private room with soft light. Feel your rhythm. Understand your body.*
