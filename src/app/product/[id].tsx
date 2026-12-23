import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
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
import { createProduct, getProductById, setProductArchived, updateProduct } from '@/db';
import {
  PRODUCT_TYPE_LABELS,
  validateProductInput,
  type Product,
  type ProductType,
  type WarrantyUnit,
} from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

function parseWholeNumber(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  return digits ? Number.parseInt(digits, 10) : 0;
}

export default function ProductFormScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const db = useSQLiteContext();

  const [existing, setExisting] = useState<Product | null>(null);
  const [type, setType] = useState<ProductType>('goods');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [priceText, setPriceText] = useState('');
  const [stockText, setStockText] = useState('0');
  const [requiresSerial, setRequiresSerial] = useState(false);
  const [warrantyText, setWarrantyText] = useState('0');
  const [warrantyUnit, setWarrantyUnit] = useState<WarrantyUnit>('months');
  const [softwareVersion, setSoftwareVersion] = useState('');
  const [supportMonthsText, setSupportMonthsText] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isNew || !id) return;
    let active = true;
    getProductById(db, id).then((p) => {
      if (!active || !p) return;
      setExisting(p);
      setType(p.type);
      setName(p.name);
      setCategory(p.category);
      setPriceText(String(p.price));
      setStockText(String(p.stock ?? 0));
      setRequiresSerial(p.requiresSerial);
      setWarrantyText(String(p.warrantyDuration));
      setWarrantyUnit(p.warrantyUnit);
      setSoftwareVersion(p.softwareVersion ?? '');
      setSupportMonthsText(p.supportDurationMonths != null ? String(p.supportDurationMonths) : '');
      setIsFavorite(p.isFavorite);
    });
    return () => {
      active = false;
    };
  }, [db, id, isNew]);

  const handleSave = async () => {
    const input = {
      type,
      name,
      category,
      price: parseWholeNumber(priceText),
      stock: type === 'goods' ? parseWholeNumber(stockText) : null,
      requiresSerial: type === 'goods' ? requiresSerial : false,
      warrantyDuration: type === 'goods' ? parseWholeNumber(warrantyText) : 0,
      warrantyUnit,
      softwareVersion: type === 'software' ? softwareVersion : null,
      supportDurationMonths:
        type === 'software' && supportMonthsText.trim() !== ''
          ? parseWholeNumber(supportMonthsText)
          : null,
      isFavorite,
    };

    const errors = validateProductInput(input);
    if (errors.length > 0) {
      Alert.alert('Periksa isian', errors[0].message);
      return;
    }

    setSaving(true);
    try {
      if (isNew) {
        await createProduct(db, input);
      } else if (id) {
        await updateProduct(db, id, input);
      }
      router.back();
    } catch (err) {
      Alert.alert('Gagal menyimpan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = () => {
    if (!existing) return;
    const willArchive = existing.isActive;
    Alert.alert(
      willArchive ? 'Arsipkan produk?' : 'Aktifkan kembali?',
      willArchive
        ? 'Produk arsip tidak muncul di kasir, tetapi riwayat transaksi tetap aman.'
        : 'Produk akan muncul kembali di daftar aktif dan kasir.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: willArchive ? 'Arsipkan' : 'Aktifkan',
          style: willArchive ? 'destructive' : 'default',
          onPress: async () => {
            await setProductArchived(db, existing.id, willArchive);
            router.back();
          },
        },
      ],
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: isNew ? 'Produk Baru' : 'Edit Produk' }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.label}>Jenis Produk</Text>
          <View style={styles.segmentRow}>
            {(['goods', 'software', 'service'] as const).map((t) => {
              const selected = type === t;
              return (
                <Pressable
                  key={t}
                  disabled={!isNew}
                  onPress={() => setType(t)}
                  style={[
                    styles.segment,
                    selected && styles.segmentActive,
                    !isNew && !selected && styles.segmentLocked,
                  ]}
                >
                  <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                    {PRODUCT_TYPE_LABELS[t]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Nama Produk</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Contoh: SSD SATA 256GB"
            placeholderTextColor={colors.inkMuted}
          />

          <Text style={styles.label}>Kategori</Text>
          <TextInput
            style={styles.input}
            value={category}
            onChangeText={setCategory}
            placeholder="Contoh: Storage, Aksesori, Software, Jasa"
            placeholderTextColor={colors.inkMuted}
          />

          <Text style={styles.label}>Harga Jual (Rp)</Text>
          <TextInput
            style={styles.input}
            value={priceText}
            onChangeText={setPriceText}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={colors.inkMuted}
          />

          <View style={styles.switchRow}>
            <View style={styles.flexOne}>
              <Text style={styles.switchLabel}>Produk Favorit</Text>
              <Text style={styles.switchHint}>Tampil di bagian atas kasir</Text>
            </View>
            <Switch
              value={isFavorite}
              onValueChange={setIsFavorite}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
            />
          </View>
        </View>

        {type === 'goods' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Detail Barang</Text>

            {isNew ? (
              <>
                <Text style={styles.label}>Stok Awal</Text>
                <TextInput
                  style={styles.input}
                  value={stockText}
                  onChangeText={setStockText}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor={colors.inkMuted}
                />
              </>
            ) : (
              <View style={styles.stockInfoRow}>
                <View>
                  <Text style={styles.label}>Stok Saat Ini</Text>
                  <Text style={styles.stockValue}>{existing?.stock ?? 0} unit</Text>
                </View>
                <Button
                  label="+ Stok Masuk"
                  variant="secondary"
                  onPress={() =>
                    router.push({ pathname: '/product/stock-in', params: { productId: id } })
                  }
                />
              </View>
            )}

            <View style={styles.switchRow}>
              <View style={styles.flexOne}>
                <Text style={styles.switchLabel}>Wajib Nomor Seri</Text>
                <Text style={styles.switchHint}>Kasir harus isi nomor seri per unit</Text>
              </View>
              <Switch
                value={requiresSerial}
                onValueChange={setRequiresSerial}
                trackColor={{ false: colors.borderStrong, true: colors.primary }}
              />
            </View>

            <Text style={styles.label}>Lama Garansi (0 = tanpa garansi)</Text>
            <View style={styles.warrantyRow}>
              <TextInput
                style={[styles.input, styles.flexOne]}
                value={warrantyText}
                onChangeText={setWarrantyText}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.inkMuted}
              />
              {(['days', 'months'] as const).map((unit) => {
                const active = warrantyUnit === unit;
                return (
                  <Pressable
                    key={unit}
                    onPress={() => setWarrantyUnit(unit)}
                    style={[styles.unitBtn, active && styles.segmentActive]}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {unit === 'days' ? 'Hari' : 'Bulan'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {type === 'software' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Detail Software</Text>

            <Text style={styles.label}>Versi Software (opsional)</Text>
            <TextInput
              style={styles.input}
              value={softwareVersion}
              onChangeText={setSoftwareVersion}
              placeholder="Contoh: 2.0"
              placeholderTextColor={colors.inkMuted}
            />

            <Text style={styles.label}>Masa Dukungan (bulan, opsional)</Text>
            <TextInput
              style={styles.input}
              value={supportMonthsText}
              onChangeText={setSupportMonthsText}
              keyboardType="number-pad"
              placeholder="Contoh: 12"
              placeholderTextColor={colors.inkMuted}
            />
          </View>
        ) : null}

        <Button
          label={saving ? 'Menyimpan…' : isNew ? 'Simpan Produk' : 'Simpan Perubahan'}
          onPress={handleSave}
          disabled={saving}
        />

        {!isNew && existing ? (
          <Button
            label={existing.isActive ? 'Arsipkan Produk' : 'Aktifkan Kembali'}
            variant={existing.isActive ? 'danger' : 'secondary'}
            onPress={handleToggleArchive}
          />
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
  segmentLocked: {
    opacity: 0.45,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.inkSecondary,
  },
  segmentTextActive: {
    color: colors.primary,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
    minHeight: MIN_TOUCH,
  },
  switchLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  switchHint: {
    fontSize: 12,
    color: colors.inkMuted,
  },
  flexOne: {
    flex: 1,
  },
  stockInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stockValue: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  warrantyRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  unitBtn: {
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paper,
  },
});
