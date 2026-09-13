import { DemoMapDebug } from '../src/dev/DemoMapDebug';

/**
 * Dev harness: may auto-start a disposable session; reset, deplete health, or complete the run.
 * Prefer entering from the title Debug map link (also calls startDemo).
 */
export default function DebugMapScreen() {
  return <DemoMapDebug />;
}
