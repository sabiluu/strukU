import { Ionicons } from '@expo/vector-icons';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { hasOwnerPin, saveOwnerPin, verifyOwnerPin } from '@/db';
import {
  getLockoutRemainingSeconds,
  INITIAL_PIN_LOCK_STATE,
  MAX_PIN_ATTEMPTS,
  PIN_LENGTH,
  recordFailedPinAttempt,
  shouldAutoLock,
  type PinLockState,
} from '@/domain';
import { colors, radius, spacing } from '@/theme/tokens';

interface PinLockContextValue {
  lockNow: () => void;
}

const PinLockContext = createContext<PinLockContextValue>({ lockNow: () => {} });

export function usePinLock(): PinLockContextValue {
  return useContext(PinLockContext);
}

type Mode = 'loading' | 'setup' | 'confirm' | 'unlock' | 'unlocked';

const KEYPAD = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'del'],
] as const;

export function PinGate({ children }: PropsWithChildren) {
  const [mode, setMode] = useState<Mode>('loading');
  const [input, setInput] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lockState, setLockState] = useState<PinLockState>(INITIAL_PIN_LOCK_STATE);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const backgroundedAt = useRef<number | null>(null);
  const remainingSec = getLockoutRemainingSeconds(lockState, nowMs);

  useEffect(() => {
    let active = true;
    hasOwnerPin()
      .then((exists) => {
        if (!active) return;
        setMode(exists ? 'unlock' : 'setup');
      })
      .catch(() => {
        if (!active) return;
        setMode('setup');
      });
    return () => {
      active = false;
    };
  }, []);

  // Kunci otomatis setelah 5 menit di background (PRD F1.1)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        backgroundedAt.current = Date.now();
      } else if (nextState === 'active') {
        if (mode === 'unlocked' && shouldAutoLock(backgroundedAt.current, Date.now())) {
          setInput('');
          setError(null);
          setMode('unlock');
        }
        backgroundedAt.current = null;
      }
    });
    return () => sub.remove();
  }, [mode]);

  // Hitung mundur jeda 30 detik setelah 5× salah PIN
  useEffect(() => {
    if (lockState.lockedUntilMs === null) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (getLockoutRemainingSeconds(lockState, now) === 0) {
        setLockState(INITIAL_PIN_LOCK_STATE);
        setError(null);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [lockState]);

  const lockNow = useCallback(() => {
    setInput('');
    setError(null);
    setMode('unlock');
  }, []);

  const handleComplete = useCallback(
    async (pin: string) => {
      if (mode === 'setup') {
        setFirstPin(pin);
        setInput('');
        setError(null);
        setMode('confirm');
        return;
      }

      if (mode === 'confirm') {
        if (pin !== firstPin) {
          setInput('');
          setFirstPin('');
          setError('PIN tidak sama. Silakan buat ulang.');
          setMode('setup');
          return;
        }
        await saveOwnerPin(pin);
        setInput('');
        setFirstPin('');
        setError(null);
        setMode('unlocked');
        return;
      }

      if (mode === 'unlock') {
        const ok = await verifyOwnerPin(pin);
        if (ok) {
          setLockState(INITIAL_PIN_LOCK_STATE);
          setInput('');
          setError(null);
          setMode('unlocked');
          return;
        }
        const now = Date.now();
        const nextLock = recordFailedPinAttempt(lockState, now);
        setNowMs(now);
        setLockState(nextLock);
        setInput('');
        if (nextLock.lockedUntilMs !== null) {
          setError('Terlalu banyak percobaan salah. Tunggu 30 detik.');
        } else {
          const left = MAX_PIN_ATTEMPTS - nextLock.failedAttempts;
          setError(`PIN salah. Sisa percobaan: ${left}.`);
        }
      }
    },
    [firstPin, lockState, mode],
  );

  const handleKey = useCallback(
    (key: string) => {
      if (remainingSec > 0 || key === '') return;
      if (key === 'del') {
        setInput((prev) => prev.slice(0, -1));
        return;
      }
      if (input.length >= PIN_LENGTH) return;
      const next = input + key;
      setInput(next);
      if (next.length === PIN_LENGTH) {
        void handleComplete(next);
      }
    },
    [handleComplete, input, remainingSec],
  );

  if (mode === 'unlocked') {
    return <PinLockContext.Provider value={{ lockNow }}>{children}</PinLockContext.Provider>;
  }

  const title =
    mode === 'loading'
      ? 'Memuat…'
      : mode === 'setup'
        ? 'Buat PIN Owner'
        : mode === 'confirm'
          ? 'Ulangi PIN Owner'
          : 'Masukkan PIN';

  const subtitle =
    mode === 'setup'
      ? 'Gunakan 6 digit angka untuk mengunci aplikasi kasir.'
      : mode === 'confirm'
        ? 'Masukkan kembali 6 digit PIN yang sama.'
        : 'strukU terkunci. Masukkan 6 digit PIN owner.';

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.iconCircle}>
          <Ionicons name="lock-closed" size={28} color={colors.primary} />
        </View>
        <Text style={styles.brand}>strukU</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>

        <View style={styles.dots}>
          {Array.from({ length: PIN_LENGTH }, (_, idx) => (
            <View key={idx} style={[styles.dot, idx < input.length && styles.dotFilled]} />
          ))}
        </View>

        <View style={styles.messageBox}>
          {remainingSec > 0 ? (
            <Text style={styles.errorText}>Terkunci sementara ({remainingSec} dtk)</Text>
          ) : error ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : null}
        </View>
      </View>

      {mode !== 'loading' ? (
        <View style={styles.keypad}>
          {KEYPAD.map((row, rowIdx) => (
            <View key={rowIdx} style={styles.keyRow}>
              {row.map((key, colIdx) => {
                if (key === '') {
                  return <View key={colIdx} style={styles.keySpacer} />;
                }
                const isDel = key === 'del';
                return (
                  <Pressable
                    key={colIdx}
                    onPress={() => handleKey(key)}
                    disabled={remainingSec > 0}
                    accessibilityRole="button"
                    accessibilityLabel={isDel ? 'Hapus' : key}
                    style={({ pressed }) => [
                      styles.key,
                      pressed && styles.keyPressed,
                      remainingSec > 0 && styles.keyDisabled,
                    ]}
                  >
                    {isDel ? (
                      <Ionicons name="backspace-outline" size={24} color={colors.ink} />
                    ) : (
                      <Text style={styles.keyText}>{key}</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  brand: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: colors.primary,
    textTransform: 'uppercase',
  },
  title: {
    marginTop: spacing.xs,
    fontSize: 24,
    fontWeight: '800',
    color: colors.ink,
  },
  subtitle: {
    marginTop: spacing.xs,
    fontSize: 14,
    color: colors.inkSecondary,
    textAlign: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: 14,
    marginTop: spacing.xl,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: 'transparent',
  },
  dotFilled: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  messageBox: {
    minHeight: 24,
    marginTop: spacing.lg,
    justifyContent: 'center',
  },
  errorText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.danger,
    textAlign: 'center',
  },
  keypad: {
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  keyRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.md,
  },
  key: {
    width: 80,
    height: 64,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keySpacer: {
    width: 80,
    height: 64,
  },
  keyPressed: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  keyDisabled: {
    opacity: 0.4,
  },
  keyText: {
    fontSize: 26,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
});
