import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { listProducts, listStockMovements, recordStockIn } from '@/db';
import { validateStockIn, type Product, type StockMovement } from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

export default function StockInScreen() {
  const { productId: initialProductId } = useLocalSearchParams<{ productId?: string }>();
  const db = useSQLiteContext();

  const [goods, setGoods] = useState<Product[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialProductId ?? null);
  const [qtyText, setQtyText] = useState('');
  const [note, setNote] = useState('');
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [saving, setSaving] = useState(false);

  const loadGoods = useCallback(async () => {
    const all = await listProducts(db);
    const onlyGoods = all.filter((p) => p.type === 'goods');
    setGoods(onlyGoods);
    setSelectedId((prev) => prev ?? onlyGoods[0]?.id ?? null);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void loadGoods();
    }, [loadGoods]),
  );

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    listStockMovements(db, selectedId).then((rows) => {
      if (active) setMovements(rows);
    });
    return () => {
      active = false;
    };
  }, [db, selectedId, goods]);

  const selectedProduct = goods.find((p) => p.id === selectedId) ?? null;

  const handleSubmit = async () => {
    if (!selectedId) {
      Alert.alert('Pilih barang', 'Tambahkan produk berjenis barang terlebih dahulu.');
      return;
    }
    const qty = Number.parseInt(qtyText.replace(/[^\d]/g, ''), 10);
    const err = validateStockIn(qty);
    if (err) {
      Alert.alert('Jumlah tidak valid', err);
      return;
    }

    setSaving(true);
    try {
      await recordStockIn(db, selectedId, qty, note);
      setQtyText('');
      setNote('');
      await loadGoods();
      Alert.alert('Stok bertambah', `+${qty} unit berhasil dicatat.`);
    } catch (e) {
      Alert.alert('Gagal', e instanceof Error ? e.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Pilih Barang</Text>
        {goods.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada produk berjenis barang.</Text>
        ) : (
          <View style={styles.pickerList}>
            {goods.map((item) => {
              const active = item.id === selectedId;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setSelectedId(item.id)}
                  style={[styles.pickerItem, active && styles.pickerItemActive]}
                >
                  <Text style={[styles.pickerName, active && styles.pickerNameActive]}>
                    {item.name}
                  </Text>
                  <Text style={styles.pickerStock}>Stok: {item.stock ?? 0}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {selectedProduct ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Catat Stok Masuk</Text>

          <Text style={styles.label}>Jumlah Masuk (unit)</Text>
          <TextInput
            style={styles.input}
            value={qtyText}
            onChangeText={setQtyText}
            keyboardType="number-pad"
            placeholder="Contoh: 10"
            placeholderTextColor={colors.inkMuted}
          />

          <Text style={styles.label}>Catatan (opsional)</Text>
          <TextInput
            style={styles.input}
            value={note}
            onChangeText={setNote}
            placeholder="Contoh: Kulakan supplier A"
            placeholderTextColor={colors.inkMuted}
          />

          <Button
            label={saving ? 'Menyimpan…' : 'Simpan Stok Masuk'}
            onPress={handleSubmit}
            disabled={saving}
            style={styles.submitBtn}
          />
        </View>
      ) : null}

      {selectedProduct ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Riwayat Stok — {selectedProduct.name}</Text>
          {movements.length === 0 ? (
            <Text style={styles.emptyText}>Belum ada riwayat pergerakan stok.</Text>
          ) : (
            movements.map((m) => (
              <View key={m.id} style={styles.movementRow}>
                <View style={styles.movementMeta}>
                  <Text style={styles.movementNote}>{m.note || 'Stok masuk'}</Text>
                  <Text style={styles.movementDate}>{m.occurredAt.slice(0, 10)}</Text>
                </View>
                <Text
                  style={[styles.movementDelta, m.quantityDelta < 0 && styles.movementDeltaNeg]}
                >
                  {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                </Text>
              </View>
            ))
          )}
        </View>
      ) : null}
    </ScrollView>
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
    gap: spacing.sm,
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
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  pickerNameActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  pickerStock: {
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
  submitBtn: {
    marginTop: spacing.sm,
  },
  movementRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  movementMeta: {
    flex: 1,
    gap: 2,
  },
  movementNote: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
  },
  movementDate: {
    fontSize: 12,
    color: colors.inkMuted,
  },
  movementDelta: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.primary,
  },
  movementDeltaNeg: {
    color: colors.danger,
  },
});
