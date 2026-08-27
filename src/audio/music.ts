import { Audio } from 'expo-av';

const MAIN_MENU_BGM = require('../../assets/music/mainmenu/maou_bgm_piano39.mp3');
const BATTLE_BGMS = [
  require('../../assets/music/battle/maou_bgm_neorock82.mp3'),
  require('../../assets/music/battle/maou_bgm_neorock83.mp3'),
];

let music: Audio.Sound | null = null;
let loading: Promise<void> | null = null;
let wanted: 'mainmenu' | 'battle' | null = null;
let battleTrackIndex = -1;
let operationId = 0;

const FADE_IN_MS = 420;
const FADE_OUT_MS = 420;

async function rampVolume(
  sound: Audio.Sound,
  from: number,
  to: number,
  duration: number,
) {
  const steps = Math.max(1, Math.ceil(duration / 35));
  for (let step = 1; step <= steps; step += 1) {
    await sound.setVolumeAsync(from + ((to - from) * step) / steps).catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, duration / steps));
  }
}

async function disposeSound(sound: Audio.Sound) {
  await sound.stopAsync().catch(() => undefined);
  await sound.unloadAsync().catch(() => undefined);
}

async function playTrack(
  source: number,
  kind: 'mainmenu' | 'battle',
  volume: number,
) {
  const requestId = ++operationId;
  wanted = kind;
  const current = music;
  music = null;
  if (current) await disposeSound(current);
  const previousLoading = loading;
  if (previousLoading) await previousLoading.catch(() => undefined);
  if (requestId !== operationId || wanted !== kind) return;

  const task = (async () => {
    try {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
      });
      const result = await Audio.Sound.createAsync(source, {
        shouldPlay: wanted === kind,
        isLooping: true,
        volume: 0,
      });
      if (requestId !== operationId || wanted !== kind) {
        await disposeSound(result.sound);
        return;
      }
      music = result.sound;
      await rampVolume(result.sound, 0, volume, FADE_IN_MS);
    } catch {
      // Music is optional; the app remains usable if audio is unavailable.
    } finally {
    }
  })();
  loading = task;
  await task;
  if (loading === task) loading = null;
}

/** Start the main-menu BGM once and keep it looping while the menu is mounted. */
export async function startMainMenuMusic() {
  if (wanted === 'mainmenu' && music) {
    await music.playAsync().catch(() => undefined);
    return;
  }
  await playTrack(MAIN_MENU_BGM, 'mainmenu', 0.32);
}

/** Start the next battle track, alternating between the two configured songs. */
export async function startBattleMusic() {
  battleTrackIndex = (battleTrackIndex + 1) % BATTLE_BGMS.length;
  await playTrack(BATTLE_BGMS[battleTrackIndex], 'battle', 0.38);
}

export async function stopMainMenuMusic() {
  operationId += 1;
  if (wanted === 'mainmenu') wanted = null;
  const current = music;
  music = null;
  if (current) {
    await rampVolume(current, 0.32, 0, FADE_OUT_MS);
    await disposeSound(current);
  }
}

export async function stopBattleMusic() {
  operationId += 1;
  if (wanted === 'battle') wanted = null;
  const current = music;
  music = null;
  if (current) {
    await rampVolume(current, 0.38, 0, FADE_OUT_MS);
    await disposeSound(current);
  }
}

/** Fade the menu BGM out before a navigation transition. */
export async function fadeOutMainMenuMusic(duration = 550) {
  operationId += 1;
  if (wanted === 'mainmenu') wanted = null;
  const current = music;
  music = null;
  if (!current) return;

  await rampVolume(current, 0.32, 0, duration);
  await disposeSound(current);
}
