import { Stack } from 'expo-router';
import { AppProviders } from '../src/AppRoot';

export default function RootLayout() {
  return (
    <AppProviders>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: '#111111' },
            }}
          />
    </AppProviders>
  );
}
