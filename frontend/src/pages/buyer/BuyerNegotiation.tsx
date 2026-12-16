import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { awardNegotiation, closeNegotiation, getBuyerNegotiation, getNegotiationRankings, requestError, simulateNegotiation } from '../../api/negotiation.api'
import { AwardAllocation } from './detail/AwardAllocation'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { useWebSocket } from '../../hooks/useWebSocket'
import { formatCurrency, formatDateTime } from '../../utils/format'

export function BuyerNegotiation() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const [confirmClose, setConfirmClose] = useState(false)
  const [error, setError] = useState('')
  const queryKey = ['buyer-negotiation', id]
  const rankingsKey = ['negotiation-rankings', id]
  const round = useQuery({
    queryKey, queryFn: () => getBuyerNegotiation(id),
    refetchInterval: (query) => ['DRAFT', 'ACTIVE'].includes(query.state.data?.status ?? '') ? 10_000 : false,
  })
  const rankings = useQuery({ queryKey: rankingsKey, queryFn: () => getNegotiationRankings(id), enabled: !!round.data })
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey })
    void queryClient.invalidateQueries({ queryKey: rankingsKey })
  }
  const { isConnected } = useWebSocket({ rfqId: id, negotiation: true, enabled: !!round.data,
    onRankingUpdate: refresh, onDeadlineExtended: refresh, onClosed: refresh, onReconnect: refresh })
  const close = useMutation({ mutationFn: () => closeNegotiation(id), onSuccess: refresh })

  if (round.isPending) return <p role="status">Loading negotiation round…</p>
  if (!round.data) return <p role="alert">This negotiation could not be loaded. Return to your <Link to="/buyer/rfqs" className="text-blue">enquiries</Link>.</p>

  const data = round.data
  const active = data.status === 'ACTIVE' || (data.status === 'DRAFT' && Date.parse(data.bid_open_at) <= Date.now())
  const awaitingClose = data.status === 'DRAFT' || data.status === 'ACTIVE'
  const submitted = rankings.data?.total_rankings ?? []
  const bidders = data.suppliers.filter((supplier) => submitted.some((offer) => offer.supplier_code === supplier.supplier_code))
  return (
    <main className="space-y-5">
      <Link to={`/buyer/rfqs/${data.parent_rfq_id}`} className="text-sm text-blue">Back to enquiry</Link>
      <header className="flex flex-wrap justify-between gap-4 rounded-lg bg-white p-5 border border-grey-200">
        <div className="space-y-2">
          <Badge variant={active ? 'ACTIVE' : data.status}>{active ? 'Open for bids' : data.status === 'DRAFT' ? 'Scheduled' : data.status}</Badge>
          <h1 className="text-2xl font-bold text-text-primary">Negotiation round</h1>
          <p className="text-sm text-text-secondary">{formatDateTime(data.bid_open_at)} – {formatDateTime(data.bid_close_at)}</p>
        </div>
        {active && awaitingClose && <Button variant="secondary" onClick={() => setConfirmClose(true)}>Close negotiation</Button>}
      </header>
      {error && <p role="alert" className="text-sm text-red">{error}</p>}
      <section className="rounded-lg bg-white p-5 border border-grey-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Supplier offers</h2>
          {awaitingClose && <span className="text-sm text-text-secondary">{isConnected ? 'Live updates connected' : 'Connecting to live updates…'}</span>}
        </div>
        {rankings.isError && <p role="alert">Unable to load offer rankings.</p>}
        {rankings.isPending && <p role="status">Loading rankings…</p>}
        {!rankings.isPending && !rankings.isError && !submitted.length && <p className="text-sm text-text-secondary">No offers submitted yet.</p>}
        {submitted.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-bg-subtle text-left"><th scope="col" className="p-3">Rank</th><th scope="col" className="p-3">Supplier</th><th scope="col" className="p-3 text-right">Offer total</th></tr></thead>
              <tbody>{submitted.map((offer) => (
                <tr key={offer.supplier_code} className="border-b border-grey-100">
                  <td className="p-3">{offer.rank}</td>
                  <td className="p-3">{data.suppliers.find((supplier) => supplier.supplier_code === offer.supplier_code)?.company_name ?? offer.supplier_code}</td>
                  <td className="p-3 text-right font-mono">{formatCurrency(offer.total_price)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-text-secondary">{submitted.length} of {data.suppliers.length} invited suppliers bid.</p>
      </section>
      {data.status !== 'AWARDED' && (data.status === 'ACTIVE' || data.status === 'CLOSED') && (
        <AwardAllocation items={data.items} suppliers={bidders} simulate={(input) => simulateNegotiation(id, input)}
          finalize={(input) => awardNegotiation(id, input)} canFinalize={data.status === 'CLOSED'} onFinalized={refresh} />
      )}
      {data.status === 'AWARDED' && <p role="status" className="text-sm text-green">Award recorded in the enquiry audit log.</p>}
      <ConfirmDialog isOpen={confirmClose} title="Close this negotiation?"
        message="Suppliers will no longer be able to submit or revise bids."
        confirmLabel="Close bidding" confirmVariant="danger" onCancel={() => setConfirmClose(false)}
        onConfirm={async () => {
          setError('')
          try { await close.mutateAsync() } catch (failure) { setError(requestError(failure, 'Unable to close this round.')) }
          setConfirmClose(false)
        }} />
    </main>
  )
}
