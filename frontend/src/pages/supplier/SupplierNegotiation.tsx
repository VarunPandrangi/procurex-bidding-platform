import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getNegotiationBidStatus, getSupplierNegotiation, getSupplierNegotiationRanking, requestError, saveNegotiationBid } from '../../api/negotiation.api'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { RankDisplayWidget } from '../../components/ui/RankDisplayWidget'
import { useWebSocket } from '../../hooks/useWebSocket'
import { formatCurrency, formatDateTime } from '../../utils/format'

export function SupplierNegotiation() {
  const { id = '' } = useParams()
  const client = useQueryClient()
  const [error, setError] = useState('')
  const [prices, setPrices] = useState<Record<string, string>>({})
  const queryKey = ['supplier-negotiation', id]
  const detail = useQuery({
    queryKey, queryFn: () => getSupplierNegotiation(id),
    refetchInterval: (query) => ['DRAFT', 'ACTIVE'].includes(query.state.data?.status ?? '') ? 5000 : false,
  })
  const status = useQuery({
    queryKey: [...queryKey, 'bid'], queryFn: () => getNegotiationBidStatus(id), enabled: !!detail.data,
    refetchInterval: (query) => (query.state.data?.seconds_until_next_revision ?? 0) > 0 ? 1000 : false,
  })
  const rank = useQuery({
    queryKey: [...queryKey, 'ranking'], queryFn: () => getSupplierNegotiationRanking(id), enabled: !!status.data?.has_bid,
  })
  const refresh = () => { void client.invalidateQueries({ queryKey }) }
  useWebSocket({ rfqId: id, negotiation: true, enabled: !!detail.data, onRankingUpdate: refresh,
    onDeadlineExtended: refresh, onClosed: refresh, onReconnect: refresh })
  const save = useMutation({
    mutationFn: (items: { rfq_item_id: string; unit_price: number }[]) => saveNegotiationBid(id, !!status.data?.has_bid, items),
    onSuccess: async () => { setPrices({}); await client.invalidateQueries({ queryKey }) },
    onError: (error) => setError(requestError(error, 'Unable to submit your offer.')),
  })

  if (detail.isPending) return <p role="status">Loading negotiation round…</p>
  if (!detail.data) return <p role="alert">This negotiation is unavailable. <Link to="/supplier" className="text-blue">Back to my enquiries</Link></p>

  const round = detail.data
  const now = Date.now()
  const open = ['DRAFT', 'ACTIVE'].includes(round.status)
    && Date.parse(round.bid_open_at) <= now && now < Date.parse(round.bid_close_at)
  const current = status.data
  const existing = new Map(rank.data?.own_items.map((item) => [item.rfq_item_id, item.unit_price]))
  const editable = open && current && (!current.has_bid || (current.revisions_remaining > 0 && current.seconds_until_next_revision === 0))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editable || save.isPending) return
    const data = new FormData(event.currentTarget)
    setError('')
    save.mutate(round.items.map((item) => ({ rfq_item_id: item.id, unit_price: Number(data.get(item.id)) })))
  }

  return (
    <main className="mx-auto max-w-3xl space-y-5">
      <Link to={`/supplier/rfqs/${round.parent_rfq_id}`} className="text-sm text-blue">Original enquiry and commercial terms</Link>
      <header className="space-y-2 p-5 rounded-lg border border-grey-200 bg-white">
        <Badge variant={open ? 'ACTIVE' : round.status}>{open ? 'Open for bids' : round.status === 'DRAFT' ? 'Scheduled' : round.status}</Badge>
        <h1 className="text-2xl font-bold text-text-primary">Negotiation round</h1>
        <p className="text-sm text-text-secondary">Bidding {formatDateTime(round.bid_open_at)} – {formatDateTime(round.bid_close_at)}</p>
      </header>
      {status.isError && <p role="alert">Your bid status could not be loaded. <button className="text-blue" onClick={refresh}>Retry</button></p>}
      {current?.has_bid && rank.data && (
        <RankDisplayWidget rankColor={rank.data.rank_color} proximityLabel={rank.data.proximity_label}
          maxRevisions={round.max_revisions} revisionsRemaining={current.revisions_remaining}
          coolingSecondsRemaining={current.seconds_until_next_revision} />
      )}
      <form className="rounded-lg border border-grey-200 bg-white p-5 space-y-4" onSubmit={submit}>
        <h2 className="text-lg font-semibold">{current?.has_bid ? 'Your offer' : 'Line items'}</h2>
        <p className="text-sm text-text-secondary">Revisions require a minimum price change of {round.min_change_percent}% and a {round.cooling_time_minutes}-minute cooling period.</p>
        {round.items.map((item) => (
          <div key={item.id} className="grid gap-2 border-b border-grey-100 pb-3 sm:grid-cols-[1fr_12rem]">
            <div><h3 className="font-medium">{item.description}</h3><p className="text-sm text-text-secondary">{item.quantity} {item.uom} {item.specification && `· ${item.specification}`}</p></div>
            {editable ? (
              <Input label={`Unit price for ${item.description}`} name={item.id} type="number" step="0.0001" min="0.0001" required
                value={prices[item.id] ?? existing.get(item.id) ?? ''}
                onChange={(event) => setPrices((previous) => ({ ...previous, [item.id]: event.target.value }))} />
            ) : existing.has(item.id) && <p className="text-sm font-mono sm:text-right">{formatCurrency(existing.get(item.id)!)}</p>}
          </div>
        ))}
        {current?.latest_bid && <p className="text-sm text-text-secondary">Latest submitted total {formatCurrency(current.latest_bid.total_price)}.</p>}
        {error && <p role="alert" className="text-sm text-red">{error}</p>}
        {save.isSuccess && <p role="status" className="text-sm text-green">Offer recorded.</p>}
        {editable && <Button type="submit" isLoading={save.isPending}>{current.has_bid ? 'Submit revision' : 'Submit offer'}</Button>}
      </form>
    </main>
  )
}
