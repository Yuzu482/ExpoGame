import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Execute the real audio controllers against a fake native boundary. This checks
// resource ownership/cancellation, not whether a physical speaker produces sound.
type Status = { didJustFinish?: boolean; playbackState?: string };
class Player {
  volume = 0;
  loop = false;
  removed = 0;
  plays = 0;
  listener?: (status: Status) => void;
  constructor(readonly source: unknown) {}
  play() { this.plays++; }
  pause() {}
  remove() { this.removed++; }
  addListener(_event: string, listener: (status: Status) => void) {
    this.listener = listener;
    return { remove: () => { this.listener = undefined; } };
  }
}

const players: Player[] = [];
const expiry = new Map<number, () => void>();
let nextTimer = 0;
let ready: () => Promise<void> = async () => {};
let failPlay = false;
function load(file: string) {
  const code = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} as Record<string, (...args: any[]) => Promise<any>> };
  const mockRequire = (id: string) => {
    if (id === './mode') return { ensureAudioMode: () => ready() };
    if (id === 'expo-audio') return { createAudioPlayer: (source: unknown) => {
      const player = new Player(source);
      if (failPlay) player.play = () => { throw new Error('native play failed'); };
      players.push(player);
      return player;
    } };
    if (id.endsWith('.mp3')) return id;
    throw new Error(`Unexpected import: ${id}`);
  };
  const timer = (callback: () => void, delay: number) => {
    const id = ++nextTimer;
    if (delay >= 30_000) expiry.set(id, callback);
    else queueMicrotask(callback);
    return id;
  };
  new Function('require', 'module', 'exports', 'setTimeout', 'clearTimeout', code)(
    mockRequire, module, module.exports, timer, (id: number) => expiry.delete(id),
  );
  return module.exports;
}

async function main() {
  const music = load('src/audio/music.ts');
  await music.startMainMenuMusic();
  const menu = players.at(-1)!;
  assert.equal(menu.loop, true);
  assert.equal(menu.volume, 0.32);
  await music.startMainMenuMusic();
  assert.equal(players.length, 1, 'Repeated menu start reuses the player');
  await music.startBattleMusic();
  const battle = players.at(-1)!;
  assert.equal(menu.removed, 1);
  assert.ok(Math.abs(battle.volume - 0.38) < 1e-9);
  await music.stopMainMenuMusic();
  assert.equal(battle.removed, 0, 'Late menu cleanup cannot stop battle music');
  await music.stopBattleMusic();
  assert.equal(battle.removed, 1);

  let unblock!: () => void;
  ready = () => new Promise<void>((resolve) => { unblock = resolve; });
  const pending = music.startMainMenuMusic();
  await music.stopMainMenuMusic();
  const before = players.length;
  unblock();
  await pending;
  assert.equal(players.length, before, 'Stopped pending start cannot resurrect music');
  ready = async () => {};

  await music.startBattleMusic();
  const suspendedBattle = players.at(-1)!;
  music.setMusicActive(false);
  assert.equal(suspendedBattle.removed, 1, 'Background immediately releases the current track');
  const pausedCount = players.length;
  await music.startMainMenuMusic();
  assert.equal(players.length, pausedCount, 'Background scene changes cannot start playback');
  music.setMusicActive(true);
  for (let i = 0; i < 50; i++) await Promise.resolve();
  assert.ok(String(players.at(-1)!.source).includes('mainmenu'), 'Resume follows the latest scene');
  await music.stopMainMenuMusic();
  await music.startBattleMusic();
  const resumedSource = players.at(-1)!.source;
  music.setMusicActive(false);
  music.setMusicActive(true);
  for (let i = 0; i < 50; i++) await Promise.resolve();
  assert.equal(players.at(-1)!.source, resumedSource, 'Resume does not alternate the battle track');
  const fading = players.at(-1)!;
  const stopping = music.stopBattleMusic();
  music.setMusicActive(false);
  assert.equal(fading.removed, 1, 'Background also stops a player already fading out');
  await stopping;
  assert.equal(fading.removed, 1, 'Release remains idempotent');
  music.setMusicActive(true);

  const sfx = load('src/audio/sfx.ts');
  const activeEffect = await sfx.playSfx('hit');
  sfx.setSfxActive(false);
  assert.equal(activeEffect.removed, 1);
  assert.equal(await sfx.playSfx('hit'), null);
  sfx.setSfxActive(true);
  ready = () => new Promise<void>((resolve) => { unblock = resolve; });
  const delayedEffect = sfx.playSfx('hit');
  sfx.setSfxActive(false);
  sfx.setSfxActive(true);
  unblock();
  assert.equal(await delayedEffect, null, 'A pre-interruption effect cannot play after resume');
  ready = async () => {};
  const effect = await sfx.playSfx('hit');
  effect.listener({ didJustFinish: true });
  assert.equal(effect.removed, 1);
  assert.equal(expiry.size, 0, 'Completion cancels fallback disposal');
  const interrupted = await sfx.playSfx('attack');
  [...expiry.values()].forEach((callback) => callback());
  assert.equal(interrupted.removed, 1, 'Interrupted effect is eventually reclaimed');
  failPlay = true;
  assert.equal(await sfx.playSfx('hit'), null);
  assert.equal(players.at(-1)!.removed, 1, 'Failed effect releases its player');
  await music.startMainMenuMusic();
  assert.equal(players.at(-1)!.removed, 1, 'Failed music releases its player');
  console.log('Audio lifecycle checks passed: reuse, transition ownership, cancellation, completion, timeout and failure disposal.');
}

void main();
