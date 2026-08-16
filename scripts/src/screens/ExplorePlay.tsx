import { useCallback, useEffect, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DeckBuilderPanel } from '../components/DeckBuilderPanel';
import { EncounterTransition } from '../components/EncounterTransition';
import { GridDuelPanel } from '../components/GridDuelPanel';
import { EventPanel } from '../components/EventPanel';
import { InventoryPanel } from '../components/InventoryPanel';
import { CardDraftPanel } from '../components/CardDraftPanel';
import { GameOverPanel } from '../components/GameOverPanel';
import { GameArrivalTransition } from '../components/GameArrivalTransition';
import { RunClearPanel } from '../components/RunClearPanel';
import { PathSelectPanel } from '../components/PathSelectPanel';
import { FirstPersonGlStage } from '../components/FirstPersonGlStage';
import { FpDebugPanel } from '../components/FpDebugPanel';
import { MapTravelSurface } from '../components/MapTravelSurface';
import { PreBattleDeckSurface } from '../components/PreBattleDeckSurface';
import { SettlementPanel } from '../components/SettlementPanel';
import { ShopPanel } from '../components/ShopPanel';
import type { DuelCommand } from '../game/battle/duel/duelAct';
import { turnLeft, turnRight } from '../engine/fp';
import {
  defaultFpDebugOverrides,
  degToRad,
  type FpDebugOverrides,
} from '../engine/fp/fpDebug';
import { DEFAULT_EXPLORE_THEME } from '../game/art/themes';
import { getMap } from '../game/map/mapRegistry';
import type { BlockType } from '../game/map/mapRule';
import { withRuntimeBlocks } from '../game/map/runtimeMap';
import { getBlockAt, type Direction } from '../game/player/behaviours/movement';
import { useExploreLayout } from '../platform/useExploreLayout';
import { useFpKeyboard } from '../platform/useFpKeyboard';
import { useFpViewMotion } from '../platform/useFpViewMotion';
import { useExploreStore } from '../store/exploreStore';
import { colors } from '../theme/colors';
import { playSfx } from '../audio/sfx';
import { startBattleMusic, stopBattleMusic } from '../audio/music';
import { replace } from '../nav/route';

const GLYPH: Record<BlockType, string> = {
  wall: '#',
  wall_ruined: '%',
  wall_grate: '=',
  wall_energy: '*',
  wall_pillar: '|',
  wall_debris: ':',
  cliff: '^',
  river: '~',
  road: '.',
  entrance: 'E',
  exit: 'X',
  battle: 'B',
  elite: 'L',
  event: 'V',
  shop: 'S',
  boss: 'O',
  chest: 'C',
};

const TILE_COLORS = DEFAULT_EXPLORE_THEME.minimap;

type LogLine = { id: number; text: string };
let logSeq = 0;

type Props = {
  /**
   * Debug harness (`/debug-map`): may auto-start a session, show logs / reset / kill / clear.
   * Formal play (`/game`): requires beginRun / continueRun from the title; no status → bounce home.
   */
  debug?: boolean;
};

/**
 * Shared exploration UI for `/game` (play) and `/debug-map` (harness).
 */
