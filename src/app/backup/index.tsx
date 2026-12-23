import * as DocumentPicker from 'expo-document-picker';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { exportEncryptedBackup, getStoreSettings, restoreEncryptedBackup } from '@/db';
import { isBackupOverdue } from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

export default function BackupScreen() {
  const db = useSQLiteContext();
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [overdue, setOverdue] = useState(true);
  const [exportPass, setExportPass] = useState('');
  const [restorePass, setRestorePass] = useState('');
  const [busy, setBusy] = useState(false);

  const loadStatus = useCallback(() => {
    getStoreSettings(db).then((s) => {
      const ts = s.lastBackupAt ?? null;
      setLastBackupAt(ts);
      setOverdue(isBackupOverdue(ts, Date.now()));
    });
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      loadStatus();
    }, [loadStatus]),
  );

  const handleExport = async () => {
    if (exportPass.trim().length < 4) {
      Alert.alert('Kata sandi terlalu pendek', 'Masukkan minimal 4 karakter (atau PIN 6 digit).');
      return;
    }
    setBusy(true);
    try {
      const { fileName } = await exportEncryptedBackup(db, exportPass);
      setExportPass('');
      loadStatus();
      Alert.alert(
        'Cadangan dibuat',
        `File ${fileName} berhasil dienkripsi. Simpan di Google Drive atau kirim ke WhatsApp diri sendiri.`,
      );
    } catch (err) {
      Alert.alert('Gagal mencadangkan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickAndRestore = async () => {
    if (!restorePass.trim()) {
      Alert.alert('Kata sandi kosong', 'Masukkan kata sandi cadangan terlebih dahulu.');
      return;
    }
    const picked = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      type: '*/*',
    });
    if (picked.canceled || !picked.assets[0]) return;

    const { uri, name } = picked.assets[0];
    Alert.alert(
      'Pulihkan data?',
      `Semua data di HP ini akan ditimpa dengan isi file "${name}". Lanjutkan?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Ya, Timpa & Pulihkan',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await restoreEncryptedBackup(db, uri, restorePass);
              setRestorePass('');
              loadStatus();
              Alert.alert('Berhasil dipulihkan', 'Seluruh data dari cadangan telah dimuat.');
            } catch (err) {
              Alert.alert(
                'Gagal memulihkan',
                err instanceof Error ? err.message : 'Terjadi kesalahan.',
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={[styles.statusBanner, overdue && styles.statusOverdue]}>
        <Text style={[styles.statusTitle, overdue && styles.statusTitleOverdue]}>
          {overdue ? 'Waktunya mencadangkan data' : 'Cadangan terakhir aman'}
        </Text>
        <Text style={styles.statusText}>
          {lastBackupAt
            ? `Terakhir dicadangkan: ${lastBackupAt.slice(0, 10)}`
            : 'Belum pernah membuat cadangan. Disarankan minimal seminggu sekali.'}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Ekspor Cadangan Terenkripsi</Text>
        <Text style={styles.hint}>
          Seluruh data (produk, transaksi, nomor seri, lisensi, dan service) dienkripsi AES-256
          dalam satu file .strukU-backup.
        </Text>
        <Text style={styles.label}>Kata Sandi / PIN Cadangan</Text>
        <TextInput
          style={styles.input}
          value={exportPass}
          onChangeText={setExportPass}
          secureTextEntry
          placeholder="Minimal 4 karakter (ingat baik-baik)"
          placeholderTextColor={colors.inkMuted}
        />
        <Button
          label={busy ? 'Memproses…' : 'Buat & Bagikan Cadangan'}
          onPress={() => void handleExport()}
          disabled={busy}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Pulihkan dari File Cadangan</Text>
        <Text style={styles.hint}>
          Pilih file .strukU-backup dari penyimpanan HP. Data saat ini akan digantikan seluruhnya.
        </Text>
        <Text style={styles.label}>Kata Sandi File Cadangan</Text>
        <TextInput
          style={styles.input}
          value={restorePass}
          onChangeText={setRestorePass}
          secureTextEntry
          placeholder="Kata sandi saat cadangan dibuat"
          placeholderTextColor={colors.inkMuted}
        />
        <Button
          label={busy ? 'Memproses…' : 'Pilih File & Pulihkan'}
          variant="danger"
          onPress={() => void handlePickAndRestore()}
          disabled={busy}
        />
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
  statusBanner: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 4,
  },
  statusOverdue: {
    backgroundColor: colors.amberSoft,
  },
  statusTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.primary,
  },
  statusTitleOverdue: {
    color: colors.amber,
  },
  statusText: {
    fontSize: 13,
    color: colors.ink,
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
  hint: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSecondary,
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
});
