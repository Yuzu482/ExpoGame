import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { eventSurface } from '../theme/eventSurface';

const icons = {
  health: 'heart', stamina: 'footsteps-outline', mana: 'flash', gold: 'cash-outline',
  attack: 'flash-outline', block: 'shield-half-outline', xp: 'sparkles-outline',
  hand: 'albums-outline', deck: 'layers-outline', deploy: 'add-circle-outline',
  monster: 'paw-outline', spell: 'sparkles-outline', field: 'map-outline',
  bag: 'bag-handle-outline', shop: 'cart-outline', close: 'close', confirm: 'checkmark',
  next: 'arrow-forward', log: 'reader-outline', link: 'link-outline', tribute: 'git-merge-outline',
  win: 'trophy-outline', level: 'trending-up', burn: 'flame-outline', poison: 'flask-outline',
} satisfies Record<string, ComponentProps<typeof Ionicons>['name']>;

export type GameIconName = keyof typeof icons;

/** Decorative glyph. The containing control or stat supplies its accessible name. */
export function GameIcon({ name, size = 18, color = eventSurface.ink }: { name: GameIconName; size?: number; color?: string }) {
  if (name === 'attack' || name === 'gold') return <MaterialCommunityIcons name={name === 'attack' ? 'sword' : 'gold'} size={size} color={color} accessible={false} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
  return <Ionicons name={icons[name]} size={size} color={color} accessible={false} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}

export function IconStat({ icon, label, value, color = eventSurface.ink, size = 12 }: {
  icon: GameIconName; label: string; value: string | number; color?: string; size?: number;
}) {
  return <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.stat}>
    <GameIcon name={icon} color={color} size={size + 2} />
    <Text style={{ color, fontSize: size, fontWeight: '600' }}>{value}</Text>
  </View>;
}

const styles = StyleSheet.create({ stat: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 } });
