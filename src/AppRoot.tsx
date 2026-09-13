/**
 * Shared provider shell.
 *
 * Used by both roots so local expo-router builds and the Snack entry get an
 * identical gesture / safe-area / theming environment.
 */

import { StatusBar } from 'expo-status-bar';
import { AppLifecycleBridge } from './components/AppLifecycleBridge';
import { PropsWithChildren } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { MD3DarkTheme, PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const paperTheme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#c6e0e4',
    secondary: '#b7c89a',
    surface: '#181d21',
    surfaceVariant: '#242c31',
    background: '#111417',
    onSurface: '#eef3f3',
    onSurfaceVariant: '#9aa8ad',
    outline: 'rgba(225,234,235,0.22)',
  },
};

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <PaperProvider theme={paperTheme}>
          <AppLifecycleBridge />
          <StatusBar style="auto" />
          {children}
        </PaperProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
