import { useState, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getBuyerRfq } from '../../api/rfq.api'
import { StepProgressIndicator } from '../../components/ui/StepProgressIndicator'
import { defaultFormData, type RfqFormData } from './rfqFormSchema'
import { StepItems } from './wizard/StepItems'
import { StepCommercialTerms } from './wizard/StepCommercialTerms'
import { StepBiddingRules } from './wizard/StepBiddingRules'
import { StepSuppliers } from './wizard/StepSuppliers'
import { StepReview } from './wizard/StepReview'

const STEPS = [
  { label: 'Items' },
  { label: 'Commercial Terms' },
  { label: 'Bidding Rules' },
  { label: 'Suppliers' },
  { label: 'Review' },
]

export function RfqCreate() {
  const { id } = useParams()
  const draft = useQuery({ queryKey: ['buyer-rfq', id], queryFn: () => getBuyerRfq(id!), enabled: !!id })
  if (!id) return <RfqWizard />
  if (draft.isPending) return <p role="status">Loading draft…</p>
  const rfq = draft.data
  if (!rfq || rfq.status !== 'DRAFT') return <p role="alert">Only a draft enquiry can be edited.</p>
  function formTime(value: string | null) {
    if (!value) return ''
    const date = new Date(value)
    return new Date(+date - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
  }
  const initialData: RfqFormData = {
    title: rfq.title,
    items: rfq.items.length ? rfq.items.map((item) => ({
      sl_no: item.sl_no, description: item.description, specification: item.specification ?? '',
      uom: item.uom, quantity: Number(item.quantity), last_price: item.last_price == null ? null : Number(item.last_price),
    })) : defaultFormData.items,
    payment_terms: rfq.payment_terms ?? '',
    freight_terms: rfq.freight_terms ?? '',
    taxes_duties: rfq.taxes_duties ?? '',
    warranty: rfq.warranty ?? '',
    packing_forwarding: rfq.packing_forwarding ?? '',
    special_conditions: rfq.special_conditions ?? '',
    delivery_lead_time_days: rfq.delivery_lead_time_days,
    offer_validity_days: rfq.offer_validity_days,
    bid_open_at: formTime(rfq.bid_open_at),
    bid_close_at: formTime(rfq.bid_close_at),
    max_revisions: rfq.max_revisions,
    min_change_percent: Number(rfq.min_change_percent),
    cooling_time_minutes: rfq.cooling_time_minutes,
    anti_snipe_window_minutes: rfq.anti_snipe_window_minutes,
    anti_snipe_extension_minutes: rfq.anti_snipe_extension_minutes,
    weight_price: Number(rfq.weight_price),
    weight_delivery: Number(rfq.weight_delivery),
    weight_payment: Number(rfq.weight_payment),
    supplier_ids: rfq.suppliers.map((supplier) => supplier.supplier_id),
  }
  return <RfqWizard key={id} id={id} initialData={initialData} />
}

function RfqWizard({ id, initialData = defaultFormData }: { id?: string; initialData?: RfqFormData }) {
  const [currentStep, setCurrentStep] = useState(0)
  const [completedSteps, setCompletedSteps] = useState<number[]>([])
  const [data, setData] = useState<RfqFormData>(initialData)

  const handleChange = useCallback((partial: Partial<RfqFormData>) => {
    setData((prev) => ({ ...prev, ...partial }))
  }, [])

  const handleNext = useCallback(() => {
    setCompletedSteps((prev) => prev.includes(currentStep) ? prev : [...prev, currentStep])
    setCurrentStep((prev) => Math.min(prev + 1, STEPS.length - 1))
  }, [currentStep])

  const handleBack = useCallback(() => {
    setCurrentStep((prev) => Math.max(prev - 1, 0))
  }, [])

  return (
    <div>
      <h1 className="text-xl font-bold text-text-primary tracking-tight mb-4">{id ? 'Edit draft enquiry' : 'New Enquiry'}</h1>

      <StepProgressIndicator
        steps={STEPS}
        currentStep={currentStep}
        completedSteps={completedSteps}
      />

      <div className="mt-6">
        {currentStep === 0 && (
          <StepItems data={data} onChange={handleChange} onNext={handleNext} />
        )}
        {currentStep === 1 && (
          <StepCommercialTerms data={data} onChange={handleChange} onNext={handleNext} onBack={handleBack} />
        )}
        {currentStep === 2 && (
          <StepBiddingRules data={data} onChange={handleChange} onNext={handleNext} onBack={handleBack} />
        )}
        {currentStep === 3 && (
          <StepSuppliers data={data} onChange={handleChange} onNext={handleNext} onBack={handleBack} />
        )}
        {currentStep === 4 && (
          <StepReview id={id} data={data} onBack={handleBack} />
        )}
      </div>
    </div>
  )
}
