import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Button } from '@/components/Button';
import {
  DEFAULT_STORE_SETTINGS,
  getStoreSettings,
  getTransactionDetail,
  listLicensesByTransaction,
  markLicenseSent,
  voidTransaction,
  type LicenseKeyRecord,
  type StoreSettings,
  type TransactionDetail,
} from '@/db';
import { formatDigitalLicenseMessage, formatReceiptText } from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();

  const [trx, setTrx] = useState<TransactionDetail | null>(null);
  const [licenses, setLicenses] = useState<LicenseKeyRecord[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [showVoidForm, setShowVoidForm] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    Promise.all([
      getTransactionDetail(db, id),
      getStoreSettings(db),
      listLicensesByTransaction(db, id),
    ]).then(([detail, s, lics]) => {
      setTrx(detail);
      setSettings(s);
      setLicenses(lics);
    });
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const receiptText = useMemo(() => {
    if (!trx) return '';
    return formatReceiptText(
      {
        storeName: settings.storeName,
        storeAddress: settings.address,
        storeWhatsapp: settings.whatsapp,
        receiptFooter: settings.receiptFooter,
        transactionNumber: trx.number,
        dateTimeLabel: formatDateTime(trx.createdAt),
        customerName: trx.customerName,
        items: trx.items.map((item) => ({
          name: item.productName,
          qty: item.qty,
          unitPrice: item.unitPrice,
          discount: item.discount,
          total: item.total,
          serialNumbers: item.serialNumbers,
          warrantyExpiresAt: item.warrantyExpiresAt,
        })),
        subtotal: trx.subtotal,
        lineDiscount: trx.lineDiscount,
        manualDiscount: trx.manualDiscount,
        total: trx.total,
        payments: trx.payments.map((p) => ({ method: p.method, amount: p.amount })),
        paidAmount: trx.paidAmount,
        changeAmount: trx.changeAmount,
        remainingAmount: trx.remainingAmount,
        isVoided: trx.status === 'voided',
      },
      settings.paperWidth,
    );
  }, [settings, trx]);

  const handlePrint = () => {
    Alert.alert(
      'Printer belum tersambung',
      'Transaksi sudah tersimpan aman. Sambungkan printer thermal Bluetooth (ESC/POS) melalui development build untuk mencetak kertas.',
      [
        { text: 'Tutup', style: 'cancel' },
        { text: 'Coba Lagi', onPress: handlePrint },
      ],
    );
  };

  const handleShare = async () => {
    if (!receiptText) return;
    await Share.share({
      title: trx?.number ?? 'Struk strukU',
      message: receiptText,
    });
  };

  const handleShareLicense = async (lic: LicenseKeyRecord) => {
    if (!lic.licenseKey || !trx) return;
    const msg = formatDigitalLicenseMessage({
      storeName: settings.storeName,
      productName: lic.productName,
      planName: lic.planName,
      licenseKey: lic.licenseKey,
      customerName: trx.customerName,
      expiresAt: lic.expiresAt,
      transactionNumber: trx.number,
    });
    const res = await Share.share({ message: msg });
    if (res.action === Share.sharedAction) {
      await markLicenseSent(db, lic.id);
      load();
    }
  };

  const handleConfirmVoid = async () => {
    if (!trx) return;
    if (!voidReason.trim()) {
      Alert.alert('Alasan wajib diisi', 'Tuliskan alasan pembatalan transaksi.');
      return;
    }
    setVoiding(true);
    try {
      await voidTransaction(db, trx.id, voidReason);
      setShowVoidForm(false);
      setVoidReason('');
      load();
      Alert.alert('Dibatalkan', 'Transaksi dibatalkan dan stok barang telah dikembalikan.');
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setVoiding(false);
    }
  };

  if (!trx) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingText}>Memuat struk…</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {trx.status === 'voided' ? (
        <View style={styles.voidBanner}>
          <Text style={styles.voidBannerTitle}>TRANSAKSI DIBATALKAN</Text>
          <Text style={styles.voidBannerText}>Alasan: {trx.voidReason}</Text>
        </View>
      ) : null}

      <View style={styles.paper}>
        <Text style={styles.paperMeta}>PRATINJAU STRUK · {settings.paperWidth} MM</Text>
        <Text style={styles.receiptMono} selectable>
          {receiptText}
        </Text>
      </View>

      {trx.status === 'completed' && licenses.length > 0 ? (
        <View style={styles.licenseCard}>
          <Text style={styles.licenseTitle}>KUNCI LISENSI (HANYA DIGITAL)</Text>
          <Text style={styles.licenseHint}>
            Kunci lisensi tidak dicetak di struk kertas. Kirim ke pembeli lewat tombol di bawah.
          </Text>
          {licenses.map((lic) => (
            <View key={lic.id} style={styles.licenseRow}>
              <Text style={styles.licenseProduct}>{lic.productName}</Text>
              {lic.status === 'assigned' && lic.licenseKey ? (
                <>
                  <Text style={styles.licenseKey} selectable>
                    {lic.licenseKey}
                  </Text>
                  <Button
                    label={lic.sentAt ? 'Kirim Ulang Kunci Digital' : 'Kirim Kunci Digital'}
                    variant="secondary"
                    onPress={() => void handleShareLicense(lic)}
                  />
                </>
              ) : (
                <Text style={styles.licensePending}>
                  Menunggu stok kunci — impor kunci di menu Lisensi lalu alokasikan.
                </Text>
              )}
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Button label="Cetak Struk" onPress={handlePrint} />
        <Button
          label="Bagikan Struk (WhatsApp / Lainnya)"
          variant="secondary"
          onPress={handleShare}
        />
        <Button label="Transaksi Baru" variant="ghost" onPress={() => router.replace('/(tabs)')} />
      </View>

      {trx.status === 'completed' ? (
        <View style={styles.voidCard}>
          {!showVoidForm ? (
            <Button
              label="Batalkan Transaksi (Void)"
              variant="danger"
              onPress={() => setShowVoidForm(true)}
            />
          ) : (
            <>
              <Text style={styles.voidTitle}>Batalkan Transaksi</Text>
              <Text style={styles.voidDesc}>
                Stok barang akan dikembalikan otomatis dan transaksi tidak dihitung di laporan.
              </Text>
              <TextInput
                style={styles.input}
                value={voidReason}
                onChangeText={setVoidReason}
                placeholder="Alasan pembatalan (wajib)"
                placeholderTextColor={colors.inkMuted}
              />
              <View style={styles.voidBtnRow}>
                <Button
                  label="Batal"
                  variant="secondary"
                  onPress={() => setShowVoidForm(false)}
                  style={styles.flexOne}
                />
                <Button
                  label={voiding ? 'Memproses…' : 'Konfirmasi Void'}
                  variant="danger"
                  onPress={handleConfirmVoid}
                  disabled={voiding}
                  style={styles.flexOne}
                />
              </View>
            </>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 15,
    color: colors.inkSecondary,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  voidBanner: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
  },
  voidBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.danger,
  },
  voidBannerText: {
    fontSize: 13,
    color: colors.ink,
  },
  paper: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  paperMeta: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    color: colors.inkMuted,
    textAlign: 'center',
  },
  receiptMono: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink,
  },
  actions: {
    gap: spacing.sm,
  },
  voidCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  voidTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.danger,
  },
  voidDesc: {
    fontSize: 13,
    color: colors.inkSecondary,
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
  voidBtnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  flexOne: {
    flex: 1,
  },
  licenseCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  licenseTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.primary,
  },
  licenseHint: {
    fontSize: 13,
    color: colors.inkSecondary,
  },
  licenseRow: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  licenseProduct: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  licenseKey: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.primary,
  },
  licensePending: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.amber,
  },
});
