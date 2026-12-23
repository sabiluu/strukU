import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { createServiceOrder } from '@/db';
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

const QUICK_ACCESSORIES = ['Charger', 'Tas', 'Mouse', 'Kabel Power', 'Dus'];
const METHODS: PaymentMethod[] = ['cash', 'transfer', 'qris'];

function parseWhole(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  return digits ? Number.parseInt(digits, 10) : 0;
}

export default function NewServiceScreen() {
  const db = useSQLiteContext();
  const [customerName, setCustomerName] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [deviceType, setDeviceType] = useState('');
  const [complaint, setComplaint] = useState('');
  const [selectedAcc, setSelectedAcc] = useState<string[]>([]);
  const [extraAcc, setExtraAcc] = useState('');
  const [estimatedText, setEstimatedText] = useState('');
  const [dpText, setDpText] = useState('');
  const [dpMethod, setDpMethod] = useState<PaymentMethod>('cash');
  const [saving, setSaving] = useState(false);

  const toggleAccessory = (item: string) => {
    setSelectedAcc((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const dpAmount = parseWhole(dpText);

  const handleSave = async () => {
    const accessories = [...selectedAcc, extraAcc.trim()].filter(Boolean).join(', ');
    setSaving(true);
    try {
      const order = await createServiceOrder(db, {
        customerName,
        customerWhatsapp,
        deviceType,
        complaint,
        accessories,
        estimatedCost: parseWhole(estimatedText),
        dpAmount,
        dpMethod: dpAmount > 0 ? dpMethod : null,
      });
      router.replace(`/service/${order.id}`);
    } catch (err) {
      Alert.alert('Periksa isian', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Data Pelanggan</Text>

        <Text style={styles.label}>Nama Pelanggan</Text>
        <TextInput
          style={styles.input}
          value={customerName}
          onChangeText={setCustomerName}
          placeholder="Contoh: Pak Budi"
          placeholderTextColor={colors.inkMuted}
        />

        <Text style={styles.label}>Nomor WhatsApp</Text>
        <TextInput
          style={styles.input}
          value={customerWhatsapp}
          onChangeText={setCustomerWhatsapp}
          keyboardType="phone-pad"
          placeholder="08xxxxxxxxxx"
          placeholderTextColor={colors.inkMuted}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Perangkat & Keluhan</Text>

        <Text style={styles.label}>Jenis Perangkat</Text>
        <TextInput
          style={styles.input}
          value={deviceType}
          onChangeText={setDeviceType}
          placeholder="Contoh: Laptop Asus A416 / PC Rakitan"
          placeholderTextColor={colors.inkMuted}
        />

        <Text style={styles.label}>Keluhan</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={complaint}
          onChangeText={setComplaint}
          placeholder="Contoh: Mati total, keyboard beberapa tombol macet"
          placeholderTextColor={colors.inkMuted}
          multiline
        />

        <Text style={styles.label}>Kelengkapan</Text>
        <View style={styles.chipsRow}>
          {QUICK_ACCESSORIES.map((acc) => {
            const active = selectedAcc.includes(acc);
            return (
              <Pressable
                key={acc}
                onPress={() => toggleAccessory(acc)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{acc}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          style={styles.input}
          value={extraAcc}
          onChangeText={setExtraAcc}
          placeholder="Kelengkapan lain (opsional)"
          placeholderTextColor={colors.inkMuted}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Estimasi & DP</Text>

        <Text style={styles.label}>Perkiraan Biaya (Rp)</Text>
        <TextInput
          style={styles.input}
          value={estimatedText}
          onChangeText={setEstimatedText}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={colors.inkMuted}
        />

        <Text style={styles.label}>DP / Uang Muka (Rp, opsional)</Text>
        <TextInput
          style={styles.input}
          value={dpText}
          onChangeText={setDpText}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={colors.inkMuted}
        />

        {dpAmount > 0 ? (
          <>
            <Text style={styles.label}>Metode Bayar DP</Text>
            <View style={styles.segmentRow}>
              {METHODS.map((m) => {
                const active = dpMethod === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => setDpMethod(m)}
                    style={[styles.segment, active && styles.segmentActive]}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
      </View>

      <Button
        label={saving ? 'Menyimpan…' : 'Simpan & Buat Tanda Terima'}
        onPress={handleSave}
        disabled={saving}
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
    paddingVertical: spacing.sm,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.paper,
  },
  multiline: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.paper,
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
