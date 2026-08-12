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

const SOURCES: Record<SfxId, number> = {
  uiClick: require('../../assets/sfx/UIClick_INTERFACE-Metallic Click_HY_PC-001.wav'),
  denied: require('../../assets/sfx/UIMisc_INTERFACE-Denied_HY_PC-001.wav'),
  encounter: require('../../assets/sfx/WHSH_MOVEMENT-Simple Whoosh_HY_PC-001.wav'),
  battleEncounter: require('../../assets/sfx/MAGSpel_CAST-Sharp Summon_HY_PC-001.wav'),
  chain: require('../../assets/sfx/DSGNSynth_BUFF-Bubbly Buff_HY_PC-001.wav'),
  attack: require('../../assets/sfx/DSGNImpt_EXPLOSION-Electric Hit_HY_PC-001.wav'),
  hit: require('../../assets/sfx/DSGNMisc_HIT-Hit Noise_HY_PC-001.wav'),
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
