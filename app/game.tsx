import { ExplorePlay } from '../src/screens/ExplorePlay';

/**
 * Formal play route.
 * Session must already exist via main-menu `beginRun` / `continueRun`.
 * ExplorePlay will bounce to `/mainmenu` if status is missing.
 */
export default function GameScreen() {
  return <ExplorePlay />;
}
