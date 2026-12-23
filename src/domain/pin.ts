/**
 * Aturan keamanan PIN (PRD F1.1):
 * - 6 digit angka.
 * - 5× salah berturut-turut → terkunci sementara 30 detik.
 * - Kunci otomatis setelah 5 menit tidak aktif di background.
 */

export const PIN_LENGTH = 6;
export const MAX_PIN_ATTEMPTS = 5;
export const PIN_LOCKOUT_MS = 30_000;
export const IDLE_LOCK_MS = 5 * 60_000;

export interface PinLockState {
  failedAttempts: number;
  lockedUntilMs: number | null;
}

export const INITIAL_PIN_LOCK_STATE: PinLockState = {
  failedAttempts: 0,
  lockedUntilMs: null,
};

export function isValidPinFormat(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

/** Sisa waktu jeda dalam detik (0 jika tidak sedang dikunci). */
export function getLockoutRemainingSeconds(state: PinLockState, nowMs: number): number {
  if (state.lockedUntilMs === null || nowMs >= state.lockedUntilMs) return 0;
  return Math.ceil((state.lockedUntilMs - nowMs) / 1000);
}

export function recordFailedPinAttempt(state: PinLockState, nowMs: number): PinLockState {
  const next = state.failedAttempts + 1;
  if (next >= MAX_PIN_ATTEMPTS) {
    return {
      failedAttempts: 0,
      lockedUntilMs: nowMs + PIN_LOCKOUT_MS,
    };
  }
  return {
    failedAttempts: next,
    lockedUntilMs: null,
  };
}

export function shouldAutoLock(backgroundedAtMs: number | null, nowMs: number): boolean {
  if (backgroundedAtMs === null) return false;
  return nowMs - backgroundedAtMs >= IDLE_LOCK_MS;
}

export type DigestFn = (input: string) => Promise<string>;

/** Membuat hash PIN dengan salt (format `salt:digest`). */
export async function hashPin(pin: string, salt: string, digest: DigestFn): Promise<string> {
  if (!isValidPinFormat(pin)) {
    throw new RangeError('PIN harus tepat 6 digit angka.');
  }
  const hashed = await digest(`struku:pin:v1:${salt}:${pin}`);
  return `${salt}:${hashed}`;
}

export async function verifyPinHash(
  pin: string,
  storedHash: string,
  digest: DigestFn,
): Promise<boolean> {
  if (!isValidPinFormat(pin)) return false;
  const separator = storedHash.indexOf(':');
  if (separator <= 0) return false;
  const salt = storedHash.slice(0, separator);
  const candidate = await hashPin(pin, salt, digest);
  return constantTimeEqual(candidate, storedHash);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
