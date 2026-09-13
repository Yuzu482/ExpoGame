/** Deduplicates inactive/background and Android focus events. */
export function createVisibilityHandler(initial: string | null, publish: (active: boolean) => void) {
  let state = initial ?? 'active';
  let focused = true;
  let last: boolean | undefined;
  const emit = () => {
    const active = state === 'active' && focused;
    if (last !== active) { last = active; publish(active); }
  };
  emit();
  return {
    change(next: string) { if (state !== next) focused = true; state = next; emit(); },
    blur() { focused = false; emit(); },
    focus() { focused = true; emit(); },
  };
}
