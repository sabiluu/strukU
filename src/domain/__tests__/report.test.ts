import {
  BACKUP_REMINDER_DAYS,
  getPeriodDatePrefix,
  isBackupOverdue,
  summarizeRevenue,
} from '../report';

describe('summarizeRevenue', () => {
  it('memisahkan omzet penjualan vs service dan mengabaikan transaksi void (PRD F11.2, F11.5)', () => {
    const summary = summarizeRevenue(
      [
        { total: 100_000, sourceType: 'sale', status: 'completed' },
        { total: 250_000, sourceType: 'service', status: 'completed' },
        { total: 500_000, sourceType: 'sale', status: 'voided' },
      ],
      [
        { method: 'cash', amount: 150_000, transactionStatus: 'completed' },
        { method: 'transfer', amount: 200_000, transactionStatus: 'completed' },
        { method: 'qris', amount: 500_000, transactionStatus: 'voided' },
      ],
      50_000,
    );

    expect(summary).toEqual({
      totalRevenue: 400_000,
      salesRevenue: 100_000,
      serviceRevenue: 250_000,
      retainedDpRevenue: 50_000,
      transactionCount: 2,
      byMethod: {
        cash: 150_000,
        transfer: 200_000,
        qris: 0,
      },
    });
  });
});

describe('getPeriodDatePrefix & isBackupOverdue', () => {
  it('menghasilkan prefix harian dan bulanan', () => {
    expect(getPeriodDatePrefix('daily', '2026-12-23')).toBe('2026-12-23');
    expect(getPeriodDatePrefix('monthly', '2026-12-23')).toBe('2026-12');
  });

  it('mengingatkan backup jika belum pernah atau >= 7 hari (PRD F12.4)', () => {
    const now = Date.parse('2026-12-23T12:00:00.000Z');
    const sixDaysAgo = new Date(now - (BACKUP_REMINDER_DAYS - 1) * 86_400_000).toISOString();
    const sevenDaysAgo = new Date(now - BACKUP_REMINDER_DAYS * 86_400_000).toISOString();

    expect(isBackupOverdue(null, now)).toBe(true);
    expect(isBackupOverdue(sixDaysAgo, now)).toBe(false);
    expect(isBackupOverdue(sevenDaysAgo, now)).toBe(true);
  });
});
