import React from 'react';

// Preview entry only. The sync script copies the code here; make changes in src/.

import { AppProviders } from './scripts/src/AppRoot';
import SnackApp from './scripts/src/SnackApp';

/**
 * Expo Snack entry.
 *
 * Snack always boots from the root `App.js`; it has no file-based routing, so
 * this root renders `src/SnackApp` instead of the `app/` route tree. Local
 * `npx expo start` keeps using `expo-router/entry` and ignores this file —
 * see the `main` field note in `SNACK_COMPATIBILITY.md`.
 */
export default function App() {
  return (
    <AppProviders>
      <SnackApp />
    </AppProviders>
  );
}
