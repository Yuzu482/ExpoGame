import { create } from 'zustand';

/** Process visibility only; never persisted into a run save. */
export const useAppLifecycleStore = create<{ active: boolean; resumeId: number; saveError: boolean }>(() => ({ active: true, resumeId: 0, saveError: false }));

export function setAppActive(active: boolean): boolean {
  const before = useAppLifecycleStore.getState();
  if (before.active === active) return false;
  useAppLifecycleStore.setState({ active, resumeId: before.resumeId + (active ? 1 : 0) });
  return true;
}
