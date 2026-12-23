import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { PinGate } from '@/components/PinGate';
import { DatabaseProvider } from '@/db';
import { colors } from '@/theme/tokens';

export default function RootLayout() {
  return (
    <DatabaseProvider>
      <PinGate>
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
          <Stack.Screen name="product/[id]" options={{ title: 'Produk' }} />
          <Stack.Screen name="product/stock-in" options={{ title: 'Stok Masuk' }} />
        </Stack>
      </PinGate>
    </DatabaseProvider>
  );
}
