#!/usr/bin/env node
/**
 * Generate a strong invite code and write it into `.env`.
 *
 *   node scripts/set-invite.mjs              # random code
 *   node scripts/set-invite.mjs "my-code"    # your own (8+ characters)
 *
 * Why a script: an invite code is a shared secret for a health record. Typing
 * one by hand tends to produce something memorable and weak, and the code has
 * to appear identically in two variables. This writes both, once, correctly.
 */
import { randomInt } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const MIN_LENGTH = 8
const ENV_PATH = '.env'

// No 0/O/1/l/I: these codes get read aloud and typed on phones.
const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'

function generate(length = 16) {
  let out = ''
  for (let i = 0; i < length; i += 1) out += ALPHABET[randomInt(ALPHABET.length)]
  return out
}

const supplied = process.argv[2]?.trim()

if (supplied && supplied.length < MIN_LENGTH) {
  console.error(`✖ That code is ${supplied.length} characters. Use at least ${MIN_LENGTH}.`)
  process.exit(1)
}

const code = supplied || generate()

const browserLine = `VITE_INVITE_CODE="${code}"`
const serverLine = `EVORA_INVITE_CODE="${code}"`

let env = existsSync(ENV_PATH) ? readFileSync(ENV_PATH, 'utf8') : ''

/** Replace a key in place, or append it under a heading. */
function upsert(content, key, line) {
  const pattern = new RegExp(`^${key}=.*$`, 'm')
  if (pattern.test(content)) return content.replace(pattern, line)
  return `${content.trimEnd()}\n${line}\n`
}

env = upsert(env, 'VITE_INVITE_CODE', browserLine)
env = upsert(env, 'EVORA_INVITE_CODE', serverLine)
if (!/^VITE_INVITE_MAX_USES=/m.test(env)) {
  env = upsert(env, 'VITE_INVITE_MAX_USES', 'VITE_INVITE_MAX_USES="5"')
}

writeFileSync(ENV_PATH, env)

console.log(`
✔ Invite code set

    code: ${code}

  written to ${ENV_PATH}:
    ${browserLine}
    ${serverLine}

Next:
  1. Restart the dev server so Vite picks up the new value.
  2. On Netlify, add the same two variables in
     Site configuration → Environment variables, then redeploy.
  3. Share the code only with people you mean to let in.

The browser copy is a convenience. The server copy is the gate: it is what
/api/invite-signup checks before creating an account.
`)

if (!supplied) {
  console.log(`  (Regenerate anytime: node scripts/set-invite.mjs)\n`)
}
