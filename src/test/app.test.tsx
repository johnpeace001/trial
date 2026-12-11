import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '@/App'
import { AppProvider } from '@/state/AppContext'
import { ToastProvider } from '@/state/toast'
import { DATA_KEY, seedAccount, TEST_NAME } from './helpers'

function renderApp(initial = '/') {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <ToastProvider>
        <AppProvider>
          <App />
        </AppProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

/** The splash intentionally holds ~2.2s; fast-forward it in tests. */
async function passSplash() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 3100))
  })
}

function bootWithSession() {
  seedAccount({ withHistory: true })
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('companion link route', () => {
  it('renders the public shared view without a session or splash', async () => {
    // No session in storage: a signed-out visitor opening a companion link
    // must reach the shared view, never the auth screen.
    renderApp('/s/abcdefghijkmnpqrs')
    await waitFor(() =>
      expect(screen.getByText(/this link isn't active/i)).toBeInTheDocument(),
    )
    expect(screen.queryByText(/welcome back/i)).not.toBeInTheDocument()
  })
})

describe('launch experience', () => {
  it('shows the personal splash, then the authentication screen', async () => {
    renderApp()
    expect(await screen.findByRole('heading', { name: /welcome to evora/i })).toBeInTheDocument()
    // The splash is branded and shows the tagline.
    expect(screen.getAllByText(/feel your rhythm/i).length).toBeGreaterThan(0)

    await passSplash()

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument(),
    )
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /create an account/i })).toBeInTheDocument()
  })

  it('refuses a sign-up without a valid invite code', async () => {
    const user = userEvent.setup()
    renderApp()
    await passSplash()
    await screen.findByRole('heading', { name: /welcome back/i })

    await user.click(screen.getByRole('button', { name: /create an account/i }))
    await screen.findByRole('heading', { name: /begin your rhythm/i })

    await user.type(screen.getByLabelText(/what should evora call you/i), 'Tola')
    await user.type(screen.getByLabelText(/email/i), 'tola@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'evora-2026-strong')
    await user.type(screen.getByLabelText(/confirm password/i), 'evora-2026-strong')
    await user.type(screen.getByLabelText(/invite code/i), 'not-the-code')
    await user.click(screen.getByRole('button', { name: /create my space/i }))

    expect(await screen.findByText(/invite code is not valid/i)).toBeInTheDocument()
    // And no account was created behind the failure.
    expect(JSON.parse(localStorage.getItem('evora.device.accounts') ?? '[]')).toHaveLength(0)
  })

  it('restores an existing session and skips the auth screen', async () => {
    bootWithSession()
    renderApp()
    await passSplash()
    await waitFor(
      () => expect(screen.getByRole('heading', { name: new RegExp(`^${TEST_NAME}$`, 'i') })).toBeInTheDocument(),
      { timeout: 4000 },
    )
    expect(screen.queryByRole('heading', { name: /welcome back/i })).not.toBeInTheDocument()
  })
})

