import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { ensureAudioMode } from './mode';

export type SfxId =
  | 'uiClick'
  | 'denied'
  | 'encounter'
  | 'battleEncounter'
  | 'chain'
  | 'attack'
  | 'hit';

/**
 * Filenames are ASCII slugs without spaces — the original vendor names carried
 * spaces, which is a known source of asset-resolution breakage on Snack.
 * Source clips were 96 kHz / 24-bit stereo WAV (~1.9 MB each); shipped here as
 * 44.1 kHz mono 96 kbps MP3 (~31 KB each). Pixel Combat by Helton Yan, CC BY 4.0.
 * The original filenames, source link and changes are in `assets/THIRD_PARTY.md`.
 */
const SOURCES: Record<SfxId, number> = {
  uiClick: require('../../assets/sfx/ui_click.mp3'),
  denied: require('../../assets/sfx/denied.mp3'),
  encounter: require('../../assets/sfx/encounter_whoosh.mp3'),
  battleEncounter: require('../../assets/sfx/battle_summon.mp3'),
  chain: require('../../assets/sfx/chain_buff.mp3'),
  attack: require('../../assets/sfx/attack_impact.mp3'),
  hit: require('../../assets/sfx/hit.mp3'),
};

/** Play a short one-shot effect. Failures are intentionally non-fatal. */
let audioActive = true;
let generation = 0;
const releases = new Set<() => void>();
export function setSfxActive(active: boolean) {
  if (audioActive === active) return;
  audioActive = active;
  if (!active) {
    generation += 1;
    for (const release of [...releases]) release();
  }
}

export async function playSfx(id: SfxId, volume = 0.62) {
  if (!audioActive) return null;
  const requestedGeneration = generation;
  let sound: AudioPlayer | null = null;
  let subscription: { remove(): void } | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    releases.delete(release);
    if (timeout) clearTimeout(timeout);
    subscription?.remove();
    try { sound?.remove(); } catch { /* Already released. */ }
  };
  try {
    await ensureAudioMode();
    if (!audioActive || requestedGeneration !== generation) return null;
    sound = createAudioPlayer(SOURCES[id], { updateInterval: 100 });
    releases.add(release);
    sound.volume = volume;
    subscription = sound.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish || status.playbackState === 'error') release();
    });
    // Also reclaim an interrupted/failed clip that never emits completion.
    timeout = setTimeout(release, 30_000);
    sound.play();
    return sound;
  } catch {
    release();
    return null;
  }
}
