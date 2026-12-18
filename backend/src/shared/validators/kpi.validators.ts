import { z } from 'zod';

// ── Weight configuration ──

export const updateWeightsSchema = z
  .object({
    weight_price: z.number().min(0).max(100),
    weight_delivery: z.number().min(0).max(100),
    weight_payment: z.number().min(0).max(100),
  })
  .refine(
    (data) => data.weight_price + data.weight_delivery + data.weight_payment === 100,
    {
      message: 'Weights must sum to 100',
      path: [],
    },
  );

export type UpdateWeightsInput = z.infer<typeof updateWeightsSchema>;

// ── KPI query parameters ──

const kpiDate = z.union([z.string().date(), z.string().datetime({ offset: true })]);
export const kpiQuerySchema = z.object({
  from: kpiDate.optional(),
  to: kpiDate.optional(),
}).refine(({ from, to }) => !from || !to ||
  Date.parse(from) <= Date.parse(to) + (to.length === 10 ? 86399999 : 0),
{ message: 'Start date must precede end date' });

export type KpiQueryInput = z.infer<typeof kpiQuerySchema>;
