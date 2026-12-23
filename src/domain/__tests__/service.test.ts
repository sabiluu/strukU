import {
  buildWhatsAppReadyUrl,
  calculateServiceSettlement,
  canTransitionServiceStatus,
  formatServiceReceiptText,
  normalizeIndonesianPhone,
  validateServiceOrderInput,
} from '../service';

describe('canTransitionServiceStatus', () => {
  it('mengizinkan alur normal dan pembatalan sebelum diambil', () => {
    expect(canTransitionServiceStatus('received', 'in_progress')).toBe(true);
    expect(canTransitionServiceStatus('in_progress', 'ready')).toBe(true);
    expect(canTransitionServiceStatus('ready', 'picked_up')).toBe(true);
    expect(canTransitionServiceStatus('received', 'cancelled')).toBe(true);
    expect(canTransitionServiceStatus('ready', 'cancelled')).toBe(true);
  });

  it('melarang perubahan setelah diambil atau dibatalkan', () => {
    expect(canTransitionServiceStatus('picked_up', 'cancelled')).toBe(false);
    expect(canTransitionServiceStatus('cancelled', 'in_progress')).toBe(false);
    expect(canTransitionServiceStatus('received', 'picked_up')).toBe(false);
  });
});

describe('calculateServiceSettlement', () => {
  it('mengurangi total biaya jasa + sparepart dengan DP', () => {
    expect(calculateServiceSettlement(150_000, 200_000, 100_000)).toEqual({
      grossTotal: 350_000,
      dpApplied: 100_000,
      remainingToPay: 250_000,
      refundDue: 0,
    });
  });

  it('menghitung kelebihan DP jika DP lebih besar dari total akhir', () => {
    expect(calculateServiceSettlement(50_000, 0, 100_000)).toEqual({
      grossTotal: 50_000,
      dpApplied: 50_000,
      remainingToPay: 0,
      refundDue: 50_000,
    });
  });
});

describe('validateServiceOrderInput', () => {
  const valid = {
    customerName: 'Andi',
    customerWhatsapp: '08123456789',
    deviceType: 'Laptop Asus',
    complaint: 'Tidak mau nyala',
    accessories: 'Charger, Tas',
    estimatedCost: 250_000,
    dpAmount: 50_000,
  };

  it('menerima input valid dan menolak field wajib kosong', () => {
    expect(validateServiceOrderInput(valid)).toBeNull();
    expect(validateServiceOrderInput({ ...valid, customerName: '' })).not.toBeNull();
    expect(validateServiceOrderInput({ ...valid, deviceType: ' ' })).not.toBeNull();
    expect(validateServiceOrderInput({ ...valid, dpAmount: -1 })).not.toBeNull();
  });
});

describe('WhatsApp & tanda terima service', () => {
  it('menormalisasi nomor HP Indonesia ke 62', () => {
    expect(normalizeIndonesianPhone('0812-3456-789')).toBe('628123456789');
    expect(normalizeIndonesianPhone('+62 812 000')).toBe('62812000');
  });

  it('membuat URL wa.me dan tanda terima 58 mm', () => {
    const url = buildWhatsAppReadyUrl({
      phone: '08123456789',
      storeName: 'Toko Maju',
      serviceNumber: 'SRV-20261223-001',
      customerName: 'Andi',
      deviceType: 'Laptop Asus',
    });
    expect(url).toContain('https://wa.me/628123456789?text=');

    const receipt = formatServiceReceiptText(
      {
        storeName: 'Toko Maju',
        storeAddress: 'Jl. Merdeka 10',
        storeWhatsapp: '08123456789',
        serviceNumber: 'SRV-20261223-001',
        dateTimeLabel: '23/12/2026 13:30',
        customerName: 'Andi',
        customerWhatsapp: '08123456789',
        deviceType: 'Laptop Asus',
        complaint: 'Layar berkedip',
        accessories: 'Charger',
        estimatedCost: 250_000,
        dpAmount: 50_000,
      },
      58,
    );
    expect(receipt).toContain('TANDA TERIMA SERVICE');
    expect(receipt).toContain('SRV-20261223-001');
    for (const line of receipt.split('\n')) {
      expect(line.length).toBeLessThanOrEqual(32);
    }
  });
});
