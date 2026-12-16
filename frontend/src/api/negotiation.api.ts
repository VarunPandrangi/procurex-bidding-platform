import api from './axios'
import type { AwardInput, RankingResult, RfqItem, RfqSupplier, SimulationInput, SimulationResult } from './rfq.api'
import type { BidStatus, SupplierRanking } from './supplier.api'

export interface NegotiationSummary {
  id: string
  parent_rfq_id: string
  status: 'DRAFT' | 'ACTIVE' | 'CLOSED' | 'AWARDED'
  bid_open_at: string
  bid_close_at: string
  title: string
  rfq_number: string
}

interface NegotiationDetail extends Omit<NegotiationSummary, 'title' | 'rfq_number'> {
  items: RfqItem[]
  max_revisions: number
  min_change_percent: number
  cooling_time_minutes: number
}

interface BuyerNegotiation extends NegotiationDetail {
  suppliers: Pick<RfqSupplier, 'supplier_id' | 'supplier_code' | 'company_name'>[]
}

export interface CreateNegotiationInput {
  invited_supplier_ids: string[]
  bid_open_at: string
  bid_close_at: string
  max_revisions: number
  min_change_percent: number
  cooling_time_minutes: number
}

const buyerUrl = (id: string) => `/api/buyer/negotiations/${id}`
const supplierUrl = (id: string) => `/api/supplier/negotiations/${id}`

async function get<T>(url: string) {
  return (await api.get<{ data: T }>(url)).data.data
}

export const getBuyerNegotiations = (rfqId: string) =>
  get<NegotiationSummary[]>(`/api/buyer/rfqs/${rfqId}/negotiations`)
export const getSupplierNegotiations = () => get<NegotiationSummary[]>('/api/supplier/negotiations')
export const getBuyerNegotiation = (id: string) => get<BuyerNegotiation>(buyerUrl(id))
export const getNegotiationRankings = (id: string) => get<RankingResult>(buyerUrl(id) + '/rankings')
export const getSupplierNegotiation = (id: string) => get<NegotiationDetail>(supplierUrl(id))
export const getNegotiationBidStatus = (id: string) => get<BidStatus>(supplierUrl(id) + '/bid-status')
export const getSupplierNegotiationRanking = (id: string) =>
  get<SupplierRanking & { own_items: SupplierRanking['own_prices']; own_total_price: number }>(supplierUrl(id) + '/ranking')

export async function createNegotiation(rfqId: string, input: CreateNegotiationInput) {
  const { data } = await api.post<{ data: BuyerNegotiation }>(`/api/buyer/rfqs/${rfqId}/negotiation`, input)
  return data.data
}

export const closeNegotiation = (id: string) => api.post(buyerUrl(id) + '/close', { confirm: true })
export const awardNegotiation = (id: string, award: AwardInput) => api.post(buyerUrl(id) + '/award', award)

export async function simulateNegotiation(id: string, input: SimulationInput): Promise<SimulationResult> {
  const { data } = await api.post<{ data: SimulationResult }>(buyerUrl(id) + '/simulation', input)
  return data.data
}

export const saveNegotiationBid = (id: string, revision: boolean, items: { rfq_item_id: string; unit_price: number }[]) =>
  api.request({ url: supplierUrl(id) + '/bids', method: revision ? 'PUT' : 'POST', data: { items } })

export function requestError(error: unknown, message: string) {
  return (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? message
}
