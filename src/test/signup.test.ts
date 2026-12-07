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