export function ExplorePlay({ debug = false }: Props) {
  const insets = useSafeAreaInsets();
  const [navigationReady, setNavigationReady] = useState(false);
  const status = useExploreStore((s) => s.status);
  const lastError = useExploreStore((s) => s.lastError);
  const startDemo = useExploreStore((s) => s.startDemo);
  const resetDemo = useExploreStore((s) => s.resetDemo);
  const debugZeroHealthStore = useExploreStore((s) => s.debugZeroHealth);
  const debugClearRunStore = useExploreStore((s) => s.debugClearRun);
  const moveStore = useExploreStore((s) => s.move);
  const turnStore = useExploreStore((s) => s.turn);
  const resolveStore = useExploreStore((s) => s.resolve);
  const buyStore = useExploreStore((s) => s.buy);
  const duelStore = useExploreStore((s) => s.duel);
  const setDeckStore = useExploreStore((s) => s.setDeck);
  const chooseEventStore = useExploreStore((s) => s.chooseEvent);
  const useBagStore = useExploreStore((s) => s.useBagItem);
  const confirmTravelStore = useExploreStore((s) => s.confirmTravel);
  const cancelTravelStore = useExploreStore((s) => s.cancelTravel);

  const [log, setLog] = useState<LogLine[]>([]);
  const [shopNotice, setShopNotice] = useState<string | null>(null);
  const [eventNotice, setEventNotice] = useState<string | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [bagNotice, setBagNotice] = useState<string | null>(null);
  const [duelNotice, setDuelNotice] = useState<string | null>(null);
  const [deckOpen, setDeckOpen] = useState(false);
  const [deckDraft, setDeckDraft] = useState<string[]>([]);
  const [deckNotice, setDeckNotice] = useState<string | null>(null);
  const [draftSelected, setDraftSelected] = useState<number[]>([]);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [pathNotice, setPathNotice] = useState<string | null>(null);
  /** Prevents auto startDemo after intentional run wipe (Game Over / Victory). */
  const [runEnded, setRunEnded] = useState(false);
  const [fpDebug, setFpDebug] = useState<FpDebugOverrides | null>(null);
  const [encounterReady, setEncounterReady] = useState(false);
  const [settlementReady, setSettlementReady] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [encounterAngleOffset, setEncounterAngleOffset] = useState(0);
  const cameraTurn = useRef(new Animated.Value(0)).current;
  const completeEncounter = useCallback(() => {
    // Let the native transition surface unmount before mounting the battle
    // tree. This avoids a same-frame GL/Reanimated swap on iOS.
    requestAnimationFrame(() => setEncounterReady(true));
  }, []);

  useEffect(() => {
    const listenerId = cameraTurn.addListener(({ value }) => {
      // The actual FP camera makes one complete turn during the sting.
      setEncounterAngleOffset(value * Math.PI * 2);
    });
    return () => cameraTurn.removeListener(listenerId);
  }, [cameraTurn]);

  const pushLog = (text: string) => {
    if (!debug) return;
    setLog((prev) => [{ id: ++logSeq, text }, ...prev].slice(0, 40));
  };

  const mapWidth = status ? getMap(status.mapId).width : 8;
  const layout = useExploreLayout(mapWidth);
  const immersiveMobile = layout.platform !== 'web' && !debug;
  const miniCell = layout.miniCell;
  const fpTune =
    debug && fpDebug
      ? fpDebug
      : defaultFpDebugOverrides(layout.fpColumns, layout.fpFov);
  const view = useFpViewMotion(
    status?.position ?? { x: 0, y: 0 },
    status?.facing ?? 'up',
  );

  /** Wired after move helpers exist; keyboard reads this each keydown. */
  const controlsRef = useRef({
    forward: () => {},
    back: () => {},
    turnLeft: () => {},
    turnRight: () => {},
    turnAround: () => {},
  });
  const gestureStateRef = useRef({ enabled: false, idle: false, busy: false });
  gestureStateRef.current = {
    enabled: immersiveMobile,
    idle: status?.phase.kind === 'idle',
    busy: view.busy,
  };

  const mobileGestureResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        gestureStateRef.current.enabled &&
        gestureStateRef.current.idle &&
        !gestureStateRef.current.busy &&
        (Math.abs(gesture.dx) > 12 || Math.abs(gesture.dy) > 12),
      onPanResponderRelease: (_, gesture) => {
        if (
          !gestureStateRef.current.enabled ||
          !gestureStateRef.current.idle ||
          gestureStateRef.current.busy
        ) return;
        const { dx, dy } = gesture;
        if (Math.hypot(dx, dy) < 48) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          if (dx > 0) controlsRef.current.turnRight();
          else controlsRef.current.turnLeft();
        } else if (dy < 0) {
          controlsRef.current.forward();
        } else {
          controlsRef.current.turnAround();
        }
      },
    }),
  ).current;

  useFpKeyboard({
    enabled:
      !!status &&
      status.phase.kind === 'idle' &&
      !bagOpen &&
      !deckOpen &&
      !view.busy,
    forward: () => controlsRef.current.forward(),
    back: () => controlsRef.current.back(),
    turnLeft: () => controlsRef.current.turnLeft(),
    turnRight: () => controlsRef.current.turnRight(),
  });

  useEffect(() => {
    // Keep the portable Snack host independent from expo-router while still
    // giving the native/web root one frame to settle before redirecting.
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setNavigationReady(true));
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      if (secondFrame) cancelAnimationFrame(secondFrame);
    };
  }, []);

  useEffect(() => {
    if (!navigationReady) return;
    if (status || runEnded) return;
    if (debug) {
      startDemo();
      return;
    }
    // Formal `/game` with no active run — do not invent a session.
    replace('mainmenu');
  }, [navigationReady, status, startDemo, runEnded, debug]);

  useEffect(() => {
    if (debug && lastError) pushLog(`store error: ${lastError}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pushLog is stable enough for debug-only
  }, [lastError, debug]);

  if (!status) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.meta}>
          {runEnded
            ? '返回主菜单…'
            : debug
              ? '进入外域…'
              : '未找到进行中的旅程…'}
        </Text>
      </View>
    );
  }

  const mapTemplate = getMap(status.mapId);
  const map = withRuntimeBlocks(mapTemplate, status.blocks);
  const { position: pos, facing, phase } = status;
  const mapLabel = mapTemplate.name ?? status.mapId;
  const mapCell = Math.max(
    10,
    Math.min(
      28,
      Math.floor(
        (Math.min(layout.winW - 48, 560) - Math.max(0, mapWidth - 1) * 2) /
          Math.max(1, mapWidth),
      ),
    ),
  );

  const move = (direction: Direction) => {
    if (view.busy) return;
    const result = moveStore(direction);
    if (!result) return;
    if (!result.moved) {
      pushLog(`${direction} blocked (${result.blockedReason})`);
      return;
    }
    if (
      result.status.phase.kind === 'resolving' &&
      result.status.phase.battlePending &&
      !result.status.phase.battle
    ) {
      setDeckNotice(null);
      setDeckDraft([...result.status.battleDeck]);
      pushLog('pre-battle deck');
    }
    if (
      result.status.phase.kind === 'resolving' &&
      result.status.phase.mapTravel
    ) {
      pushLog(`travel → ${result.status.phase.mapTravel.toMapId}`);
    }
  };

  const stepForward = () => move(facing);
  const stepBack = () => {
    const back =
      facing === 'up'
        ? 'down'
        : facing === 'down'
          ? 'up'
          : facing === 'left'
            ? 'right'
            : 'left';
    move(back);
  };
  const faceLeft = () => {
    if (view.busy) return;
    turnStore(turnLeft(facing));
  };
  const faceRight = () => {
    if (view.busy) return;
    turnStore(turnRight(facing));
  };
  const turnAround = () => {
    if (view.busy) return;
    turnStore(turnRight(turnRight(facing)));
  };

  controlsRef.current = {
    forward: stepForward,
    back: stepBack,
    turnLeft: faceLeft,
    turnRight: faceRight,
    turnAround,
  };

  const onResolve = () => {
    resolveStore();
    setShopNotice(null);
    setDraftSelected([]);
    setDraftNotice(null);
  };

  const onBuy = (offerId: string) => {
    const result = buyStore(offerId);
    if (!result) return;
    if (!result.ok) {
      setShopNotice(result.reason);
      return;
    }
    setShopNotice(null);
  };

  const onDuel = (command: DuelCommand) => {
    const result = duelStore(command);
    if (!result) return;
    if (!result.ok) {
      void playSfx('denied', 0.48);
      setDuelNotice(result.reason);
      return;
    }
    if (command.type === 'pass_chain' || command.type === 'follow_cell') {
      void playSfx('chain', 0.58);
    } else if (command.type === 'end_turn') {
      void playSfx('attack', 0.68);
    } else if (command.type === 'open_cell' || command.type === 'open_hand') {
      void playSfx('hit', 0.54);
    } else {
      void playSfx('uiClick', 0.42);
    }
    setDuelNotice(null);
  };

  const onSaveDeck = () => {
    const result = setDeckStore(deckDraft);
    if (!result) return;
    if (!result.ok) {
      setDeckNotice(
        `${result.reason}${result.detail ? ` ${result.detail}` : ''}`,
      );
      return;
    }
    setDeckNotice(null);
    setDeckOpen(false);
  };

  const onConfirmPreBattle = () => {
    const saved = setDeckStore(deckDraft);
    if (!saved) return;
    if (!saved.ok) {
      setDeckNotice(
        `${saved.reason}${saved.detail ? ` ${saved.detail}` : ''}`,
      );
      return;
    }
    setDeckNotice(null);
    const result = useExploreStore.getState().startPendingDuel();
    if (!result) return;
    if (!result.ok) {
      setDeckNotice(result.reason);
    }
  };

  const onCancelPreBattle = () => {
    useExploreStore.getState().cancelPendingBattle();
    setDeckNotice(null);
  };

  const onConfirmTravel = () => {
    confirmTravelStore();
  };

  const onCancelTravel = () => {
    cancelTravelStore();
  };

  const onToggleDraft = (index: number) => {
    setDraftNotice(null);
    setDraftSelected((prev) => {
      if (prev.includes(index)) return prev.filter((i) => i !== index);
      const draftPhase = status.phase;
      const limit =
        draftPhase.kind === 'resolving' && draftPhase.cardDraft
          ? draftPhase.cardDraft.pickLimit
          : 1;
      if (prev.length >= limit) return prev;
      return [...prev, index];
    });
  };

  const onConfirmDraft = () => {
    const draftPhase = status.phase;
    if (draftPhase.kind !== 'resolving' || !draftPhase.cardDraft) return;
    const picks = draftSelected.map((i) => draftPhase.cardDraft!.choices[i]!);
    const result = useExploreStore.getState().confirmDraft(picks);
    if (!result) return;
    if (!result.ok) {
      setDraftNotice(result.reason);
      return;
    }
    setDraftSelected([]);
    setDraftNotice(null);
  };

  const onSkipDraft = () => {
    useExploreStore.getState().skipDraft();
    setDraftSelected([]);
    setDraftNotice(null);
  };

  const onAcknowledgeGameOver = async () => {
    setRunEnded(true);
    await useExploreStore.getState().acknowledgeGameOver();
    replace('mainmenu');
  };

  const onAcknowledgeRunClear = async () => {
    setRunEnded(true);
    await useExploreStore.getState().acknowledgeRunClear();
    replace('mainmenu');
  };

  const onChoosePath = (nodeId: string) => {
    const result = useExploreStore.getState().choosePath(nodeId);
    if (!result) return;
    if (!result.ok) {
      setPathNotice(result.reason);
      return;
    }
    setPathNotice(null);
    if (
      result.status.phase.kind === 'resolving' &&
      result.status.phase.battlePending
    ) {
      setDeckNotice(null);
      setDeckDraft([...result.status.battleDeck]);
    }
  };

  const onChooseEvent = (choiceId: string) => {
    const result = chooseEventStore(choiceId);
    if (!result) return;
    if (!result.ok) {
      setEventNotice(result.reason);
      return;
    }
    setEventNotice(null);
  };

  const onUseItem = (itemId: string) => {
    const result = useBagStore(itemId);
    if (!result) return;
    if (!result.ok) {
      setBagNotice(result.reason);
      return;
    }
    setBagNotice(null);
  };

  const reset = () => {
    resetDemo();
  };

  const onDebugZeroHealth = () => {
    debugZeroHealthStore();
    pushLog('debug: zero HP');
  };

  const onDebugClearRun = () => {
    debugClearRunStore();
    pushLog('debug: clear run');
  };

  const pendingSettlement =
    phase.kind === 'resolving' && phase.settlement
      ? phase.settlement
      : null;

  // On iOS, presenting a native Modal in the same commit that removes the
  // battle surface can abort inside UIKit's presentation/orientation code.
  // Give the battle Portal and GL surface one frame to unmount first.
  useEffect(() => {
    if (!pendingSettlement) {
      setSettlementReady(false);
      return;
    }
    setSettlementReady(false);
    let firstFrame = 0;
    let secondFrame = 0;
    firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setSettlementReady(true));
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [pendingSettlement != null]);
  const pendingShop =
    phase.kind === 'resolving' && phase.event === 'shop' && phase.shopOffers
      ? phase.shopOffers
      : null;
  const pendingDuel =
    phase.kind === 'resolving' && phase.battle && !phase.settlement
      ? phase.battle
      : null;

  useEffect(() => {
    if (pendingDuel && encounterReady) {
      void startBattleMusic();
    } else {
      void stopBattleMusic();
    }
    return () => {
      void stopBattleMusic();
    };
  }, [pendingDuel != null, encounterReady]);

  useEffect(() => {
    const active = pendingDuel != null;
    setEncounterReady(!active);
    cameraTurn.setValue(0);
    setEncounterAngleOffset(0);
  }, [cameraTurn, pendingDuel != null]);
  const pendingPreBattle =
    phase.kind === 'resolving' &&
    phase.battlePending &&
    !phase.battle &&
    !phase.settlement
      ? phase.battlePending
      : null;
  const pendingScript =
    phase.kind === 'resolving' && phase.scriptEvent
      ? phase.scriptEvent
      : null;
  const pendingTravel =
    phase.kind === 'resolving' && phase.mapTravel
      ? phase.mapTravel
      : null;
  const pendingDraft =
    phase.kind === 'resolving' && phase.cardDraft
      ? phase.cardDraft
      : null;
  const pendingGameOver =
    phase.kind === 'resolving' && phase.gameOver
      ? phase.gameOver
      : null;
  const pendingRunClear =
    phase.kind === 'resolving' && phase.runClear
      ? phase.runClear
      : null;
  const pendingPath =
    phase.kind === 'resolving' && phase.pathSelect && status.runPath
      ? status.runPath
      : null;
  const needsPlainResolve =
    phase.kind === 'resolving' &&
    !phase.settlement &&
    !phase.shopOffers &&
    !phase.battlePending &&
    !phase.battle &&
    !phase.scriptEvent &&
    !phase.mapTravel &&
    !phase.cardDraft &&
    !phase.gameOver &&
    !phase.runClear &&
    !phase.pathSelect;

  const phaseHint =
    phase.kind === 'idle'
      ? '探索中'
      : phase.pathSelect
        ? '选路'
        : phase.runClear
          ? '通关'
          : phase.gameOver
            ? '失败'
            : phase.settlement
              ? '结算'
              : phase.cardDraft
                ? '选卡'
                : phase.battle
                  ? '决斗'
                  : phase.battlePending
                    ? '开战准备'
                    : phase.scriptEvent
                      ? '事件'
                      : phase.shopOffers
                        ? '商店'
                        : phase.mapTravel
                          ? '离开区域'
                          : '处理中';

  return (
    <View
      style={[
        styles.root,
        immersiveMobile
          ? styles.rootImmersive
          : {
              paddingTop: insets.top + 8,
              paddingBottom: insets.bottom + 8,
            },
      ]}
    >
      <StatusBar hidden={immersiveMobile} />
      <ScrollView
        style={styles.scroll}
        scrollEnabled={!immersiveMobile}
        contentContainerStyle={[
          styles.scrollContent,
          immersiveMobile ? styles.scrollContentImmersive : null,
          layout.contentMaxWidth
            ? {
                maxWidth: layout.contentMaxWidth,
                width: '100%',
                alignSelf: 'center',
              }
            : null,
        ]}
        keyboardShouldPersistTaps="handled"
      >
      {!immersiveMobile ? <View style={styles.header}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          onPress={() => {
            void (async () => {
              await useExploreStore.getState().persistNow();
              await useExploreStore.getState().refreshSaveMeta();
              replace('mainmenu');
            })();
          }}
          accessibilityRole="button"
          accessibilityLabel="Back to menu"
        >
          <Text style={styles.backText}>← 主菜单</Text>
        </Pressable>
        <Text style={styles.title}>{debug ? 'Debug map' : '外域'}</Text>
        {debug ? (
          <Text style={styles.storeTag}>exploreStore · harness</Text>
        ) : null}
      </View> : null}

      {!immersiveMobile ? <Text style={styles.hudTitle}>{mapLabel}</Text> : null}
      {!immersiveMobile ? <Text style={styles.meta}>
        HP {status.health} · 金 {status.money} · XP {status.experience} · 牌组{' '}
        {status.battleDeck.length} · {phaseHint}
        {status.seed != null ? ` · seed ${status.seed}` : ''}
      </Text> : null}
      {debug ? (
        <Text style={styles.meta}>
          {status.mapId} · ({pos.x},{pos.y}) · {facing} ·{' '}
          {getBlockAt(map, pos.x, pos.y)}
        </Text>
      ) : null}

      <View
        style={[styles.playShell, layout.isWide && styles.playShellWide]}
      >
        <View style={[styles.fpCol, layout.isWide && styles.fpColWide]}>
          <View
            style={[
              styles.cameraStack,
              { height: immersiveMobile ? layout.winH : layout.fpHeight },
            ]}
          >
            <Animated.View
              style={[
                styles.cameraLayer,
                {
                  // Keep the exploration GL mounted for native stability. The
                  // battle Portal renders one persistent 3x3 arena above it
                  // and moves that arena's camera between battle viewpoints.
                  opacity: 1,
                  transform: [
                    { perspective: 720 },
                    {
                      rotateY: cameraTurn.interpolate({
                        inputRange: [0, 0.5, 1],
                        outputRange: ['0deg', '-4deg', '0deg'],
                      }),
                    },
                    {
                      scale: cameraTurn.interpolate({
                        inputRange: [0, 0.5, 1],
                        outputRange: [1, 1.035, 1],
                      }),
                    },
                  ],
                },
              ]}
            >
              <FirstPersonGlStage
                map={map}
                position={pos}
                facing={facing}
                viewEye={view.eye}
                viewAngle={view.angle + encounterAngleOffset}
                height={immersiveMobile ? layout.winH : layout.fpHeight}
                columns={debug ? fpTune.columns : layout.fpColumns}
                fov={debug ? degToRad(fpTune.fovDeg) : layout.fpFov}
                aaMode={debug ? fpTune.aaMode : layout.isWeb ? 'fxaa' : 'off'}
                lensWarp={debug ? fpTune.lensWarpPct / 100 : undefined}
                theme={DEFAULT_EXPLORE_THEME}
              />
            </Animated.View>
          </View>
          {debug ? (
            <FpDebugPanel
              value={fpTune}
              onChange={setFpDebug}
              onReset={() => {
                setFpDebug(
                  defaultFpDebugOverrides(layout.fpColumns, layout.fpFov),
                );
                pushLog('fp debug: reset');
              }}
            />
          ) : null}
          {!immersiveMobile && layout.showKeyHints ? (
            <Text style={styles.keyHint}>WASD / 方向键 · 空闲时可移动</Text>
          ) : null}
        </View>

        {!immersiveMobile ? (
        <View style={[styles.sideCol, layout.isWide && styles.sideColWide]}>
          <View style={styles.miniWrap}>
            <Text style={styles.miniTitle}>小地图</Text>
            <View style={styles.grid}>
              {Array.from({ length: map.height }, (_, y) => (
                <View key={y} style={styles.row}>
                  {Array.from({ length: map.width }, (_, x) => {
                    const type = getBlockAt(map, x, y);
                    const isPlayer = pos.x === x && pos.y === y;
                    return (
                      <View
                        key={`${x}-${y}`}
                        style={[
                          styles.cell,
                          {
                            width: miniCell,
                            height: miniCell,
                            backgroundColor: TILE_COLORS[type] ?? '#1a1a1a',
                          },
                          isPlayer && styles.cellPlayer,
                        ]}
                      >
                        {isPlayer ? (
                          <View
                            style={[
                              styles.facingArrow,
                              {
                                borderLeftWidth: Math.max(
                                  2,
                                  Math.floor(miniCell * 0.22),
                                ),
                                borderRightWidth: Math.max(
                                  2,
                                  Math.floor(miniCell * 0.22),
                                ),
                                borderBottomWidth: Math.max(
                                  3,
                                  Math.floor(miniCell * 0.38),
                                ),
                                // Math 0° = east; CSS 0° = up
                                transform: [
                                  {
                                    rotate: `${(view.angle * 180) / Math.PI + 90}deg`,
                                  },
                                ],
                              },
                            ]}
                          />
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          </View>

          <View style={styles.pad}>
            <PadButton label="↑ 前进" onPress={stepForward} wide={layout.isWide} />
            <View style={styles.padMid}>
              <PadButton label="← 转向" onPress={faceLeft} wide={layout.isWide} />
              <PadButton label="↓ 后退" onPress={stepBack} wide={layout.isWide} />
              <PadButton label="→ 转向" onPress={faceRight} wide={layout.isWide} />
            </View>
            {needsPlainResolve ? (
              <Pressable
                style={({ pressed }) => [
                  styles.resolveBtn,
                  pressed && styles.pressed,
                ]}
                onPress={onResolve}
              >
                <Text style={styles.resolveText}>继续</Text>
              </Pressable>
            ) : null}
            {debug ? (
              <View style={styles.debugRow}>
                <Pressable
                  style={({ pressed }) => [
                    styles.resetBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={reset}
                >
                  <Text style={styles.resetText}>Reset spawn</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [
                    styles.killBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={onDebugZeroHealth}
                >
                  <Text style={styles.killText}>清空血量</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [
                    styles.winBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={onDebugClearRun}
                >
                  <Text style={styles.winText}>一键通关</Text>
                </Pressable>
              </View>
            ) : null}
            {phase.kind === 'idle' || pendingPath ? (
              <View style={styles.actionRow}>
                <Pressable
                  style={({ pressed }) => [
                    styles.bagBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => {
                    setBagNotice(null);
                    setBagOpen(true);
                  }}
                >
                  <Text style={styles.bagText}>背包</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [
                    styles.bagBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => {
                    setDeckNotice(null);
                    setDeckDraft([...status.battleDeck]);
                    setDeckOpen(true);
                  }}
                >
                  <Text style={styles.bagText}>牌组</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
        ) : null}
      </View>

      {debug ? (
        <>
          <Text style={styles.logTitle}>Move log</Text>
          <View style={styles.logBox}>
            {log.length === 0 ? (
              <Text style={styles.logEmpty}>Move to see enter events…</Text>
            ) : (
              log.slice(0, 12).map((line) => (
                <Text key={line.id} style={styles.logLine}>
                  {line.text}
                </Text>
              ))
            )}
          </View>
        </>
      ) : null}
      </ScrollView>

      {immersiveMobile ? (
        <View
          style={styles.mobileGestureLayer}
          {...mobileGestureResponder.panHandlers}
          accessible
          accessibilityLabel="Swipe up to move forward, left or right to turn, down to turn around"
        />
      ) : null}

      {immersiveMobile && phase.kind === 'idle' ? (
        <>
          <Pressable
            style={({ pressed }) => [
              styles.mapButton,
              {
                right: Math.max(insets.right, 14),
                bottom: Math.max(insets.bottom, 14),
              },
              pressed && styles.pressed,
            ]}
            onPress={() => setMapOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Open map"
          >
            <Ionicons name="map-outline" size={20} color="#0d2638" />
          </Pressable>

          {mapOpen ? (
            <View style={styles.mapOverlay}>
              <Pressable
                style={styles.mapOverlayBackdrop}
                onPress={() => setMapOpen(false)}
                accessibilityLabel="Close map"
              />
              <View
                style={[
                  styles.mapPanel,
                  {
                    marginTop: Math.max(insets.top, 12),
                    marginBottom: Math.max(insets.bottom, 12),
                    marginLeft: Math.max(insets.left, 14),
                    marginRight: Math.max(insets.right, 14),
                  },
                ]}
              >
                <View style={styles.mapPanelHeader}>
                  <View>
                    <Text style={styles.mapPanelEyebrow}>TACTICAL MAP</Text>
                    <Text style={styles.mapPanelTitle}>{mapLabel}</Text>
                  </View>
                  <Pressable
                    style={styles.mapClose}
                    onPress={() => setMapOpen(false)}
                    accessibilityRole="button"
                    accessibilityLabel="Close map"
                  >
                    <Ionicons name="close" size={22} color={colors.ink} />
                  </Pressable>
                </View>
                <ScrollView
                  contentContainerStyle={styles.mapScrollContent}
                  showsVerticalScrollIndicator={false}
                >
                  <View style={styles.mapGrid}>
                    {Array.from({ length: map.height }, (_, y) => (
                      <View key={`map-row-${y}`} style={styles.mapRow}>
                        {Array.from({ length: map.width }, (_, x) => {
                          const type = getBlockAt(map, x, y);
                          const isPlayer = pos.x === x && pos.y === y;
                          return (
                            <View
                              key={`map-cell-${x}-${y}`}
                              style={[
                                styles.mapCell,
                                {
                                  width: mapCell,
                                  height: mapCell,
                                  backgroundColor: TILE_COLORS[type] ?? '#1a1a1a',
                                },
                                isPlayer && styles.mapCellPlayer,
                              ]}
                            >
                              {isPlayer ? (
                                <Ionicons
                                  name="arrow-up"
                                  size={Math.max(10, Math.floor(mapCell * 0.62))}
                                  color="#0d2638"
                                  style={{
                                    transform: [
                                      {
                                        rotate: `${(view.angle * 180) / Math.PI}deg`,
                                      },
                                    ],
                                  }}
                                />
                              ) : null}
                            </View>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                  <Text style={styles.mapHint}>
                    当前坐标 ({pos.x}, {pos.y}) · 点击外部区域关闭
                  </Text>
                </ScrollView>
              </View>
            </View>
          ) : null}
        </>
      ) : null}

      {pendingSettlement && settlementReady ? (
        <SettlementPanel
          visible
          result={pendingSettlement}
          onConfirm={onResolve}
        />
      ) : null}

      {pendingDraft ? (
        <CardDraftPanel
          visible
          draft={pendingDraft}
          selectedIndexes={draftSelected}
          onToggleIndex={onToggleDraft}
          onConfirm={onConfirmDraft}
          onSkip={onSkipDraft}
          notice={draftNotice}
        />
      ) : null}

      {pendingGameOver ? (
        <GameOverPanel
          visible
          gameOver={pendingGameOver}
          onAcknowledge={onAcknowledgeGameOver}
        />
      ) : null}

      {pendingRunClear ? (
        <RunClearPanel
          visible
          clear={pendingRunClear}
          onAcknowledge={onAcknowledgeRunClear}
        />
      ) : null}

      {pendingPath ? (
        <PathSelectPanel
          visible
          path={pendingPath}
          onChoose={onChoosePath}
          notice={pathNotice}
        />
      ) : null}

      {pendingShop ? (
        <ShopPanel
          visible
          money={status.money}
          offers={pendingShop}
          onBuy={onBuy}
          onClose={onResolve}
          notice={shopNotice}
        />
      ) : null}

      {pendingPreBattle ? (
        <PreBattleDeckSurface
          visible
          encounter={pendingPreBattle}
          owned={status.mementos}
          draft={deckDraft}
          onChangeDraft={setDeckDraft}
          onConfirm={onConfirmPreBattle}
          onCancel={onCancelPreBattle}
          notice={deckNotice}
        />
      ) : null}

      {pendingTravel ? (
        <MapTravelSurface
          visible
          fromMapId={status.mapId}
          toMapId={pendingTravel.toMapId}
          toMapName={pendingTravel.toMapName}
          onConfirm={onConfirmTravel}
          onCancel={onCancelTravel}
        />
      ) : null}

      {pendingDuel && encounterReady ? (
        <GridDuelPanel
          visible
          session={pendingDuel}
          backpack={status.backpack}
          notice={duelNotice}
          onPlace={(handIndex, cell) =>
            onDuel({ type: 'place', handIndex, cell })
          }
          onRotate={(cell) => onDuel({ type: 'rotate', cell })}
          onOpenHand={(handIndex) => onDuel({ type: 'open_hand', handIndex })}
          onFollowHand={(handIndex) =>
            onDuel({ type: 'follow_hand', handIndex })
          }
          onFollowCell={(cell) => onDuel({ type: 'follow_cell', cell })}
          onPassChain={() => onDuel({ type: 'pass_chain' })}
          onEndTurn={() => onDuel({ type: 'end_turn' })}
          onDiscard={(handIndex) => onDuel({ type: 'discard', handIndex })}
          onUseItem={(itemId) => onDuel({ type: 'use_item', itemId })}
        />
      ) : null}

      {pendingDuel && !encounterReady ? (
        <EncounterTransition
          cameraTurn={cameraTurn}
          onComplete={completeEncounter}
        />
      ) : null}

      {pendingScript ? (
        <EventPanel
          visible
          event={pendingScript}
          money={status.money}
          onChoose={onChooseEvent}
          notice={eventNotice}
        />
      ) : null}

      <InventoryPanel
        visible={
          bagOpen &&
          (phase.kind === 'idle' ||
            (phase.kind === 'resolving' && !!phase.pathSelect))
        }
        backpack={status.backpack}
        health={status.health}
        stamina={status.stamina}
        onUse={onUseItem}
        onClose={() => setBagOpen(false)}
        notice={bagNotice}
      />

      <DeckBuilderPanel
        visible={
          deckOpen &&
          (phase.kind === 'idle' ||
            (phase.kind === 'resolving' && !!phase.pathSelect))
        }
        owned={status.mementos}
        draft={deckDraft}
        onChangeDraft={setDeckDraft}
        onSave={onSaveDeck}
        onClose={() => setDeckOpen(false)}
        notice={deckNotice}
      />
      {!debug ? <GameArrivalTransition /> : null}
    </View>
  );
}

function PadButton({
  label,
  onPress,
  wide = false,
}: {
  label: string;
  onPress: () => void;
  /** Slightly larger hit targets on phone; compact on wide side column */
  wide?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.padBtn,
        wide ? styles.padBtnWide : styles.padBtnPhone,
        pressed && styles.pressed,
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Move ${label}`}
    >
      <Text style={styles.padBtnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  rootImmersive: {
    paddingTop: 0,
    paddingBottom: 0,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  scrollContentImmersive: {
    paddingHorizontal: 0,
    paddingBottom: 0,
    flexGrow: 1,
  },
  mobileGestureLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
  },
  mapButton: {
    position: 'absolute',
    zIndex: 30,
    width: 48,
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#57a6e7',
    borderWidth: 1,
    borderColor: 'rgba(225,245,255,0.8)',
    shadowColor: '#57a6e7',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 5,
  },
  mapOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapOverlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(3,8,12,0.82)',
  },
  mapPanel: {
    width: '100%',
    maxWidth: 620,
    maxHeight: '92%',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(198,224,228,0.35)',
    backgroundColor: '#111a20',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  mapPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  mapPanelEyebrow: {
    color: '#57a6e7',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  mapPanelTitle: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 2,
  },
  mapClose: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,245,245,0.08)',
  },
  mapScrollContent: {
    alignItems: 'center',
    paddingBottom: 4,
  },
  mapGrid: {
    gap: 2,
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(198,224,228,0.22)',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  mapRow: {
    flexDirection: 'row',
    gap: 2,
  },
  mapCell: {
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapCellPlayer: {
    backgroundColor: '#57a6e7',
    borderWidth: 1,
    borderColor: '#dff4ff',
  },
  mapHint: {
    color: colors.inkMuted,
    fontSize: 11,
    marginTop: 10,
  },
  playShell: {
    marginTop: 12,
    gap: 12,
  },
  playShellWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 20,
  },
  fpCol: {
    width: '100%',
  },
  cameraStack: {
    position: 'relative',
    width: '100%',
    overflow: 'hidden',
    borderRadius: 12,
  },
  cameraLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  fpColWide: {
    flex: 1.5,
    minWidth: 0,
  },
  sideCol: {
    width: '100%',
  },
  sideColWide: {
    flex: 1,
    maxWidth: 340,
    minWidth: 220,
  },
  keyHint: {
    marginTop: 8,
    color: colors.inkMuted,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  header: {
    gap: 4,
  },
  backBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  backText: {
    color: colors.inkMuted,
    fontSize: 14,
  },
  title: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
  },
  storeTag: {
    color: colors.inkMuted,
    fontSize: 11,
  },
  hudTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 8,
  },
  miniWrap: {
    marginTop: 0,
    alignItems: 'center',
    gap: 6,
  },
  miniTitle: {
    color: colors.inkMuted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  meta: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: 4,
  },
  grid: {
    alignSelf: 'center',
    gap: 2,
    marginTop: 4,
  },
  row: {
    flexDirection: 'row',
    gap: 2,
  },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
  },
  cellPlayer: {
    backgroundColor: colors.accent,
    borderWidth: 1,
    borderColor: 'rgba(232,213,163,0.85)',
  },
  facingArrow: {
    width: 0,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#1a1410',
  },
  cellText: {
    color: colors.inkMuted,
    fontFamily: 'monospace',
  },
  cellTextPlayer: {
    color: colors.bg,
    fontWeight: '700',
  },
  pad: {
    alignItems: 'center',
    marginTop: 12,
    gap: 10,
  },
  padMid: {
    flexDirection: 'row',
    gap: 10,
  },
  padBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  padBtnPhone: {
    minWidth: 76,
    minHeight: 52,
    paddingHorizontal: 10,
  },
  padBtnWide: {
    minWidth: 64,
    minHeight: 44,
    paddingHorizontal: 8,
  },
  padBtnText: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
  },
  resolveBtn: {
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
    backgroundColor: colors.accent,
  },
  resolveText: {
    color: colors.bg,
    fontSize: 14,
    fontWeight: '700',
  },
  resetBtn: {
    marginTop: 4,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  resetText: {
    color: colors.inkMuted,
    fontSize: 13,
  },
  debugRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  killBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(232,160,160,0.45)',
    backgroundColor: 'rgba(232,160,160,0.12)',
  },
  killText: {
    color: '#e8a0a0',
    fontSize: 13,
    fontWeight: '700',
  },
  winBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(157,206,168,0.45)',
    backgroundColor: 'rgba(157,206,168,0.12)',
  },
  winText: {
    color: '#9dcea8',
    fontSize: 13,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  bagBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.25)',
  },
  bagText: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  logTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 6,
  },
  logBox: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.12)',
    backgroundColor: '#0a0a0a',
    padding: 10,
    gap: 4,
    maxHeight: 160,
  },
  logEmpty: {
    color: colors.inkMuted,
    fontSize: 12,
  },
  logLine: {
    color: colors.inkMuted,
    fontSize: 11,
    fontFamily: 'monospace',
  },
  pressed: {
    opacity: 0.75,
  },
});
