import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { useAuthStore } from '../../store/authStore'
import { downloadReport, needsReview, reviewLabels, type Review } from './kpiReport'
import { getBuyerKpis } from '../../api/rfq.api'

const dateOnly = (date: Date) => date.toISOString().slice(0, 10)
function range(days: number) {
  const now = new Date()
  return { from: dateOnly(new Date(now.getTime() - (days - 1) * 86400000)), to: dateOnly(now) }
}
const display = (value: number | null | undefined, unit = '') =>
  value == null ? '—' : `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })}${unit}`
const duration = (hours: number | null | undefined) => {
  if (hours == null) return '—'
  if (hours > 0 && hours < 1 / 3600) return '<1 s'
  if (hours < 1 / 60) return display(hours * 3600, ' s')
  return hours < 1 ? display(hours * 60, ' min') : display(hours, ' h')
}
const pageSize = 12

export function KpiDashboard() {
  const [dates, setDates] = useState(() => range(90))
  const [applied, setApplied] = useState(dates)
  const [review, setReview] = useState<Review>('all')
  const [requestedPage, setPage] = useState(0)
  const buyerId = useAuthStore(state => state.user?.id)
  const [metric, setMetric] = useState<'volume' | 'cycle'>('volume')
  const query = useQuery({
    queryKey: ['buyer-kpis', buyerId, applied],
    enabled: Boolean(buyerId),
    queryFn: () => getBuyerKpis({ from: applied.from || undefined, to: applied.to || undefined }),
  })
  const kpis = query.data
  const rows = kpis?.enquiries ?? []
  const matches = rows.filter(row => needsReview(row, review))
  const page = Math.min(requestedPage, Math.max(0, Math.ceil(matches.length / pageSize) - 1))
  const invalid = Boolean(dates.from && dates.to && dates.from > dates.to)
  const weeks = new Map<string, { count: number; hours: number }>()
  for (const row of rows) {
    if (metric === 'volume' && row.status === 'DRAFT') continue
    if (metric === 'cycle' && row.cycle_time_hours == null) continue
    const date = new Date(metric === 'cycle' ? row.awarded_at! : row.created_at)
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
    const week = dateOnly(date)
    const totals = weeks.get(week) ?? { count: 0, hours: 0 }
    weeks.set(week, { count: totals.count + 1, hours: totals.hours + (row.cycle_time_hours ?? 0) })
  }
  const shortCycles = metric === 'cycle' && [...weeks.values()].every(t => t.hours / t.count < 1)
  const trend = [...weeks].sort(([a], [b]) => a.localeCompare(b)).map(([week, total]) => ({
    week, value: metric === 'volume' ? total.count : (total.hours / total.count) * (shortCycles ? 60 : 1),
  }))
  const published = rows.filter(row => row.status !== 'DRAFT')
  const withOffers = published.filter(row => row.offers > 0).length
  const awarded = published.filter(row => row.status === 'AWARDED').length
  const cards = [
    ['Published enquiries', display(kpis?.rfq_count), 'Includes active, closed and awarded enquiries'],
    ['Supplier acceptance', display(kpis?.participation_ratio_pct, '%'), kpis ? `${kpis.accepted} accepted of ${kpis.invited} invitations` : 'Across published enquiries'],
    ['Award cycle time', duration(kpis?.cycle_time_hours), 'Average time from publication to award'],
    ['Savings at award', display(kpis?.savings_pct, '%'), 'Average against recorded reference prices'],
    ['Price spread', display(kpis?.price_convergence_cv, '%'), 'Average variation across comparable closed RFQs'],
  ]
  function apply(next: typeof dates) {
    setApplied(next)
    setPage(0)
  }

  return (
    <div className="space-y-6 min-w-0">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-text-primary">Procurement analytics</h1>
        <p className="mt-1 text-sm text-text-secondary">Track enquiry throughput, supplier response, and award outcomes. Dates filter enquiry creation in UTC.</p>
      </header>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); if (!invalid) apply(dates) }}>
        {(['from', 'to'] as const).map(key => (
          <label key={key} className="grid gap-1 text-sm text-text-secondary">
            {key === 'from' ? 'From' : 'Through'}
            <input type="date" value={dates[key]} onChange={event => setDates({ ...dates, [key]: event.target.value })}
              className="rounded border border-grey-200 bg-white px-3 py-2 text-text-primary" />
          </label>
        ))}
        <button disabled={invalid} className="rounded bg-blue px-4 py-2 text-sm text-white disabled:opacity-50">Apply dates</button>
        {[30, 90, 365].map(days => (
          <button key={days} type="button" onClick={() => { const next = range(days); setDates(next); apply(next) }}
            className="rounded border border-grey-200 px-3 py-2 text-sm">Last {days} days</button>
        ))}
      </form>
      {invalid && <p role="alert">Start date must be on or before the end date.</p>}
      {query.isPending ? <p role="status">Loading procurement analytics…</p> : query.isError ? (
        <div role="alert">Analytics could not load. <button className="text-blue underline" onClick={() => void query.refetch()}>Try again</button></div>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 xl:grid-cols-5">
            {cards.map(([label, value, detail]) => (
              <div key={label} className="break-words border-t-2 border-blue bg-white p-3 last:col-span-2 xl:last:col-span-1">
                <dt className="text-sm font-semibold text-text-secondary">{label}</dt>
                <dd className="my-2 text-2xl font-bold tabular-nums">{value}</dd>
                <dd className="text-xs text-text-secondary">{detail}</dd>
              </div>
            ))}
          </dl>
          <section className="min-w-0 rounded-lg border border-grey-200 bg-white p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold">Weekly activity</h2>
              <label className="flex max-w-full flex-wrap items-center gap-2 text-sm">Metric <select value={metric} onChange={event => setMetric(event.target.value === 'cycle' ? 'cycle' : 'volume')}
                className="max-w-full rounded border border-grey-200 px-2 py-1">
                <option value="volume">Enquiries by creation week</option><option value="cycle">Cycle time by award week</option>
              </select></label>
            </div>
            {trend.length === 1 ? (
              <div className="space-y-4">
                <p className="text-sm text-text-secondary">
                  Week of {trend[0].week} · {metric === 'volume'
                    ? `${trend[0].value} published ${trend[0].value === 1 ? 'enquiry' : 'enquiries'}`
                    : `Average award time ${duration(trend[0].value / (shortCycles ? 60 : 1))}`}
                </p>
                <dl className="grid gap-4 sm:grid-cols-3" aria-label="Outcomes across the selected period">
                  {([['Published', published.length], ['Received offers', withOffers], ['Awarded', awarded]] as const)
                    .map(([label, count]) => (
                      <div key={label}>
                        <dt className="text-sm">{label}</dt>
                        <dd className="mt-1 text-xl font-semibold">{count} <span className="text-sm font-normal text-text-secondary">of {published.length}</span></dd>
                        <div aria-hidden="true" className="mt-2 h-1 bg-grey-200">
                          <div className="h-full bg-blue" style={{ width: `${100 * count / Math.max(published.length, 1)}%` }} />
                        </div>
                      </div>
                    ))}
                </dl>
                <p className="text-xs text-text-secondary">Outcomes cover the full date range. Weekly trends appear once two weeks have data.</p>
              </div>
            ) : trend.length ? (
              <ResponsiveContainer width="100%" height={260}>
                <ComposedChart data={trend}>
                  <CartesianGrid vertical={false} stroke="#e8edf2" />
                  <XAxis dataKey="week" tickFormatter={value => value.slice(5)} tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={metric === 'cycle'} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={value => metric === 'cycle' ? duration(Number(value) / (shortCycles ? 60 : 1)) : String(value)} labelFormatter={week => `Week of ${week}`} />
                  {metric === 'volume'
                    ? <Bar maxBarSize={56} dataKey="value" name="Enquiries" fill="#23619a" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                    : <Line dataKey="value" name={shortCycles ? 'Average minutes' : 'Average hours'} stroke="#23619a" strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />}
                </ComposedChart>
              </ResponsiveContainer>
            ) : <p className="py-8 text-sm text-text-secondary">{metric === 'cycle' ? 'Cycle time needs a recorded publication and award.' : 'No published enquiries were created in this period.'}</p>}
          </section>
          <section className="rounded-lg border border-grey-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
              <h2 className="font-semibold">Enquiry breakdown <span className="font-normal text-text-secondary">({matches.length} of {rows.length})</span></h2>
              <button type="button" disabled={!matches.length} className="text-sm font-semibold text-blue disabled:opacity-40"
                onClick={() => downloadReport(matches, applied.from, applied.to)}>Export matching rows as CSV</button>
            </div>
            <div role="group" aria-label="Filter enquiry table" className="flex flex-wrap gap-2 px-5 pb-4">
              {(Object.keys(reviewLabels) as Review[]).map(key => (
                <button key={key} type="button" aria-pressed={review === key}
                  className={`rounded px-3 py-2 text-sm ${review === key ? 'bg-blue text-white' : 'bg-bg-subtle text-text-primary'}`}
                  onClick={() => { setReview(key); setPage(0) }}>
                  {reviewLabels[key]} · {rows.filter(row => needsReview(row, key)).length}
                </button>
              ))}
            </div>
            {matches.length ? <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-bg-subtle"><tr>
                    {['Enquiry', 'Status', 'Accepted / invited', 'Offers', 'Cycle time', 'Savings', 'Price spread'].map(label =>
                      <th key={label} scope="col" className="whitespace-nowrap px-4 py-3">{label}</th>)}
                  </tr></thead>
                  <tbody>
                    {matches.slice(page * pageSize, (page + 1) * pageSize).map(row => (
                      <tr key={row.id} className="border-t border-grey-200">
                        <td className="px-4 py-3"><Link className="text-blue underline" to={`/buyer/rfqs/${row.id}`}>{row.rfq_number}</Link>
                          <div>{row.title}</div><time className="text-xs text-text-secondary" dateTime={row.created_at}>{row.created_at.slice(0, 10)}</time></td>
                        <td className="px-4 py-3">{row.status}</td>
                        <td className="px-4 py-3">{row.status === 'DRAFT' ? '—' : `${row.accepted} / ${row.invited}`}</td>
                        <td className="px-4 py-3">{row.offers}</td>
                        <td className="px-4 py-3">{duration(row.cycle_time_hours)}</td>
                        <td className="px-4 py-3">{display(row.savings_pct, '%')}</td>
                        <td className="px-4 py-3">{display(row.price_convergence_cv, '%')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-end gap-4 p-4 text-sm">
                <button disabled={page === 0} onClick={() => setPage(page - 1)} className="text-blue disabled:opacity-40">Previous</button>
                <span>{page + 1} / {Math.ceil(matches.length / pageSize)}</span>
                <button disabled={(page + 1) * pageSize >= matches.length} onClick={() => setPage(page + 1)} className="text-blue disabled:opacity-40">Next</button>
              </div>
            </> : <p className="px-5 pb-5 text-sm text-text-secondary">No enquiries match this filter and date range.</p>}
          </section>
        </>
      )}
    </div>
  )
}
