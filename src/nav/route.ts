/**
 * Portable navigation layer.
 *
 * Screens never import `expo-router` directly. They call `navigate` /
 * `replace` / `back` from here, which resolves in one of two ways:
 *
 * - **Local Expo dev**: `app/_layout.tsx` installs an adapter that forwards
 *   every call to `expo-router`, so file-based routing, deep links and the
 *   native back gesture keep working exactly as before.
 * - **Expo Snack**: no adapter is installed, so the calls drive the tiny
 *   stack held in this store and `src/SnackApp.tsx` renders the active route.
 *
 * Keep `RouteName` and `app/` filenames in sync — see `HREF` in `_layout.tsx`.
 */

import { create } from 'zustand';

export type RouteName =
  | 'splash'
  | 'mainmenu'
  | 'difficulty'
  | 'saves'
  | 'game';

type RouteState = {
  /** Route currently rendered by the Snack host. Unused when an adapter is set. */
  route: RouteName;
  /** Back stack for the Snack host. Unused when an adapter is set. */
  stack: RouteName[];
};

export const useRouteStore = create<RouteState>(() => ({
  route: 'splash',
  stack: ['splash'],
}));

export type NavAdapter = {
  push(name: RouteName): void;
  replace(name: RouteName): void;
  back(): void;
};

let adapter: NavAdapter | null = null;

/** Installed by `app/_layout.tsx` for local expo-router builds. */
export function setNavAdapter(next: NavAdapter | null) {
  adapter = next;
}

/** Push a route onto the stack (back returns to the current one). */
export function navigate(name: RouteName) {
  if (adapter) {
    adapter.push(name);
    return;
  }
  useRouteStore.setState((s) => ({ route: name, stack: [...s.stack, name] }));
}

/** Replace the current route (no back entry to the one being left). */
export function replace(name: RouteName) {
  if (adapter) {
    adapter.replace(name);
    return;
  }
  useRouteStore.setState((s) => ({
    route: name,
    stack: [...s.stack.slice(0, -1), name],
  }));
}

/** Pop one entry. No-op at the root so Snack never renders an empty tree. */
export function back() {
  if (adapter) {
    adapter.back();
    return;
  }
  useRouteStore.setState((s) => {
    if (s.stack.length <= 1) return s;
    const stack = s.stack.slice(0, -1);
    return { route: stack[stack.length - 1], stack };
  });
}

/** Subscribe to the active route. Only meaningful on the Snack host. */
export function useRoute(): RouteName {
  return useRouteStore((s) => s.route);
}
