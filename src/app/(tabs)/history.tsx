import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  listTransactions,
  searchSerialUnits,
  type SerialSearchResult,
  type TransactionRecord,
} from '@/db';
import { formatRupiah, isWarrantyActive, toLocalDateString } from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

type HistoryMode = 'transactions' | 'unpaid' | 'serials';

export default function HistoryScreen() {
  const db = useSQLiteContext();
  const [mode, setMode] = useState<HistoryMode>('transactions');
  const [query, setQuery] = useState('');
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [serialResults, setSerialResults] = useState<SerialSearchResult[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      listTransactions(db).then((rows) => {
        if (active) setTransactions(rows);
      });
      return () => {
        active = false;
      };
    }, [db]),
  );

  useEffect(() => {
    if (mode !== 'serials') return;
    let active = true;
    searchSerialUnits(db, query).then((rows) => {
      if (active) setSerialResults(rows);
    });
    return () => {
      active = false;
    };
  }, [db, mode, query]);

  const filteredTransactions = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return transactions.filter((t) => {
      if (mode === 'unpaid' && (t.status === 'voided' || t.paymentStatus === 'paid')) {
        return false;
      }
      if (!needle) return true;
      return (
        t.number.toLowerCase().includes(needle) ||
        (t.customerName?.toLowerCase().includes(needle) ?? false)
      );
    });
  }, [mode, query, transactions]);

  const todayYmd = toLocalDateString(new Date());

  return (
    <View style={styles.screen}>
      <View style={styles.topControls}>
        <View style={styles.segmentRow}>
          <Pressable
            onPress={() => setMode('transactions')}
            style={[styles.segment, mode === 'transactions' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, mode === 'transactions' && styles.segmentTextActive]}>
              Semua
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('unpaid')}
            style={[styles.segment, mode === 'unpaid' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, mode === 'unpaid' && styles.segmentTextActive]}>
              Tagihan
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('serials')}
            style={[styles.segment, mode === 'serials' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, mode === 'serials' && styles.segmentTextActive]}>
              No. Seri
            </Text>
          </Pressable>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.inkMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={
              mode === 'transactions'
                ? 'Cari nomor TRX atau nama pembeli…'
                : 'Ketik nomor seri barang…'
            }
            placeholderTextColor={colors.inkMuted}
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      {mode !== 'serials' ? (
        <FlatList
          data={filteredTransactions}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isVoided = item.status === 'voided';
            const isUnpaid = !isVoided && item.paymentStatus !== 'paid';
            return (
              <Pressable
                style={[styles.card, isVoided && styles.cardVoided]}
                onPress={() => router.push(`/receipt/${item.id}`)}
              >
                <View style={styles.cardRow}>
                  <Text style={styles.trxNumber}>{item.number}</Text>
                  <Text
                    style={[
                      styles.statusPill,
                      isVoided && styles.statusVoided,
                      isUnpaid && styles.statusUnpaid,
                    ]}
                  >
                    {isVoided ? 'Dibatalkan' : isUnpaid ? 'Tagihan' : 'Lunas'}
                  </Text>
                </View>
                <View style={styles.cardRow}>
                  <Text style={styles.subText}>
                    {item.createdAt.slice(0, 10)}
                    {item.customerName ? ` · ${item.customerName}` : ''}
                  </Text>
                  <Text style={[styles.amount, isVoided && styles.amountVoided]}>
                    {formatRupiah(item.total)}
                  </Text>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Belum ada transaksi</Text>
              <Text style={styles.emptyDesc}>
                Transaksi yang disimpan dari layar Kasir akan tampil di sini.
              </Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={serialResults}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const active = isWarrantyActive(item.warrantyExpiresAt, todayYmd);
            return (
              <Pressable
                style={styles.card}
                onPress={() => router.push(`/receipt/${item.transactionId}`)}
              >
                <View style={styles.cardRow}>
                  <Text style={styles.trxNumber}>{item.serialNumber}</Text>
                  {item.warrantyExpiresAt ? (
                    <Text style={[styles.statusPill, !active && styles.statusVoided]}>
                      {active ? `Garansi s/d ${item.warrantyExpiresAt}` : 'Garansi habis'}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.productText}>{item.productName}</Text>
                <Text style={styles.subText}>
                  {item.transactionNumber}
                  {item.customerName ? ` · ${item.customerName}` : ''}
                </Text>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>
                {query.trim() ? 'Nomor seri tidak ditemukan' : 'Cari nomor seri'}
              </Text>
              <Text style={styles.emptyDesc}>
                Masukkan sebagian atau seluruh nomor seri untuk melihat transaksi dan status
                garansinya.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  topControls: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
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
    gap: 6,
  },
  cardVoided: {
    opacity: 0.7,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  trxNumber: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  statusPill: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  statusVoided: {
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  statusUnpaid: {
    color: colors.amber,
    backgroundColor: colors.amberSoft,
  },
  productText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.ink,
  },
  subText: {
    fontSize: 13,
    color: colors.inkMuted,
  },
  amount: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    color: colors.ink,
  },
  amountVoided: {
    textDecorationLine: 'line-through',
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