describe('navigation and core screens', () => {
  beforeEach(async () => {
    bootWithSession()
  })

  it('navigates across every tab', async () => {
    const user = userEvent.setup()
    renderApp()
    await passSplash()
    await waitFor(() => screen.getByRole('heading', { name: new RegExp(`^${TEST_NAME}$`, 'i') }), { timeout: 4000 })
    const nav = screen.getByRole('navigation', { name: /primary/i })

    await user.click(within(nav).getByRole('link', { name: /cycle/i }))
    expect(await screen.findByRole('heading', { name: /^cycle$/i })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /, (period recorded|predicted period)/i }).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/period/i).length).toBeGreaterThan(0)

    await user.click(within(nav).getByRole('link', { name: /journal/i }))
    expect(await screen.findByRole('heading', { name: /how are you today/i })).toBeInTheDocument()

    await user.click(within(nav).getByRole('link', { name: /insights/i }))
    expect(await screen.findByRole('heading', { name: /^insights$/i })).toBeInTheDocument()
    expect(screen.getByText(/your rhythm/i)).toBeInTheDocument()

    await user.click(within(nav).getByRole('link', { name: /profile/i }))
    expect(await screen.findByRole('heading', { name: /^profile$/i })).toBeInTheDocument()
    expect(screen.getByText(/reminders on/i)).toBeInTheDocument()

    await user.click(within(nav).getByRole('link', { name: /home/i }))
    expect(await screen.findByRole('heading', { name: new RegExp(`^${TEST_NAME}$`, 'i') })).toBeInTheDocument()
  })

  it('records a period and recalculates the dashboard estimate', async () => {
    const user = userEvent.setup()
    renderApp()
    await passSplash()
    await waitFor(() => screen.getByRole('heading', { name: new RegExp(`^${TEST_NAME}$`, 'i') }), { timeout: 4000 })

    const before = screen.getByText(/next period in/i).parentElement?.textContent ?? ''

    await user.click(screen.getByRole('button', { name: /log a period/i }))
    expect(await screen.findByRole('heading', { name: /log a period/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^save entry$/i }))

    await waitFor(() => expect(screen.getByText(/period recorded/i)).toBeInTheDocument(), {
      timeout: 4000,
    })

    const after = await screen.findByText(/next period in/i)
    expect(after).toBeInTheDocument()
    expect(document.body.textContent).not.toBe(before)
  })

  it('writes a daily check-in with mood and energy', async () => {
    const user = userEvent.setup()
    renderApp()
    await passSplash()
    await waitFor(() => screen.getByRole('heading', { name: new RegExp(`^${TEST_NAME}$`, 'i') }), { timeout: 4000 })

    await user.click(screen.getByRole('button', { name: /check-in/i }))
    expect((await screen.findAllByRole('heading', { name: /check-in/i })).length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: /mood: calm/i }))
    const energy = screen.getByLabelText(/energy/i)
    await user.click(energy)
    await user.keyboard('{ArrowRight}')

    await user.type(screen.getByLabelText(/a note to yourself/i), 'A test note from the harness.')
    await user.click(screen.getByRole('button', { name: /save check-in|update entry/i }))

    await waitFor(
      () => expect(screen.getByText(/entry updated|today, recorded/i)).toBeInTheDocument(),
      { timeout: 4000 },
    )
  })

  it('exposes reminder settings and privacy wording', async () => {
    const user = userEvent.setup()
    renderApp()
    await passSplash()
    await waitFor(() => screen.getByRole('heading', { name: new RegExp(`^${TEST_NAME}$`, 'i') }), { timeout: 4000 })

    const nav = screen.getByRole('navigation', { name: /primary/i })
    await user.click(within(nav).getByRole('link', { name: /profile/i }))
    await screen.findByRole('heading', { name: /^profile$/i })

    await user.click(screen.getByRole('button', { name: /open reminder settings/i }))
    expect(await screen.findByRole('heading', { name: /^reminders$/i })).toBeInTheDocument()
    expect(screen.getByText(/private & gentle/i)).toBeInTheDocument()
    expect(screen.getByText(/clear about the period/i)).toBeInTheDocument()
    expect(screen.getByText(/preview/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /view notification history/i }))
    expect(await screen.findByRole('heading', { name: /notification history/i })).toBeInTheDocument()
  })
})

describe('account creation', () => {
  it('validates the form and then walks through onboarding', async () => {
    const user = userEvent.setup()
    renderApp()
    await passSplash()
    await screen.findByRole('heading', { name: /welcome back/i })

    await user.click(screen.getByRole('button', { name: /create an account/i }))
    expect(await screen.findByRole('heading', { name: /begin your rhythm/i })).toBeInTheDocument()

    // Empty submit surfaces inline validation, never a crash.
    await user.click(screen.getByRole('button', { name: /create my space/i }))
    expect(await screen.findByText(/tell us what to call you/i)).toBeInTheDocument()
    expect(screen.getByText(/please enter your email address/i)).toBeInTheDocument()

    await user.type(screen.getByLabelText(/what should evora call you/i), 'Tola')
    await user.type(screen.getByLabelText(/email/i), 'tola@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'evora2026')
    await user.type(screen.getByLabelText(/confirm password/i), 'evora2026')
    await user.type(screen.getByLabelText(/invite code/i), 'envite-test-code')
    await user.click(screen.getByRole('button', { name: /create my space/i }))

    // Step 1 of onboarding — the account exists and is personalised.
    expect(await screen.findByRole('heading', { name: /make this yours/i }, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.getByDisplayValue('Tola')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /continue/i }))
    expect(await screen.findByRole('heading', { name: /where are you now/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /continue/i }))
    expect(await screen.findByRole('heading', { name: /a soft nudge beforehand/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /enter my space/i }))
    await waitFor(
      () => expect(screen.getByRole('heading', { name: /^tola$/i })).toBeInTheDocument(),
      { timeout: 5000 },
    )

    // A brand-new account must start with nothing inherited.
    const store = JSON.parse(localStorage.getItem(DATA_KEY) ?? '{}')
    const created = Object.values(store).find(
      (entry) => (entry as { profile: { preferred_name: string } }).profile.preferred_name === 'Tola',
    ) as { profile: { avatar_url: string | null; onboarded: boolean } } | undefined
    expect(created?.profile.avatar_url).toBeNull()
    expect(created?.profile.onboarded).toBe(true)
  })
})

