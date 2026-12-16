import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { createNegotiation, getBuyerNegotiations, requestError } from '../../../api/negotiation.api'
import type { RfqDetail } from '../../../api/rfq.api'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { formatDateTime } from '../../../utils/format'

function localDatetime(time: number) {
  const date = new Date(time)
  return new Date(time - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function NegotiationRounds({ rfq }: { rfq: RfqDetail }) {
  const navigate = useNavigate()
  const [showForm, setShowForm] = useState(false)
  const [supplierIds, setSupplierIds] = useState<string[]>([])
  const [error, setError] = useState('')
  const eligible = rfq.suppliers.filter((supplier) => supplier.status === 'ACCEPTED')
  const rounds = useQuery({ queryKey: ['buyer-negotiations', rfq.id], queryFn: () => getBuyerNegotiations(rfq.id) })
  const create = useMutation({
    mutationFn: (input: Parameters<typeof createNegotiation>[1]) => createNegotiation(rfq.id, input),
    onSuccess: (round) => navigate(`/buyer/negotiations/${round.id}`),
    onError: (error) => setError(requestError(error, 'Unable to create the negotiation round.')),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const open = new Date(String(data.get('open')))
    const close = new Date(String(data.get('close')))
    if (!(+close > Math.max(+open, Date.now()))) {
      setError('The deadline must be after opening and in the future.')
      return
    }
    setError('')
    create.mutate({
      invited_supplier_ids: supplierIds,
      bid_open_at: open.toISOString(),
      bid_close_at: close.toISOString(),
      max_revisions: Number(data.get('max')),
      min_change_percent: Number(data.get('change')),
      cooling_time_minutes: Number(data.get('cooling')),
    })
  }

  return (
    <section className="space-y-4" aria-labelledby="negotiation-rounds">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="negotiation-rounds" className="text-lg font-semibold text-text-primary">Negotiation rounds</h2>
        {rfq.status === 'CLOSED' && eligible.length >= 2 &&
          <Button onClick={() => setShowForm((open) => !open)} variant="secondary">{showForm ? 'Cancel' : 'New negotiation round'}</Button>}
      </div>
      {rounds.isPending && <p role="status">Loading rounds…</p>}
      {rounds.isError && <p role="alert">Unable to load negotiation rounds.</p>}
      {rounds.data?.length === 0 && <p className="text-sm text-text-secondary">No negotiation rounds have been created for this enquiry.</p>}
      {rounds.data?.map((round) => (
        <Link key={round.id} to={`/buyer/negotiations/${round.id}`}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-grey-200 p-4 hover:border-blue">
          <span className="font-medium text-blue">Round opening {formatDateTime(round.bid_open_at)}</span>
          <Badge variant={round.status}>{round.status === 'DRAFT' ? 'Scheduled' : round.status}</Badge>
        </Link>
      ))}
      {rfq.status === 'CLOSED' && eligible.length < 2 &&
        <p className="text-sm text-text-secondary">A negotiation round needs at least two suppliers who accepted the original enquiry.</p>}
      {showForm && (
        <form onSubmit={submit} className="space-y-4 rounded-lg border border-grey-200 p-4 md:p-5">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold">Invite at least two suppliers</legend>
            {eligible.map((supplier) => (
              <label key={supplier.supplier_id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={supplierIds.includes(supplier.supplier_id)}
                  onChange={(event) => setSupplierIds((ids) => event.target.checked
                    ? [...ids, supplier.supplier_id] : ids.filter((id) => id !== supplier.supplier_id))} />
                {supplier.company_name} · {supplier.supplier_code}
              </label>
            ))}
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Bidding opens" name="open" type="datetime-local" defaultValue={localDatetime(Date.now())} required />
            <Input label="Bidding closes" name="close" type="datetime-local" defaultValue={localDatetime(Date.now() + 86_400_000)} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Revisions per supplier" name="max" type="number" min={1} max={100} defaultValue={rfq.max_revisions || 3} required />
            <Input label="Minimum price change (%)" name="change" type="number" min={0} max={100} step="0.01" defaultValue={rfq.min_change_percent} required />
            <Input label="Cooling time (minutes)" name="cooling" type="number" min={0} max={1440} defaultValue={rfq.cooling_time_minutes} required />
          </div>
          {error && <p role="alert" className="text-sm text-red">{error}</p>}
          <Button type="submit" disabled={supplierIds.length < 2} isLoading={create.isPending}>Create negotiation round</Button>
        </form>
      )}
    </section>
  )
}
