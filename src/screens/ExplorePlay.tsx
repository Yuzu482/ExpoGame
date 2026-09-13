import { IconStat } from '../components/GameIcon';
import { GuideButton, QuickGuide, useQuickGuide } from '../components/QuickGuide';
import { exploreSwipe } from '../platform/touchControls';
import { battleResourceEvent, type ResourceEvent } from '../game/battle/grid/resourceFeedback';
import { useAppLifecycleStore } from '../store/appLifecycleStore';
import { settlementGrowth } from '../game/run/runFeedback';
import { deckCapacityForLevel } from '../game/player/progression';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DeckBuilderPanel } from '../components/DeckBuilderPanel';
import { EncounterTransition } from '../components/EncounterTransition';
import { GridDuelPanel } from '../components/GridDuelPanel';
import { EventPanel } from '../components/EventPanel';
import { BackpackButton, InventoryPanel } from '../components/InventoryPanel';
import { CardDraftPanel } from '../components/CardDraftPanel';
import { GameOverPanel } from '../components/GameOverPanel';
import { GameArrivalTransition } from '../components/GameArrivalTransition';
import { RunClearPanel } from '../components/RunClearPanel';
import { PathSelectPanel } from '../components/PathSelectPanel';
import { FirstPersonGlStage } from '../components/FirstPersonGlStage';
import { FpDebugPanel } from '../components/FpDebugPanel';
import {
  CompassHud,
  type CompassBlip,
  type CompassExitInfo,
} from '../components/CompassHud';
import { MapTravelSurface } from '../components/MapTravelSurface';
import { TacticalMapOverlay } from '../components/TacticalMapOverlay';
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
import { DECK_MAX_SIZE } from '../game/deck/build';
import { isCellRevealed } from '../game/map/fogOfWar';
import { mapNodesFromBlocks } from '../game/map/mapData';
import { encounterRiskForSteps } from '../game/map/encounterRisk';
import type { BlockType } from '../game/map/mapRule';
import { stepsToNodes } from '../game/map/nodeSteps';
import { withRuntimeBlocks } from '../game/map/runtimeMap';
import { getBlockAt, type Direction } from '../game/player/behaviours/movement';
import { useExploreLayout } from '../platform/useExploreLayout';
import { useFpKeyboard } from '../platform/useFpKeyboard';
import { useFpViewMotion } from '../platform/useFpViewMotion';
import { useExploreStore } from '../store/exploreStore';
import { colors } from '../theme/colors';
import { playSfx } from '../audio/sfx';
import { battleActionMessage } from '../game/battle/grid/feedback';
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
  venom: 'V',
  lava: 'L',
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
const MAP_ZOOM_LEVELS = [0.75, 1, 1.5, 2] as const;
const MAP_KEY_NODE_TYPES = new Set([
  'elite',
  'boss',
  'shop',
  'exit',
  'entrance',
]);
const WEB_MINIMAP_COLUMNS = 25;
const WEB_MINIMAP_ROWS = 15;