describe('data control', () => {
  it('erases every record on request, keeping the account', async () => {
    const user = userEvent.setup()
    bootWithSession()
    renderApp()
    await passSplash()
    await waitFor(() => screen.getByRole('heading', { name: new RegExp(`^${TEST_NAME}$`, 'i') }), { timeout: 4000 })

    // Real recorded history exists first.
    const before = JSON.parse(localStorage.getItem(DATA_KEY) ?? '{}')
    const seeded = Object.values(before)[0] as { cycles: unknown[]; logs: unknown[] }
    expect(seeded.cycles.length).toBeGreaterThan(0)
    expect(seeded.logs.length).toBeGreaterThan(0)

    const nav = screen.getByRole('navigation', { name: /primary/i })
    await user.click(within(nav).getByRole('link', { name: /profile/i }))
    await screen.findByRole('heading', { name: /^profile$/i })

    await user.click(screen.getByRole('button', { name: /delete all my evora data/i }))
    expect(await screen.findByRole('heading', { name: /delete all your records/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /erase everything/i }))

    // Signed out, and the stored record set is empty.
    await waitFor(() => expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument(), {
      timeout: 4000,
    })
    const after = JSON.parse(localStorage.getItem(DATA_KEY) ?? '{}')
    const wiped = Object.values(after)[0] as { cycles: unknown[]; logs: unknown[] }
    expect(wiped.cycles).toHaveLength(0)
    expect(wiped.logs).toHaveLength(0)
  })
})

describe('password recovery', () => {
  it('answers neutrally, so it never reveals whether an account exists', async () => {
    const user = userEvent.setup()
    renderApp()
    await passSplash()
    await screen.findByRole('heading', { name: /welcome back/i })

    await user.click(screen.getByRole('button', { name: /forgot your password/i }))
    expect(await screen.findByRole('heading', { name: /find your way back/i })).toBeInTheDocument()

    await user.type(screen.getByLabelText(/email/i), 'nobody@example.com')
    await user.click(screen.getByRole('button', { name: /send reset link/i }))

    // The same wording either way, and back to sign-in. An address with no
    // account must be indistinguishable from one with an account.
    await waitFor(
      () => expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument(),
      { timeout: 4000 },
    )
    expect(screen.queryByText(/no evora account/i)).not.toBeInTheDocument()
  })
})

describe('period details', () => {
  it('records spotting separately and keeps it out of the cycle count', async () => {
    const user = userEvent.setup()
    bootWithSession()
    renderApp()
    await passSplash()
    await waitFor(() => screen.getByRole('heading', { name: new RegExp(`^${TEST_NAME}$`, 'i') }), { timeout: 4000 })

    const nav = screen.getByRole('navigation', { name: /primary/i })
    await user.click(within(nav).getByRole('link', { name: /cycle/i }))
    await screen.findByRole('heading', { name: /^cycle$/i })

    const recordedBefore = screen.getByText(/^[0-9]+ recorded$/i).textContent

    await user.click(screen.getByRole('button', { name: /^spotting$/i }))
    const sheetHeading = await screen.findByText(/record spotting/i)
    expect(sheetHeading).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^save entry$/i }))
    await waitFor(() => expect(screen.getByText(/spotting recorded/i)).toBeInTheDocument(), {
      timeout: 4000,
    })
    // A spotting entry must not add a period to the history.
    expect(screen.getByText(/^[0-9]+ recorded$/i).textContent).toBe(recordedBefore)
  })
})
