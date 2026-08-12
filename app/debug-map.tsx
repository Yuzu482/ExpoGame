import { DemoMapDebug } from '../src/dev/DemoMapDebug';

/**
 * Dev harness: may auto-start a disposable session; Reset / 清空血量 / 一键通关.
 * Prefer entering from the title Debug map link (also calls startDemo).
 */
export default function DebugMapScreen() {
  return <DemoMapDebug />;
}
