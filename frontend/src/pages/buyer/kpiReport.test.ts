import { expect, it } from 'vitest'
import { enquiryCsv, needsReview } from './kpiReport'

it('quotes titles, escapes formula prefixes and preserves missing and negative measurements', () => {
  const row = {
    id: '1', rfq_number: 'R10', title: ' =SUM(1,2) "sample"', status: 'AWARDED',
    created_at: '2026-01-01', awarded_at: '2026-01-02', accepted: 2, invited: 3,
    offers: 2, cycle_time_hours: 24, savings_pct: -3.5, price_convergence_cv: null,
  }
  expect(needsReview(row, 'over')).toBe(true)
  expect(needsReview({ ...row, savings_pct: null }, 'over')).toBe(false)
  expect(needsReview({ ...row, status: 'DRAFT', offers: 0 }, 'unanswered')).toBe(false)
  expect(needsReview({ ...row, status: 'ACTIVE', offers: 0 }, 'unanswered')).toBe(true)
  expect(needsReview({ ...row, status: 'CLOSED', offers: 1 }, 'single')).toBe(true)
  expect(needsReview({ ...row, status: 'CLOSED' }, 'pending')).toBe(true)
  const csv = enquiryCsv([row, { ...row, status: 'DRAFT', title: 'Paper' }])
  expect(csv).toContain(`"' =SUM(1,2) ""sample"""`)
  expect(csv).toContain(',2,3,2,24,-3.5,')
  expect(csv).toContain(',,,2,24,-3.5,')
})
