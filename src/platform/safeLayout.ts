import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function safeContentBounds(width: number, height: number,
  insets: { top: number; right: number; bottom: number; left: number }, gap = 12) {
  const padding = {
    paddingTop: insets.top + gap, paddingRight: insets.right + gap,
    paddingBottom: insets.bottom + gap, paddingLeft: insets.left + gap,
  };
  return { padding,
    width: Math.max(0, width - padding.paddingLeft - padding.paddingRight),
    height: Math.max(0, height - padding.paddingTop - padding.paddingBottom) };
}

export function useSafeLayout(gap = 12) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return safeContentBounds(width, height, insets, gap);
}
