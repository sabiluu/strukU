import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getPeriodReport, type PeriodReport } from '@/db';
import { formatRupiah, toLocalDateString, type ReportPeriod } from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

export default function ReportsScreen() {
  const db = useSQLiteContext();
  const [period, setPeriod] = useState<ReportPeriod>('daily');
  const [report, setReport] = useState<PeriodReport | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const todayYmd = toLocalDateString(new Date());
      getPeriodReport(db, period, todayYmd).then((res) => {
        if (active) setReport(res);
      });
      return () => {
        active = false;
      };
    }, [db, period]),
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.segmentRow}>
        {(
          [
            { key: 'daily', label: 'Hari Ini' },
            { key: 'monthly', label: 'Bulan Ini' },
          ] as const
        ).map((p) => {
          const active = period === p.key;
          return (
            <Pressable
              key={p.key}
              onPress={() => setPeriod(p.key)}
              style={[styles.segment, active && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {report ? (
        <>
          <View style={styles.heroCard}>
            <Text style={styles.heroLabel}>TOTAL OMZET ({report.datePrefix})</Text>
            <Text style={styles.heroTotal}>{formatRupiah(report.revenue.totalRevenue)}</Text>
            <Text style={styles.heroSub}>
              {report.revenue.transactionCount} transaksi selesai (transaksi dibatalkan tidak
              dihitung)
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Rincian Sumber Omzet</Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Penjualan (Barang, Software, Jasa)</Text>
              <Text style={styles.rowValue}>{formatRupiah(report.revenue.salesRevenue)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Service Selesai</Text>
              <Text style={styles.rowValue}>{formatRupiah(report.revenue.serviceRevenue)}</Text>
            </View>
            {report.revenue.retainedDpRevenue > 0 ? (
              <View style={styles.row}>
                <Text style={styles.rowLabel}>DP Service Ditahan (Biaya Cek)</Text>
                <Text style={styles.rowValue}>
                  {formatRupiah(report.revenue.retainedDpRevenue)}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Per Metode Pembayaran</Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Tunai</Text>
              <Text style={styles.rowValue}>{formatRupiah(report.revenue.byMethod.cash)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Transfer</Text>
              <Text style={styles.rowValue}>{formatRupiah(report.revenue.byMethod.transfer)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>QRIS</Text>
              <Text style={styles.rowValue}>{formatRupiah(report.revenue.byMethod.qris)}</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Produk Terlaris</Text>
            {report.topProducts.length === 0 ? (
              <Text style={styles.emptyText}>Belum ada penjualan pada periode ini.</Text>
            ) : (
              report.topProducts.map((item, idx) => (
                <View key={`${item.productId}-${idx}`} style={styles.topRow}>
                  <Text style={styles.rank}>#{idx + 1}</Text>
                  <View style={styles.topInfo}>
                    <Text style={styles.topName}>{item.productName}</Text>
                    <Text style={styles.topSub}>{item.qtySold} unit terjual</Text>
                  </View>
                  <Text style={styles.topValue}>{formatRupiah(item.revenue)}</Text>
                </View>
              ))
            )}
          </View>
        </>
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
    backgroundColor: colors.surface,
  },
  segmentActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.inkSecondary,
  },
  segmentTextActive: {
    color: colors.primary,
  },
  heroCard: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: 6,
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#9CA3AF',
  },
  heroTotal: {
    fontSize: 32,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: '#FFFFFF',
  },
  heroSub: {
    fontSize: 12,
    color: '#D1D5DB',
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
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  rowLabel: {
    fontSize: 14,
    color: colors.inkSecondary,
  },
  rowValue: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  emptyText: {
    fontSize: 14,
    color: colors.inkSecondary,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rank: {
    width: 28,
    fontSize: 14,
    fontWeight: '800',
    color: colors.primary,
  },
  topInfo: {
    flex: 1,
  },
  topName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  topSub: {
    fontSize: 12,
    color: colors.inkMuted,
  },
  topValue: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
});
