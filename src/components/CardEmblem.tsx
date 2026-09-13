import { memo } from 'react';
import { Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// Small carved seals: identity comes from silhouette as well as colour.
// No animation, texture upload, or random variation between screens.
const seals: Record<string, { ink: string; path: string }> = {
  memento_ember: { ink: '#9a4d2f', path: 'M32 5C35 20 49 23 49 38C49 50 41 57 31 57C19 57 13 49 15 39C16 32 23 28 23 19L31 29C35 23 34 15 32 5ZM31 38L25 48L32 52L39 47Z' },
  memento_shade: { ink: '#625b70', path: 'M12 10L28 19L37 19L53 10L49 37L39 51L32 57L24 51L15 37ZM21 31L29 35L24 39ZM43 31L35 35L40 39ZM28 46L36 46L32 50Z' },
  memento_iron: { ink: '#596367', path: 'M16 8L48 8L55 23L49 47L32 57L15 47L9 23ZM20 20L21 42L32 49L43 42L44 20ZM28 24L36 24L36 40L28 40Z' },
  memento_link: { ink: '#67724b', path: 'M10 10L24 17L40 17L54 10L50 37L42 47L32 55L22 47L14 37ZM20 29L26 29L26 35L20 35ZM38 29L44 29L44 35L38 35ZM24 41L32 47L40 41L32 52Z' },
  memento_pulse: { ink: '#597779', path: 'M32 6L53 32L32 58L11 32ZM32 18L22 32L32 46L42 32ZM2 29L10 29L10 35L2 35ZM54 29L62 29L62 35L54 35Z' },
  memento_repeater: { ink: '#806947', path: 'M11 13L36 13L36 5L53 20L36 35L36 27L11 27ZM53 37L28 37L28 29L11 44L28 59L28 51L53 51Z' },
  spell_ward: { ink: '#625b70', path: 'M32 5L53 15L49 40L32 58L15 40L11 15ZM32 16L23 22L25 36L32 45L39 36L41 22Z' },
  spell_draught: { ink: '#597779', path: 'M23 6L41 6L41 13L38 13L38 26L49 42Q53 56 40 57L24 57Q11 56 15 42L26 26L26 13L23 13ZM24 38L20 47Q19 51 25 52L39 52Q45 51 44 47L40 38Z' },
};
const spellSeal = { ink: '#9a4d2f', path: 'M35 4L14 35L28 35L23 60L51 25L36 25Z' };
const fieldSeal = { ink: '#67724b', path: 'M9 56L9 28L20 28L20 56ZM44 56L44 28L55 28L55 56ZM7 23L32 5L57 23ZM27 56L27 33L37 33L37 56Z' };
const fallbackSeal = { ink: '#806947', path: 'M32 7L54 32L32 57L10 32ZM32 20L22 32L32 44L42 32Z' };

export const CardEmblem = memo(function CardEmblem({ id }: { id: string }) {
  const seal = seals[id] ?? (id.startsWith('spell_') ? spellSeal : id.startsWith('field_') ? fieldSeal : fallbackSeal);
  return (
    <Svg width="100%" height="100%" viewBox="0 0 64 64"
      {...(Platform.OS === 'web' ? { 'aria-hidden': true as const } : { accessible: false })}
      pointerEvents="none">
      <Path d={seal.path} fill={seal.ink} fillRule="evenodd" />
    </Svg>
  );
});
