import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { EnvelopeSimpleOpen } from '@phosphor-icons/react'
import { useAuthStore } from '../../store/authStore'
import { exchangeTokenApi } from '../../api/auth.api'
import { Button } from '../../components/ui/Button'

export function TokenLandingPage() {
  const { token } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (!user) return <Navigate to="/login" state={{ from: location }} replace />

  async function openInvitation() {
    if (!token || submitting) return
    setSubmitting(true)
    setError('')
    try {
      const rfqId = await exchangeTokenApi(token)
      navigate(`/supplier/rfqs/${rfqId}`, { replace: true })
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status
      setError(status === 404
        ? 'This link is unavailable. It may have expired, already been used, or been sent to another account.'
        : 'We couldn’t open the invitation. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-bg-base grid place-items-center p-5">
      <section className="w-full max-w-md rounded-xl bg-white p-8 shadow-card border border-grey-200">
        <EnvelopeSimpleOpen size={36} className="text-blue mb-4" aria-hidden="true" />
        <h1 className="text-xl font-bold text-text-primary">Supplier invitation</h1>
        <p className="mt-2 mb-5 text-sm text-text-secondary">Signed in as {user.email}.</p>
        {user.role === 'SUPPLIER' ? (
          <>
            {error && <p role="alert" className="mb-4 text-sm text-red">{error}</p>}
            <Button isLoading={submitting} onClick={openInvitation}>Open enquiry</Button>
            <Link to="/supplier" className="ml-4 text-sm text-blue">My enquiries</Link>
          </>
        ) : <p className="mb-4 text-sm text-text-secondary">Open this link with the invited supplier account.</p>}
        <button type="button" className="mt-5 block text-sm text-blue" onClick={logout}>Switch account</button>
      </section>
    </main>
  )
}
