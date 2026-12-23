import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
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
  DEFAULT_STORE_SETTINGS,
  getStoreSettings,
  getTransactionDetail,
  listLicensesByTransaction,
  markLicenseSent,
  settleTransaction,
  voidTransaction,
  type LicenseKeyRecord,
  type StoreSettings,
  type TransactionDetail,
} from '@/db';
import {
  buildReceiptPdfHtml,
  estimateReceiptPdfHeight,
  formatDigitalLicenseMessage,
  formatReceiptText,
  formatRupiah,
  PAYMENT_METHOD_LABELS,
  RECEIPT_PDF_WIDTH,
  type PaymentMethod,
} from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

const METHODS: PaymentMethod[] = ['transfer', 'cash', 'qris'];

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
  const [showThermalPreview, setShowThermalPreview] = useState(false);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('transfer');
  const [settling, setSettling] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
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

  const receiptData = useMemo(() => {
    if (!trx) return null;
    return {
      storeName: settings.storeName,
      storeAddress: settings.address,
      storeWhatsapp: settings.whatsapp,
      receiptFooter: settings.receiptFooter,
      paymentInfo: settings.paymentInfo,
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
      paymentStatus:
        trx.paymentStatus === 'paid'
          ? ('paid' as const)
          : trx.paidAmount === 0
            ? ('unpaid' as const)
            : ('partial' as const),
    };
  }, [settings, trx]);

  const thermalText = useMemo(() => {
    if (!receiptData) return '';
    return formatReceiptText(receiptData, settings.paperWidth);
  }, [receiptData, settings.paperWidth]);

  const handleSharePdf = async () => {
    if (!receiptData || !trx) return;
    setExportingPdf(true);
    try {
      const html = buildReceiptPdfHtml(receiptData);
      const { uri, base64 } = await Print.printToFileAsync({
        html,
        base64: true,
        width: RECEIPT_PDF_WIDTH,
        height: estimateReceiptPdfHeight(receiptData),
      });

      const prefix = receiptData.paymentStatus === 'paid' ? 'Struk' : 'Tagihan';
      let shareUri = uri;

      // Tulis ulang dari base64 ke cache aplikasi agar punya nama file rapi
      // tanpa terkendala izin READ pada folder Print internal Expo Go.
      if (base64) {
        const safeName = `${prefix}-${trx.number.replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`;
        const targetFile = new File(Paths.cache, safeName);
        targetFile.create({ overwrite: true });
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        await targetFile.write(bytes);
        shareUri = targetFile.uri;
      }

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(shareUri, {
          mimeType: 'application/pdf',
          UTI: 'com.adobe.pdf',
          dialogTitle: `Kirim ${prefix} PDF`,
        });
      } else {
        Alert.alert('PDF dibuat', `File tersimpan di: ${shareUri}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert(
        'Gagal mengirim PDF',
        `${msg}\n\nKamu tetap bisa mengirim ringkasan teks lewat tombol "Bagikan Teks".`,
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleShareText = async () => {
    if (!thermalText || !trx) return;
    await Share.share({ title: trx.number, message: thermalText });
  };

  const handlePrintThermal = () => {
    Alert.alert(
      'Printer belum tersambung',
      'Transaksi sudah tersimpan aman. Sambungkan printer thermal Bluetooth (ESC/POS) melalui development build untuk mencetak kertas.',
      [
        { text: 'Tutup', style: 'cancel' },
        { text: 'Coba Lagi', onPress: handlePrintThermal },
      ],
    );
  };

  const handleSettle = async () => {
    if (!trx || trx.remainingAmount <= 0) return;
    setSettling(true);
    try {
      await settleTransaction(db, trx.id, settleMethod, trx.remainingAmount);
      load();
      Alert.alert('Lunas', 'Tagihan telah ditandai lunas. Struk lunas siap dikirim atau dicetak.');
    } catch (err) {
      Alert.alert('Gagal melunasi', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSettling(false);
    }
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
    const html = `<html><body style="font-family:sans-serif;padding:24px;white-space:pre-wrap;">${msg}</body></html>`;
    const { uri } = await Print.printToFileAsync({ html });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: '.pdf' });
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

  if (!trx || !receiptData) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingText}>Memuat struk…</Text>
      </View>
    );
  }

  const isUnpaid = trx.status === 'completed' && trx.paymentStatus !== 'paid';

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {/* Kartu Struk Digital gaya Alfagift */}
      <View style={styles.digitalCard}>
        <View style={styles.digitalHeader}>
          <Text style={styles.storeName}>{settings.storeName || 'strukU'}</Text>
          {settings.address.trim() ? (
            <Text style={styles.storeMeta}>{settings.address.trim()}</Text>
          ) : null}
          {settings.whatsapp.trim() ? (
            <Text style={styles.storeMeta}>WA: {settings.whatsapp.trim()}</Text>
          ) : null}

          <View
            style={[
              styles.statusBadge,
              trx.status === 'voided'
                ? styles.badgeVoided
                : isUnpaid
                  ? styles.badgeUnpaid
                  : styles.badgePaid,
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                trx.status === 'voided'
                  ? styles.badgeVoidedText
                  : isUnpaid
                    ? styles.badgeUnpaidText
                    : styles.badgePaidText,
              ]}
            >
              {trx.status === 'voided'
                ? 'TRANSAKSI DIBATALKAN'
                : isUnpaid
                  ? 'TAGIHAN · BELUM LUNAS'
                  : 'STRUK LUNAS'}
            </Text>
          </View>
        </View>

        <View style={styles.dashed} />

        <View style={styles.metaBlock}>
          <Text style={styles.metaText}>No: {trx.number}</Text>
          <Text style={styles.metaText}>Tanggal: {formatDateTime(trx.createdAt)}</Text>
          {trx.customerName ? (
            <Text style={styles.metaText}>Pelanggan: {trx.customerName}</Text>
          ) : null}
        </View>

        <View style={styles.dashed} />

        <View style={styles.itemsBlock}>
          {trx.items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <Text style={styles.itemName}>{item.productName}</Text>
              <View style={styles.pairRow}>
                <Text style={styles.itemSub}>
                  {item.qty} × {formatRupiah(item.unitPrice)}
                </Text>
                <Text style={styles.itemAmount}>{formatRupiah(item.unitPrice * item.qty)}</Text>
              </View>
              {item.discount > 0 ? (
                <View style={styles.pairRow}>
                  <Text style={styles.discountText}>Diskon grosir</Text>
                  <Text style={styles.discountText}>-{formatRupiah(item.discount)}</Text>
                </View>
              ) : null}
              {item.serialNumbers.map((sn, i) => (
                <Text key={i} style={styles.snText}>
                  SN: {sn}
                </Text>
              ))}
              {item.warrantyExpiresAt ? (
                <Text style={styles.snText}>Garansi s/d {item.warrantyExpiresAt}</Text>
              ) : null}
            </View>
          ))}
        </View>

        <View style={styles.dashed} />

        <View style={styles.totalsBlock}>
          {trx.lineDiscount + trx.manualDiscount > 0 ? (
            <>
              <View style={styles.pairRow}>
                <Text style={styles.totalSubLabel}>Subtotal</Text>
                <Text style={styles.totalSubVal}>{formatRupiah(trx.subtotal)}</Text>
              </View>
              {trx.lineDiscount > 0 ? (
                <View style={styles.pairRow}>
                  <Text style={styles.discountText}>Diskon grosir</Text>
                  <Text style={styles.discountText}>-{formatRupiah(trx.lineDiscount)}</Text>
                </View>
              ) : null}
              {trx.manualDiscount > 0 ? (
                <View style={styles.pairRow}>
                  <Text style={styles.discountText}>Diskon manual</Text>
                  <Text style={styles.discountText}>-{formatRupiah(trx.manualDiscount)}</Text>
                </View>
              ) : null}
            </>
          ) : null}

          <View style={styles.grandTotalRow}>
            <Text style={styles.grandTotalLabel}>{isUnpaid ? 'TOTAL TAGIHAN' : 'TOTAL'}</Text>
            <Text style={styles.grandTotalVal}>{formatRupiah(trx.total)}</Text>
          </View>

          {trx.payments.map((p) => (
            <View key={p.id} style={styles.pairRow}>
              <Text style={styles.totalSubLabel}>{PAYMENT_METHOD_LABELS[p.method]}</Text>
              <Text style={styles.totalSubVal}>{formatRupiah(p.amount)}</Text>
            </View>
          ))}
          {trx.changeAmount > 0 ? (
            <View style={styles.pairRow}>
              <Text style={styles.totalSubLabel}>Kembalian</Text>
              <Text style={styles.totalSubVal}>{formatRupiah(trx.changeAmount)}</Text>
            </View>
          ) : null}
          {trx.remainingAmount > 0 ? (
            <View style={styles.pairRow}>
              <Text style={styles.remainingText}>Sisa Tagihan</Text>
              <Text style={styles.remainingText}>{formatRupiah(trx.remainingAmount)}</Text>
            </View>
          ) : null}
        </View>

        {isUnpaid && settings.paymentInfo.trim() ? (
          <View style={styles.paymentInfoBox}>
            <Text style={styles.paymentInfoTitle}>INFO PEMBAYARAN</Text>
            <Text style={styles.paymentInfoText}>{settings.paymentInfo.trim()}</Text>
          </View>
        ) : null}
      </View>

      {/* Tombol Aksi Utama */}
      <View style={styles.actions}>
        <Button
          label={
            exportingPdf
              ? 'Membuat PDF…'
              : isUnpaid
                ? 'Kirim Tagihan PDF (WhatsApp)'
                : 'Kirim Struk PDF (WhatsApp)'
          }
          onPress={() => void handleSharePdf()}
          disabled={exportingPdf}
        />
        <Button
          label="Bagikan Teks (WhatsApp)"
          variant="secondary"
          onPress={() => void handleShareText()}
        />
        <Button
          label="Cetak Struk Fisik (Thermal)"
          variant="secondary"
          onPress={handlePrintThermal}
        />
        <Button label="Transaksi Baru" variant="ghost" onPress={() => router.replace('/(tabs)')} />
      </View>

      {/* Pelunasan Cepat untuk Tagihan Remote */}
      {isUnpaid ? (
        <View style={styles.settleCard}>
          <Text style={styles.settleTitle}>Customer Sudah Bayar?</Text>
          <Text style={styles.settleDesc}>
            Pilih metode bayar lalu tekan Tandai Lunas untuk mengubah tagihan ini menjadi Struk
            Lunas.
          </Text>
          <View style={styles.segmentRow}>
            {METHODS.map((m) => {
              const active = settleMethod === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setSettleMethod(m)}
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
            label={settling ? 'Memproses…' : `Tandai Lunas (${formatRupiah(trx.remainingAmount)})`}
            onPress={() => void handleSettle()}
            disabled={settling}
          />
        </View>
      ) : null}

      {/* Kunci Lisensi Digital (hanya setelah lunas) */}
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
                    label={lic.sentAt ? 'Kirim Ulang Kunci PDF' : 'Kirim Kunci Lisensi PDF'}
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

      {/* Pratinjau Struk Thermal 58/80 mm (opsional) */}
      <Pressable style={styles.toggleThermal} onPress={() => setShowThermalPreview((v) => !v)}>
        <Text style={styles.toggleThermalText}>
          {showThermalPreview
            ? `− Sembunyikan format kertas ${settings.paperWidth} mm`
            : `+ Lihat format cetak thermal ${settings.paperWidth} mm`}
        </Text>
      </Pressable>

      {showThermalPreview ? (
        <View style={styles.paper}>
          <Text style={styles.receiptMono} selectable>
            {thermalText}
          </Text>
        </View>
      ) : null}

      {/* Void Transaksi */}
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
                  onPress={() => void handleConfirmVoid()}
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
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { fontSize: 15, color: colors.inkSecondary },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
  digitalCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
  },
  digitalHeader: { alignItems: 'center', gap: 4 },
  storeName: { fontSize: 22, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  storeMeta: { fontSize: 13, color: colors.inkSecondary, textAlign: 'center' },
  statusBadge: {
    marginTop: spacing.sm,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  badgePaid: { backgroundColor: colors.primarySoft },
  badgeUnpaid: { backgroundColor: colors.amberSoft },
  badgeVoided: { backgroundColor: colors.dangerSoft },
  statusBadgeText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.7 },
  badgePaidText: { color: colors.primary },
  badgeUnpaidText: { color: colors.amber },
  badgeVoidedText: { color: colors.danger },
  dashed: { borderBottomWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong },
  metaBlock: { gap: 2 },
  metaText: { fontSize: 13, color: colors.inkSecondary },
  itemsBlock: { gap: spacing.md },
  itemRow: { gap: 2 },
  itemName: { fontSize: 15, fontWeight: '700', color: colors.ink },
  pairRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  itemSub: { fontSize: 13, color: colors.inkSecondary },
  itemAmount: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'], color: colors.ink },
  discountText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  snText: { fontSize: 12, color: colors.inkMuted },
  totalsBlock: { gap: 6 },
  totalSubLabel: { fontSize: 14, color: colors.inkSecondary },
  totalSubVal: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingTop: 6,
  },
  grandTotalLabel: { fontSize: 15, fontWeight: '800', color: colors.ink },
  grandTotalVal: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  remainingText: { fontSize: 15, fontWeight: '800', color: colors.amber },
  paymentInfoBox: {
    backgroundColor: colors.amberSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  paymentInfoTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, color: colors.amber },
  paymentInfoText: { fontSize: 13, lineHeight: 19, color: colors.ink },
  actions: { gap: spacing.sm },
  settleCard: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  settleTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  settleDesc: { fontSize: 13, color: colors.inkSecondary },
  segmentRow: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.xs },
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
  toggleThermal: { minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  toggleThermalText: { fontSize: 13, fontWeight: '700', color: colors.inkSecondary },
  paper: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  receiptMono: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink,
  },
  voidCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  voidTitle: { fontSize: 15, fontWeight: '800', color: colors.danger },
  voidDesc: { fontSize: 13, color: colors.inkSecondary },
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
  voidBtnRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  flexOne: { flex: 1 },
  licenseCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  licenseTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, color: colors.primary },
  licenseHint: { fontSize: 13, color: colors.inkSecondary },
  licenseRow: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
  },
  licenseProduct: { fontSize: 14, fontWeight: '700', color: colors.ink },
  licenseKey: { fontSize: 15, fontWeight: '800', color: colors.primary },
  licensePending: { fontSize: 13, fontWeight: '600', color: colors.amber },
});
