import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { ensureAudioMode } from './mode';

const MAIN_MENU_BGM = require('../../assets/music/mainmenu/maou_bgm_piano39.mp3');
const BATTLE_BGMS = [
  require('../../assets/music/battle/maou_bgm_neorock82.mp3'),
  require('../../assets/music/battle/maou_bgm_neorock83.mp3'),
];

let music: AudioPlayer | null = null;
let loading: Promise<void> | null = null;
let wanted: 'mainmenu' | 'battle' | null = null;
let battleTrackIndex = -1;
let operationId = 0;
let audioActive = true;
let desiredTrack: { source: number; kind: 'mainmenu' | 'battle'; volume: number } | null = null;
const players = new Set<AudioPlayer>();

export function setMusicActive(active: boolean) {
  if (audioActive === active) return;
  audioActive = active;
  if (!active) {
    operationId += 1;
    music = null;
    for (const player of [...players]) void disposeSound(player);
  } else if (wanted && desiredTrack?.kind === wanted) {
    void playTrack(desiredTrack.source, desiredTrack.kind, desiredTrack.volume);
  }
}

const FADE_IN_MS = 420;
const FADE_OUT_MS = 420;

async function rampVolume(
  sound: AudioPlayer,
  from: number,
  to: number,
  duration: number,
  isCurrent: () => boolean = () => true,
) {
  const steps = Math.max(1, Math.ceil(duration / 35));
  for (let step = 1; step <= steps; step += 1) {
    if (!players.has(sound) || !isCurrent()) return;
    try { sound.volume = from + ((to - from) * step) / steps; } catch { return; }
    await new Promise((resolve) => setTimeout(resolve, duration / steps));
  }
}

async function disposeSound(sound: AudioPlayer) {
  if (!players.delete(sound)) return;
  try { sound.pause(); } catch { /* Already released. */ }
  try { sound.remove(); } catch { /* Already released. */ }
}

async function playTrack(
  source: number,
  kind: 'mainmenu' | 'battle',
  volume: number,
) {
  const requestId = ++operationId;
  wanted = kind;
  desiredTrack = { source, kind, volume };
  const current = music;
  music = null;
  if (current) await disposeSound(current);
  const previousLoading = loading;
  if (previousLoading) await previousLoading.catch(() => undefined);
  if (!audioActive || requestId !== operationId || wanted !== kind) return;

  const task = (async () => {
    try {
      await ensureAudioMode();
      if (!audioActive || requestId !== operationId || wanted !== kind) return;
      const player = createAudioPlayer(source);
      players.add(player);
      music = player;
      player.loop = true;
      player.volume = 0;
      player.play();
      await rampVolume(player, 0, volume, FADE_IN_MS,
        () => requestId === operationId && music === player);
    } catch {
      // A failed start must release its own player without touching a newer track.
      if (requestId === operationId && music) {
        const failed = music;
        music = null;
        await disposeSound(failed);
      }
    }
  })();
  loading = task;
  await task;
  if (loading === task) loading = null;
}

/** Start the main-menu BGM once and keep it looping while the menu is mounted. */
export async function startMainMenuMusic() {
  if (wanted === 'mainmenu' && music) {
    try { music.play(); } catch { /* Audio is optional. */ }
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
  if (wanted !== 'mainmenu') return;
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
  if (wanted !== 'battle') return;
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
  if (wanted !== 'mainmenu') return;
  operationId += 1;
  if (wanted === 'mainmenu') wanted = null;
  const current = music;
  music = null;
  if (!current) return;

  await rampVolume(current, 0.32, 0, duration);
  await disposeSound(current);
}
