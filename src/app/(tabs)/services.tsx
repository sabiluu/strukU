import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { listServiceOrders, type ServiceOrderRecord } from '@/db';
import { formatRupiah, SERVICE_STATUS_LABELS } from '@/domain';
import { colors, radius, spacing } from '@/theme/tokens';

type FilterTab = 'active' | 'ready' | 'picked_up' | 'cancelled';

const FILTERS: { key: FilterTab; label: string }[] = [
  { key: 'active', label: 'Proses' },
  { key: 'ready', label: 'Selesai' },
  { key: 'picked_up', label: 'Diambil' },
  { key: 'cancelled', label: 'Batal' },
];

export default function ServicesTabScreen() {
  const db = useSQLiteContext();
  const [orders, setOrders] = useState<ServiceOrderRecord[]>([]);
  const [filter, setFilter] = useState<FilterTab>('active');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      listServiceOrders(db).then((rows) => {
        if (active) setOrders(rows);
      });
      return () => {
        active = false;
      };
    }, [db]),
  );

  const visible = useMemo(() => {
    return orders.filter((o) => {
      if (filter === 'active') return o.status === 'received' || o.status === 'in_progress';
      return o.status === filter;
    });
  }, [filter, orders]);

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Button label="+ Terima Service Baru" onPress={() => router.push('/service/new')} />
        <View style={styles.chipsRow}>
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => router.push(`/service/${item.id}`)}>
            <View style={styles.cardHeader}>
              <Text style={styles.number}>{item.number}</Text>
              <Text
                style={[
                  styles.statusPill,
                  item.status === 'ready' && styles.statusReady,
                  item.status === 'cancelled' && styles.statusCancelled,
                ]}
              >
                {SERVICE_STATUS_LABELS[item.status]}
              </Text>
            </View>
            <Text style={styles.device}>{item.deviceType}</Text>
            <Text style={styles.complaint} numberOfLines={2}>
              {item.complaint}
            </Text>
            <View style={styles.cardFooter}>
              <Text style={styles.customer}>{item.customerName}</Text>
              <Text style={styles.meta}>
                Est. {formatRupiah(item.estimatedCost)}
                {item.dpAmount > 0 ? ` · DP ${formatRupiah(item.dpAmount)}` : ''}
              </Text>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Belum ada order service</Text>
            <Text style={styles.emptyDesc}>
              Tekan &quot;+ Terima Service Baru&quot; untuk mencatat perangkat yang masuk.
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
  chipsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  chip: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.inkSecondary,
  },
  chipTextActive: {
    color: colors.primary,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 5,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  number: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.inkMuted,
  },
  statusPill: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.amber,
    backgroundColor: colors.amberSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  statusReady: {
    color: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  statusCancelled: {
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  device: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.ink,
  },
  complaint: {
    fontSize: 14,
    color: colors.inkSecondary,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  customer: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.ink,
  },
  meta: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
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
