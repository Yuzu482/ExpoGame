import { ExpoRoot } from 'expo-router';

// Snack-compatible classic entry for the existing Expo Router app directory.
export default function App() {
  const context = require.context('./app', true, /\.(tsx|ts|jsx|js)$/);
  return <ExpoRoot context={context} />;
}
