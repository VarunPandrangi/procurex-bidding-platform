import { getDb } from '../../config/database';
import { AuditEventType } from '../../shared/types/enums';
import { calculateCV, calculateSavingsPct } from './kpi.service';

type Award = {
  negotiationId?: string;
  allocations?: Array<{ supplier_id: string; item_ids?: string[] }>;
};
const average = (values: Array<number | null>, decimals = 2) => {
  const measured = values.filter((value): value is number => value !== null);
  return measured.length
    ? Number((measured.reduce((sum, value) => sum + value, 0) / measured.length).toFixed(decimals))
    : null;
};

export async function getBuyerAnalytics(buyerId: string, from?: Date, until?: Date) {
  const db = getDb();
  const scope = db('rfqs').where('buyer_id', buyerId);
  if (from) scope.where('created_at', '>=', from);
  if (until) scope.where('created_at', '<', until);
  const rfqs = await scope
    .clone()
    .select('id', 'rfq_number', 'title', 'status', 'created_at')
    .orderBy('created_at', 'desc')
    .orderBy('id');
  const ids = scope.clone().select('id');
  const [participation, bids, events, prices] = await Promise.all([
    db('rfq_suppliers')
      .whereIn('rfq_id', ids)
      .groupBy('rfq_id')
      .select(
        'rfq_id',
        db.raw('count(*)::int as invited'),
        db.raw("count(*) filter (where status = 'ACCEPTED')::int as accepted"),
      ),
    db('bids')
      .whereIn('rfq_id', ids)
      .where('is_latest', true)
      .select('id', 'rfq_id', 'supplier_id', 'negotiation_id', 'total_price'),
    db('audit_log')
      .whereIn('rfq_id', ids)
      .whereIn('event_type', [
        AuditEventType.RFQ_PUBLISHED,
        AuditEventType.AWARD_FINALIZED,
        AuditEventType.NEGOTIATION_AWARDED,
      ])
      .select('rfq_id', 'event_type', 'created_at', 'event_data')
      .orderBy('created_at')
      .orderBy('id'),
    db('bid_items as line')
      .join('bids as b', 'b.id', 'line.bid_id')
      .join('rfq_items as item', 'item.id', 'line.rfq_item_id')
      .whereIn('b.rfq_id', ids)
      .where('b.is_latest', true)
      .where('item.last_price', '>', 0)
      .select(
        'line.bid_id',
        'line.rfq_item_id',
        'line.unit_price',
        'item.last_price',
        'item.quantity',
      ),
  ]);
  const group = <T>(rows: T[], key: (row: T) => string) => {
    const map = new Map<string, T[]>();
    for (const row of rows) {
      const id = key(row);
      if (!map.has(id)) map.set(id, []);
      map.get(id)!.push(row);
    }
    return map;
  };
  const eventsByRfq = group(events, (row) => row.rfq_id);
  const bidsByRfq = group(bids, (row) => row.rfq_id);
  const pricesByBid = group(prices, (row) => row.bid_id);
  const responseByRfq = new Map(participation.map((row) => [row.rfq_id, row]));
  const rows = rfqs.map((rfq) => {
    const history = eventsByRfq.get(rfq.id) ?? [];
    const published = history.find((event) => event.event_type === AuditEventType.RFQ_PUBLISHED);
    const award = history
      .filter((event) => event.event_type !== AuditEventType.RFQ_PUBLISHED)
      .at(-1);
    const allBids = bidsByRfq.get(rfq.id) ?? [];
    const initialBids = allBids.filter((bid) => bid.negotiation_id == null);
    const data = award?.event_data as Award | undefined;
    const allocated = new Map<
      string,
      { last_price: number; quantity: number; awarded_unit_price: number }
    >();
    for (const allocation of data?.allocations ?? []) {
      const bid = allBids.find(
        (candidate) =>
          candidate.supplier_id === allocation.supplier_id &&
          candidate.negotiation_id === (data?.negotiationId ?? null),
      );
      for (const price of pricesByBid.get(bid?.id) ?? []) {
        if (allocation.item_ids?.length && !allocation.item_ids.includes(price.rfq_item_id))
          continue;
        allocated.set(price.rfq_item_id, {
          last_price: Number(price.last_price),
          quantity: Number(price.quantity),
          awarded_unit_price: Number(price.unit_price),
        });
      }
    }
    const { invited, accepted } = responseByRfq.get(rfq.id) ?? { invited: 0, accepted: 0 };
    const hours =
      published && award
        ? (new Date(award.created_at).getTime() - new Date(published.created_at).getTime()) /
          3600000
        : null;
    // A follow-up award is recorded on its round. The parent can remain CLOSED.
    // Report the final outcome while preserving the source status for audit users.
    return {
      ...rfq,
      rfq_status: rfq.status,
      status: award ? 'AWARDED' : rfq.status,
      invited,
      accepted,
      offers: initialBids.length,
      awarded_at: award?.created_at ?? null,
      cycle_time_hours: hours !== null && hours >= 0 ? hours : null,
      savings_pct: calculateSavingsPct([...allocated.values()]),
      price_convergence_cv: ['CLOSED', 'AWARDED'].includes(rfq.status)
        ? calculateCV(initialBids.map((bid) => Number(bid.total_price)))
        : null,
    };
  });
  const live = rows.filter((row) => row.status !== 'DRAFT');
  const invited = live.reduce((sum, row) => sum + row.invited, 0);
  const accepted = live.reduce((sum, row) => sum + row.accepted, 0);
  return {
    cycle_time_hours: average(
      rows.map((row) => row.cycle_time_hours),
      6,
    ),
    savings_pct: average(rows.map((row) => row.savings_pct)),
    price_convergence_cv: average(rows.map((row) => row.price_convergence_cv)),
    participation_ratio_pct: invited ? Number(((100 * accepted) / invited).toFixed(2)) : null,
    invited,
    accepted,
    rfq_count: live.length,
    enquiries: rows,
  };
}
