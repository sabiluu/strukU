import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { importLicenseKeys, listProducts } from '@/db';
import { parseLicenseKeyBatch, type Product } from '@/domain';
import { colors, MIN_TOUCH, radius, spacing } from '@/theme/tokens';

export default function ImportLicenseKeysScreen() {
  const db = useSQLiteContext();
  const [softwares, setSoftwares] = useState<Product[]>([]);
  const [productId, setProductId] = useState<string>('');
  const [rawText, setRawText] = useState('');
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

  const preview = useMemo(() => parseLicenseKeyBatch(rawText), [rawText]);

  const handleImport = async () => {
    if (!productId) {
      Alert.alert('Belum ada software', 'Tambahkan produk berjenis Software terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      const result = await importLicenseKeys(db, productId, rawText);
      Alert.alert(
        'Impor selesai',
        `${result.inserted} kunci disimpan${result.duplicates > 0 ? `, ${result.duplicates} duplikat dilewati` : ''}.`,
        [{ text: 'OK', onPress: () => router.back() }],
      );
    } catch (err) {
      Alert.alert('Gagal impor', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>1. Pilih Produk Software</Text>
        {softwares.length === 0 ? (
          <Text style={styles.emptyText}>
            Belum ada produk berjenis Software. Buat dulu di tab Produk.
          </Text>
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
                  {p.softwareVersion ? (
                    <Text style={styles.version}>v{p.softwareVersion}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>2. Daftar Kunci Lisensi</Text>
        <Text style={styles.hint}>
          Tempel atau ketik satu kunci per baris. Kunci yang duplikat akan ditolak otomatis.
        </Text>
        <TextInput
          style={styles.textarea}
          value={rawText}
          onChangeText={setRawText}
          placeholder={'XXXX-1111-AAAA\nXXXX-2222-BBBB'}
          placeholderTextColor={colors.inkMuted}
          multiline
          autoCapitalize="characters"
        />
        <Text style={styles.counter}>
          Terbaca: {preview.keys.length} kunci unik
          {preview.duplicateInBatch.length > 0
            ? ` · ${preview.duplicateInBatch.length} duplikat di input`
            : ''}
        </Text>
      </View>

      <Button
        label={saving ? 'Mengimpor…' : `Impor ${preview.keys.length} Kunci`}
        onPress={handleImport}
        disabled={saving || preview.keys.length === 0 || !productId}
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  version: {
    fontSize: 12,
    color: colors.inkMuted,
  },
  hint: {
    fontSize: 13,
    color: colors.inkSecondary,
  },
  textarea: {
    minHeight: 160,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 14,
    color: colors.ink,
    backgroundColor: colors.paper,
    textAlignVertical: 'top',
  },
  counter: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
});
