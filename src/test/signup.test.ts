import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createBackend } from '@/lib/backend'

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

describe('real sign-up through the device backend', () => {
  it('rejects a wrong code, then creates a working account that can sign back in', async () => {
    const backend = createBackend()
    expect(backend.kind).toBe('device')

    await expect(
      backend.signUp({ email: 'ada@example.com', password: 'correct-horse-9', preferredName: 'Ada', inviteCode: 'nope' }),
    ).rejects.toThrow(/invite code/i)

    const created = await backend.signUp({
      email: 'ada@example.com',
      password: 'correct-horse-9',
      preferredName: 'Ada',
      inviteCode: 'envite-test-code',
    })
    expect(created.session.user?.email).toBe('ada@example.com')

    const profile = await backend.getProfile(created.session.user!.id)
    expect(profile?.preferred_name).toBe('Ada')
    expect(profile?.last_period_start).toBeNull()
    expect(profile?.avatar_url).toBeNull()

    await backend.signOut()
    expect((await backend.getSession()).user).toBeNull()

    // The password was actually verified, not stored in the clear.
    const stored = localStorage.getItem('evora.device.accounts') ?? ''
    expect(stored).not.toContain('correct-horse-9')

    await expect(backend.signIn('ada@example.com', 'wrong-password')).rejects.toThrow(/do not match/i)
    const back = await backend.signIn('ada@example.com', 'correct-horse-9')
    expect(back.session.user?.email).toBe('ada@example.com')
  })
})

describe('invite limits', () => {
  it('stops a code being reused past the allowance on one device', async () => {
    const backend = createBackend()
    // The suite runs with the default allowance of 5.
    for (let i = 0; i < 5; i += 1) {
      await backend.signUp({
        email: `person${i}@example.com`,
        password: 'correct-horse-9',
        preferredName: `Person ${i}`,
        inviteCode: 'envite-test-code',
      })
      await backend.signOut()
    }

    await expect(
      backend.signUp({
        email: 'person6@example.com',
        password: 'correct-horse-9',
        preferredName: 'Person 6',
        inviteCode: 'envite-test-code',
      }),
    ).rejects.toThrow(/already opened 5 accounts/i)

    // And no sixth account was created.
    const accounts = JSON.parse(localStorage.getItem('evora.device.accounts') ?? '[]')
    expect(accounts).toHaveLength(5)
  })
})
