import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { listProducts, toggleProductFavorite } from '@/db';
import {
  filterProducts,
  formatRupiah,
  PRODUCT_TYPE_LABELS,
  type Product,
  type ProductType,
} from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

const TYPE_FILTERS: { key: ProductType | 'all'; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'goods', label: 'Barang' },
  { key: 'software', label: 'Software' },
  { key: 'service', label: 'Jasa' },
];

export default function ProductsScreen() {
  const db = useSQLiteContext();
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<ProductType | 'all'>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const reload = useCallback(() => {
    listProducts(db, { includeArchived: true }).then(setProducts);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const visible = useMemo(
    () =>
      filterProducts(products, {
        query,
        type: typeFilter,
        favoritesOnly,
        includeArchived: showArchived,
      }),
    [favoritesOnly, products, query, showArchived, typeFilter],
  );

  const handleToggleFav = useCallback(
    async (item: Product) => {
      await toggleProductFavorite(db, item.id, !item.isFavorite);
      reload();
    },
    [db, reload],
  );

  const renderItem = useCallback(
    ({ item }: { item: Product }) => {
      const lowStock = item.type === 'goods' && (item.stock ?? 0) <= 3;
      return (
        <Pressable
          style={[styles.card, !item.isActive && styles.cardArchived]}
          onPress={() => router.push(`/product/${item.id}`)}
        >
          <View style={styles.cardMain}>
            <View style={styles.topMeta}>
              <Text style={styles.typePill}>{PRODUCT_TYPE_LABELS[item.type]}</Text>
              <Text style={styles.category}>{item.category}</Text>
              {!item.isActive ? <Text style={styles.archivedPill}>Arsip</Text> : null}
            </View>
            <Text style={styles.name}>{item.name}</Text>
            <View style={styles.bottomMeta}>
              <Text style={styles.price}>{formatRupiah(item.price)}</Text>
              {item.type === 'goods' ? (
                <Text style={[styles.stock, lowStock && styles.stockLow]}>
                  Stok: {item.stock ?? 0}
                </Text>
              ) : null}
              {item.type === 'software' && item.softwareVersion ? (
                <Text style={styles.version}>v{item.softwareVersion}</Text>
              ) : null}
            </View>
          </View>

          <Pressable
            onPress={() => void handleToggleFav(item)}
            accessibilityRole="button"
            accessibilityLabel={item.isFavorite ? 'Hapus dari favorit' : 'Tandai favorit'}
            style={styles.favBtn}
          >
            <Ionicons
              name={item.isFavorite ? 'star' : 'star-outline'}
              size={22}
              color={item.isFavorite ? colors.amber : colors.inkMuted}
            />
          </Pressable>
        </Pressable>
      );
    },
    [handleToggleFav],
  );

  return (
    <View style={styles.screen}>
      <View style={styles.controls}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.inkMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Cari nama produk atau kategori…"
            placeholderTextColor={colors.inkMuted}
            clearButtonMode="while-editing"
          />
        </View>

        <View style={styles.chipsRow}>
          {TYPE_FILTERS.map((f) => {
            const active = typeFilter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setTypeFilter(f.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setFavoritesOnly((v) => !v)}
            style={[styles.chip, favoritesOnly && styles.chipActive]}
          >
            <Text style={[styles.chipText, favoritesOnly && styles.chipTextActive]}>★ Favorit</Text>
          </Pressable>
          <Pressable
            onPress={() => setShowArchived((v) => !v)}
            style={[styles.chip, showArchived && styles.chipActive]}
          >
            <Text style={[styles.chipText, showArchived && styles.chipTextActive]}>Arsip</Text>
          </Pressable>
        </View>

        <View style={styles.actionsRow}>
          <Button
            label="+ Produk"
            onPress={() => router.push('/product/new')}
            style={styles.flexOne}
          />
          <Button
            label="Stok Masuk"
            variant="secondary"
            onPress={() => router.push('/product/stock-in')}
          />
          <Button label="Diskon" variant="secondary" onPress={() => router.push('/discounts')} />
          <Button
            label="Diskon"
            variant="secondary"
            onPress={() => router.push('/discounts')}
          />
        </View>
      </View>

      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Belum ada produk yang cocok</Text>
            <Text style={styles.emptyDesc}>
              Tekan &quot;+ Produk Baru&quot; untuk menambahkan barang, software, atau jasa.
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  controls: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  searchBox: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.ink,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.inkSecondary,
  },
  chipTextActive: {
    color: colors.primary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexOne: {
    flex: 1,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.md,
  },
  cardArchived: {
    opacity: 0.65,
  },
  cardMain: {
    flex: 1,
    gap: 4,
  },
  topMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  typePill: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  archivedPill: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.inkMuted,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  category: {
    fontSize: 12,
    color: colors.inkMuted,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  bottomMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: 2,
  },
  price: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  stock: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    color: colors.inkSecondary,
  },
  stockLow: {
    color: colors.amber,
  },
  version: {
    fontSize: 13,
    color: colors.inkMuted,
  },
  favBtn: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    paddingVertical: spacing.xxl,
    alignItems: 'center',
    gap: spacing.xs,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  emptyDesc: {
    fontSize: 14,
    color: colors.inkSecondary,
    textAlign: 'center',
  },
});
