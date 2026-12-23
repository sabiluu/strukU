import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { calculateCart, formatRupiah, type DiscountRule } from '@/domain';

const SAMPLE_RULES: DiscountRule[] = [
  {
    id: 'demo-grosir',
    productId: 'flashdisk-32',
    minQty: 6,
    type: 'percent',
    value: 10,
    active: true,
  },
];

const SAMPLE_CART = calculateCart(
  [{ productId: 'flashdisk-32', name: 'Flashdisk 32GB', unitPrice: 10_000, qty: 6 }],
  SAMPLE_RULES,
  '2026-12-23',
);

export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.container}>
        <View style={styles.badge}>
          <View style={styles.dot} />
          <Text style={styles.badgeText}>MODE OFFLINE · M0</Text>
        </View>

        <Text style={styles.title}>strukU</Text>
        <Text style={styles.subtitle}>
          Kasir Android offline untuk toko komputer, software, dan jasa service.
        </Text>

        <View style={styles.receipt}>
          <Text style={styles.receiptHeader}>CONTOH PERHITUNGAN GROSIR</Text>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.itemText}>Flashdisk 32GB × 6</Text>
            <Text style={styles.mono}>{formatRupiah(SAMPLE_CART.subtotal)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.discountText}>Diskon grosir (10%)</Text>
            <Text style={styles.discountMono}>-{formatRupiah(SAMPLE_CART.lineDiscount)}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.totalLabel}>TOTAL</Text>
            <Text style={styles.totalValue}>{formatRupiah(SAMPLE_CART.total)}</Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FAF8F4',
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#E6F4F1',
    marginBottom: 16,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0F766E',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: '#0F766E',
  },
  title: {
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -0.8,
    color: '#14171A',
  },
  subtitle: {
    marginTop: 8,
    fontSize: 16,
    lineHeight: 23,
    color: '#4B5563',
  },
  receipt: {
    marginTop: 32,
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E0D5',
    gap: 12,
  },
  receiptHeader: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#6B7280',
  },
  divider: {
    height: 1,
    backgroundColor: '#E5E0D5',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemText: {
    fontSize: 15,
    color: '#14171A',
  },
  mono: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    color: '#14171A',
  },
  discountText: {
    fontSize: 15,
    color: '#0F766E',
  },
  discountMono: {
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    color: '#0F766E',
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: '#14171A',
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: '#14171A',
  },
});
