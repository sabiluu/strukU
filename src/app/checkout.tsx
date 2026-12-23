import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { createTransaction, listActiveDiscountRules } from '@/db';
import {
  calculateCart,
  formatRupiah,
  PAYMENT_METHOD_LABELS,
  summarizePayments,
  toLocalDateString,
  type DiscountRule,
  type PaymentMethod,
} from '@/domain';
import { useCart } from '@/state/CartContext';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

function parseWholeNumber(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  return digits ? Number.parseInt(digits, 10) : 0;
}

const METHODS: PaymentMethod[] = ['cash', 'transfer', 'qris'];

export default function CheckoutScreen() {
  const db = useSQLiteContext();
  const { entries, setSerialNumber, clearCart } = useCart();

  const [rules, setRules] = useState<DiscountRule[]>([]);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [cashText, setCashText] = useState('');
  const [showExtras, setShowExtras] = useState(false);
  const [manualDiscountText, setManualDiscountText] = useState('');
  const [manualDiscountReason, setManualDiscountReason] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      listActiveDiscountRules(db).then((r) => {
        if (active) setRules(r);
      });
      return () => {
        active = false;
      };
    }, [db]),
  );

  const todayYmd = toLocalDateString(new Date());
  const manualDiscount = parseWholeNumber(manualDiscountText);

  const summary = useMemo(
    () =>
      calculateCart(
        entries.map((e) => ({
          productId: e.product.id,
          name: e.product.name,
          unitPrice: e.product.price,
          qty: e.qty,
        })),
        rules,
        todayYmd,
        manualDiscount,
      ),
    [entries, manualDiscount, rules, todayYmd],
  );

  const paidAmount = method === 'cash' ? parseWholeNumber(cashText) : summary.total;

  const paymentPreview = useMemo(() => {
    if (paidAmount <= 0) {
      return { paid: 0, remaining: summary.total, change: 0, isPaidOff: summary.total === 0 };
    }
    try {
      return summarizePayments(summary.total, [{ method, amount: paidAmount }]);
    } catch {
      return { paid: paidAmount, remaining: 0, change: 0, isPaidOff: false };
    }
  }, [method, paidAmount, summary.total]);

  const serialEntries = useMemo(
    () => entries.filter((e) => e.product.type === 'goods' && e.product.requiresSerial),
    [entries],
  );

  const handleCreateBill = async () => {
    if (entries.length === 0) {
      Alert.alert('Keranjang kosong', 'Pilih produk terlebih dahulu.');
      return;
    }

    for (const entry of serialEntries) {
      const filled = entry.serialNumbers.map((s) => s.trim()).filter(Boolean);
      if (filled.length < entry.qty) {
        Alert.alert(
          'Nomor seri belum lengkap',
          `Isi nomor seri untuk semua ${entry.qty} unit "${entry.product.name}".`,
        );
        return;
      }
    }

    setSaving(true);
    try {
      const trx = await createTransaction(db, {
        items: entries.map((e) => ({
          productId: e.product.id,
          qty: e.qty,
          serialNumbers: e.serialNumbers,
        })),
        payments: [],
        allowPartial: true,
        manualDiscount: summary.manualDiscount,
        manualDiscountReason,
        customerName,
        customerWhatsapp,
      });

      clearCart();
      router.replace(`/receipt/${trx.id}`);
    } catch (err) {
      Alert.alert(
        'Gagal membuat tagihan',
        err instanceof Error ? err.message : 'Terjadi kesalahan.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async () => {
    if (entries.length === 0) {
      Alert.alert('Keranjang kosong', 'Pilih produk terlebih dahulu.');
      return;
    }

    for (const entry of serialEntries) {
      const filled = entry.serialNumbers.map((s) => s.trim()).filter(Boolean);
      if (filled.length < entry.qty) {
        Alert.alert(
          'Nomor seri belum lengkap',
          `Isi nomor seri untuk semua ${entry.qty} unit "${entry.product.name}".`,
        );
        return;
      }
    }

    if (summary.total > 0 && !paymentPreview.isPaidOff) {
      Alert.alert('Pembayaran kurang', 'Nominal dibayar belum mencukupi total tagihan.');
      return;
    }

    setSaving(true);
    try {
      const payments =
        summary.total === 0
          ? [{ method: 'cash' as const, amount: 1 }]
          : [{ method, amount: paidAmount }];

      const trx = await createTransaction(db, {
        items: entries.map((e) => ({
          productId: e.product.id,
          qty: e.qty,
          serialNumbers: e.serialNumbers,
        })),
        payments,
        manualDiscount: summary.manualDiscount,
        manualDiscountReason,
        customerName,
        customerWhatsapp,
      });

      clearCart();
      router.replace(`/receipt/${trx.id}`);
    } catch (err) {
      Alert.alert('Gagal menyimpan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  if (entries.length === 0) {
    return (
      <View style={styles.emptyScreen}>
        <Text style={styles.emptyText}>Keranjang kosong.</Text>
        <Button label="Kembali ke Kasir" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Ringkasan Pesanan</Text>
        {summary.lines.map((line) => (
          <View key={line.productId} style={styles.lineItem}>
            <View style={styles.lineLeft}>
              <Text style={styles.lineName}>{line.name}</Text>
              <Text style={styles.lineSub}>
                {line.qty} × {formatRupiah(line.unitPrice)}
                {line.discount > 0 ? ` · Diskon -${formatRupiah(line.discount)}` : ''}
              </Text>
            </View>
            <Text style={styles.lineTotal}>{formatRupiah(line.total)}</Text>
          </View>
        ))}

        <View style={styles.divider} />
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>TOTAL TAGIHAN</Text>
          <Text style={styles.totalValue}>{formatRupiah(summary.total)}</Text>
        </View>
      </View>

      {serialEntries.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Nomor Seri Barang</Text>
          {serialEntries.map((entry) => (
            <View key={entry.product.id} style={styles.serialGroup}>
              <Text style={styles.serialProduct}>{entry.product.name}</Text>
              {Array.from({ length: entry.qty }, (_, idx) => (
                <TextInput
                  key={idx}
                  style={styles.input}
                  value={entry.serialNumbers[idx] ?? ''}
                  onChangeText={(val) => setSerialNumber(entry.product.id, idx, val)}
                  placeholder={`Nomor seri unit #${idx + 1}`}
                  placeholderTextColor={colors.inkMuted}
                  autoCapitalize="characters"
                />
              ))}
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Pembayaran</Text>
        <View style={styles.segmentRow}>
          {METHODS.map((m) => {
            const active = method === m;
            return (
              <Pressable
                key={m}
                onPress={() => setMethod(m)}
                style={[styles.segment, active && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {PAYMENT_METHOD_LABELS[m]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {method === 'cash' ? (
          <>
            <Text style={styles.label}>Uang Diterima (Rp)</Text>
            <TextInput
              style={[styles.input, styles.bigInput]}
              value={cashText}
              onChangeText={setCashText}
              keyboardType="number-pad"
              placeholder={String(summary.total)}
              placeholderTextColor={colors.inkMuted}
            />

            <View style={styles.quickRow}>
              <Pressable style={styles.quickBtn} onPress={() => setCashText(String(summary.total))}>
                <Text style={styles.quickBtnText}>Uang Pas</Text>
              </Pressable>
              <Pressable style={styles.quickBtn} onPress={() => setCashText('50000')}>
                <Text style={styles.quickBtnText}>50rb</Text>
              </Pressable>
              <Pressable style={styles.quickBtn} onPress={() => setCashText('100000')}>
                <Text style={styles.quickBtnText}>100rb</Text>
              </Pressable>
            </View>

            <View style={styles.changeBox}>
              <Text style={styles.changeLabel}>
                {paymentPreview.isPaidOff ? 'Kembalian' : 'Kurang bayar'}
              </Text>
              <Text
                style={[styles.changeValue, !paymentPreview.isPaidOff && styles.changeValueShort]}
              >
                {formatRupiah(
                  paymentPreview.isPaidOff ? paymentPreview.change : paymentPreview.remaining,
                )}
              </Text>
            </View>
          </>
        ) : (
          <Text style={styles.nonCashHint}>
            Dicatat manual sebagai lunas sebesar {formatRupiah(summary.total)} via{' '}
            {PAYMENT_METHOD_LABELS[method]}.
          </Text>
        )}
      </View>

      <Pressable style={styles.extrasToggle} onPress={() => setShowExtras((v) => !v)}>
        <Text style={styles.extrasToggleText}>
          {showExtras ? '− Sembunyikan opsi tambahan' : '+ Pembeli & Diskon Manual (opsional)'}
        </Text>
      </Pressable>

      {showExtras ? (
        <View style={styles.card}>
          <Text style={styles.label}>Nama Pembeli</Text>
          <TextInput
            style={styles.input}
            value={customerName}
            onChangeText={setCustomerName}
            placeholder="Opsional"
            placeholderTextColor={colors.inkMuted}
          />

          <Text style={styles.label}>Nomor WhatsApp Pembeli</Text>
          <TextInput
            style={styles.input}
            value={customerWhatsapp}
            onChangeText={setCustomerWhatsapp}
            keyboardType="phone-pad"
            placeholder="08xxxxxxxxxx"
            placeholderTextColor={colors.inkMuted}
          />

          <Text style={styles.label}>Diskon Manual (Rp)</Text>
          <TextInput
            style={styles.input}
            value={manualDiscountText}
            onChangeText={setManualDiscountText}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={colors.inkMuted}
          />

          <Text style={styles.label}>Alasan Diskon Manual</Text>
          <TextInput
            style={styles.input}
            value={manualDiscountReason}
            onChangeText={setManualDiscountReason}
            placeholder="Contoh: Pembulatan / pelanggan tetap"
            placeholderTextColor={colors.inkMuted}
          />
        </View>
      ) : null}

      <Button
        label={saving ? 'Menyimpan…' : `Bayar Sekarang (Lunas) · ${formatRupiah(summary.total)}`}
        onPress={handleComplete}
        disabled={saving}
      />

      <Button
        label="Buat Tagihan Dulu (Belum Lunas · Kirim PDF)"
        variant="secondary"
        onPress={handleCreateBill}
        disabled={saving}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  emptyScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  emptyText: {
    fontSize: 16,
    color: colors.inkSecondary,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
  },
  lineItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  lineLeft: {
    flex: 1,
  },
  lineName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  lineSub: {
    fontSize: 13,
    color: colors.inkMuted,
  },
  lineTotal: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.xs,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.inkSecondary,
  },
  totalValue: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.primary,
  },
  serialGroup: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  serialProduct: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.inkSecondary,
    marginTop: spacing.xs,
  },
  input: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.paper,
  },
  bigInput: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  segmentRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  segment: {
    flex: 1,
    minHeight: MIN_TOUCH,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paper,
  },
  segmentActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.inkSecondary,
  },
  segmentTextActive: {
    color: colors.primary,
  },
  quickRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  quickBtn: {
    flex: 1,
    minHeight: MIN_TOUCH,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  changeBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  changeLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  changeValue: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.primary,
  },
  changeValueShort: {
    color: colors.danger,
  },
  nonCashHint: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkSecondary,
    marginTop: spacing.xs,
  },
  extrasToggle: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    alignItems: 'center',
  },
  extrasToggleText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
});
