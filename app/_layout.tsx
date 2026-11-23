import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="orders/create" />
        <Stack.Screen name="orders/[id]/index" />
        <Stack.Screen name="orders/[id]/modification" />
        <Stack.Screen name="partners/onboard" />
        <Stack.Screen name="partners/[id]" />
        <Stack.Screen name="wallet/create-transaction" />
      </Stack>
    </SafeAreaProvider>
  );
}
