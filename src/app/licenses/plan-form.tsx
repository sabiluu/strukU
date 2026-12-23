import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { createLicensePlan, listProducts } from '@/db';
import type { LicenseBillingType, Product } from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

function parseWhole(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  return digits ? Number.parseInt(digits, 10) : 0;
}

export default function LicensePlanFormScreen() {
  const db = useSQLiteContext();
  const [softwares, setSoftwares] = useState<Product[]>([]);
  const [productId, setProductId] = useState('');
  const [name, setName] = useState('');
  const [billingType, setBillingType] = useState<LicenseBillingType>('subscription');
  const [durationMonthsText, setDurationMonthsText] = useState('12');
  const [priceText, setPriceText] = useState('');
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      listProducts(db).then((all) => {
        if (!active) return;
        const onlySw = all.filter((p) => p.type === 'software');
        setSoftwares(onlySw);
        setProductId((prev) => prev || onlySw[0]?.id || '');
      });
      return () => {
        active = false;
      };
    }, [db]),
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      await createLicensePlan(db, {
        productId,
        name,
        billingType,
        durationMonths: billingType === 'subscription' ? parseWhole(durationMonthsText) : null,
        price: parseWhole(priceText),
      });
      router.back();
    } catch (err) {
      Alert.alert('Periksa isian', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Produk Software</Text>
        {softwares.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada produk berjenis Software.</Text>
        ) : (
          <View style={styles.pickerList}>
            {softwares.map((p) => {
              const active = p.id === productId;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => setProductId(p.id)}
                  style={[styles.pickerItem, active && styles.pickerItemActive]}
                >
                  <Text style={[styles.pickerName, active && styles.pickerNameActive]}>
                    {p.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={styles.label}>Nama Paket</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Contoh: Langganan Tahunan / Lisensi Lifetime"
          placeholderTextColor={colors.inkMuted}
        />

        <Text style={styles.label}>Tipe Paket</Text>
        <View style={styles.segmentRow}>
          {(
            [
              { key: 'subscription', label: 'Langganan' },
              { key: 'one_time', label: 'Sekali Bayar' },
            ] as const
          ).map((t) => {
            const selected = billingType === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setBillingType(t.key)}
                style={[styles.segment, selected && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {billingType === 'subscription' ? (
          <>
            <Text style={styles.label}>Durasi (bulan)</Text>
            <TextInput
              style={styles.input}
              value={durationMonthsText}
              onChangeText={setDurationMonthsText}
              keyboardType="number-pad"
              placeholder="12"
              placeholderTextColor={colors.inkMuted}
            />
          </>
        ) : null}

        <Text style={styles.label}>Harga Paket (Rp)</Text>
        <TextInput
          style={styles.input}
          value={priceText}
          onChangeText={setPriceText}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={colors.inkMuted}
        />
      </View>

      <Button
        label={saving ? 'Menyimpan…' : 'Simpan Paket Lisensi'}
        onPress={handleSave}
        disabled={saving || !productId}
      />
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
    gap: spacing.xs,
  },
  pickerItem: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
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
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
  },
  pickerNameActive: {
    color: colors.primary,
    fontWeight: '700',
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
    backgroundColor: colors.paper,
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
});
