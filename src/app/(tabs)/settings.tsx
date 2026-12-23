import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { usePinLock } from '@/components/PinGate';
import {
  DEFAULT_STORE_SETTINGS,
  getStoreSettings,
  saveOwnerPin,
  saveStoreSettings,
  verifyOwnerPin,
  type PaperWidth,
  type StoreSettings,
} from '@/db';
import { isValidPinFormat } from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const { lockNow } = usePinLock();

  const [form, setForm] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [saving, setSaving] = useState(false);

  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [changingPin, setChangingPin] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getStoreSettings(db).then((loaded) => {
        if (active) setForm(loaded);
      });
      return () => {
        active = false;
      };
    }, [db]),
  );

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      await saveStoreSettings(db, form);
      Alert.alert('Tersimpan', 'Profil toko dan pengaturan printer diperbarui.');
    } catch (err) {
      Alert.alert('Gagal menyimpan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestPrint = () => {
    Alert.alert(
      'Tes Cetak',
      'Koneksi printer Bluetooth ESC/POS akan diaktifkan setelah development build pada tahap M0/M2.',
    );
  };

  const handleChangePin = async () => {
    if (!isValidPinFormat(oldPin) || !isValidPinFormat(newPin)) {
      Alert.alert('PIN tidak valid', 'PIN lama dan PIN baru harus tepat 6 digit angka.');
      return;
    }
    if (newPin !== confirmPin) {
      Alert.alert('PIN tidak cocok', 'Konfirmasi PIN baru tidak sama.');
      return;
    }

    setChangingPin(true);
    try {
      const valid = await verifyOwnerPin(oldPin);
      if (!valid) {
        Alert.alert('PIN lama salah', 'Masukkan PIN owner yang sedang aktif.');
        return;
      }
      await saveOwnerPin(newPin);
      setOldPin('');
      setNewPin('');
      setConfirmPin('');
      Alert.alert('Berhasil', 'PIN owner telah diperbarui.');
    } finally {
      setChangingPin(false);
    }
  };

  const setPaperWidth = (width: PaperWidth) => {
    setForm((prev) => ({ ...prev, paperWidth: width }));
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Kelola Toko</Text>
        <View style={styles.rowActions}>
          <Button
            label="Laporan Omzet"
            onPress={() => router.push('/reports')}
            style={styles.flexOne}
          />
          <Button
            label="Cadangan Data"
            variant="secondary"
            onPress={() => router.push('/backup')}
            style={styles.flexOne}
          />
        </View>
        <View style={styles.rowActions}>
          <Button
            label="Diskon Grosir"
            variant="secondary"
            onPress={() => router.push('/discounts')}
            style={styles.flexOne}
          />
          <Button
            label="Lisensi Software"
            variant="secondary"
            onPress={() => router.push('/licenses')}
            style={styles.flexOne}
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Profil Toko</Text>

        <Text style={styles.label}>Nama Toko</Text>
        <TextInput
          style={styles.input}
          value={form.storeName}
          onChangeText={(storeName) => setForm((p) => ({ ...p, storeName }))}
          placeholder="Contoh: Toko Komputer Maju"
          placeholderTextColor={colors.inkMuted}
        />

        <Text style={styles.label}>Alamat</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={form.address}
          onChangeText={(address) => setForm((p) => ({ ...p, address }))}
          placeholder="Jl. Contoh No. 12"
          placeholderTextColor={colors.inkMuted}
          multiline
        />

        <Text style={styles.label}>Nomor WhatsApp</Text>
        <TextInput
          style={styles.input}
          value={form.whatsapp}
          onChangeText={(whatsapp) => setForm((p) => ({ ...p, whatsapp }))}
          placeholder="08xxxxxxxxxx"
          placeholderTextColor={colors.inkMuted}
          keyboardType="phone-pad"
        />

        <Text style={styles.label}>Catatan Kaki Struk</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={form.receiptFooter}
          onChangeText={(receiptFooter) => setForm((p) => ({ ...p, receiptFooter }))}
          placeholder="Terima kasih telah berbelanja."
          placeholderTextColor={colors.inkMuted}
          multiline
        />

        <Text style={styles.label}>Info Pembayaran / Rekening (tampil di Struk Tagihan)</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={form.paymentInfo}
          onChangeText={(paymentInfo) => setForm((p) => ({ ...p, paymentInfo }))}
          placeholder="Contoh: BCA 1234567890 a.n. Nama Toko"
          placeholderTextColor={colors.inkMuted}
          multiline
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Printer Thermal Bluetooth</Text>

        <Text style={styles.label}>Lebar Kertas</Text>
        <View style={styles.segmentRow}>
          {([58, 80] as const).map((w) => {
            const selected = form.paperWidth === w;
            return (
              <Pressable
                key={w}
                onPress={() => setPaperWidth(w)}
                style={[styles.segment, selected && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, selected && styles.segmentTextActive]}>
                  {w} mm ({w === 58 ? '32' : '48'} kar)
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.helper}>Printer tersimpan: {form.printerName ?? 'Belum dipilih'}</Text>

        <View style={styles.rowActions}>
          <Button
            label={saving ? 'Menyimpan…' : 'Simpan Pengaturan'}
            onPress={handleSaveSettings}
            disabled={saving}
            style={styles.flexOne}
          />
          <Button label="Tes Cetak" variant="secondary" onPress={handleTestPrint} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Keamanan PIN</Text>

        <Text style={styles.label}>PIN Lama (6 digit)</Text>
        <TextInput
          style={styles.input}
          value={oldPin}
          onChangeText={setOldPin}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
          placeholder="••••••"
          placeholderTextColor={colors.inkMuted}
        />

        <Text style={styles.label}>PIN Baru (6 digit)</Text>
        <TextInput
          style={styles.input}
          value={newPin}
          onChangeText={setNewPin}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
          placeholder="••••••"
          placeholderTextColor={colors.inkMuted}
        />

        <Text style={styles.label}>Ulangi PIN Baru</Text>
        <TextInput
          style={styles.input}
          value={confirmPin}
          onChangeText={setConfirmPin}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
          placeholder="••••••"
          placeholderTextColor={colors.inkMuted}
        />

        <View style={styles.rowActions}>
          <Button
            label={changingPin ? 'Menyimpan…' : 'Ubah PIN'}
            onPress={handleChangePin}
            disabled={changingPin}
            style={styles.flexOne}
          />
          <Button label="Kunci Aplikasi" variant="secondary" onPress={lockNow} />
        </View>
      </View>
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
    fontSize: 17,
    fontWeight: '800',
    color: colors.ink,
    marginBottom: spacing.xs,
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
    minHeight: 72,
    textAlignVertical: 'top',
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
  helper: {
    fontSize: 13,
    color: colors.inkMuted,
    marginTop: spacing.xs,
  },
  rowActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  flexOne: {
    flex: 1,
  },
});
