import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const DOT_COUNT = 264;

export function MenuBackdrop() {
  return (
    <View style={styles.dotGrid} pointerEvents="none">
      {Array.from({ length: DOT_COUNT }, (_, index) => (
        <View key={index} style={styles.dot} />
      ))}
    </View>
  );
}

type MenuHeaderProps = {
  kicker: string;
  onBack?: () => void;
  backLabel?: string;
};

export function MenuHeader({ kicker, onBack, backLabel = 'MENU' }: MenuHeaderProps) {
  return (
    <View style={styles.topBar}>
      {onBack ? (
        <Pressable
          style={styles.backButton}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={`Back to ${backLabel.toLowerCase()}`}
        >
          <Text style={styles.backIcon}>‹</Text>
          <Text style={styles.backText}>{backLabel}</Text>
        </Pressable>
      ) : (
        <View style={styles.topBarSpacer} />
      )}
      <Text style={styles.kicker}>{kicker}</Text>
    </View>
  );
}

export function goToMainMenu() {
  router.replace('/mainmenu' as Href);
}

const styles = StyleSheet.create({
  dotGrid: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    paddingTop: 12,
    paddingLeft: 13,
    opacity: 0.66,
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 99,
    backgroundColor: '#cdd5ee',
    marginRight: 27,
    marginBottom: 25,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topBarSpacer: { flex: 1 },
  backButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  backIcon: { color: '#191927', fontSize: 28, lineHeight: 26 },
  backText: { color: 'rgba(25,25,39,0.64)', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  kicker: { color: 'rgba(25,25,39,0.48)', fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
});
