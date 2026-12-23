import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Button } from '@/components/Button';
import {
  cancelServiceOrder,
  completeServicePickup,
  DEFAULT_STORE_SETTINGS,
  getServiceOrderDetail,
  getStoreSettings,
  listProducts,
  updateServiceStatus,
  type ServiceOrderDetail,
  type StoreSettings,
} from '@/db';
import {
  buildWhatsAppReadyUrl,
  calculateServiceSettlement,
  formatRupiah,
  formatServiceReceiptText,
  PAYMENT_METHOD_LABELS,
  SERVICE_STATUS_LABELS,
  type PaymentMethod,
  type Product,
} from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

const METHODS: PaymentMethod[] = ['cash', 'transfer', 'qris'];

function parseWhole(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  return digits ? Number.parseInt(digits, 10) : 0;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ServiceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();

  const [order, setOrder] = useState<ServiceOrderDetail | null>(null);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [goods, setGoods] = useState<Product[]>([]);

  const [showPickup, setShowPickup] = useState(false);
  const [serviceFeeText, setServiceFeeText] = useState('');
  const [partQty, setPartQty] = useState<Record<string, number>>({});
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    Promise.all([getServiceOrderDetail(db, id), getStoreSettings(db), listProducts(db)]).then(
      ([detail, s, products]) => {
        setOrder(detail);
        setSettings(s);
        setGoods(products.filter((p) => p.type === 'goods' && (p.stock ?? 0) > 0));
        if (detail && !serviceFeeText) {
          setServiceFeeText(String(detail.estimatedCost));
        }
      },
    );
  }, [db, id, serviceFeeText]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const receiptText = useMemo(() => {
    if (!order) return '';
    return formatServiceReceiptText(
      {
        storeName: settings.storeName,
        storeAddress: settings.address,
        storeWhatsapp: settings.whatsapp,
        serviceNumber: order.number,
        dateTimeLabel: formatDateTime(order.createdAt),
        customerName: order.customerName,
        customerWhatsapp: order.customerWhatsapp,
        deviceType: order.deviceType,
        complaint: order.complaint,
        accessories: order.accessories,
        estimatedCost: order.estimatedCost,
        dpAmount: order.dpAmount,
      },
      settings.paperWidth,
    );
  }, [order, settings]);

  const partsTotal = useMemo(() => {
    let sum = 0;
    for (const p of goods) {
      const q = partQty[p.id] ?? 0;
      if (q > 0) sum += p.price * q;
    }
    return sum;
  }, [goods, partQty]);

  const settlement = useMemo(() => {
    if (!order) return null;
    return calculateServiceSettlement(parseWhole(serviceFeeText), partsTotal, order.dpAmount);
  }, [order, partsTotal, serviceFeeText]);

  const handleStatus = async (next: 'in_progress' | 'ready') => {
    if (!order) return;
    await updateServiceStatus(db, order.id, next);
    load();
  };

  const handleNotifyWhatsApp = async () => {
    if (!order) return;
    if (!order.customerWhatsapp.trim()) {
      Alert.alert('Nomor WA kosong', 'Pelanggan ini tidak memiliki nomor WhatsApp.');
      return;
    }
    const url = buildWhatsAppReadyUrl({
      phone: order.customerWhatsapp,
      storeName: settings.storeName,
      serviceNumber: order.number,
      customerName: order.customerName,
      deviceType: order.deviceType,
    });
    await Linking.openURL(url);
  };

  const handleShareReceipt = async () => {
    if (!receiptText) return;
    await Share.share({ message: receiptText });
  };

  const handleCancel = () => {
    if (!order) return;
    if (order.dpAmount > 0) {
      Alert.alert(
        'Batalkan Service',
        `Order ini memiliki DP ${formatRupiah(order.dpAmount)}. Bagaimana status DP-nya?`,
        [
          { text: 'Batal', style: 'cancel' },
          {
            text: 'DP Dikembalikan',
            onPress: async () => {
              await cancelServiceOrder(db, order.id, 'refunded');
              load();
            },
          },
          {
            text: 'DP Ditahan (Biaya Cek)',
            style: 'destructive',
            onPress: async () => {
              await cancelServiceOrder(db, order.id, 'retained');
              load();
            },
          },
        ],
      );
    } else {
      Alert.alert('Batalkan Service?', 'Status order akan diubah menjadi Dibatalkan.', [
        { text: 'Tidak', style: 'cancel' },
        {
          text: 'Ya, Batalkan',
          style: 'destructive',
          onPress: async () => {
            await cancelServiceOrder(db, order.id, 'none');
            load();
          },
        },
      ]);
    }
  };

  const handleCompletePickup = async () => {
    if (!order) return;
    setSubmitting(true);
    try {
      const parts = Object.entries(partQty)
        .filter(([, q]) => q > 0)
        .map(([productId, qty]) => ({ productId, qty }));
      const trxId = await completeServicePickup(db, {
        serviceOrderId: order.id,
        serviceFee: parseWhole(serviceFeeText),
        parts,
        paymentMethod: payMethod,
      });
      router.replace(`/receipt/${trxId}`);
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!order) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingText}>Memuat detail service…</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.number}>{order.number}</Text>
          <Text style={styles.statusPill}>{SERVICE_STATUS_LABELS[order.status]}</Text>
        </View>
        <Text style={styles.device}>{order.deviceType}</Text>
        <Text style={styles.complaint}>{order.complaint}</Text>
        <Text style={styles.meta}>
          Pelanggan: {order.customerName}
          {order.customerWhatsapp ? ` · ${order.customerWhatsapp}` : ''}
        </Text>
        {order.accessories ? (
          <Text style={styles.meta}>Kelengkapan: {order.accessories}</Text>
        ) : null}
        <Text style={styles.meta}>
          Estimasi: {formatRupiah(order.estimatedCost)} · DP: {formatRupiah(order.dpAmount)}
        </Text>

        {order.transactionId ? (
          <Button
            label="Lihat Struk Pelunasan"
            variant="secondary"
            onPress={() => router.push(`/receipt/${order.transactionId}`)}
          />
        ) : null}
      </View>

      {order.status === 'received' || order.status === 'in_progress' || order.status === 'ready' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Tindakan</Text>
          {order.status === 'received' ? (
            <Button label="Mulai Kerjakan" onPress={() => void handleStatus('in_progress')} />
          ) : null}
          {order.status === 'received' || order.status === 'in_progress' ? (
            <Button
              label="Tandai Selesai"
              variant={order.status === 'received' ? 'secondary' : 'primary'}
              onPress={() => void handleStatus('ready')}
            />
          ) : null}
          {order.status === 'ready' ? (
            <>
              <Button
                label="Kabari via WhatsApp"
                variant="secondary"
                onPress={() => void handleNotifyWhatsApp()}
              />
              <Button
                label={showPickup ? 'Tutup Form Pengambilan' : 'Proses Pengambilan & Tagih'}
                onPress={() => setShowPickup((v) => !v)}
              />
            </>
          ) : null}
          <Button label="Batalkan Service" variant="danger" onPress={handleCancel} />
        </View>
      ) : null}

      {order.status === 'ready' && showPickup && settlement ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Tagihan Pengambilan</Text>

          <Text style={styles.label}>Biaya Jasa Service (Rp)</Text>
          <TextInput
            style={styles.input}
            value={serviceFeeText}
            onChangeText={setServiceFeeText}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={colors.inkMuted}
          />

          {goods.length > 0 ? (
            <>
              <Text style={styles.label}>Sparepart Dipakai (mengurangi stok)</Text>
              {goods.map((p) => {
                const q = partQty[p.id] ?? 0;
                return (
                  <View key={p.id} style={styles.partRow}>
                    <View style={styles.partInfo}>
                      <Text style={styles.partName}>{p.name}</Text>
                      <Text style={styles.partSub}>
                        {formatRupiah(p.price)} · Stok {p.stock ?? 0}
                      </Text>
                    </View>
                    <View style={styles.partStep}>
                      <Pressable
                        style={styles.stepBtn}
                        onPress={() =>
                          setPartQty((prev) => ({ ...prev, [p.id]: Math.max(0, q - 1) }))
                        }
                      >
                        <Text style={styles.stepText}>−</Text>
                      </Pressable>
                      <Text style={styles.partQtyText}>{q}</Text>
                      <Pressable
                        style={styles.stepBtn}
                        onPress={() =>
                          setPartQty((prev) => ({
                            ...prev,
                            [p.id]: Math.min(p.stock ?? 0, q + 1),
                          }))
                        }
                      >
                        <Text style={styles.stepText}>+</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </>
          ) : null}

          <View style={styles.summaryBox}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Total Jasa + Sparepart</Text>
              <Text style={styles.summaryVal}>{formatRupiah(settlement.grossTotal)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Dikurangi DP</Text>
              <Text style={styles.summaryVal}>-{formatRupiah(settlement.dpApplied)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryBold}>Sisa Harus Dibayar</Text>
              <Text style={styles.summaryBoldVal}>{formatRupiah(settlement.remainingToPay)}</Text>
            </View>
          </View>

          <Text style={styles.label}>Metode Pelunasan</Text>
          <View style={styles.segmentRow}>
            {METHODS.map((m) => {
              const active = payMethod === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setPayMethod(m)}
                  style={[styles.segment, active && styles.segmentActive]}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Button
            label={submitting ? 'Memproses…' : 'Selesaikan & Buat Struk'}
            onPress={() => void handleCompletePickup()}
            disabled={submitting}
          />
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Tanda Terima ({settings.paperWidth} mm)</Text>
        <Text style={styles.receiptMono} selectable>
          {receiptText}
        </Text>
        <Button
          label="Bagikan Tanda Terima"
          variant="secondary"
          onPress={() => void handleShareReceipt()}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Riwayat Status</Text>
        {order.logs.map((log) => (
          <View key={log.id} style={styles.logRow}>
            <Text style={styles.logStatus}>{SERVICE_STATUS_LABELS[log.status]}</Text>
            <Text style={styles.logNote}>{log.note}</Text>
            <Text style={styles.logTime}>{formatDateTime(log.changedAt)}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { fontSize: 15, color: colors.inkSecondary },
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  number: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.inkMuted,
  },
  statusPill: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  device: { fontSize: 20, fontWeight: '800', color: colors.ink },
  complaint: { fontSize: 15, color: colors.inkSecondary },
  meta: { fontSize: 13, color: colors.inkMuted },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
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
  partRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  partInfo: { flex: 1, paddingRight: spacing.sm },
  partName: { fontSize: 14, fontWeight: '700', color: colors.ink },
  partSub: { fontSize: 12, color: colors.inkMuted },
  partStep: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 18, fontWeight: '800', color: colors.ink },
  partQtyText: { minWidth: 20, textAlign: 'center', fontSize: 15, fontWeight: '800' },
  summaryBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
    marginTop: spacing.xs,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { fontSize: 13, color: colors.inkSecondary },
  summaryVal: { fontSize: 13, fontVariant: ['tabular-nums'], color: colors.ink },
  summaryBold: { fontSize: 15, fontWeight: '800', color: colors.ink },
  summaryBoldVal: {
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.primary,
  },
  segmentRow: { flexDirection: 'row', gap: spacing.sm },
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
  segmentActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  segmentText: { fontSize: 14, fontWeight: '700', color: colors.inkSecondary },
  segmentTextActive: { color: colors.primary },
  receiptMono: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink,
    backgroundColor: colors.paper,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  logRow: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: 2,
  },
  logStatus: { fontSize: 13, fontWeight: '800', color: colors.primary },
  logNote: { fontSize: 14, color: colors.ink },
  logTime: { fontSize: 12, color: colors.inkMuted },
});
