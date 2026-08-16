import React from 'react';
import { AppProviders } from './scripts/src/AppRoot';
import SnackApp from './scripts/src/SnackApp';

export default function App() {
  return (
    <AppProviders>
      <SnackApp />
    </AppProviders>
  );
}
