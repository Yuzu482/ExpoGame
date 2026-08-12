import { AppProviders } from './src/AppRoot';
import SnackApp from './src/SnackApp';

/** Portable root entry used by Expo Snack. Local development keeps expo-router. */
export default function App() {
  return (
    <AppProviders>
      <SnackApp />
    </AppProviders>
  );
}
