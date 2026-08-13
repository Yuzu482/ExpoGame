import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

export type FpKeyboardHandlers = {
  forward: () => void;
  back: () => void;
  turnLeft: () => void;
  turnRight: () => void;
  /** When false, keys are ignored (menus / duel / etc.) */
  enabled: boolean;
};

/**
 * Web-only WASD / arrow keys for first-person exploration.
 * No-op on native (touch pad remains primary).
 */
export function useFpKeyboard(handlers: FpKeyboardHandlers): void {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const onKeyDown = (event: KeyboardEvent) => {
      const h = ref.current;
      if (!h.enabled) return;
      // Ignore when typing in inputs
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) {
        return;
      }

      const key = event.key.toLowerCase();
      let handled = true;
      switch (key) {
        case 'arrowup':
        case 'w':
          h.forward();
          break;
        case 'arrowdown':
        case 's':
          h.back();
          break;
        case 'arrowleft':
        case 'a':
          h.turnLeft();
          break;
        case 'arrowright':
        case 'd':
          h.turnRight();
          break;
        default:
          handled = false;
      }
      if (handled) {
        event.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
