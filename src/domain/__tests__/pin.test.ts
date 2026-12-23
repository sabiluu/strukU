import {
  getLockoutRemainingSeconds,
  hashPin,
  IDLE_LOCK_MS,
  INITIAL_PIN_LOCK_STATE,
  isValidPinFormat,
  PIN_LOCKOUT_MS,
  recordFailedPinAttempt,
  shouldAutoLock,
  verifyPinHash,
} from '../pin';

const fakeDigest = async (input: string) => `digest:${input.length}:${input}`;

describe('isValidPinFormat', () => {
  it('hanya menerima tepat 6 digit angka', () => {
    expect(isValidPinFormat('123456')).toBe(true);
    expect(isValidPinFormat('000000')).toBe(true);
    expect(isValidPinFormat('12345')).toBe(false);
    expect(isValidPinFormat('1234567')).toBe(false);
    expect(isValidPinFormat('12345a')).toBe(false);
  });
});

describe('hashPin & verifyPinHash', () => {
  it('memverifikasi PIN yang benar dan menolak yang salah', async () => {
    const stored = await hashPin('482910', 'salt123', fakeDigest);
    expect(stored.startsWith('salt123:')).toBe(true);
    expect(await verifyPinHash('482910', stored, fakeDigest)).toBe(true);
    expect(await verifyPinHash('482911', stored, fakeDigest)).toBe(false);
    expect(await verifyPinHash('123', stored, fakeDigest)).toBe(false);
  });

  it('menolak PIN tidak valid saat hash dan hash rusak saat verifikasi', async () => {
    await expect(hashPin('123', 'salt', fakeDigest)).rejects.toThrow(RangeError);
    expect(await verifyPinHash('123456', 'tanpa-separator', fakeDigest)).toBe(false);
  });
});

describe('lockout & idle lock', () => {
  it('mengunci 30 detik setelah 5 kali salah berturut-turut', () => {
    let state = INITIAL_PIN_LOCK_STATE;
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i += 1) {
      state = recordFailedPinAttempt(state, t0);
      expect(getLockoutRemainingSeconds(state, t0)).toBe(0);
    }
    state = recordFailedPinAttempt(state, t0);
    expect(state.lockedUntilMs).toBe(t0 + PIN_LOCKOUT_MS);
    expect(getLockoutRemainingSeconds(state, t0)).toBe(30);
    expect(getLockoutRemainingSeconds(state, t0 + 15_500)).toBe(15);
    expect(getLockoutRemainingSeconds(state, t0 + PIN_LOCKOUT_MS)).toBe(0);
  });

  it('kunci otomatis setelah 5 menit di background', () => {
    expect(shouldAutoLock(null, 1_000_000)).toBe(false);
    expect(shouldAutoLock(1_000_000, 1_000_000 + IDLE_LOCK_MS - 1)).toBe(false);
    expect(shouldAutoLock(1_000_000, 1_000_000 + IDLE_LOCK_MS)).toBe(true);
  });
});
