import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { PinGate } from '@/components/PinGate';
import { DatabaseProvider } from '@/db';
import { CartProvider } from '@/state/CartContext';
import { colors } from '@/theme/tokens';

export default function RootLayout() {
  return (
    <DatabaseProvider>
      <PinGate>
        <CartProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.paper },
              headerTintColor: colors.ink,
              headerShadowVisible: false,
              contentStyle: { backgroundColor: colors.paper },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="checkout" options={{ title: 'Pembayaran' }} />
            <Stack.Screen name="receipt/[id]" options={{ title: 'Struk Transaksi' }} />
            <Stack.Screen name="product/[id]" options={{ title: 'Produk' }} />
            <Stack.Screen name="product/stock-in" options={{ title: 'Stok Masuk' }} />
            <Stack.Screen name="discounts/index" options={{ title: 'Diskon Grosir' }} />
            <Stack.Screen name="discounts/[id]" options={{ title: 'Aturan Diskon' }} />
            <Stack.Screen name="licenses/index" options={{ title: 'Lisensi Software' }} />
            <Stack.Screen name="licenses/import" options={{ title: 'Impor Kunci Lisensi' }} />
            <Stack.Screen name="licenses/plan-form" options={{ title: 'Paket Lisensi' }} />
            <Stack.Screen name="service/new" options={{ title: 'Terima Service' }} />
            <Stack.Screen name="service/[id]" options={{ title: 'Detail Service' }} />
            <Stack.Screen name="reports/index" options={{ title: 'Laporan Omzet' }} />
            <Stack.Screen name="backup/index" options={{ title: 'Cadangan & Pulihkan' }} />
          </Stack>
        </CartProvider>
      </PinGate>
    </DatabaseProvider>
  );
}
