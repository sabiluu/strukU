import type { PaymentMethod } from './cart';
import type { Rupiah } from './money';

/**
 * Agregasi laporan omzet, metode pembayaran, produk terlaris, dan pengingat cadangan (PRD F11, F12.4).
 */

export type ReportPeriod = 'daily' | 'monthly';

export interface RevenueSummary {
  totalRevenue: Rupiah;
  salesRevenue: Rupiah;
  serviceRevenue: Rupiah;
  retainedDpRevenue: Rupiah;
  transactionCount: number;
  byMethod: Record<PaymentMethod, Rupiah>;
}

export interface TopProductItem {
  productId: string;
  productName: string;
  qtySold: number;
  revenue: Rupiah;
}

export interface TransactionForReport {
  total: Rupiah;
  sourceType: 'sale' | 'service';
  status: 'completed' | 'voided';
}

export interface PaymentForReport {
  method: PaymentMethod;
  amount: Rupiah;
  transactionStatus: 'completed' | 'voided';
}

export function summarizeRevenue(
  transactions: readonly TransactionForReport[],
  payments: readonly PaymentForReport[],
  retainedDpRevenue: Rupiah = 0,
): RevenueSummary {
  let salesRevenue = 0;
  let serviceRevenue = 0;
  let transactionCount = 0;

  for (const t of transactions) {
    if (t.status === 'voided') continue;
    transactionCount += 1;
    if (t.sourceType === 'service') {
      serviceRevenue += t.total;
    } else {
      salesRevenue += t.total;
    }
  }

  const byMethod: Record<PaymentMethod, Rupiah> = {
    cash: 0,
    transfer: 0,
    qris: 0,
  };
  for (const p of payments) {
    if (p.transactionStatus === 'voided') continue;
    byMethod[p.method] += p.amount;
  }

  return {
    totalRevenue: salesRevenue + serviceRevenue + retainedDpRevenue,
    salesRevenue,
    serviceRevenue,
    retainedDpRevenue,
    transactionCount,
    byMethod,
  };
}

/** Mengembalikan rentang ISO/prefix tanggal lokal untuk periode harian atau bulanan. */
export function getPeriodDatePrefix(period: ReportPeriod, todayYmd: string): string {
  return period === 'daily' ? todayYmd : todayYmd.slice(0, 7);
}

export const BACKUP_REMINDER_DAYS = 7;

/** Pengingat cadangan jika belum pernah dicadangkan atau lebih dari 7 hari (PRD F12.4). */
export function isBackupOverdue(lastBackupIso: string | null, nowMs: number): boolean {
  if (!lastBackupIso) return true;
  const lastMs = Date.parse(lastBackupIso);
  if (!Number.isFinite(lastMs)) return true;
  return nowMs - lastMs >= BACKUP_REMINDER_DAYS * 86_400_000;
}
