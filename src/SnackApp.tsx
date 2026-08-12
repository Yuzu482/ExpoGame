import { StyleSheet, Text, View } from 'react-native';

/**
 * Minimal Snack smoke test.
 *
 * The full local app keeps optional audio and GL texture packs, while this
 * import-only variant intentionally exercises Snack without those binaries.
 */
export default function SnackApp() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>ExpoGame · Snack</Text>
      <Text style={styles.body}>GitHub 导入成功</Text>
      <Text style={styles.note}>当前分支已排除音频与游戏纹理资源。</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#10151f',
  },
  title: {
    color: '#e8d5a3',
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 16,
  },
  body: {
    color: '#c7f9cc',
    fontSize: 20,
    fontWeight: '700',
  },
  note: {
    color: '#aab4c3',
    fontSize: 14,
    marginTop: 12,
    textAlign: 'center',
  },
});
