import {
  calculateSubscriptionExpiry,
  extendSubscriptionExpiry,
  formatDigitalLicenseMessage,
  getExpiryAlertLevel,
  parseLicenseKeyBatch,
  validateLicensePlanInput,
} from '../license';

describe('parseLicenseKeyBatch', () => {
  it('memisahkan per baris, menghapus kosong, dan mendeteksi duplikat case-insensitive', () => {
    const res = parseLicenseKeyBatch('KEY-001\n\n  key-002  \nkey-001\nKEY-003');
    expect(res.keys).toEqual(['KEY-001', 'key-002', 'KEY-003']);
    expect(res.duplicateInBatch).toEqual(['key-001']);
  });
});

describe('validateLicensePlanInput', () => {
  it('menerima paket sekali bayar dan langganan valid', () => {
    expect(
      validateLicensePlanInput({
        productId: 'sw-1',
        name: 'Lifetime',
        billingType: 'one_time',
        durationMonths: null,
        price: 500_000,
      }),
    ).toBeNull();
    expect(
      validateLicensePlanInput({
        productId: 'sw-1',
        name: 'Tahunan',
        billingType: 'subscription',
        durationMonths: 12,
        price: 250_000,
      }),
    ).toBeNull();
  });

  it('menolak langganan tanpa durasi valid', () => {
    expect(
      validateLicensePlanInput({
        productId: 'sw-1',
        name: 'Bulanan',
        billingType: 'subscription',
        durationMonths: 0,
        price: 50_000,
      }),
    ).not.toBeNull();
  });
});

describe('subscription expiry & alerts', () => {
  it('menghitung dan memperpanjang tanggal berakhir langganan', () => {
    expect(calculateSubscriptionExpiry('2026-12-23', 1)).toBe('2027-01-23');
    // Masih aktif → perpanjang dari tanggal berakhir saat ini
    expect(extendSubscriptionExpiry('2027-01-10', '2026-12-23', 1)).toBe('2027-02-10');
    // Sudah lewat → mulai dari hari ini
    expect(extendSubscriptionExpiry('2026-12-01', '2026-12-23', 1)).toBe('2027-01-23');
  });

  it('menentukan level pengingat H-7, H-1, dan expired (PRD F7.6)', () => {
    expect(getExpiryAlertLevel('2026-12-22', '2026-12-23')).toBe('expired');
    expect(getExpiryAlertLevel('2026-12-23', '2026-12-23')).toBe('due_1d');
    expect(getExpiryAlertLevel('2026-12-24', '2026-12-23')).toBe('due_1d');
    expect(getExpiryAlertLevel('2026-12-30', '2026-12-23')).toBe('due_7d');
    expect(getExpiryAlertLevel('2026-12-31', '2026-12-23')).toBe('ok');
    expect(getExpiryAlertLevel(null, '2026-12-23')).toBeNull();
  });
});

describe('formatDigitalLicenseMessage', () => {
  it('menyertakan kunci lisensi dan masa aktif', () => {
    const msg = formatDigitalLicenseMessage({
      storeName: 'Toko Maju',
      productName: 'Kasir Desktop',
      planName: 'Tahunan',
      licenseKey: 'ABCD-1234',
      customerName: 'Budi',
      expiresAt: '2027-12-23',
      transactionNumber: 'TRX-20261223-001',
    });
    expect(msg).toContain('ABCD-1234');
    expect(msg).toContain('2027-12-23');
    expect(msg).toContain('TRX-20261223-001');
  });
});
