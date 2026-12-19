import type { BuyerKpiData } from '../../api/rfq.api'

type Row = BuyerKpiData['enquiries'][number]

export const reviewLabels = {
  all: 'All enquiries',
  unanswered: 'No offers',
  single: 'Single offer',
  pending: 'Awaiting award',
  over: 'Above reference price',
}
export type Review = keyof typeof reviewLabels

export function needsReview(row: Row, review: Review) {
  switch (review) {
    case 'all': return true
    case 'unanswered': return ['ACTIVE', 'CLOSED'].includes(row.status) && row.offers === 0
    case 'single': return ['ACTIVE', 'CLOSED'].includes(row.status) && row.offers === 1
    case 'pending': return row.status === 'CLOSED' && row.offers > 0
    case 'over': return row.status === 'AWARDED' && row.savings_pct != null && row.savings_pct < 0
  }
}

function cell(value: string | number | null) {
  if (value == null) return ''
  if (typeof value === 'number') return String(value)
  // Keep user-entered titles literal when a spreadsheet opens the report.
  const literal = /^\s*[=+@-]|^[\r\n\t]/.test(value) ? "'" + value : value
  return '"' + literal.replace(/"/g, '""') + '"'
}

export function enquiryCsv(rows: Row[]) {
  const header = 'Enquiry,Title,Status,Created UTC,Awarded UTC,Accepted,Invited,Offers,Cycle hours,Savings %,Price spread %'
  return [header, ...rows.map(row => [
    row.rfq_number, row.title, row.status, row.created_at, row.awarded_at,
    row.status === 'DRAFT' ? null : row.accepted, row.status === 'DRAFT' ? null : row.invited,
    row.offers, row.cycle_time_hours, row.savings_pct, row.price_convergence_cv,
  ].map(cell).join(','))].join('\r\n')
}

export function downloadReport(rows: Row[], from: string, to: string) {
  const blob = new Blob(['\uFEFF', enquiryCsv(rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `enquiries-${from || 'start'}-${to || 'latest'}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
