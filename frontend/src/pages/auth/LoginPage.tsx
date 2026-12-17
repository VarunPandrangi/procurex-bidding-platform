import React, { useState } from 'react'
import { Navigate, useNavigate, useLocation } from 'react-router-dom'
import { ArrowDownRight, ClipboardText, Gavel, ChartBar, Eye, EyeSlash, ShieldCheck, WarningCircle } from '@phosphor-icons/react'
import { useAuthStore } from '../../store/authStore'
import { loginApi } from '../../api/auth.api'
import { Button } from '../../components/ui/Button'
import './login.css'
import { BrandMark } from '../../components/layout/Sidebar'
import { StudioScene } from './StudioScene'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const login = useAuthStore((s) => s.login)
  const user = useAuthStore((s) => s.user)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const from = (location.state as { from?: { pathname: string; search?: string; hash?: string } })?.from

  const getRoleHome = (role: string) => {
    switch (role) {
      case 'ADMIN': return '/admin'
      case 'BUYER': return '/buyer'
      case 'SUPPLIER': return '/supplier'
      default: return '/login'
    }
  }
  const destinationFor = (role: string) => {
    const home = getRoleHome(role)
    const path = from?.pathname
    if (path && (path === home || path.startsWith(home + '/') || (role === 'SUPPLIER' && path.startsWith('/access/')))) {
      return path + (from?.search ?? '') + (from?.hash ?? '')
    }
    return home
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLoading) return
    setError(null)
    setIsLoading(true)

    try {
      const { accessToken, user: authUser } = await loginApi({ email: email.trim().toLowerCase(), password })

      login(
        {
          id: authUser.id,
          email: authUser.email,
          full_name: authUser.full_name,
          role: authUser.role,
          company_name: authUser.company_name,
          supplier_code: authUser.supplier_code,
        },
        accessToken
      )

      navigate(destinationFor(authUser.role), { replace: true })
    } catch (err: unknown) {
      const axiosError = err as { response?: { status: number; data?: { message?: string } } }

      if (axiosError.response?.status === 401) {
        setError('Incorrect email or password')
      } else if (axiosError.response?.status === 429) {
        setError('Too many attempts — please wait a few minutes')
      } else {
        setError('Something went wrong on our end — please try again')
      }
    } finally {
      setIsLoading(false)
    }
  }

  if (user) return <Navigate to={destinationFor(user.role)} replace />

  return (
    <main className="px-entry">
      <header className="px-entry-brand">
        <div aria-hidden="true"><BrandMark size="large" /></div>
        <span>ProcureX</span>
      </header>
      <div className="px-entry-grid">
        <section className="px-entry-overview" aria-labelledby="px-overview">
          <StudioScene className="px-dossier">
            <div className="px-dossier-rig">
              <div className="px-dossier-sheet px-dossier-sheet-back" />
              <div className="px-dossier-sheet px-dossier-sheet-mid" />
              <div className="px-dossier-sheet px-dossier-sheet-face">
                <ArrowDownRight size={30} />
                <span />
                <span />
                <span />
              </div>
            </div>
          </StudioScene>
          <div>
            <h2 id="px-overview">From quotation<br />to <em>award.</em></h2>
            <p>Run competitive enquiries and compare supplier offers in one workspace.</p>
          </div>
          <ul className="px-entry-stages" aria-label="Procurement workflow">
            <li><ClipboardText size={24} aria-hidden="true" /> Publish an RFQ</li>
            <li><Gavel size={24} aria-hidden="true" /> Receive sealed bids</li>
            <li><ChartBar size={24} aria-hidden="true" /> Compare offers</li>
          </ul>
        </section>
        <section className="px-entry-panel" aria-labelledby="px-sign-in">
          <h1 id="px-sign-in">Sign in</h1>
          <p className="mb-8 text-text-secondary">{from?.pathname.startsWith('/access/')
            ? 'Use the supplier account that received this invitation.'
            : 'Access your buyer, supplier, or administrator workspace.'}</p>

        {/* Form */}
        <form onSubmit={handleSubmit}>
          {/* Email */}
          <div className="mb-5">
            <label htmlFor="login-email" className="block text-sm font-medium text-text-primary mb-1.5">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 px-3 rounded-DEFAULT border border-border bg-white text-base text-text-primary placeholder:text-text-tertiary transition-all duration-150 ease-out outline-none focus:border-blue focus:ring-[3px] focus:ring-blue/30"
              placeholder="you@company.com"
            />
          </div>

          {/* Password */}
          <div className="mb-5">
            <label htmlFor="login-password" className="block text-sm font-medium text-text-primary mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-10 px-3 pr-10 rounded-DEFAULT border border-border bg-white text-base text-text-primary placeholder:text-text-tertiary transition-all duration-150 ease-out outline-none focus:border-blue focus:ring-[3px] focus:ring-blue/30"
                placeholder="Enter your password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-grey-400 hover:text-grey-600 transition-colors"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeSlash size={20} aria-hidden="true" />
                ) : (
                  <Eye size={20} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Error */}
          {error && (
            <div
              className="flex items-start gap-3 bg-red-light border border-[#FECACA] rounded-DEFAULT px-4 py-3 mb-5 animate-in slide-in-from-top-2 fade-in duration-200"
              role="alert"
            >
              <WarningCircle size={20} className="text-red shrink-0 mt-0.5" aria-hidden="true" />
              <span className="text-sm text-[#7F1D1D]">{error}</span>
            </div>
          )}

          {/* Submit */}
          <Button
            type="submit"
            size="lg"
            isLoading={isLoading}
            className="w-full mt-2"
          >
            Sign in
          </Button>
        </form>
        <div className="mt-6 flex gap-2 border-t border-grey-200 pt-4 text-xs leading-relaxed text-text-secondary">
          <ShieldCheck size={18} className="shrink-0 text-blue" aria-hidden="true" />
          <p>Need workspace access? Contact your organization’s ProcureX administrator.</p>
        </div>
        </section>
      </div>
    </main>
  )
}
