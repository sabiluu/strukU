import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getPeriodDatePrefix,
  summarizeRevenue,
  type PaymentMethod,
  type ReportPeriod,
  type RevenueSummary,
  type TopProductItem,
} from '@/domain';

export interface PeriodReport {
  period: ReportPeriod;
  datePrefix: string;
  revenue: RevenueSummary;
  topProducts: TopProductItem[];
}

export async function getPeriodReport(
  db: SQLiteDatabase,
  period: ReportPeriod,
  todayYmd: string,
): Promise<PeriodReport> {
  const datePrefix = getPeriodDatePrefix(period, todayYmd);
  const likePattern = `${datePrefix}%`;

  const [trxRows, paymentRows, retainedRow, topRows] = await Promise.all([
    db.getAllAsync<{
      total: number;
      source_type: 'sale' | 'service';
      status: 'completed' | 'voided';
    }>(
      `SELECT total, source_type, status
       FROM transactions
       WHERE payment_status = 'paid' AND date(created_at, 'localtime') LIKE ?`,
      likePattern,
    ),
    db.getAllAsync<{
      method: PaymentMethod;
      amount: number;
      status: 'completed' | 'voided';
    }>(
      `SELECT p.method, p.amount, t.status
       FROM payments p
       JOIN transactions t ON t.id = p.transaction_id
       WHERE date(t.created_at, 'localtime') LIKE ?`,
      likePattern,
    ),
    db.getFirstAsync<{ total: number | null }>(
      `SELECT SUM(dp_amount) AS total
       FROM service_orders
       WHERE status = 'cancelled' AND dp_disposition = 'retained'
         AND date(updated_at, 'localtime') LIKE ?`,
      likePattern,
    ),
    db.getAllAsync<{
      product_id: string;
      product_name: string;
      qty_sold: number;
      revenue: number;
    }>(
      `SELECT ti.product_id, ti.product_name,
              SUM(ti.qty) AS qty_sold,
              SUM(ti.total) AS revenue
       FROM transaction_items ti
       JOIN transactions t ON t.id = ti.transaction_id
       WHERE t.status = 'completed'
         AND t.payment_status = 'paid'
         AND date(t.created_at, 'localtime') LIKE ?
       GROUP BY ti.product_id, ti.product_name
       ORDER BY qty_sold DESC, revenue DESC
       LIMIT 10`,
      likePattern,
    ),
  ]);

  const revenue = summarizeRevenue(
    trxRows.map((r) => ({ total: r.total, sourceType: r.source_type, status: r.status })),
    paymentRows.map((p) => ({ method: p.method, amount: p.amount, transactionStatus: p.status })),
    retainedRow?.total ?? 0,
  );

  return {
    period,
    datePrefix,
    revenue,
    topProducts: topRows.map((r) => ({
      productId: r.product_id,
      productName: r.product_name,
      qtySold: r.qty_sold,
      revenue: r.revenue,
    })),
  };
}
