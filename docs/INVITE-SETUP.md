# Setting the invite code

EVORA is invite-only: no code, no sign-ups. That is deliberate — it holds a
health record, and you should decide who gets an account.

There are **two variables with the same value**, and the difference between them
is the whole security model:

| Variable | Where it runs | What it actually does |
| --- | --- | --- |
| `VITE_INVITE_CODE` | Browser, baked in at build time | Shows the invite field, and checks the code so a typo fails instantly |
| `EVORA_INVITE_CODE` | Netlify Function, never sent to the browser | The real gate. `/api/invite-signup` checks it **before** creating any account |

Anyone can read a `VITE_` variable — it ships inside the JavaScript bundle. That
is why the browser copy cannot be trusted on its own, and why the server copy
exists. If you set only the first, you have a speed bump, not a lock.

---

## Fast path (30 seconds)

From the project root:

```bash
node scripts/set-invite.mjs
```

It generates a 16-character code (no look-alike characters, so it survives being
read aloud), writes **both** variables into `.env`, and prints the code.

Want your own instead?

```bash
node scripts/set-invite.mjs "my-something-long"
```

Minimum 8 characters; longer is better. Avoid a word that names you, the app, or
the year — `evora2026` is the first thing anyone would try.

Then **restart the dev server**. Vite reads `.env` at start-up, so a running
server will not see a new value.

---

## Manual path

Create or edit `.env` in the project root:

```bash
VITE_INVITE_CODE="your-code-goes-here"
EVORA_INVITE_CODE="your-code-goes-here"
VITE_INVITE_MAX_USES="5"
```

`.env` is already in `.gitignore`, so the code never reaches the repository.
`.env.example` is committed and stays blank — that file is the template, not a
place to put real values.

---

## On Netlify (this is the step that matters live)

A deployed site does not read your local `.env`. It reads the variables you set
in Netlify.

1. **Site configuration → Environment variables → Add a variable**
2. Add both, with the same value:

   ```
   VITE_INVITE_CODE   = <your code>
   EVORA_INVITE_CODE  = <your code>
   ```

   Optionally `VITE_INVITE_MAX_USES = 5`.
3. **Scopes:** leave both available to *Builds* and *Functions*.
   `VITE_` variables are read during the build; `EVORA_INVITE_CODE` is read by
   the function at runtime.
4. **Deploys → Trigger deploy → Deploy site**

The redeploy is not optional. `VITE_` values are compiled into the bundle, so
until the site is rebuilt it is still serving the old code — or no code at all.

---

## Checking that it worked

**In the app:** open the site → *Create an account*. You should see an
**Invite code** field and the line *"EVORA is invite-only."* Try a wrong code:
it must refuse you, and it must not create an account.

If instead you see *"Sign-ups are closed on this deployment"*, then
`VITE_INVITE_CODE` is missing, shorter than 8 characters, or the site was not
rebuilt after you added it.

**Server-side check:** with a wrong code, the request must come back `403`, and
with no `EVORA_INVITE_CODE` set at all it must come back `503`. Either way, no
user is created.

---

## What the code does *not* do

Being precise here saves you a surprise later:

- **It is not a password.** Everyone you invite uses the same code. Once someone
  is in, their own email and password protect their account.
- **It is not a per-person token.** There is no way to revoke one person's code
  without changing it for everybody. If you need that, change the code and
  re-share it with the people who should still have access — existing accounts
  keep working, because the code only gates *creation*.
- **`VITE_INVITE_MAX_USES` is per device, not global.** The count lives in that
  browser's storage, so it stops one person making five accounts on one phone.
  It cannot stop five people on five phones. The honest control at that scale is
  rotating `EVORA_INVITE_CODE`.
- **It does not expire.** To close the door, remove the variable and redeploy —
  sign-ups stop immediately, and everyone already inside stays inside.

---

## If you ever need to lock sign-ups

Remove `EVORA_INVITE_CODE` in Netlify and redeploy. The function refuses every
request with `503` rather than falling open, and the app's own check refuses too.
No accounts can be created; existing ones are unaffected.

That behaviour is a test, not a promise: `src/test/functions.test.ts` asserts
that an unset code refuses sign-up rather than allowing it.
