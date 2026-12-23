import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { listDiscountRules, setDiscountRuleActive, type DiscountRuleWithProduct } from '@/db';
import { formatRupiah } from '@/domain';
import { colors, radius, spacing } from '@/theme/tokens';

function describeRule(rule: DiscountRuleWithProduct): string {
  switch (rule.type) {
    case 'percent':
      return `Diskon ${rule.value}%`;
    case 'amount_per_item':
      return `Potong ${formatRupiah(rule.value)} / item`;
    case 'fixed_price':
      return `Harga grosir ${formatRupiah(rule.value)} / item`;
  }
}

function describePeriod(rule: DiscountRuleWithProduct): string | null {
  if (rule.startDate && rule.endDate) return `${rule.startDate} s/d ${rule.endDate}`;
  if (rule.startDate) return `Mulai ${rule.startDate}`;
  if (rule.endDate) return `Sampai ${rule.endDate}`;
  return null;
}

export default function DiscountsScreen() {
  const db = useSQLiteContext();
  const [rules, setRules] = useState<DiscountRuleWithProduct[]>([]);

  const reload = useCallback(() => {
    listDiscountRules(db).then(setRules);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const handleToggle = useCallback(
    async (rule: DiscountRuleWithProduct) => {
      await setDiscountRuleActive(db, rule.id, !rule.active);
      reload();
    },
    [db, reload],
  );

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Text style={styles.hint}>
          Diskon berlaku otomatis di kasir saat jumlah beli mencapai minimal beli. Jika ada beberapa
          tingkat, tingkat tertinggi yang dipakai.
        </Text>
        <Button label="+ Aturan Diskon Baru" onPress={() => router.push('/discounts/new')} />
      </View>

      <FlatList
        data={rules}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const period = describePeriod(item);
          return (
            <Pressable
              style={[styles.card, !item.active && styles.cardInactive]}
              onPress={() => router.push(`/discounts/${item.id}`)}
            >
              <View style={styles.cardMain}>
                <Text style={styles.productName}>{item.productName}</Text>
                <View style={styles.badgeRow}>
                  <Text style={styles.minQtyPill}>Min. beli {item.minQty}</Text>
                  <Text style={styles.valuePill}>{describeRule(item)}</Text>
                </View>
                <Text style={styles.meta}>
                  Harga normal {formatRupiah(item.productPrice)}
                  {period ? ` · ${period}` : ''}
                </Text>
              </View>

              <Switch
                value={item.active}
                onValueChange={() => void handleToggle(item)}
                trackColor={{ false: colors.borderStrong, true: colors.primary }}
              />
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Belum ada aturan diskon</Text>
            <Text style={styles.emptyDesc}>
              Buat aturan grosir (misal: beli minimal 6 item diskon 10%) agar kasir menghitung
              otomatis.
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
  topBar: {
    padding: spacing.lg,
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  hint: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSecondary,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  cardInactive: {
    opacity: 0.6,
  },
  cardMain: {
    flex: 1,
    gap: 6,
  },
  productName: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  minQtyPill: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.ink,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  valuePill: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  meta: {
    fontSize: 12,
    color: colors.inkMuted,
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
