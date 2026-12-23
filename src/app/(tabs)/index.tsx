import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getStoreSettings, listProducts, type StoreSettings } from '@/db';
import { formatRupiah, PRODUCT_TYPE_LABELS, type Product } from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

export default function CashierTabScreen() {
  const db = useSQLiteContext();
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [products, setProducts] = useState<Product[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getStoreSettings(db), listProducts(db)]).then(([s, p]) => {
        if (!active) return;
        setSettings(s);
        setProducts(p);
      });
      return () => {
        active = false;
      };
    }, [db]),
  );

  const favorites = products.filter((p) => p.isFavorite);
  const lowStockCount = products.filter((p) => p.type === 'goods' && (p.stock ?? 0) <= 3).length;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <View>
            <View style={styles.badge}>
              <View style={styles.dot} />
              <Text style={styles.badgeText}>OFFLINE · SIAP</Text>
            </View>
            <Text style={styles.storeName}>
              {settings?.storeName ? settings.storeName : 'strukU'}
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/(tabs)/settings')}
            accessibilityRole="button"
            accessibilityLabel="Buka Pengaturan"
            style={styles.iconBtn}
          >
            <Ionicons name="settings-outline" size={22} color={colors.ink} />
          </Pressable>
        </View>

        <View style={styles.statsRow}>
          <Pressable style={styles.statCard} onPress={() => router.push('/(tabs)/products')}>
            <Text style={styles.statNumber}>{products.length}</Text>
            <Text style={styles.statLabel}>Produk aktif</Text>
          </Pressable>
          <Pressable style={styles.statCard} onPress={() => router.push('/(tabs)/products')}>
            <Text style={[styles.statNumber, lowStockCount > 0 && styles.warnNumber]}>
              {lowStockCount}
            </Text>
            <Text style={styles.statLabel}>Stok menipis (≤3)</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Produk Favorit</Text>
            <Pressable onPress={() => router.push('/product/new')}>
              <Text style={styles.linkText}>+ Tambah Produk</Text>
            </Pressable>
          </View>

          {favorites.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Belum ada produk favorit</Text>
              <Text style={styles.emptyDesc}>
                Tandai produk yang sering dijual sebagai favorit di menu Produk agar transaksi lebih
                cepat.
              </Text>
            </View>
          ) : (
            <View style={styles.favList}>
              {favorites.map((item) => (
                <Pressable
                  key={item.id}
                  style={styles.favItem}
                  onPress={() => router.push(`/product/${item.id}`)}
                >
                  <View style={styles.favMeta}>
                    <Text style={styles.favName}>{item.name}</Text>
                    <Text style={styles.favSub}>
                      {PRODUCT_TYPE_LABELS[item.type]} · {item.category}
                      {item.type === 'goods' ? ` · Stok ${item.stock ?? 0}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.favPrice}>{formatRupiah(item.price)}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={styles.noticeCard}>
          <Ionicons name="construct-outline" size={20} color={colors.primary} />
          <Text style={styles.noticeText}>
            Layar keranjang kasir & cetak struk masuk tahap M2. Saat ini kamu sudah bisa menyiapkan
            profil toko, PIN, daftar produk, dan stok awal.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.primarySoft,
    marginBottom: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: colors.primary,
  },
  storeName: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.ink,
  },
  iconBtn: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 4,
  },
  statNumber: {
    fontSize: 28,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  warnNumber: {
    color: colors.amber,
  },
  statLabel: {
    fontSize: 13,
    color: colors.inkSecondary,
  },
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  emptyDesc: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkSecondary,
  },
  favList: {
    gap: spacing.sm,
  },
  favItem: {
    minHeight: MIN_TOUCH + 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  favMeta: {
    flex: 1,
    paddingRight: spacing.md,
    gap: 2,
  },
  favName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
  },
  favSub: {
    fontSize: 13,
    color: colors.inkMuted,
  },
  favPrice: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.primary,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: colors.ink,
  },
});