function mapDetailLevel(zoom: number): 0 | 1 | 2 {
  if (zoom < 1) return 0;
  if (zoom < 1.5) return 1;
  return 2;
}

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
  const status = useExploreStore((s) => s.status);
  const appActive = useAppLifecycleStore(s => s.active);
  const resumeId = useAppLifecycleStore(s => s.resumeId);
  const arrivalResumeId = useRef(resumeId).current;
  const lastError = useExploreStore((s) => s.lastError);
  const startDemo = useExploreStore((s) => s.startDemo);
  const resetDemo = useExploreStore((s) => s.resetDemo);
  const debugZeroHealthStore = useExploreStore((s) => s.debugZeroHealth);
  const debugClearRunStore = useExploreStore((s) => s.debugClearRun);
  const devMapActive = useExploreStore((s) => s.devMapActive);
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
  const [resourceEvents, setResourceEvents] = useState<ResourceEvent[]>([]);
  const battleActive = status?.phase.kind === 'resolving' && !!status.phase.battle;
  useEffect(() => { if (!battleActive) setResourceEvents([]); }, [battleActive]);
  const [duelNotice, setDuelNotice] = useState<string | null>(null);
  const [deckOpen, setDeckOpen] = useState(false);
  const [deckDraft, setDeckDraft] = useState<string[]>([]);
  const [deckNotice, setDeckNotice] = useState<string | null>(null);
  const [draftSelected, setDraftSelected] = useState<number[]>([]);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [pathNotice, setPathNotice] = useState<string | null>(null);
  /** Prevents auto startDemo after intentional run wipe (Game Over / Victory). */
  const [runEnded, setRunEnded] = useState(false);
  const [skipRandomEncounters, setSkipRandomEncounters] = useState(false);
  const [fpDebug, setFpDebug] = useState<FpDebugOverrides | null>(null);
  const [encounterReady, setEncounterReady] = useState(false);
  const [settlementReady, setSettlementReady] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const guide = useQuickGuide('explore', !!status && status.phase.kind === 'idle' && !bagOpen && !deckOpen && !mapOpen);
  const inputBlocked = bagOpen || deckOpen || mapOpen || guide.visible;
  const [mapZoomIndex, setMapZoomIndex] = useState(1);
  const [miniMapOffset, setMiniMapOffset] = useState({ x: 0, y: 0 });
  const [playShellBox, setPlayShellBox] = useState({ width: 0, height: 0 });
  const [sideColBox, setSideColBox] = useState({ x: 0, y: 0, width: 0 });
  const [miniMapBox, setMiniMapBox] = useState({ width: 0, height: 0 });
  const [encounterAngleOffset, setEncounterAngleOffset] = useState(0);
  /** Measured camera-stack box, so the compass HUD can size itself to the actual viewport instead of a layout guess. */
  const [cameraBox, setCameraBox] = useState({ width: 0, height: 0 });
  const miniMapDragRef = useRef({ startX: 0, startY: 0 });
  const cameraTurn = useRef(new Animated.Value(0)).current;
  const encounterRafRef = useRef<number | null>(null);
  const encounterGenerationRef = useRef(0);
  const mountedRef = useRef(true);
  const completeEncounter = useCallback(() => {
    // Let the native transition surface unmount before mounting the battle
    // tree. This avoids a same-frame GL/Reanimated swap on iOS.
    const generation = encounterGenerationRef.current;
    if (encounterRafRef.current !== null) {
      cancelAnimationFrame(encounterRafRef.current);
    }
    encounterRafRef.current = requestAnimationFrame(() => {
      encounterRafRef.current = null;
      if (!mountedRef.current || generation !== encounterGenerationRef.current) return;
      setEncounterReady(true);
    });
  }, []);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
      encounterGenerationRef.current += 1;
      if (encounterRafRef.current !== null) {
        cancelAnimationFrame(encounterRafRef.current);
        encounterRafRef.current = null;
      }
    };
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
  const testMode = debug || devMapActive;
  const miniMapDragResponder = useRef(
    PanResponder.create({
      // Let zoom buttons keep their normal press behavior; claim the gesture
      // only once the pointer/touch has actually moved.
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        layout.platform === 'web' &&
        (Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4),
      onPanResponderGrant: () => {
        miniMapDragRef.current = {
          startX: miniMapOffset.x,
          startY: miniMapOffset.y,
        };
      },
      onPanResponderMove: (_, gesture) => {
        const minX = -sideColBox.x;
        const maxX = Math.max(minX, playShellBox.width - sideColBox.x - miniMapBox.width);
        const minY = -sideColBox.y;
        const maxY = Math.max(minY, playShellBox.height - sideColBox.y - miniMapBox.height);
        setMiniMapOffset({
          x: Math.max(minX, Math.min(maxX, miniMapDragRef.current.startX + gesture.dx)),
          y: Math.max(minY, Math.min(maxY, miniMapDragRef.current.startY + gesture.dy)),
        });
      },
    }),
  ).current;
  const miniCell = layout.miniCell;
  const mapZoom = MAP_ZOOM_LEVELS[mapZoomIndex] ?? 1;
  const mapDetail = mapDetailLevel(mapZoom);
  const miniMapCell = Math.max(6, Math.min(28, miniCell * mapZoom));
  const changeMapZoom = (delta: number) => {
    setMapZoomIndex((current) =>
      Math.max(0, Math.min(MAP_ZOOM_LEVELS.length - 1, current + delta)),
    );
  };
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
  const gestureResumeId = useRef(-1);
  useEffect(() => { if (inputBlocked) gestureResumeId.current = -1; }, [inputBlocked]);
  gestureStateRef.current = {
    enabled: immersiveMobile && !inputBlocked,
    idle: status?.phase.kind === 'idle',
    busy: view.busy,
  };

  const mobileGestureResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        useAppLifecycleStore.getState().active &&
        gestureStateRef.current.enabled &&
        gestureStateRef.current.idle &&
        !gestureStateRef.current.busy &&
        (Math.abs(gesture.dx) > 12 || Math.abs(gesture.dy) > 12),
      onPanResponderGrant: (_, gesture) => { gestureResumeId.current = gesture.numberActiveTouches === 1 ? useAppLifecycleStore.getState().resumeId : -1; },
      onPanResponderMove: (_, gesture) => { if (gesture.numberActiveTouches > 1) gestureResumeId.current = -1; },
      onPanResponderTerminate: () => { gestureResumeId.current = -1; },
      onPanResponderRelease: (_, gesture) => {
        const lifecycle = useAppLifecycleStore.getState();
        if (!lifecycle.active || gestureResumeId.current !== lifecycle.resumeId) return;
        gestureResumeId.current = -1;
        if (
          !gestureStateRef.current.enabled ||
          !gestureStateRef.current.idle ||
          gestureStateRef.current.busy
        ) return;
        const action = exploreSwipe(gesture.dx, gesture.dy);
        if (action) controlsRef.current[action]();
      },
    }),
  ).current;

  useFpKeyboard({
    enabled:
      !!status &&
      status.phase.kind === 'idle' &&
      !inputBlocked &&
      !view.busy,
    forward: () => controlsRef.current.forward(),
    back: () => controlsRef.current.back(),
    turnLeft: () => controlsRef.current.turnLeft(),
    turnRight: () => controlsRef.current.turnRight(),
  });

  useEffect(() => {
    if (status || runEnded) return;
    if (debug) {
      startDemo();
      return;
    }
    // Formal `/game` with no active run — do not invent a session.
    replace('mainmenu');
  }, [status, startDemo, runEnded, debug]);

  useEffect(() => {
    if (debug && lastError) pushLog(`store error: ${lastError}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pushLog is stable enough for debug-only
  }, [lastError, debug]);

  // Hoisted above the `!status` guard below: hooks must run in the same
  // order on every render, and `status` (hence `status.phase`) only exists
  // once a run has started, so these are derived with optional chaining
  // rather than after the early return.
  const pendingSettlement =
    status?.phase.kind === 'resolving' && status.phase.settlement
      ? status.phase.settlement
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

  const pendingDuel =
    status?.phase.kind === 'resolving' &&
    status.phase.battle &&
    !status.phase.settlement
      ? status.phase.battle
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
    encounterGenerationRef.current += 1;
    if (encounterRafRef.current !== null) {
      cancelAnimationFrame(encounterRafRef.current);
      encounterRafRef.current = null;
    }
    setEncounterReady(!active);
    cameraTurn.setValue(0);
    setEncounterAngleOffset(0);
  }, [cameraTurn, pendingDuel != null]);

  const mapTemplateForStatus = status ? getMap(status.mapId) : null;
  const runtimeBlocks = status?.blocks;
  const runtimeMap = useMemo(() => {
    if (!mapTemplateForStatus || !runtimeBlocks) return null;
    return withRuntimeBlocks(mapTemplateForStatus, runtimeBlocks);
  }, [mapTemplateForStatus, runtimeBlocks]);

  // Keep screen state and the run, but release native modals, gestures and GL while inactive.
  if (!appActive) return <View style={styles.root} />;
  if (!status) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.meta}>
          {runEnded
            ? "Returning to menu…"
            : debug
              ? "Entering the Outlands…"
              : "No active run."}
        </Text>
      </View>
    );
  }

  const mapTemplate = mapTemplateForStatus!;
  const map = runtimeMap!;
  const { position: pos, facing, phase } = status;
  const miniMapWindow = layout.platform === 'web';
  const miniMapColCount = miniMapWindow
    ? Math.min(WEB_MINIMAP_COLUMNS, map.width)
    : map.width;
  const miniMapRowCount = miniMapWindow
    ? Math.min(WEB_MINIMAP_ROWS, map.height)
    : map.height;
  const miniMapStartX = miniMapWindow
    ? Math.max(0, Math.min(map.width - miniMapColCount, pos.x - Math.floor(miniMapColCount / 2)))
    : 0;
  const miniMapStartY = miniMapWindow
    ? Math.max(0, Math.min(map.height - miniMapRowCount, pos.y - Math.floor(miniMapRowCount / 2)))
    : 0;
  const mapLabel = mapTemplate.name ?? status.mapId;

  // Compass HUD: world bearing 0 = north, clockwise (matches facingAngle's
  // math-angle convention shifted 90°, since FP `right` = east = angle 0).
  // Distances are walkable-path steps (BFS), bearings use the continuous FP
  // eye so the ribbon tracks the same pose the camera is rendering.
  const compassHeadingDeg =
    (((view.angle * 180) / Math.PI + 90) % 360 + 360) % 360;
  // Re-index from runtime blocks: procedural maps and consumed nodes can
  // diverge from the template node array. Only discovered nodes may be read.
  const discoveredNodes = mapNodesFromBlocks(status.blocks, map.width).filter(
    (node) => isCellRevealed(status.revealedCells, node.x, node.y),
  );
  const discoveredNodeByCell = new Map(
    discoveredNodes.map((node) => [`${node.x},${node.y}`, node]),
  );
  const compassSteps = stepsToNodes(map, pos, discoveredNodes);
  const allNodes = mapNodesFromBlocks(status.blocks, map.width);
  const allExitNodes = allNodes.filter((node) => node.type === 'exit');
  const exitSteps = stepsToNodes(map, pos, allExitNodes);
  const compassBlips: CompassBlip[] = [];
  let compassExit: CompassExitInfo = { kind: 'unavailable' };
  let nearestExit: { x: number; y: number; distance: number } | null = null;
  for (const [node, distance] of exitSteps) {
    if (!nearestExit || distance < nearestExit.distance) {
      nearestExit = { x: node.x, y: node.y, distance };
    }
  }
  if (nearestExit) {
    if (isCellRevealed(status.revealedCells, nearestExit.x, nearestExit.y)) {
      const dx = nearestExit.x + 0.5 - view.eye.x;
      const dy = nearestExit.y + 0.5 - view.eye.y;
      compassExit = {
        kind: 'discovered',
        distance: nearestExit.distance,
        bearingDeg: ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360,
      };
    } else {
      compassExit = { kind: 'undiscovered', distance: nearestExit.distance };
    }
  } else if (allExitNodes.length > 0) {
    compassExit = { kind: 'undiscovered', distance: null };
  }
  for (const [node, distance] of compassSteps) {
    if (node.type === 'entrance') continue;
    const dx = node.x + 0.5 - view.eye.x;
    const dy = node.y + 0.5 - view.eye.y;
    const bearingDeg =
      ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    if (node.type === 'exit') continue;
    compassBlips.push({
      id: `${node.x}-${node.y}`,
      type: node.type,
      distance,
      bearingDeg,
    });
  }
  // Embedded in the camera frame, so size off the *measured* camera box
  // (cameraBox, via onLayout) rather than the outer screen layout — this is
  // what keeps the ribbon from crowding out the view on short/narrow
  // viewports instead of just a fixed width.
  const cameraHeight = immersiveMobile ? layout.winH : layout.fpHeight;
  const compassCompact = layout.isPhoneLandscape;
  const compassWidth = compassCompact
    ? Math.min(420, Math.max(300, (cameraBox.width || layout.winW) * 0.6))
    : Math.min(
        480,
        Math.max(230, (cameraBox.width || layout.winW) * 0.88),
      );
  const COMPASS_BASE_HEIGHT = 118;
  const MAX_COMPASS_HEIGHT_FRACTION = 0.26;
  const compassScale = compassCompact
    ? 1
    : cameraBox.height > 0
      ? Math.max(
          0.6,
          Math.min(
            1,
            (cameraBox.height * MAX_COMPASS_HEIGHT_FRACTION) /
              COMPASS_BASE_HEIGHT,
          ),
        )
      : 1;
  const compassPanel =
    phase.kind === 'idle' ? (
      <CompassHud
        headingDeg={compassHeadingDeg}
        blips={compassBlips}
        exit={compassExit}
        width={compassWidth}
        compact={compassCompact}
      />
    ) : null;
  const move = (direction: Direction) => {
    if (view.busy || inputBlocked) return;
    const result = moveStore(direction, {
      skipRandomEncounters: testMode && skipRandomEncounters,
    });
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
    if (view.busy || inputBlocked) return;
    turnStore(turnLeft(facing));
  };
  const faceRight = () => {
    if (view.busy || inputBlocked) return;
    turnStore(turnRight(facing));
  };
  const turnAround = () => {
    if (view.busy || inputBlocked) return;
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
    const lifecycle = useAppLifecycleStore.getState();
    if (!lifecycle.active || lifecycle.resumeId !== resumeId) return;
    const before = useExploreStore.getState().status;
    const previousBattle = before?.phase.kind === 'resolving' ? before.phase.battle : undefined;
    const result = duelStore(command);
    if (!result) return;
    if (!result.ok) {
      void playSfx('denied', 0.48);
      setDuelNotice(battleActionMessage(result.reason));
      return;
    }
    const nextBattle = result.status.phase.kind === 'resolving' ? result.status.phase.battle : undefined;
    if (previousBattle && nextBattle) {
      const event = battleResourceEvent(previousBattle, nextBattle, command);
      setResourceEvents(events => [event, ...events].slice(0, 30));
    }
    const enemyDamaged = previousBattle != null && (result.won === true || (nextBattle != null && nextBattle.enemyHp < previousBattle.enemyHp));
    const playerDamaged = previousBattle != null && result.status.health < previousBattle.playerLp;
    if (enemyDamaged) {
      void playSfx('attack', 0.68);
    } else if (playerDamaged) {
      void playSfx('hit', 0.54);
    } else if (command.type === 'follow_cell') {
      void playSfx('chain', 0.58);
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
    setBagNotice(`Used ${result.itemName}`);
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

  const pendingShop =
    phase.kind === 'resolving' && phase.event === 'shop' && phase.shopOffers
      ? phase.shopOffers
      : null;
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
      ? "Exploring"
      : phase.pathSelect
        ? "Choose path"
        : phase.runClear
          ? "Victory"
          : phase.gameOver
            ? "Defeat"
            : phase.settlement
              ? "Rewards"
              : phase.cardDraft
                ? "Choose cards"
                : phase.battle
                  ? "Battle"
                  : phase.battlePending
                    ? "Prepare"
                    : phase.scriptEvent
                      ? "Event"
                      : phase.shopOffers
                        ? "Shop"
                        : phase.mapTravel
                          ? "Travel"
                          : "Resolving…";

  return (
    <View
      style={[
        styles.root,
        immersiveMobile
          ? styles.rootImmersive
          : {
              paddingTop: insets.top + 8,
              paddingBottom: insets.bottom + 8,
              paddingLeft: insets.left + 12, paddingRight: insets.right + 12,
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
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back to menu"
          accessibilityHint="Returns to the main menu"
          accessibilityState={{ disabled: false, busy: false }}
        >
          <Text style={styles.backText}>← Menu</Text>
        </Pressable>
        <Text style={styles.title}>{debug ? 'Debug map' : "Outlands"}</Text>
        {debug ? (
          <Text style={styles.storeTag}>exploreStore · harness</Text>
        ) : null}
      </View> : null}

      {!immersiveMobile ? <Text style={styles.hudTitle}>{mapLabel}</Text> : null}
      {!immersiveMobile ? (
              <ExploreResourceHud
          health={status.health}
          maxHealth={status.maxHealth}
          stamina={status.stamina}
          maxStamina={status.maxStamina}
          compact={false}
        />
      ) : null}
      {!immersiveMobile ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingVertical: 4 }}>
        <IconStat icon="level" label="Level" value={status.level} />
        <IconStat icon="xp" label="XP" value={`${status.experience}/100`} />
        <IconStat icon="deck" label="Deck" value={`${status.battleDeck.length}/${DECK_MAX_SIZE}`} />
        <IconStat icon="gold" label="Gold" value={status.money} />
        {status.burningStepsRemaining > 0 && <IconStat icon="burn" label="Burn steps" value={status.burningStepsRemaining} />}
        {status.toxinCount > 0 && <IconStat icon="poison" label="Poison" value={status.toxinCount} />}
        {debug && <Text style={styles.meta}>{phaseHint} · seed {status.seed}</Text>}
      </View> : null}
      {debug ? (
        <Text style={styles.meta}>
          {status.mapId} · ({pos.x},{pos.y}) · {facing} ·{' '}
          {getBlockAt(map, pos.x, pos.y)}
        </Text>
      ) : null}

      <View
        style={[styles.playShell, layout.isWide && styles.playShellWide]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setPlayShellBox((prev) =>
            prev.width === width && prev.height === height ? prev : { width, height },
          );
        }}
      >
        <View style={[styles.fpCol, layout.isWide && styles.fpColWide]}>
          <View
            style={[styles.cameraStack, { height: cameraHeight }]}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              setCameraBox((prev) =>
                prev.width === width && prev.height === height
                  ? prev
                  : { width, height },
              );
            }}
          >
            {immersiveMobile ? (
              <>
                <ExploreResourceHud
                health={status.health}
                maxHealth={status.maxHealth}
                stamina={status.stamina}
                maxStamina={status.maxStamina}
                compact
                left={insets.left + 12}
                top={Math.max(insets.top, 10)}
              />
              <EncounterRiskLamp
                stepsSinceBattle={status.stepsSinceBattle}
                right={insets.right + 12}
                top={Math.max(insets.top, 10)}
              />
              </>
            ) : null}
            {!immersiveMobile && (phase.kind === 'idle' || pendingPath) ? (
              <BackpackButton
                itemCount={status.backpack.length}
                top={12}
                right={Math.max(insets.right, 12)}
                onPress={() => {
                  setBagNotice(null);
                  setBagOpen(true);
                }}
              />
            ) : null}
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
                height={cameraHeight}
                columns={debug ? fpTune.columns : layout.fpColumns}
                fov={debug ? degToRad(fpTune.fovDeg) : layout.fpFov}
                aaMode={debug ? fpTune.aaMode : 'off'}
                lensWarp={debug ? fpTune.lensWarpPct / 100 : undefined}
                theme={DEFAULT_EXPLORE_THEME}
                paused={pendingDuel != null && encounterReady}
              />
            </Animated.View>

            {compassPanel ? (
              <View
                style={[
                  styles.compassEmbed,
                  { top: immersiveMobile ? Math.max(insets.top, 10) : 10 },
                ]}
                pointerEvents="none"
              >
                <View style={{ transform: [{ scale: compassScale }] }}>
                  {compassPanel}
                </View>
              </View>
            ) : null}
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
            <Text style={styles.keyHint}>WASD / Arrow keys to move</Text>
          ) : null}
        </View>

        {!immersiveMobile ? (
          <View
            style={[styles.sideCol, layout.isWide && styles.sideColWide]}
            onLayout={(e) => {
              const { x, y, width } = e.nativeEvent.layout;
              setSideColBox((prev) =>
                prev.x === x && prev.y === y && prev.width === width
                  ? prev
                  : { x, y, width },
              );
            }}
          >
          <View
            {...(layout.platform === 'web' ? miniMapDragResponder.panHandlers : {})}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              setMiniMapBox((prev) =>
                prev.width === width && prev.height === height ? prev : { width, height },
              );
            }}
            style={[
              styles.miniWrap,
              layout.platform === 'web' && styles.miniWrapWeb,
              layout.platform === 'web' && {
                transform: [{ translateX: miniMapOffset.x }, { translateY: miniMapOffset.y }],
              },
            ]}
          >
            <View style={styles.miniHeader}>
              <Text style={styles.miniTitle}>Map</Text>
              <View style={styles.zoomControls}>
                <Pressable
                  style={styles.zoomButton}
                  onPress={() => changeMapZoom(-1)}
                  disabled={mapZoomIndex === 0}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Zoom map out"
                  accessibilityHint="Decreases the map zoom level"
                  accessibilityState={{ disabled: mapZoomIndex === 0 }}
                >
                  <Ionicons name="remove" size={14} color={colors.ink} />
                </Pressable>
                <Text style={styles.zoomLabel}>{mapZoom}×</Text>
                <Pressable
                  style={styles.zoomButton}
                  onPress={() => changeMapZoom(1)}
                  disabled={mapZoomIndex === MAP_ZOOM_LEVELS.length - 1}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Zoom map in"
                  accessibilityHint="Increases the map zoom level"
                  accessibilityState={{ disabled: mapZoomIndex === MAP_ZOOM_LEVELS.length - 1 }}
                >
                  <Ionicons name="add" size={14} color={colors.ink} />
                </Pressable>
              </View>
            </View>
            <View style={layout.platform === 'web' ? styles.miniViewport : undefined}>
            <View style={styles.grid}>
              {Array.from({ length: miniMapRowCount }, (_, row) => {
                const y = miniMapStartY + row;
                return (
                <View key={y} style={styles.row}>
                  {Array.from({ length: miniMapColCount }, (_, column) => {
                    const x = miniMapStartX + column;
                    const type = getBlockAt(map, x, y);
                    const isPlayer = pos.x === x && pos.y === y;
                    const revealed = isCellRevealed(status.revealedCells, x, y);
                    const node = revealed
                      ? discoveredNodeByCell.get(`${x},${y}`)
                      : undefined;
                    const showNode =
                      !!node &&
                      !isPlayer &&
                      (mapDetail === 2 || MAP_KEY_NODE_TYPES.has(node.type));
                    return (
                      <View
                        key={`${x}-${y}`}
                        style={[
                          styles.cell,
                          {
                             width: miniMapCell,
                             height: miniMapCell,
                            backgroundColor: revealed
                              ? (TILE_COLORS[type] ?? '#1a1a1a')
                              : '#081018',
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
                                   Math.floor(miniMapCell * 0.22),
                                ),
                                borderRightWidth: Math.max(
                                  2,
                                   Math.floor(miniMapCell * 0.22),
                                ),
                                borderBottomWidth: Math.max(
                                  3,
                                   Math.floor(miniMapCell * 0.38),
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
                          ) : showNode && node ? (
                          <Text style={styles.miniNodeGlyph}>{GLYPH[node.type]}</Text>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
                );
              })}
            </View>
            </View>
          </View>

          <View style={styles.pad}>
            <PadButton label="↑ Forward" onPress={stepForward} wide={layout.isWide} busy={view.busy} />
            <View style={styles.padMid}>
              <PadButton label="← Turn" onPress={faceLeft} wide={layout.isWide} busy={view.busy} />
              <PadButton label="↓ Back" onPress={stepBack} wide={layout.isWide} busy={view.busy} />
              <PadButton label="→ Turn" onPress={faceRight} wide={layout.isWide} busy={view.busy} />
            </View>
            {needsPlainResolve ? (
              <Pressable
                style={({ pressed }) => [
                  styles.resolveBtn,
                  pressed && styles.pressed,
                ]}
                onPress={onResolve}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Continue"
                accessibilityHint="Resolves the current exploration result"
                accessibilityState={{ disabled: false, busy: view.busy }}
              >
                <Text style={styles.resolveText}>Continue</Text>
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
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Reset spawn"
                  accessibilityHint="Resets the debug map spawn"
                  accessibilityState={{ disabled: false, busy: false }}
                >
                  <Text style={styles.resetText}>Reset spawn</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [
                    styles.killBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={onDebugZeroHealth}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Clear health"
                  accessibilityHint="Sets debug health to zero"
                  accessibilityState={{ disabled: false, busy: false }}
                >
                  <Text style={styles.killText}>Set HP to zero</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [
                    styles.winBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={onDebugClearRun}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Complete run"
                  accessibilityHint="Completes the debug run immediately"
                  accessibilityState={{ disabled: false, busy: false }}
                >
                  <Text style={styles.winText}>Complete run</Text>
                </Pressable>
              </View>
            ) : null}
            {testMode ? (
              <View style={styles.testOptionRow}>
                <View style={styles.testOptionCopy}>
                  <Text style={styles.testOptionLabel}>Skip random battles</Text>
                  <Text style={styles.testOptionHint}>Skip random and fatigue encounters. Fixed encounters stay active.</Text>
                </View>
                <Switch
                  value={skipRandomEncounters}
                  onValueChange={setSkipRandomEncounters}
                  trackColor={{ false: 'rgba(245,245,245,0.18)', true: '#d4b278' }}
                  thumbColor={colors.ink}
                  accessibilityRole="switch"
                  accessibilityLabel="Skip random battles and fatigue pursuit"
                  accessibilityHint="Toggles random battle encounters"
                  accessibilityState={{ checked: skipRandomEncounters, disabled: false, busy: false }}
                />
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
                    setDeckNotice(null);
                    setDeckDraft([...status.battleDeck]);
                    setDeckOpen(true);
                  }}
                >
                  <Text style={styles.bagText}>Deck</Text>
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
        />
      ) : null}

      {immersiveMobile && (phase.kind === 'idle' || pendingPath) ? (
        <View style={styles.mobileBackpackOverlay} pointerEvents="box-none">
          <BackpackButton
            itemCount={status.backpack.length}
            top={Math.max(insets.top, 10) + 42}
            right={Math.max(insets.right, 12)}
            onPress={() => {
              setBagNotice(null);
              setBagOpen(true);
            }}
          />
        </View>
      ) : null}

      {phase.kind === 'idle' ? (
        <>
          <View style={{ position: 'absolute', right: Math.max(insets.right, 14), bottom: Math.max(insets.bottom, 14) + 54, zIndex: 30, backgroundColor: 'rgba(10,20,24,0.85)', borderRadius: 22 }}><GuideButton onPress={guide.open} /></View>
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
            hitSlop={8}
            accessibilityLabel="Open map"
            accessibilityHint="Opens the tactical map"
            accessibilityState={{ disabled: false, busy: false }}
          >
            <Ionicons name="map-outline" size={20} color="#0d2638" />
          </Pressable>

          <TacticalMapOverlay
            visible={mapOpen}
            onClose={() => setMapOpen(false)}
            map={map}
            mapLabel={mapLabel}
            playerPos={pos}
            headingDeg={compassHeadingDeg}
            revealedCells={status.revealedCells}
            insetTop={insets.top}
            insetBottom={insets.bottom}
            insetLeft={insets.left}
            insetRight={insets.right}
          />
        </>
      ) : null}

      {pendingSettlement && settlementReady ? (
        <SettlementPanel
          visible
          result={pendingSettlement}
          growth={settlementGrowth(status)}
          finale={pendingSettlement.source === 'boss' && pendingSettlement.outcome === 'win' && map.clearsRunOnBoss === true && !status.runPath}
          onConfirm={onResolve}
        />
      ) : null}

      {pendingDraft ? (
        <CardDraftPanel
          visible
          draft={pendingDraft}
          deckSlots={Math.max(0, deckCapacityForLevel(status.level) - status.battleDeck.length)}
          finale={pendingDraft.source === 'boss' && map.clearsRunOnBoss === true && !status.runPath}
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
          status={status}
          onAcknowledge={onAcknowledgeGameOver}
        />
      ) : null}

      {pendingRunClear ? (
        <RunClearPanel
          visible
          clear={pendingRunClear}
          status={status}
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
          maxSize={deckCapacityForLevel(status.level)}
          visible
          encounter={pendingPreBattle}
          owned={status.mementos}
          draft={deckDraft}
          onChangeDraft={setDeckDraft}
          onConfirm={onConfirmPreBattle}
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
           maxStamina={status.maxStamina}
          backpack={status.backpack}
          stamina={status.stamina}
          notice={duelNotice}
          resourceEvents={resourceEvents}
          onPlace={(handInstanceId, cell, faceDown) =>
            onDuel({ type: 'place', handInstanceId, cell, faceDown })
          }
          onMonsterSkill={onDuel}
          onFlip={(cell) => onDuel({ type: 'flip', cell })}
          onRotate={(cell) => onDuel({ type: 'rotate', cell })}
          onOpenHand={(handInstanceId) => onDuel({ type: 'open_hand', handInstanceId })}
          onFollowCell={(cell) => onDuel({ type: 'follow_cell', cell })}
          onPassChain={() => onDuel({ type: 'pass_chain' })}
          onEndTurn={() => onDuel({ type: 'end_turn' })}
          onResolveEffect={(effectId, accept) => onDuel({ type: 'resolve_effect', effectId, accept })}
          onDiscard={(handInstanceId) => onDuel({ type: 'discard', handInstanceId })}
          onUseItem={(itemId) => onDuel({ type: 'use_item', itemId })}
          onClearField={() => onDuel({ type: 'clear_field' })}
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
        maxHealth={status.maxHealth}
        stamina={status.stamina}
        maxStamina={status.maxStamina}
        onUse={onUseItem}
        onClose={() => setBagOpen(false)}
        notice={bagNotice}
      />

      <DeckBuilderPanel
        maxSize={deckCapacityForLevel(status.level)}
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
      {!debug && resumeId === arrivalResumeId ? <GameArrivalTransition /> : null}
      <QuickGuide topic="explore" visible={guide.visible} onClose={guide.close} />
    </View>
  );
}

function ExploreResourceHud({
  health,
  maxHealth,
  stamina,
  maxStamina,
  compact,
  top,
  left,
}: {
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  compact: boolean;
  top?: number;
  left?: number;
}) {
  const resources = [
    { label: 'HP', value: health, max: maxHealth, icon: 'heart' as const, color: '#ef8f86' },
    { label: 'SP', value: stamina, max: maxStamina, icon: 'footsteps-outline' as const, color: '#b7c89a' },
  ];
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel={`Health ${health} of ${maxHealth}, stamina ${stamina} of ${maxStamina}`}
      style={[styles.resourceHud, compact && styles.resourceHudCompact, top != null && { top }, left != null && { left }]}
    >
      {resources.map((resource) => {
        const ratio = Math.max(0, Math.min(1, resource.value / Math.max(1, resource.max)));
        const danger = resource.label === 'HP' && ratio <= 0.25;
        return (
          <View key={resource.label} style={styles.resourceItem}>
            <Ionicons name={danger ? 'warning' : resource.icon} size={compact ? 12 : 14} color={danger ? '#ffb39a' : resource.color} />

            <View style={styles.resourceTrack}>
              <View style={[styles.resourceFill, { width: `${ratio * 100}%`, backgroundColor: danger ? '#ff806f' : resource.color }]} />
            </View>
            <Text style={styles.resourceValue}>{resource.value}/{resource.max}</Text>
          </View>
        );
      })}
    </View>
  );
}

function EncounterRiskLamp({ stepsSinceBattle, top, right }: { stepsSinceBattle: number; top: number; right: number }) {
  const risk = encounterRiskForSteps(stepsSinceBattle);
  const pulse = useRef(new Animated.Value(0.28)).current;
  useEffect(() => {
    pulse.stopAnimation();
    pulse.setValue(0.28);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: Math.round(risk.pulseMs * 0.42), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.28, duration: Math.round(risk.pulseMs * 0.58), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse, risk.pulseMs]);
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel={`Encounter risk ${Math.round(risk.chance * 100)} percent, ${risk.level}`}
      style={[styles.riskLamp, { top, right }]}
    >
      <Animated.View style={[styles.riskGlow, { backgroundColor: risk.color, opacity: pulse, transform: [{ scale: pulse.interpolate({ inputRange: [0.28, 1], outputRange: [0.84, 1.15] }) }] }]} />
      <Ionicons name="heart" size={15} color={risk.color} />
      <Text style={[styles.riskLabel, { color: risk.color }]}>{Math.round(risk.chance * 100)}%</Text>
    </View>
  );
}

function PadButton({
  label,
  onPress,
  wide = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  /** Slightly larger hit targets on phone; compact on wide side column */
  wide?: boolean;
  busy?: boolean;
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
      accessibilityHint={busy ? 'Movement is temporarily busy' : `Activates ${label}`}
      accessibilityState={{ disabled: false, busy }}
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
    ...StyleSheet.absoluteFill,
    zIndex: 20,
  },
  mobileBackpackOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 40,
    elevation: 40,
  },
  compassEmbed: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 5,
  },
  resourceHud: {
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(8,16,24,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(198,224,228,0.18)',
  },
  resourceHudCompact: {
    position: 'absolute',
    left: 12,
    zIndex: 6,
    marginTop: 0,
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 7,
    borderRadius: 8,
  },
  resourceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: 118,
  },
  resourceLabel: {
    color: '#eef3f3',
    fontSize: 9,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  resourceDanger: { color: '#ffb39a' },
  resourceTrack: {
    flex: 1,
    height: 5,
    minWidth: 42,
    overflow: 'hidden',
    borderRadius: 99,
    backgroundColor: 'rgba(5,8,10,0.8)',
  },
  resourceFill: { height: '100%', borderRadius: 99 },
  resourceValue: {
    color: '#c4ced0',
    fontSize: 9,
    fontFamily: 'monospace',
    fontVariant: ['tabular-nums'],
  },
  riskLamp: {
    position: 'absolute',
    right: 12,
    zIndex: 6,
    minWidth: 62,
    height: 30,
    paddingHorizontal: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 15,
    overflow: 'hidden',
    backgroundColor: 'rgba(8,16,24,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(198,224,228,0.18)',
  },
  riskGlow: {
    ...StyleSheet.absoluteFill,
    opacity: 0.35,
  },
  riskLabel: { fontFamily: 'monospace', fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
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
  zoomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  zoomButton: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,245,245,0.1)',
  },
  zoomLabel: {
    minWidth: 34,
    color: colors.inkMuted,
    fontSize: 11,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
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
    ...StyleSheet.absoluteFill,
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
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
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
  miniWrapWeb: {
    maxWidth: 320,
    alignSelf: 'flex-start',
    zIndex: 8,
  },
  miniViewport: {
    maxWidth: 320,
    maxHeight: 260,
    overflow: 'hidden',
    borderRadius: 8,
  },
  miniHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  miniNodeGlyph: {
    color: '#f4df9a',
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'center',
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
  testOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(212,178,120,0.28)',
    backgroundColor: 'rgba(212,178,120,0.08)',
  },
  testOptionCopy: {
    flex: 1,
    gap: 2,
  },
  testOptionLabel: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  testOptionHint: {
    color: colors.inkMuted,
    fontSize: 10,
    lineHeight: 15,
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
