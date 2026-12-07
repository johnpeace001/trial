import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Leaf,
  Lock,
  Mail,
  Sparkles,
  User,
} from 'lucide-react'
import { LogoMark, Wordmark } from '@/components/Brand'
import { PasswordField, TextField } from '@/components/ui/Field'
import { PrivacyNote } from '@/components/ui/Misc'
import { LoadingDots } from '@/components/ui/Misc'
import { useApp } from '@/state/AppContext'
import { useToast } from '@/state/toast'
import {
  friendlyAuthError,
  passwordStrength,
  validateEmail,
  validateName,
  validatePassword,
} from '@/lib/validation'
import { isBackendConfigured } from '@/lib/env'
import { DEMO_EMAIL, DEMO_PASSWORD } from '@shared/demo'

type Mode = 'signin' | 'signup' | 'forgot' | 'reset' | 'check-email'

export function AuthScreen() {
  const {
    signIn,
    signUp,
    signInDemo,
    requestPasswordReset,
    updatePassword,
    status,
  } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()

  const params = useMemo(() => new URLSearchParams(location.search), [location.search])
  const initialMode = (params.get('mode') as Mode | null) ?? 'signin'
  const [mode, setMode] = useState<Mode>(
    initialMode === 'reset' ? 'reset' : initialMode === 'signup' ? 'signup' : 'signin',
  )

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [preferredName, setPreferredName] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Record<string, string | null>>({})
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [demoBusy, setDemoBusy] = useState(false)

  useEffect(() => {
    if (status === 'ready' || status === 'onboarding') navigate('/', { replace: true })
  }, [status, navigate])

  useEffect(() => {
    setFormError(null)
    setErrors({})
  }, [mode])

  const strength = passwordStrength(password)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setFormError(null)
    const next: Record<string, string | null> = {}

    if (mode === 'signup') {
      next.preferredName = validateName(preferredName)
      next.email = validateEmail(email)
      next.password = validatePassword(password, { strict: true })
      next.confirm = confirm !== password ? 'Those passwords do not match.' : null
    } else if (mode === 'signin') {
      next.email = validateEmail(email)
      next.password = password ? null : 'Please enter your password.'
    } else if (mode === 'forgot') {
      next.email = validateEmail(email)
    } else if (mode === 'reset') {
      next.password = validatePassword(password, { strict: true })
      next.confirm = confirm !== password ? 'Those passwords do not match.' : null
    }

    setErrors(next)
    if (Object.values(next).some(Boolean)) return

    setBusy(true)
    try {
      if (mode === 'signup') {
        const result = await signUp({ email, password, preferredName })
        if (result.needsEmailConfirmation) {
          setMode('check-email')
        } else {
          toast.push('Your space is ready')
          navigate('/', { replace: true })
        }
      } else if (mode === 'signin') {
        await signIn(email, password)
        toast.push('Welcome back')
        navigate('/', { replace: true })
      } else if (mode === 'forgot') {
        await requestPasswordReset(email)
        toast.push('If that email has an account, a reset link is on its way.', 'info')
        setMode('signin')
      } else if (mode === 'reset') {
        await updatePassword(password)
        toast.push('Password updated')
        navigate('/', { replace: true })
      }
    } catch (error) {
      setFormError(friendlyAuthError(error instanceof Error ? error.message : 'Something went wrong.'))
    } finally {
      setBusy(false)
    }
  }

  const enterDemo = async () => {
    setDemoBusy(true)
    setFormError(null)
    try {
      await signInDemo()
      navigate('/', { replace: true })
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Demo unavailable.')
    } finally {
      setDemoBusy(false)
    }
  }

  if (mode === 'check-email') {
    return (
      <AuthShell>
        <div className="flex flex-1 flex-col items-center justify-center pb-16 text-center animate-rise">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-sage-mist">
            <Mail size={26} className="text-botanical" strokeWidth={1.5} />
          </div>
          <h1 className="mt-6 font-display text-[1.9rem] leading-tight text-botanical">
            One small step
          </h1>
          <p className="mt-3 max-w-[19rem] text-[13.5px] leading-relaxed text-ink-soft">
            We’ve sent a confirmation link to <span className="text-botanical">{email}</span>.
            Open it, then come back and sign in to begin your onboarding.
          </p>
          <button
            type="button"
            className="btn-primary mt-8 w-full max-w-[20rem]"
            onClick={() => setMode('signin')}
          >
            Back to sign in
          </button>
        </div>
      </AuthShell>
    )
  }

  const heading =
    mode === 'signup' ? 'Begin your rhythm' : mode === 'forgot' ? 'Find your way back' : mode === 'reset' ? 'Choose a new password' : 'Welcome back'
  const subheading =
    mode === 'signup'
      ? 'A private space for your cycle, your notes and your quiet observations.'
      : mode === 'forgot'
        ? 'Enter the email linked to your EVORA space and we’ll send a gentle reset link.'
        : mode === 'reset'
          ? 'Choose something you will remember, and that only you know.'
          : 'Your rhythm is waiting exactly where you left it.'

  return (
    <AuthShell>
      <div className="animate-rise">
        <h1 className="text-balance font-display text-[2.05rem] leading-[1.1] text-botanical">
          {heading}
        </h1>
        <p className="mt-2 max-w-[21rem] text-[13px] leading-relaxed text-ink-soft">{subheading}</p>
      </div>

      <form onSubmit={submit} className="mt-7 flex flex-col gap-4 animate-rise [animation-delay:90ms]" noValidate>
        {mode === 'signup' && (
          <TextField
            label="What should EVORA call you?"
            placeholder="Amara"
            value={preferredName}
            onChange={(e) => setPreferredName(e.target.value)}
            error={errors.preferredName}
            autoComplete="given-name"
            icon={<User size={16} />}
            maxLength={40}
          />
        )}

        {(mode === 'signin' || mode === 'signup' || mode === 'forgot') && (
          <TextField
            label="Email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            autoComplete="email"
            inputMode="email"
            icon={<Mail size={16} />}
            autoCapitalize="none"
            spellCheck={false}
          />
        )}

        {(mode === 'signin' || mode === 'signup' || mode === 'reset') && (
          <div>
            <PasswordField
              label="Password"
              value={password}
              onChange={setPassword}
              error={errors.password}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            />
            {mode !== 'signin' && password.length > 0 && (
              <div className="mt-2 flex items-center gap-2">
                <div className="flex flex-1 gap-1">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span
                      key={i}
                      className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                        i < strength.score
                          ? strength.score >= 4
                            ? 'bg-botanical'
                            : strength.score >= 3
                              ? 'bg-sage-deep'
                              : 'bg-sand'
                          : 'bg-botanical/12'
                      }`}
                    />
                  ))}
                </div>
                <span className="w-16 text-right text-[10.5px] uppercase tracking-[0.08em] text-ink-muted">
                  {strength.label}
                </span>
              </div>
            )}
          </div>
        )}

        {(mode === 'signup' || mode === 'reset') && (
          <PasswordField
            label="Confirm password"
            value={confirm}
            onChange={setConfirm}
            error={errors.confirm}
            autoComplete="new-password"
          />
        )}

        {formError && (
          <div
            role="alert"
            className="rounded-2xl border border-terracotta/25 bg-terracotta/[0.07] px-4 py-3 text-[12.5px] leading-relaxed text-terracotta-deep"
          >
            {formError}
          </div>
        )}

        <button type="submit" disabled={busy} className="btn-primary mt-1 w-full">
          {busy ? (
            <LoadingDots />
          ) : (
            <>
              {mode === 'signup' ? 'Create my space' : mode === 'forgot' ? 'Send reset link' : mode === 'reset' ? 'Update password' : 'Sign in'}
              <ArrowRight size={16} strokeWidth={1.8} />
            </>
          )}
        </button>

        {mode === 'signin' && (
          <button
            type="button"
            onClick={() => setMode('forgot')}
            className="mx-auto -mt-1 text-[12.5px] text-ink-soft underline decoration-botanical/20 underline-offset-4 transition hover:text-botanical"
          >
            Forgot your password?
          </button>
        )}
      </form>

      {mode !== 'reset' && (
        <div className="mt-6 animate-rise [animation-delay:160ms]">
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-botanical/[0.09]" />
            <span className="text-[10px] uppercase tracking-[0.18em] text-ink-muted">or</span>
            <span className="h-px flex-1 bg-botanical/[0.09]" />
          </div>

          {mode === 'signin' ? (
            <button type="button" onClick={() => setMode('signup')} className="btn-secondary mt-4 w-full">
              <Sparkles size={15} strokeWidth={1.7} />
              Create an account
            </button>
          ) : (
            <button type="button" onClick={() => setMode('signin')} className="btn-secondary mt-4 w-full">
              <Lock size={15} strokeWidth={1.7} />
              Sign in instead
            </button>
          )}

          {!isBackendConfigured && (
            <div className="mt-5 rounded-3xl border border-sage/40 bg-sage-mist/70 p-4">
              <div className="flex items-start gap-2.5">
                <Leaf size={15} className="mt-0.5 shrink-0 text-botanical" strokeWidth={1.7} />
                <div>
                  <p className="text-[12px] font-medium text-botanical">Demonstration mode</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-botanical/75">
                    Supabase is not connected yet, so EVORA is running with fictional demo data kept
                    only in this browser. Step inside a fully populated example space.
                  </p>
                  <button
                    type="button"
                    onClick={enterDemo}
                    disabled={demoBusy}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-botanical px-3.5 py-2 text-[11.5px] font-medium text-cream transition hover:bg-botanical-800 disabled:opacity-50"
                  >
                    {demoBusy ? <LoadingDots /> : <>Explore Amara’s demo <ArrowRight size={13} /></>}
                  </button>
                  <p className="mt-2 text-[10.5px] leading-relaxed text-botanical/50">
                    {DEMO_EMAIL} · {DEMO_PASSWORD}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-7 pb-2">
        <PrivacyNote>
          Your entries are yours. EVORA contains no advertising trackers, and your photograph is
          stored privately — never in public code.
        </PrivacyNote>
      </div>
    </AuthShell>
  )
}

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col bg-cream">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -right-28 top-[-10%] h-[380px] w-[380px] rounded-full bg-sage-mist/80 blur-[64px]" />
        <div className="absolute -left-24 bottom-[-12%] h-[320px] w-[320px] rounded-full bg-sand-light/50 blur-[64px]" />
      </div>
      <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-[480px] flex-col px-6 pb-8 pt-[calc(var(--safe-top)+2rem)]">
        <div className="mb-8 flex items-center justify-center gap-2">
          <LogoMark size={26} />
          <Wordmark size="sm" />
        </div>
        {children}
      </div>
    </div>
  )
}
