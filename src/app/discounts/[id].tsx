import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Button } from '@/components/Button';
import {
  createDiscountRule,
  deleteDiscountRule,
  getDiscountRuleById,
  listProducts,
  updateDiscountRule,
} from '@/db';
import {
  discountAmount,
  formatRupiah,
  validateRule,
  type DiscountType,
  type Product,
} from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

const DISCOUNT_TYPES: { key: DiscountType; label: string; placeholder: string }[] = [
  { key: 'percent', label: 'Persen (%)', placeholder: 'Contoh: 10' },
  { key: 'amount_per_item', label: 'Potong Rp/item', placeholder: 'Contoh: 1500' },
  { key: 'fixed_price', label: 'Harga Grosir', placeholder: 'Contoh: 8500' },
];

function parseNumber(raw: string, allowDecimal: boolean): number {
  const cleaned = allowDecimal
    ? raw.replace(',', '.').replace(/[^\d.]/g, '')
    : raw.replace(/[^\d]/g, '');
  const parsed = allowDecimal ? Number.parseFloat(cleaned) : Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function DiscountFormScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const db = useSQLiteContext();

  const [products, setProducts] = useState<Product[]>([]);
  const [productQuery, setProductQuery] = useState('');
  const [productId, setProductId] = useState<string>('');
  const [minQtyText, setMinQtyText] = useState('6');
  const [type, setType] = useState<DiscountType>('percent');
  const [valueText, setValueText] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      listProducts(db),
      !isNew && id ? getDiscountRuleById(db, id) : Promise.resolve(null),
    ]).then(([allProducts, existing]) => {
      if (!mounted) return;
      setProducts(allProducts);
      if (existing) {
        setProductId(existing.productId);
        setMinQtyText(String(existing.minQty));
        setType(existing.type);
        setValueText(String(existing.value));
        setStartDate(existing.startDate ?? '');
        setEndDate(existing.endDate ?? '');
        setActive(existing.active);
      } else if (allProducts.length > 0) {
        setProductId(allProducts[0].id);
      }
    });
    return () => {
      mounted = false;
    };
  }, [db, id, isNew]);

  const filteredProducts = useMemo(() => {
    const needle = productQuery.trim().toLowerCase();
    if (!needle) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(needle) || p.category.toLowerCase().includes(needle),
    );
  }, [productQuery, products]);

  const selectedProduct = products.find((p) => p.id === productId) ?? null;
  const minQty = parseNumber(minQtyText, false);
  const value = parseNumber(valueText, type === 'percent');

  const simulation = useMemo(() => {
    if (!selectedProduct) return null;
    const errors = validateRule(
      { minQty, type, value, startDate: startDate || null, endDate: endDate || null },
      selectedProduct.price,
    );
    if (errors.length > 0) return { error: errors[0].message };

    const belowQty = minQty - 1;
    const belowTotal = selectedProduct.price * belowQty;
    const disc = discountAmount(
      { id: 'sim', productId: selectedProduct.id, minQty, type, value, active: true },
      selectedProduct.price,
      minQty,
    );
    const hitTotal = selectedProduct.price * minQty - disc;
    return { belowQty, belowTotal, hitQty: minQty, hitTotal, saved: disc };
  }, [endDate, minQty, selectedProduct, startDate, type, value]);

  const handleSave = async () => {
    if (!productId) {
      Alert.alert('Pilih produk', 'Tambahkan produk terlebih dahulu sebelum membuat diskon.');
      return;
    }

    setSaving(true);
    try {
      const input = {
        productId,
        minQty,
        type,
        value,
        startDate: startDate.trim() || null,
        endDate: endDate.trim() || null,
        active,
      };
      if (isNew) {
        await createDiscountRule(db, input);
      } else if (id) {
        await updateDiscountRule(db, id, input);
      }
      router.back();
    } catch (err) {
      Alert.alert('Periksa isian', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (isNew || !id) return;
    Alert.alert(
      'Hapus aturan diskon?',
      'Transaksi lama tidak akan berubah. Aturan ini tidak lagi berlaku untuk transaksi baru.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            await deleteDiscountRule(db, id);
            router.back();
          },
        },
      ],
    );
  };

  const currentTypeMeta = DISCOUNT_TYPES.find((t) => t.key === type) ?? DISCOUNT_TYPES[0];

  return (
    <>
      <Stack.Screen options={{ title: isNew ? 'Aturan Diskon Baru' : 'Edit Aturan Diskon' }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.cardTitle}>1. Pilih Produk</Text>
          {products.length > 5 ? (
            <TextInput
              style={styles.input}
              value={productQuery}
              onChangeText={setProductQuery}
              placeholder="Cari produk…"
              placeholderTextColor={colors.inkMuted}
            />
          ) : null}
          {products.length === 0 ? (
            <Text style={styles.emptyText}>Belum ada produk aktif.</Text>
          ) : (
            <View style={styles.pickerList}>
              {filteredProducts.map((p) => {
                const selected = p.id === productId;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setProductId(p.id)}
                    style={[styles.pickerItem, selected && styles.pickerItemActive]}
                  >
                    <Text style={[styles.pickerName, selected && styles.pickerNameActive]}>
                      {p.name}
                    </Text>
                    <Text style={styles.pickerPrice}>{formatRupiah(p.price)}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>2. Aturan Potongan</Text>

          <Text style={styles.label}>Minimal Beli (minimal 2 item)</Text>
          <TextInput
            style={styles.input}
            value={minQtyText}
            onChangeText={setMinQtyText}
            keyboardType="number-pad"
            placeholder="6"
            placeholderTextColor={colors.inkMuted}
          />

          <Text style={styles.label}>Jenis Potongan</Text>
          <View style={styles.segmentRow}>
            {DISCOUNT_TYPES.map((t) => {
              const selected = type === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setType(t.key)}
                  style={[styles.segment, selected && styles.segmentActive]}
                >
                  <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Nilai ({currentTypeMeta.label})</Text>
          <TextInput
            style={styles.input}
            value={valueText}
            onChangeText={setValueText}
            keyboardType={type === 'percent' ? 'decimal-pad' : 'number-pad'}
            placeholder={currentTypeMeta.placeholder}
            placeholderTextColor={colors.inkMuted}
          />

          <Text style={styles.label}>Tanggal Mulai (opsional, YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={startDate}
            onChangeText={setStartDate}
            placeholder="Kosongkan jika selalu berlaku"
            placeholderTextColor={colors.inkMuted}
          />

          <Text style={styles.label}>Tanggal Selesai (opsional, YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={endDate}
            onChangeText={setEndDate}
            placeholder="Kosongkan jika tanpa batas"
            placeholderTextColor={colors.inkMuted}
          />

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Status Aktif</Text>
            <Switch
              value={active}
              onValueChange={setActive}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
            />
          </View>
        </View>

        {selectedProduct && simulation ? (
          <View style={styles.simCard}>
            <Text style={styles.simTitle}>SIMULASI PERHITUNGAN</Text>
            {'error' in simulation ? (
              <Text style={styles.simError}>{simulation.error}</Text>
            ) : (
              <>
                <View style={styles.simRow}>
                  <Text style={styles.simLabel}>Beli {simulation.belowQty} item (normal)</Text>
                  <Text style={styles.simValue}>{formatRupiah(simulation.belowTotal)}</Text>
                </View>
                <View style={styles.simRow}>
                  <Text style={styles.simLabelBold}>Beli {simulation.hitQty} item (grosir)</Text>
                  <Text style={styles.simValueBold}>{formatRupiah(simulation.hitTotal)}</Text>
                </View>
                <Text style={styles.simSaved}>
                  Pembeli hemat {formatRupiah(simulation.saved)} untuk seluruh {simulation.hitQty}{' '}
                  item.
                </Text>
              </>
            )}
          </View>
        ) : null}

        <Button
          label={saving ? 'Menyimpan…' : isNew ? 'Simpan Aturan Diskon' : 'Simpan Perubahan'}
          onPress={handleSave}
          disabled={saving}
        />

        {!isNew ? (
          <Button label="Hapus Aturan Diskon" variant="danger" onPress={handleDelete} />
        ) : null}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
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
  emptyText: {
    fontSize: 14,
    color: colors.inkSecondary,
  },
  pickerList: {
    gap: spacing.xs,
  },
  pickerItem: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.paper,
  },
  pickerItemActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  pickerName: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
  },
  pickerNameActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  pickerPrice: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors.inkSecondary,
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
  segmentRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  segment: {
    flex: 1,
    minHeight: MIN_TOUCH,
    paddingHorizontal: 6,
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
    fontSize: 12,
    fontWeight: '700',
    color: colors.inkSecondary,
    textAlign: 'center',
  },
  segmentTextActive: {
    color: colors.primary,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: MIN_TOUCH,
    marginTop: spacing.xs,
  },
  switchLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  simCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  simTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: colors.primary,
  },
  simError: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.danger,
  },
  simRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  simLabel: {
    fontSize: 14,
    color: colors.inkSecondary,
  },
  simValue: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    color: colors.inkSecondary,
  },
  simLabelBold: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.ink,
  },
  simValueBold: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.primary,
  },
  simSaved: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
  },
});
