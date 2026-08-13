import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function App() {
  return <View style={styles.root}>
    <Text style={styles.title}>ExpoGame Snack no-binary control</Text>
    <Text style={styles.body}>expo-av ~16.0.8</Text>
    <Text style={styles.body}>entry and dependencies loaded</Text>
    <Text style={styles.note}>no local PNG, MP3, or other binary assets</Text>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 22, fontWeight: '800' },
  body: { marginTop: 12, fontSize: 16, textAlign: 'center' },
  note: { marginTop: 12, color: '#667085', textAlign: 'center' },
});
