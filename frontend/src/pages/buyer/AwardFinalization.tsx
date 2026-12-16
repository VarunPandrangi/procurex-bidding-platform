import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { finaliseAward, getBuyerRfq, getRankings, runSimulation } from '../../api/rfq.api'
import { useToast } from '../../store/toastStore'
import { AwardAllocation } from './detail/AwardAllocation'

export function AwardFinalization() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const client = useQueryClient()
  const { toast } = useToast()
  const rfq = useQuery({ queryKey: ['buyer-rfq', id], queryFn: () => getBuyerRfq(id) })
  const rankings = useQuery({ queryKey: ['rfq-rankings', id], queryFn: () => getRankings(id), enabled: rfq.data?.status === 'CLOSED' })

  if (rfq.isPending) return <p role="status">Loading enquiry…</p>
  const data = rfq.data
  if (!data || data.status !== 'CLOSED') return <p role="alert">Only a closed enquiry can be awarded.</p>
  const bidders = data.suppliers.filter((supplier) =>
    rankings.data?.total_rankings.some((offer) => offer.supplier_code === supplier.supplier_code))

  return (
    <main className="max-w-3xl mx-auto space-y-5">
      <Link to={`/buyer/rfqs/${id}`} className="text-sm text-blue">Back to {data.rfq_number}</Link>
      <h1 className="text-xl font-bold text-text-primary">Finalise award</h1>
      {rankings.isPending && <p role="status">Loading submitted offers…</p>}
      {rankings.isError && <p role="alert">Unable to load submitted offers.</p>}
      {rankings.isSuccess && (
        <AwardAllocation items={data.items} suppliers={bidders}
          simulate={(input) => runSimulation(id, input)} finalize={(input) => finaliseAward(id, input)} canFinalize
          onFinalized={() => {
            void client.invalidateQueries({ queryKey: ['buyer-rfq', id] })
            void client.invalidateQueries({ queryKey: ['buyer-rfqs'] })
            toast.success('Award recorded')
            navigate(`/buyer/rfqs/${id}`)
          }} />
      )}
    </main>
  )
}
