import { Audio } from 'expo-av';
import { Platform } from 'react-native';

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
 * 44.1 kHz mono 96 kbps MP3 (~31 KB each). Original filenames and credits stay
 * recorded in `assets/THIRD_PARTY.md`.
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

let audioModeReady = false;

async function ensureAudioMode() {
  if (audioModeReady || Platform.OS === 'web') return;
  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
      shouldDuckAndroid: true,
    });
    audioModeReady = true;
  } catch {
    // Audio is optional; gameplay must continue when the device rejects it.
  }
}

/** Play a short one-shot effect. Failures are intentionally non-fatal. */
export async function playSfx(id: SfxId, volume = 0.62) {
  try {
    await ensureAudioMode();
    const result = await Audio.Sound.createAsync(SOURCES[id], {
      shouldPlay: true,
      volume,
    });
    const sound = result.sound;
    let released = false;
    sound.setOnPlaybackStatusUpdate((status) => {
      if (!released && status.isLoaded && status.didJustFinish) {
        released = true;
        void sound.unloadAsync().catch(() => undefined);
      }
    });
    return sound;
  } catch {
    return null;
  }
}
