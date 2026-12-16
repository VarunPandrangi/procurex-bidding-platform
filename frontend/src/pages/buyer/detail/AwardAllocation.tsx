import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import type { AwardInput, RfqItem, SimulationInput, SimulationResult } from '../../../api/rfq.api'
import { requestError } from '../../../api/negotiation.api'
import { Button } from '../../../components/ui/Button'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { Select } from '../../../components/ui/Select'
import { formatCurrency } from '../../../utils/format'

interface AwardAllocationProps {
  items: RfqItem[]
  suppliers: { supplier_id: string; company_name: string; supplier_code: string }[]
  simulate: (input: SimulationInput) => Promise<SimulationResult>
  finalize: (input: AwardInput) => Promise<unknown>
  canFinalize: boolean
  onFinalized: () => void
}

export function AwardAllocation({ items, suppliers, simulate, finalize, canFinalize, onFinalized }: AwardAllocationProps) {
  const [mode, setMode] = useState<'single' | 'split'>('single')
  const [supplierId, setSupplierId] = useState('')
  const [itemSuppliers, setItemSuppliers] = useState<Record<string, string>>({})
  const [confirmation, setConfirmation] = useState(false)
  const [error, setError] = useState('')
  const preview = useMutation({ mutationFn: simulate, onError: (error) => setError(requestError(error, 'Unable to price this allocation.')) })
  const award = useMutation({ mutationFn: finalize,
    onSuccess: () => { setConfirmation(false); onFinalized() },
    onError: (error) => setError(requestError(error, 'Unable to record the award.')),
  })
  const options = suppliers.map((supplier) => ({ value: supplier.supplier_id, label: `${supplier.company_name} · ${supplier.supplier_code}` }))
  const complete = mode === 'single' ? !!supplierId : items.length > 0 && items.every((item) => itemSuppliers[item.id])

  function change(update: () => void) {
    update()
    preview.reset()
    setError('')
  }

  function simulateSelection() {
    setError('')
    const input: SimulationInput = mode === 'single'
      ? { mode: 'single_supplier', supplier_id: supplierId }
      : { mode: 'item_split', items: items.map((item) => ({ rfq_item_id: item.id, supplier_id: itemSuppliers[item.id] })) }
    preview.mutate(input)
  }

  async function confirmAward() {
    const allocation = new Map<string, string[]>()
    for (const item of items) {
      const id = itemSuppliers[item.id]
      if (id) allocation.set(id, [...(allocation.get(id) ?? []), item.id])
    }
    const allocations = mode === 'single' ? [{ supplier_id: supplierId }]
      : [...allocation].map(([supplier_id, item_ids]) => ({ supplier_id, item_ids }))
    setError('')
    try {
      await award.mutateAsync({ type: mode, allocations })
    } catch {
      setConfirmation(false)
    }
  }

  if (!suppliers.length) return <p className="text-sm text-text-secondary">An award preview requires at least one submitted offer.</p>

  return (
    <section className="rounded-lg border border-grey-200 bg-white p-5 space-y-4" aria-labelledby="award-allocation">
      <h2 id="award-allocation" className="text-lg font-semibold">Award allocation</h2>
      <Select label="Allocation method" value={mode} disabled={preview.isPending}
        options={[{ value: 'single', label: 'Single supplier' }, { value: 'split', label: 'Select a supplier per item' }]}
        onChange={(choice) => change(() => setMode(choice === 'split' ? 'split' : 'single'))} />
      {mode === 'single' ? (
        <Select label="Supplier for all items" options={options} value={supplierId}
          disabled={preview.isPending} onChange={(id) => change(() => setSupplierId(id))} />
      ) : items.map((item) => (
        <Select key={item.id} label={item.description} options={options} value={itemSuppliers[item.id]}
          disabled={preview.isPending} onChange={(id) => change(() => setItemSuppliers((current) => ({ ...current, [item.id]: id })))} />
      ))}
      <Button variant="secondary" disabled={!complete} isLoading={preview.isPending} onClick={simulateSelection}>Preview allocation</Button>
      {preview.data && (
        <div className="rounded-lg bg-bg-subtle p-4 space-y-3" aria-live="polite">
          <p className="font-semibold">Estimated cost {formatCurrency(preview.data.total_procurement_cost)}</p>
          <ul className="space-y-1 text-sm text-text-secondary">
            {preview.data.per_supplier_breakdown.map((offer) => (
              <li key={offer.supplier_code}>{offer.supplier_code} · {offer.items_awarded_count} item(s) · {formatCurrency(offer.subtotal)}</li>
            ))}
          </ul>
          {canFinalize && <Button onClick={() => setConfirmation(true)} variant="danger">Finalise award</Button>}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red">{error}</p>}
      <ConfirmDialog isOpen={confirmation} title="Confirm award"
        message="Record this allocation and its supplier selection in the audit trail?"
        detail="The award is final once recorded." confirmLabel="Record final award" confirmVariant="danger"
        onConfirm={confirmAward} onCancel={() => setConfirmation(false)} />
    </section>
  )
}
