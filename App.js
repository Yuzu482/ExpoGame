import { StyleSheet, Text, View } from 'react-native';

export default function App() {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>ExpoGame Snack minimal</Text>
      <Text style={styles.body}>Git import diagnostic</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800' },
  body: { marginTop: 12, fontSize: 16 },
});
