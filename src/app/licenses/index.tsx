import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import {
  DEFAULT_STORE_SETTINGS,
  deleteLicensePlan,
  fulfillPendingLicense,
  getStoreSettings,
  listLicenseKeys,
  listLicensePlans,
  markLicenseSent,
  renewLicense,
  type LicenseKeyRecord,
  type LicensePlan,
  type StoreSettings,
} from '@/db';
import {
  formatDigitalLicenseMessage,
  formatPlanLabel,
  getExpiryAlertLevel,
  toLocalDateString,
} from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

type TabKey = 'assigned' | 'available' | 'pending_key' | 'plans';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'assigned', label: 'Terjual' },
  { key: 'available', label: 'Stok Kunci' },
  { key: 'pending_key', label: 'Menunggu' },
  { key: 'plans', label: 'Paket' },
];

export default function LicensesScreen() {
  const db = useSQLiteContext();
  const [tab, setTab] = useState<TabKey>('assigned');
  const [keys, setKeys] = useState<LicenseKeyRecord[]>([]);
  const [plans, setPlans] = useState<LicensePlan[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);

  const reload = useCallback(() => {
    Promise.all([listLicenseKeys(db), listLicensePlans(db), getStoreSettings(db)]).then(
      ([k, p, s]) => {
        setKeys(k);
        setPlans(p);
        setSettings(s);
      },
    );
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const todayYmd = toLocalDateString(new Date());

  const expiringSoon = useMemo(
    () =>
      keys.filter((k) => {
        if (k.status !== 'assigned') return false;
        const level = getExpiryAlertLevel(k.expiresAt, todayYmd);
        return level === 'expired' || level === 'due_1d' || level === 'due_7d';
      }),
    [keys, todayYmd],
  );

  const filteredKeys = useMemo(() => {
    if (tab === 'plans') return [];
    return keys.filter((k) => k.status === tab);
  }, [keys, tab]);

  const handleSendDigital = async (item: LicenseKeyRecord) => {
    if (!item.licenseKey) return;
    const msg = formatDigitalLicenseMessage({
      storeName: settings.storeName,
      productName: item.productName,
      planName: item.planName,
      licenseKey: item.licenseKey,
      customerName: item.customerName,
      expiresAt: item.expiresAt,
      transactionNumber: item.transactionNumber,
    });
    const res = await Share.share({ message: msg });
    if (res.action === Share.sharedAction) {
      await markLicenseSent(db, item.id);
      reload();
    }
  };

  const handleFulfill = async (item: LicenseKeyRecord) => {
    const ok = await fulfillPendingLicense(db, item.id);
    if (!ok) {
      Alert.alert(
        'Stok kunci kosong',
        `Impor kunci lisensi untuk "${item.productName}" terlebih dahulu.`,
      );
      return;
    }
    reload();
    Alert.alert('Berhasil', 'Kunci lisensi telah dialokasikan dari stok.');
  };

  const handleRenew = (item: LicenseKeyRecord) => {
    const matchingPlan = plans.find(
      (p) => p.productId === item.productId && p.billingType === 'subscription',
    );
    const months = matchingPlan?.durationMonths ?? 1;
    const price = matchingPlan?.price ?? 0;

    Alert.alert(
      'Perpanjang Lisensi',
      `Buat transaksi perpanjangan "${item.productName}" selama ${months} bulan?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Perpanjang (Tunai)',
          onPress: async () => {
            const trxId = await renewLicense(db, item.id, months, price, 'cash');
            reload();
            router.push(`/receipt/${trxId}`);
          },
        },
      ],
    );
  };

  const handleDeletePlan = (plan: LicensePlan) => {
    Alert.alert('Hapus paket?', `Paket "${plan.name}" akan dinonaktifkan.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          await deleteLicensePlan(db, plan.id);
          reload();
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        {expiringSoon.length > 0 ? (
          <View style={styles.alertBanner}>
            <Text style={styles.alertTitle}>
              {expiringSoon.length} langganan akan berakhir / sudah habis
            </Text>
            <Text style={styles.alertDesc}>
              Periksa daftar Terjual di bawah untuk menghubungi pembeli atau memperpanjang.
            </Text>
          </View>
        ) : null}

        <View style={styles.actionRow}>
          <Button
            label="+ Impor Kunci"
            onPress={() => router.push('/licenses/import')}
            style={styles.flexOne}
          />
          <Button
            label="+ Buat Paket"
            variant="secondary"
            onPress={() => router.push('/licenses/plan-form')}
            style={styles.flexOne}
          />
        </View>

        <View style={styles.tabsRow}>
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={[styles.tabChip, active && styles.tabChipActive]}
              >
                <Text style={[styles.tabChipText, active && styles.tabChipTextActive]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {tab === 'plans' ? (
        <FlatList
          data={plans}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.title}>{item.productName}</Text>
                <Pressable onPress={() => handleDeletePlan(item)}>
                  <Text style={styles.deleteLink}>Hapus</Text>
                </Pressable>
              </View>
              <Text style={styles.planName}>{item.name}</Text>
              <Text style={styles.meta}>
                {formatPlanLabel(item.billingType, item.durationMonths, item.price)}
              </Text>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Belum ada paket lisensi</Text>
              <Text style={styles.emptyDesc}>
                Tambahkan paket sekali bayar atau langganan untuk produk software.
              </Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={filteredKeys}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const alertLevel =
              item.status === 'assigned' ? getExpiryAlertLevel(item.expiresAt, todayYmd) : null;
            return (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.title}>{item.productName}</Text>
                  {alertLevel === 'expired' ? (
                    <Text style={styles.badgeDanger}>Habis</Text>
                  ) : alertLevel === 'due_1d' || alertLevel === 'due_7d' ? (
                    <Text style={styles.badgeWarn}>Akan berakhir</Text>
                  ) : null}
                </View>

                {item.licenseKey ? (
                  <Text style={styles.keyMono} selectable>
                    {item.licenseKey}
                  </Text>
                ) : (
                  <Text style={styles.pendingText}>Menunggu stok kunci</Text>
                )}

                {item.customerName || item.transactionNumber ? (
                  <Text style={styles.meta}>
                    {[item.transactionNumber, item.customerName, item.customerWhatsapp]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                ) : null}

                {item.expiresAt ? (
                  <Text style={styles.meta}>Berlaku s/d {item.expiresAt}</Text>
                ) : null}

                {item.status === 'assigned' ? (
                  <View style={styles.cardActions}>
                    <Button
                      label={item.sentAt ? 'Kirim Ulang Digital' : 'Kirim Kunci Digital'}
                      variant="secondary"
                      onPress={() => void handleSendDigital(item)}
                      style={styles.flexOne}
                    />
                    {item.expiresAt ? (
                      <Button label="Perpanjang" onPress={() => handleRenew(item)} />
                    ) : null}
                  </View>
                ) : null}

                {item.status === 'pending_key' ? (
                  <Button label="Ambil Kunci dari Stok" onPress={() => void handleFulfill(item)} />
                ) : null}
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Belum ada data</Text>
              <Text style={styles.emptyDesc}>
                Impor daftar kunci lisensi untuk produk software agar otomatis terisi saat lunas.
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
  topBar: {
    padding: spacing.lg,
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  alertBanner: {
    backgroundColor: colors.amberSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.amber,
  },
  alertDesc: {
    fontSize: 13,
    color: colors.ink,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexOne: {
    flex: 1,
  },
  tabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  tabChip: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  tabChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  tabChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.inkSecondary,
  },
  tabChipTextActive: {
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
    gap: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.ink,
  },
  planName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  keyMono: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  pendingText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.amber,
  },
  meta: {
    fontSize: 13,
    color: colors.inkMuted,
  },
  badgeDanger: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  badgeWarn: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.amber,
    backgroundColor: colors.amberSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  deleteLink: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.danger,
    minHeight: MIN_TOUCH / 2,
  },
  cardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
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
