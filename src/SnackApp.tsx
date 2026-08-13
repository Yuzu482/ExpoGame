import { StyleSheet, Text, View } from 'react-native';

/** Slim Snack diagnostic entry: intentionally excludes binary asset imports. */
export default function SnackApp() {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>ExpoGame Snack slim</Text>
      <Text style={styles.body}>No-binary import diagnostic</Text>
      <Text style={styles.note}>
        PNG, MP3 and other binary resources are excluded in phase 1.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#10151f',
  },
  title: { color: '#e8d5a3', fontSize: 24, fontWeight: '800' },
  body: { color: '#c7f9cc', fontSize: 18, marginTop: 16 },
  note: { color: '#aab4c3', fontSize: 14, marginTop: 12, textAlign: 'center' },
});
