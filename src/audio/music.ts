/** Snack smoke-test variant: audio files are intentionally not imported. */

/** Start the main-menu BGM once and keep it looping while the menu is mounted. */
export async function startMainMenuMusic() {
  return;
}

/** Start the next battle track, alternating between the two configured songs. */
export async function startBattleMusic() {
  return;
}

export async function stopMainMenuMusic() {
  return;
}

export async function stopBattleMusic() {
  return;
}

/** Fade the menu BGM out before a navigation transition. */
export async function fadeOutMainMenuMusic(duration = 550) {
  void duration;
}
