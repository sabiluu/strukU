import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getStoreSettings, listActiveDiscountRules, listProducts, type StoreSettings } from '@/db';
import {
  calculateCart,
  filterProducts,
  formatRupiah,
  PRODUCT_TYPE_LABELS,
  toLocalDateString,
  type DiscountRule,
  type Product,
  type ProductType,
} from '@/domain';
import { useCart } from '@/state/CartContext';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

type FilterChip = 'all' | 'fav' | ProductType;

const CHIPS: { key: FilterChip; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'fav', label: '★ Favorit' },
  { key: 'goods', label: 'Barang' },
  { key: 'software', label: 'Software' },
  { key: 'service', label: 'Jasa' },
];

export default function CashierTabScreen() {
  const db = useSQLiteContext();
  const { entries, addProduct, setQuantity, clearCart } = useCart();

  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [rules, setRules] = useState<DiscountRule[]>([]);
  const [query, setQuery] = useState('');
  const [chip, setChip] = useState<FilterChip>('all');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getStoreSettings(db), listProducts(db), listActiveDiscountRules(db)]).then(
        ([s, p, r]) => {
          if (!active) return;
          setSettings(s);
          setProducts(p);
          setRules(r);
        },
      );
      return () => {
        active = false;
      };
    }, [db]),
  );

  const qtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) map.set(e.product.id, e.qty);
    return map;
  }, [entries]);

  const visibleProducts = useMemo(
    () =>
      filterProducts(products, {
        query,
        type: chip === 'all' || chip === 'fav' ? 'all' : chip,
        favoritesOnly: chip === 'fav',
      }),
    [chip, products, query],
  );

  const todayYmd = toLocalDateString(new Date());
  const cartSummary = useMemo(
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
      ),
    [entries, rules, todayYmd],
  );

  const totalUnits = useMemo(() => entries.reduce((sum, e) => sum + e.qty, 0), [entries]);

  const warnInsufficientStock = useCallback((product: Product, available: number) => {
    Alert.alert(
      'Stok tidak cukup',
      `"${product.name}" hanya tersisa ${available} unit. Ingin tambah stok sekarang?`,
      [
        { text: 'Tutup', style: 'cancel' },
        {
          text: 'Stok Masuk',
          onPress: () =>
            router.push({ pathname: '/product/stock-in', params: { productId: product.id } }),
        },
      ],
    );
  }, []);

  const handleAdd = useCallback(
    (product: Product) => {
      const res = addProduct(product);
      if (!res.ok) warnInsufficientStock(product, res.available);
    },
    [addProduct, warnInsufficientStock],
  );

  const handleStep = useCallback(
    (product: Product, nextQty: number) => {
      const res = setQuantity(product.id, nextQty);
      if (!res.ok) warnInsufficientStock(product, res.available);
    },
    [setQuantity, warnInsufficientStock],
  );

  const renderProduct = useCallback(
    ({ item }: { item: Product }) => {
      const inCartQty = qtyByProductId.get(item.id) ?? 0;
      const outOfStock = item.type === 'goods' && (item.stock ?? 0) <= 0;

      return (
        <Pressable
          onPress={() => handleAdd(item)}
          style={[
            styles.productCard,
            inCartQty > 0 && styles.productCardActive,
            outOfStock && styles.productCardOut,
          ]}
        >
          <View style={styles.productInfo}>
            <View style={styles.metaRow}>
              <Text style={styles.typePill}>{PRODUCT_TYPE_LABELS[item.type]}</Text>
              <Text style={styles.category}>{item.category}</Text>
              {item.requiresSerial ? <Text style={styles.snPill}>SN</Text> : null}
            </View>
            <Text style={styles.productName}>{item.name}</Text>
            <View style={styles.priceRow}>
              <Text style={styles.price}>{formatRupiah(item.price)}</Text>
              {item.type === 'goods' ? (
                <Text style={[styles.stock, outOfStock && styles.stockOut]}>
                  {outOfStock ? 'Stok habis' : `Stok ${item.stock ?? 0}`}
                </Text>
              ) : null}
            </View>
          </View>

          {inCartQty > 0 ? (
            <View style={styles.stepper}>
              <Pressable
                onPress={() => handleStep(item, inCartQty - 1)}
                accessibilityRole="button"
                accessibilityLabel={`Kurangi ${item.name}`}
                style={styles.stepBtn}
              >
                <Ionicons name="remove" size={20} color={colors.ink} />
              </Pressable>
              <Text style={styles.stepQty}>{inCartQty}</Text>
              <Pressable
                onPress={() => handleStep(item, inCartQty + 1)}
                accessibilityRole="button"
                accessibilityLabel={`Tambah ${item.name}`}
                style={[styles.stepBtn, styles.stepBtnAdd]}
              >
                <Ionicons name="add" size={20} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : (
            <View style={styles.addBadge}>
              <Ionicons name="add" size={22} color={colors.primary} />
            </View>
          )}
        </Pressable>
      );
    },
    [handleAdd, handleStep, qtyByProductId],
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.topBar}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.storeName}>
              {settings?.storeName ? settings.storeName : 'strukU Kasir'}
            </Text>
            <Text style={styles.dateText}>Offline · {todayYmd}</Text>
          </View>
          {entries.length > 0 ? (
            <Pressable onPress={clearCart} accessibilityRole="button" style={styles.clearBtn}>
              <Text style={styles.clearText}>Kosongkan</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.inkMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Cari produk atau kategori…"
            placeholderTextColor={colors.inkMuted}
            clearButtonMode="while-editing"
          />
        </View>

        <View style={styles.chipsRow}>
          {CHIPS.map((c) => {
            const active = chip === c.key;
            return (
              <Pressable
                key={c.key}
                onPress={() => setChip(c.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <FlatList
        data={visibleProducts}
        keyExtractor={(item) => item.id}
        renderItem={renderProduct}
        contentContainerStyle={[
          styles.listContent,
          entries.length > 0 && styles.listWithCartPadding,
        ]}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              {products.length === 0 ? 'Belum ada produk' : 'Produk tidak ditemukan'}
            </Text>
            <Text style={styles.emptyDesc}>
              {products.length === 0
                ? 'Tambahkan barang, software, atau jasa di tab Produk untuk mulai berjualan.'
                : 'Coba kata kunci lain atau ubah filter di atas.'}
            </Text>
            {products.length === 0 ? (
              <Pressable style={styles.emptyBtn} onPress={() => router.push('/product/new')}>
                <Text style={styles.emptyBtnText}>+ Tambah Produk Pertama</Text>
              </Pressable>
            ) : null}
          </View>
        }
      />

      {entries.length > 0 ? (
        <View style={styles.cartBar}>
          <View style={styles.cartSummary}>
            <Text style={styles.cartCount}>
              {totalUnits} item
              {cartSummary.lineDiscount > 0
                ? ` · Hemat ${formatRupiah(cartSummary.lineDiscount)}`
                : ''}
            </Text>
            <Text style={styles.cartTotal}>{formatRupiah(cartSummary.total)}</Text>
          </View>
          <Pressable
            onPress={() => router.push('/checkout')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.payBtn, pressed && styles.payBtnPressed]}
          >
            <Text style={styles.payBtnText}>Bayar</Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  topBar: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  storeName: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: colors.ink,
  },
  dateText: {
    fontSize: 12,
    color: colors.inkMuted,
  },
  clearBtn: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.dangerSoft,
  },
  clearText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.danger,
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
    gap: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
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
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  listWithCartPadding: {
    paddingBottom: 112,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  productCardActive: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  productCardOut: {
    opacity: 0.6,
  },
  productInfo: {
    flex: 1,
    gap: 3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  typePill: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  snPill: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.amber,
    backgroundColor: colors.amberSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  category: {
    fontSize: 12,
    color: colors.inkMuted,
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  price: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  stock: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.inkSecondary,
  },
  stockOut: {
    color: colors.danger,
  },
  addBadge: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnAdd: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  stepQty: {
    minWidth: 24,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  cartBar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  cartSummary: {
    flex: 1,
    gap: 2,
  },
  cartCount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D1D5DB',
  },
  cartTotal: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: '#FFFFFF',
  },
  payBtn: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
  payBtnPressed: {
    backgroundColor: colors.primaryPressed,
  },
  payBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  empty: {
    paddingVertical: spacing.xxl,
    alignItems: 'center',
    gap: spacing.sm,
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
  emptyBtn: {
    marginTop: spacing.sm,
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    justifyContent: 'center',
  },
  emptyBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
