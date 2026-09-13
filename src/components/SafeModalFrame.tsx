import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeLayout } from '../platform/safeLayout';

// Respect the notch and gesture area. Scroll long content instead of shrinking buttons.
export function SafeModalFrame({ children, style, scroll = true }: PropsWithChildren<{
  style?: StyleProp<ViewStyle>; scroll?: boolean;
}>) {
  const safe = useSafeLayout();
  return <View style={[style, styles.root, safe.padding]}>
    {scroll ? <ScrollView style={styles.scroll} contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled" nestedScrollEnabled>{children}</ScrollView> : children}
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'stretch' },
  scroll: { flex: 1, minHeight: 0 },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
});
