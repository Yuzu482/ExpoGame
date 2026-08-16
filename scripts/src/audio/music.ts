import { Audio } from 'expo-av';
import { Asset } from 'expo-asset';

const MAIN_MENU_BGM = require('../../assets/music/mainmenu/maou_bgm_piano39.mp3');
const BATTLE_BGMS = [
  require('../../assets/music/battle/maou_bgm_neorock82.mp3'),
  require('../../assets/music/battle/maou_bgm_neorock83.mp3'),
];

let activeSound: Audio.Sound | null = null;
let battleTrackIndex = -1;

async function playTrack(source: number, volume: number) {
  if (activeSound) {
    await activeSound.stopAsync().catch(() => undefined);
    await activeSound.unloadAsync().catch(() => undefined);
    activeSound = null;
  }
  await Audio.setAudioModeAsync({
    playsInSilentModeIOS: true,
    staysActiveInBackground: false,
  });
  const asset = Asset.fromModule(source);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  if (!uri) throw new Error('Audio asset URI is unavailable');
  const result = await Audio.Sound.createAsync(
    { uri },
    { shouldPlay: true, isLooping: true, volume },
  );
  activeSound = result.sound;
}

export async function startMainMenuMusic() {
  try { await playTrack(MAIN_MENU_BGM, 0.32); } catch (error) {
    console.warn('[Snack BGM] main menu start failed', error);
  }
}

export async function startBattleMusic() {
  battleTrackIndex = (battleTrackIndex + 1) % BATTLE_BGMS.length;
  try { await playTrack(BATTLE_BGMS[battleTrackIndex], 0.38); } catch (error) {
    console.warn('[Snack BGM] battle start failed', error);
  }
}

export async function stopMainMenuMusic() { await stopActiveSound(); }
export async function stopBattleMusic() { await stopActiveSound(); }

async function stopActiveSound() {
  if (!activeSound) return;
  const sound = activeSound;
  activeSound = null;
  await sound.stopAsync().catch(() => undefined);
  await sound.unloadAsync().catch(() => undefined);
}

export async function fadeOutMainMenuMusic(duration = 550) {
  const sound = activeSound;
  activeSound = null;
  if (!sound) return;
  await sound.setStatusAsync({ volume: 0 }).catch(() => undefined);
  await new Promise((resolve) => setTimeout(resolve, duration));
  await sound.stopAsync().catch(() => undefined);
  await sound.unloadAsync().catch(() => undefined);
}
