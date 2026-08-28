import { useEffect, useMemo, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Animated as RNAnimated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  Layout,
  SlideInDown,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Portal, ProgressBar } from 'react-native-paper';

import {
  ARROW_GLYPH,
  availableArrows,
  chainBonusMultiplier,
  formatIntent,
  getGridCardKit,
  intentDealsDamage,
  isMonsterActivated,
  neighborCell,
  phaseLabel,
  previewMaxGridDamage,
  type GridDuelSession,
  type GridLogLine,
  type HandCard,
} from '../game/battle/grid';
import { cardKindLabel, getCard } from '../game/cards/registry';
import { getItem, stackBackpack } from '../game/items/defs';
import { colors } from '../theme/colors';
import { triggerHaptic } from '../platform/haptics';
import {
  isCompactLandscapeViewport,
  isPhoneLandscapeViewport,
} from '../platform/mobileLayout';
import {
  BattleArenaStage,
  type BattleArenaFrame,
} from './BattleArenaStage';
import { DraggableBattleCard } from './DraggableBattleCard';
import { CardLinkEdges } from './CardLinkEdges';
import { InventoryPanel } from './InventoryPanel';

type Props = {
  visible: boolean;
  session: GridDuelSession;
  backpack: string[];
  stamina: number;
  notice?: string | null;
  onPlace: (handInstanceId: string, cell: number) => void;
  onRotate: (cell: number) => void;
  onOpenHand: (handInstanceId: string) => void;
  onFollowHand: (handInstanceId: string) => void;
  onFollowCell: (cell: number) => void;
  onPassChain: () => void;
  onEndTurn: () => void;
  onDiscard: (handInstanceId: string) => void;
  onUseItem: (itemId: string) => void;
  onClearField?: () => void;
};

async function tapHaptic(kind: 'light' | 'medium' = 'light') {
  try {
    await triggerHaptic(kind);
  } catch {
    // web / unsupported
  }
}

function handKey(card: HandCard): string {
  return card.instanceId;
}

export function GridDuelPanel({
  visible,
  session,
  backpack,
  stamina,
  notice,
  onPlace,
  onRotate,
  onOpenHand,
  onFollowHand,
  onFollowCell,
  onPassChain,
  onEndTurn,
  onDiscard,
  onUseItem,
  onClearField,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [selectedHandInstanceId, setSelectedHandInstanceId] = useState<string | null>(null);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [draggingHandInstanceId, setDraggingHandInstanceId] = useState<string | null>(null);
  const [dragOverCell, setDragOverCell] = useState<number | null>(null);
  const [fieldDragOver, setFieldDragOver] = useState(false);
  const [fieldDetailOpen, setFieldDetailOpen] = useState(false);
  const [showMultiplierDetails, setShowMultiplierDetails] = useState(false);
  const [battleBagOpen, setBattleBagOpen] = useState(false);
  const [contextLog, setContextLog] = useState<GridLogLine[]>([]);
  // Keep the battlefield readable by default. The full hand is an intentional
  // interaction state: tap the compact entry to expand it, then drag a card.
  const [handExpanded, setHandExpanded] = useState(false);
  const [arenaCell, setArenaCell] = useState<number | null>(null);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [entryComplete, setEntryComplete] = useState(false);
  const dragInstanceIdRef = useRef<string | null>(null);
  const dropHandledRef = useRef(false);
  const gridRef = useRef<View | null>(null);
  const gridFrameRef = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const fieldFrameRef = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const entryProgress = useRef(new RNAnimated.Value(0)).current;
  const handRecedeProgress = useRef(new RNAnimated.Value(0)).current;
  const handEntranceValues = useRef(new Map<string, RNAnimated.Value>()).current;
  const previousHandKeys = useRef<string[]>([]);

  const compact = height < 740 || width < 380;
  const wide = width >= 900;
  // iPhone 17 Pro Max landscape is a wide, short viewport. Use the aspect
  // ratio so iOS display scaling and other modern phones behave consistently.
  const phoneLandscape = isPhoneLandscapeViewport(width, height);
  const shortLandscape = isCompactLandscapeViewport(width, height);
  const selectedHandIndex = selectedHandInstanceId == null
    ? -1
    : session.hand.findIndex((card) => card.instanceId === selectedHandInstanceId);
  const selectedHand = selectedHandIndex >= 0 ? selectedHandIndex : null;
  const draggingHandIndex = draggingHandInstanceId == null
    ? -1
    : session.hand.findIndex((card) => card.instanceId === draggingHandInstanceId);
  const draggingHand = draggingHandIndex >= 0 ? draggingHandIndex : null;
  // A collapsed hand is a single entry control. During a drag the active card
  // stays visible as the source while every other card retreats into the rail.
  const handTrayMinimized = phoneLandscape && draggingHand != null;
  const handTrayCollapsed = phoneLandscape && !handExpanded;
  // Reanimated's Web layout builder temporarily owns DOM children while an
  // animation is running. Battle state can replace those children in the same
  // frame (for example when a card is placed or discarded), which can make
  // its animationend cleanup call removeChild on a node React already moved.
  // Keep the DOM-owned surface stable on Web; native platforms retain the
  // mount/layout animations (iOS also avoids the GL transition overlap).
  const enableMountAnimations = Platform.OS !== 'ios' && Platform.OS !== 'web';
  // Reserve the same physical lower zone used by the hand tray. This keeps
  // the arena above the action controls on short landscape screens instead
  // of letting the absolute tray cover the board.
  const landscapeHandHeight = phoneLandscape
      ? handTrayCollapsed
      ? 56
      : handTrayMinimized
        // The active source card stays legible while the rest of the hand
        // retreats; the rail still leaves the 3x3 board usable.
        ? Math.min(142, Math.max(136, Math.floor(height * 0.34)))
        : shortLandscape
          ? Math.min(420, Math.max(360, Math.floor(height * 0.42)))
          : Math.min(440, Math.max(360, Math.floor(height * 0.46)))
    : 0;
  const landscapeArenaTopReserve = phoneLandscape
    ? shortLandscape ? 70 : 104
    : 0;
  const landscapeActionReserve = phoneLandscape
    ? Math.min(168, Math.max(148, Math.round(width * 0.24)))
    : 0;
  const handSafeArea = phoneLandscape
    ? landscapeHandHeight
    : height < 620
      ? 164
      : 0;
  const cellSize = phoneLandscape
    ? Math.min(76, Math.max(50, Math.floor((height - landscapeArenaTopReserve - handSafeArea) / 3)))
    : Math.min(wide ? 124 : 104, Math.max(60, Math.floor((Math.min(width - 96, height - handSafeArea) - 12) / 3)));
  const handCardW = phoneLandscape
    ? Math.min(132, Math.max(104, Math.floor((width - 156) / 5)))
    : Math.min(156, Math.max(112, Math.floor((width - 48) / 4)));
  const gridGap = 6;
  // The hit surface has no visual padding. The visible arena's map canvas
  // uses the same 3x3 content box, so both coordinate systems share origin.
  const gridPadding = 0;
  const gridHitSize = cellSize * 3 + gridGap * 2;

  const entryOpacity = entryProgress.interpolate({
    inputRange: [0, 0.18, 1],
    outputRange: [0, 0.72, 1],
    extrapolate: 'clamp',
  });
  const entryScale = entryProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.985, 1],
    extrapolate: 'clamp',
  });
  const entryLift = entryProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [18, 0],
    extrapolate: 'clamp',
  });
  const handKeys = useMemo(
    () => session.hand.map(handKey),
    [session.hand],
  );
  const getHandEntranceValue = (key: string) => {
    let value = handEntranceValues.get(key);
    if (!value) {
      value = new RNAnimated.Value(0);
      handEntranceValues.set(key, value);
    }
    return value;
  };

  useEffect(() => {
    if (!visible) {
      setBattleBagOpen(false);
      setHandExpanded(false);
    }
  }, [visible]);

  useEffect(() => {
    handRecedeProgress.stopAnimation();
    RNAnimated.timing(handRecedeProgress, {
      toValue: draggingHand != null ? 1 : 0,
      duration: draggingHand != null ? 180 : 120,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [draggingHand, handRecedeProgress]);

  useEffect(() => {
    setEntryComplete(false);
    entryProgress.stopAnimation();
    entryProgress.setValue(0);
    const useNativeDriver = Platform.OS !== 'web';
    const animation = RNAnimated.timing(entryProgress, {
      toValue: 1,
      duration: 720,
      easing: Easing.out(Easing.cubic),
      useNativeDriver,
    });
    animation.start(({ finished }) => {
      if (finished) setEntryComplete(true);
    });
    return () => animation.stop();
  }, [entryProgress, visible]);

  useEffect(() => {
    const activeKeys = new Set(handKeys);
    const oldKeys = new Set(previousHandKeys.current);
    const useNativeDriver = Platform.OS !== 'web';
    handKeys.forEach((key, index) => {
      const value = getHandEntranceValue(key);
      if (!oldKeys.has(key)) {
        value.stopAnimation();
        value.setValue(0);
        RNAnimated.sequence([
          RNAnimated.delay(index * 65),
          RNAnimated.timing(value, {
            toValue: 1,
            duration: 420,
            easing: Easing.out(Easing.back(1.05)),
            useNativeDriver,
          }),
        ]).start();
      }
    });
    handEntranceValues.forEach((value, key) => {
      if (!activeKeys.has(key)) {
        value.stopAnimation();
        handEntranceValues.delete(key);
      }
    });
    previousHandKeys.current = handKeys;
  }, [handEntranceValues, handKeys]);

  const pending = session.pendingChain;
  const placesLeft = session.rules.placeLimit - session.placesThisTurn;
  const recent = useMemo(() => session.log.slice(-3), [session.log]);
  useEffect(() => {
    setContextLog(recent);
    const timer = setTimeout(() => setContextLog([]), 3200);
    return () => clearTimeout(timer);
  }, [recent]);
  const healItems = stackBackpack(backpack).filter(
    (row) => (row.def.effect.health ?? 0) > 0,
  );
  const canItems =
    !pending &&
    session.phase === 'main' &&
    (session.itemsUsedThisTurn ?? 0) < 1 &&
    healItems.length > 0;
  const canUseBattleItem = (itemId: string) => {
    const item = getItem(itemId);
    return (
      session.phase === 'main' &&
      !pending &&
      (session.itemsUsedThisTurn ?? 0) < 1 &&
      (item?.effect.health ?? 0) > 0
    );
  };

  const resolveDragCell = (x: number, y: number): number | null => {
    const { x: left, y: top, width: measuredWidth, height: measuredHeight } =
      gridFrameRef.current;
    if (!measuredWidth || !measuredHeight) return null;
    const localX = x - left;
    const localY = y - top;
    if (localX < 0 || localY < 0 || localX > measuredWidth || localY > measuredHeight) {
      return null;
    }
    const contentWidth = measuredWidth - gridPadding * 2;
    const cell = (contentWidth - gridGap * 2) / 3;
    const col = Math.floor((localX - gridPadding) / (cell + gridGap));
    const row = Math.floor((localY - gridPadding) / (cell + gridGap));
    if (col < 0 || col > 2 || row < 0 || row > 2) return null;
    const inCellX = (localX - gridPadding) % (cell + gridGap);
    const inCellY = (localY - gridPadding) % (cell + gridGap);
    return inCellX <= cell && inCellY <= cell ? row * 3 + col : null;
  };

  const beginCardDrag = (index: number) => {
    const handInstanceId = session.hand[index]?.instanceId;
    if (!handInstanceId) return;
    dragInstanceIdRef.current = handInstanceId;
    dropHandledRef.current = false;
    setHandExpanded(true);
    setDraggingHandInstanceId(handInstanceId);
    setSelectedHandInstanceId(handInstanceId);
    setSelectedCell(null);
    setDragOverCell(null);
    setFieldDragOver(false);
    setArenaCell(null);
    void tapHaptic('medium');
  };

  const updateCardDrag = (index: number, x: number, y: number) => {
    if (dragInstanceIdRef.current !== session.hand[index]?.instanceId) return;
    const cell = resolveDragCell(x, y);
    setDragOverCell(cell);
    setArenaCell(cell);
    const frame = fieldFrameRef.current;
    const fieldHit = frame.width > 0 && x >= frame.x && x <= frame.x + frame.width && y >= frame.y && y <= frame.y + frame.height;
    setFieldDragOver(fieldHit);
  };

  const endCardDrag = (index: number, x: number, y: number) => {
    if (dragInstanceIdRef.current !== session.hand[index]?.instanceId) return;
    const cell = resolveDragCell(x, y);
    const canDrop =
      session.phase === 'main' &&
      !pending &&
      cell != null &&
      !session.grid[cell] &&
      ['unit', 'spell'].includes(getGridCardKit(session.hand[index]?.cardId ?? '')?.role ?? '');
    const kit = getGridCardKit(session.hand[index]?.cardId ?? '');
    const fieldFrame = fieldFrameRef.current;
    const fieldTarget = fieldFrame.width > 0 && x >= fieldFrame.x && x <= fieldFrame.x + fieldFrame.width && y >= fieldFrame.y && y <= fieldFrame.y + fieldFrame.height;
    const canDropField = session.phase === 'main' && !pending && kit?.role === 'field' && kit.canOpen && (session.mana ?? 1) >= (kit.manaCost ?? 1) && fieldTarget;
    const placementResolved = (canDrop && cell != null) || canDropField;
    if (canDrop && cell != null) {
      void tapHaptic('medium');
      const handInstanceId = session.hand[index]?.instanceId;
      if (handInstanceId) onPlace(handInstanceId, cell);
    } else if (canDropField) {
      void tapHaptic('medium');
      const handInstanceId = session.hand[index]?.instanceId;
      if (handInstanceId) onOpenHand(handInstanceId);
    } else if (kit?.role === 'field' && !fieldTarget) {
      void tapHaptic('light');
    }
    // Gesture-handler release can be followed by the nested Pressable's
    // synthetic press. Suppress only that trailing press, then clear the
    // guard so the next intentional card tap is never lost.
    dropHandledRef.current = true;
    setTimeout(() => {
      dropHandledRef.current = false;
    }, 120);
    dragInstanceIdRef.current = null;
    setDraggingHandInstanceId(null);
    setSelectedHandInstanceId(placementResolved ? null : session.hand[index]?.instanceId ?? null);
    setSelectedCell(null);
    setDragOverCell(null);
    setFieldDragOver(false);
    setArenaCell(null);
    setHandExpanded(!placementResolved);
  };

  const cancelCardDrag = (index: number) => {
    if (dragInstanceIdRef.current !== session.hand[index]?.instanceId) return;
    dropHandledRef.current = false;
    dragInstanceIdRef.current = null;
    setDraggingHandInstanceId(null);
    setSelectedHandInstanceId(session.hand[index]?.instanceId ?? null);
    setSelectedCell(null);
    setDragOverCell(null);
    setFieldDragOver(false);
    setArenaCell(null);
    setHandExpanded(true);
  };

  const linkedCells = useMemo(() => {
    const set = new Set<number>();
    for (let c = 0; c < 9; c++) {
      const unit = session.grid[c];
      if (!unit) continue;
      for (const dir of availableArrows(unit)) {
        const n = neighborCell(c, dir);
        if (n >= 0 && session.grid[n]) {
          set.add(c);
          set.add(n);
        }
      }
    }
    return set;
  }, [session.grid]);

  const selectedKit =
    selectedHand != null
      ? getGridCardKit(session.hand[selectedHand]?.cardId ?? '')
      : null;
  const placingUnit =
    session.phase === 'main' &&
    !pending &&
    selectedKit?.role === 'unit' &&
    placesLeft > 0;
  const placingSpell =
    session.phase === 'main' && !pending && selectedKit?.role === 'spell';
  const selectedField = selectedKit?.role === 'field';
  const fieldCanPlay = session.phase === 'main' && !pending && selectedField && !!selectedKit?.canOpen && (session.mana ?? 1) >= (selectedKit?.manaCost ?? 1);

  // Keep the DRPG exploration camera visible while the hand is open or a card
  // is merely selected. Switch to the tactical projection only for the
  // active drag gesture, then return immediately after drop/cancel.
  const tacticalViewActive = draggingHand != null;

  const hint =
    session.phase === 'discard'
      ? '手牌超限，点选手牌弃置'
        : pending
          ? `连锁 CL${pending.links.length} — 点击高亮格/手牌接链`
          : placingUnit
          ? '长按拖动单位卡 · 虚拟场地出现后松开部署'
          : '结束回合后自动检查箭头连接';

  const playerHpRatio = Math.max(
    0,
    Math.min(1, session.playerLp / Math.max(1, session.playerLpMax)),
  );
  const enemyHpRatio = Math.max(
    0,
    Math.min(1, session.enemyHp / Math.max(1, session.enemyMaxHp)),
  );
  const spellRatio = Math.max(
    0,
    Math.min(
      1,
    (session.mana ?? 1) / Math.max(1, session.maxMana ?? 3),
    ),
  );
  const previewable = session.phase === 'main' && !pending;
  const maxDamagePreview = useMemo(
    () => (previewable ? previewMaxGridDamage(session) : { maxDamage: 0, links: [] }),
    [previewable, session],
  );
  const chainPreview = pending
    ? pending.links.map((link) => ({
        name: link.label,
        arrow: link.linked ? 'LINK' : 'OPEN',
      }))
    : session.grid
        .filter((unit): unit is NonNullable<typeof unit> => unit != null)
        .slice(0, 3)
        .map((unit) => ({
          name: unit.name,
          arrow: unit.arrows[0] ? ARROW_GLYPH[unit.arrows[0]] : '·',
        }));
  const chainTier = Math.min(3, Math.max(1, chainPreview.length));
  const multiplierDetails = pending
    ? pending.links.map((link) => ({
        name: link.label,
        depth: link.depth,
        multiplier: chainBonusMultiplier(link.depth, link.linked),
        damage: link.damage,
      }))
    : maxDamagePreview.links.map((link) => ({
        name: link.label,
        depth: link.depth,
        multiplier: link.multiplier,
        damage: link.damage,
      }));
  const averageMultiplier = multiplierDetails.length > 0
    ? multiplierDetails.reduce((sum, detail) => sum + detail.multiplier, 0) / multiplierDetails.length
    : null;
  const chainMultiplier = averageMultiplier == null
    ? '—'
    : `×${averageMultiplier.toFixed(2).replace(/\.00$/, '')}`;
  const estimatedDamage = pending
    ? pending.links.reduce((sum, link) => sum + link.damage, 0)
    : maxDamagePreview.maxDamage;

  return (
    <Portal>
      {visible ? (
      <RNAnimated.View
        pointerEvents={entryComplete ? 'auto' : 'none'}
        style={[
          styles.backdrop,
          {
            opacity: entryOpacity,
            transform: [{ translateY: entryLift }, { scale: entryScale }],
          },
          {
            paddingTop: Math.max(insets.top, 8),
            paddingBottom: Math.max(insets.bottom, 8),
            paddingLeft: Math.max(insets.left, 10),
            paddingRight: Math.max(insets.right, 10),
          },
        ]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.arenaLayer,
            phoneLandscape && styles.arenaLayerPhone,
            phoneLandscape && {
              top: landscapeArenaTopReserve,
              right: landscapeActionReserve,
              bottom: landscapeHandHeight,
            },
          ]}
        >
          <BattleArenaStage
            cameraMode={phoneLandscape || tacticalViewActive ? 'tactical' : 'first_person'}
            cellSize={cellSize}
            phoneLandscape={phoneLandscape}
            bottomSafeArea={phoneLandscape ? 0 : handSafeArea}
            activeCell={arenaCell}
            placementActive={draggingHand != null && (selectedKit?.role === 'unit' || selectedKit?.role === 'spell')}
            fieldDropActive={draggingHand != null && selectedField}
            fieldDropOver={fieldDragOver && fieldCanPlay}
            fieldActivationKey={session.activeField?.cardId ?? null}
            grid={session.grid}
            onCameraBusyChange={setCameraBusy}
            onArenaFrameChange={(frame: BattleArenaFrame) => {
              gridFrameRef.current = frame;
              fieldFrameRef.current = frame;
            }}
          />
        </View>
        <Animated.View
          style={[
            styles.sheet,
            compact && styles.sheetCompact,
            phoneLandscape && styles.sheetPhoneLandscape,
            { maxHeight: height - insets.top - insets.bottom },
          ]}
          entering={enableMountAnimations ? SlideInDown.duration(420) : undefined}
          layout={enableMountAnimations ? Layout.springify().damping(18) : undefined}
        >
            <View style={[styles.header, compact && styles.headerCompact, phoneLandscape && styles.headerPhoneLandscape, draggingHand != null && styles.placementQuiet]}>
            <View style={styles.headerTop}>
              <View style={styles.titleLockup}>
                <Text style={styles.title}>战斗</Text>
              </View>
              <View style={styles.headerActions}>
                <View style={styles.phaseChip}>
                  <Text style={styles.turnPhase}>
                    回合 {session.turn} · {phaseLabel(session.phase)}
                  </Text>
                </View>
                <Pressable
                  style={({ pressed }) => [styles.battleBagButton, pressed && styles.pressed]}
                  disabled={draggingHand != null}
                  onPress={() => {
                    void tapHaptic();
                    setBattleBagOpen(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`打开战斗背包，${backpack.length} 件物品`}
                  accessibilityState={{ disabled: draggingHand != null }}
                >
                  <Ionicons name="briefcase-outline" size={15} color="#f4e8d7" />
                  <Text style={styles.battleBagCount}>{backpack.length}</Text>
                </Pressable>
              </View>
            </View>
            <View style={styles.commandStrip}>
              <View style={styles.commandStat}>
                <Ionicons name="add-circle-outline" size={13} color="#9dcea8" />
                <Text style={styles.commandLabel}>部署</Text>
                <Text style={styles.commandValue}>{Math.max(0, placesLeft)}</Text>
              </View>
              <View style={styles.commandDivider} />
              <View style={styles.commandStat}>
                <Ionicons name="albums-outline" size={13} color="#c6e0e4" />
                <Text style={styles.commandLabel}>手牌</Text>
                <Text style={styles.commandValue}>{session.hand.length}/{session.rules.handLimit}</Text>
              </View>
              <View style={styles.commandDivider} />
              <View style={styles.commandStat}>
                <Ionicons name="flash" size={13} color="#b7c89a" />
                <Text style={styles.commandLabel}>能量</Text>
                <Text style={styles.commandValue}>{session.mana ?? 1}/{session.maxMana ?? 3}</Text>
              </View>
              <View style={styles.commandDivider} />
              <View style={styles.commandStat}>
                <Ionicons name="layers-outline" size={13} color="#9aa8ad" />
                <Text style={styles.commandLabel}>牌库</Text>
                <Text style={styles.commandValue}>{session.deck.length}</Text>
              </View>
            </View>
            {session.phase === 'discard' || pending ? (
              <Text style={[styles.hint, phoneLandscape && styles.phoneHidden]} numberOfLines={1}>
                {hint}
              </Text>
            ) : null}
            {session.activeField ? (
              <View
                style={[styles.fieldSlot, styles.fieldSlotFilled, fieldDragOver && fieldCanPlay && styles.fieldSlotActive]}
              >
              <Pressable style={styles.fieldStatusRow} onPress={() => setFieldDetailOpen((open) => !open)}>
                <Text style={styles.fieldStatus} numberOfLines={fieldDetailOpen ? 2 : 1}>
                  场地 · {session.activeField.name} · {session.activeField.text}
                </Text>
                {onClearField ? (
                  <Pressable onPress={onClearField} style={styles.fieldClearButton}>
                    <Text style={styles.fieldClearText}>清除</Text>
                  </Pressable>
                ) : null}
              </Pressable>
              </View>
            ) : (
              <View
                style={[styles.fieldSlot, styles.fieldSlotEmpty, styles.fieldSlotHidden]}
              >
                <Ionicons name="sparkles-outline" size={14} color={fieldCanPlay ? '#d4e6a8' : '#89918e'} />
                <Text style={styles.fieldSlotLabel}>{fieldCanPlay ? '拖到这里 · 场地' : '场地槽 · 主阶段 / 1 法力'}</Text>
              </View>
            )}
          </View>

          <View style={[styles.enemyFocus, phoneLandscape && styles.enemyFocusPhone, draggingHand != null && styles.placementQuiet]}>
            <View style={styles.enemyFocusIdentity}>
              <View>
                <Text style={styles.enemyFocusName} numberOfLines={1}>
                  {session.enemyName}
                </Text>
              </View>
            </View>
            <View style={styles.enemyFocusStats}>
              <Text style={styles.enemyFocusHp}>
                {session.enemyHp}/{session.enemyMaxHp}
              </Text>
              <ProgressBar
                progress={enemyHpRatio}
                color="#c58d87"
                style={styles.enemyFocusMeter}
              />
              <View
                style={[styles.enemyFocusIntent, intentDealsDamage(session.intent) && styles.intentUrgent]}
                accessibilityRole="text"
                accessibilityLabel={`Enemy next action: ${formatIntent(session.intent, session.enemyAtkBonus)}`}
              >
                <View style={styles.intentLabelLockup}>
                  <Ionicons
                    name={intentDealsDamage(session.intent) ? 'warning' : 'eye-outline'}
                    size={12}
                    color={intentDealsDamage(session.intent) ? '#f0a39b' : colors.inkMuted}
                  />
                  <Text style={styles.enemyFocusIntentLabel}>下一行动</Text>
                </View>
                <Text style={styles.enemyFocusIntentValue}>
                  {formatIntent(session.intent, session.enemyAtkBonus)}
                </Text>
              </View>
            </View>
          </View>

          <View
            style={[styles.chainPreviewPanel, phoneLandscape && styles.chainPreviewPanelPhone]}
          >
            <Text style={styles.chainPreviewKicker}>CHAIN PREVIEW</Text>
            <View style={styles.chainPreviewHeadline}>
              <Text style={styles.chainPreviewTier}>TIER {chainTier}</Text>
              <Pressable
                onPress={() => setShowMultiplierDetails((value) => !value)}
                accessibilityRole="button"
                accessibilityLabel="查看连锁倍率详情"
                accessibilityState={{ expanded: showMultiplierDetails }}
                style={styles.chainPreviewMultiplierButton}
              >
                <Text style={styles.chainPreviewMultiplier}>{chainMultiplier}</Text>
                <Ionicons name={showMultiplierDetails ? 'chevron-up' : 'chevron-down'} size={12} color="#3d472b" />
              </Pressable>
            </View>
            {showMultiplierDetails && multiplierDetails.length > 0 ? (
              <View style={styles.multiplierDetailsPanel}>
                {multiplierDetails.map((detail, index) => (
                  <View key={`${detail.name}-${index}`} style={styles.multiplierDetailRow}>
                    <Text style={styles.multiplierDetailIndex}>{index + 1}</Text>
                    <Text style={styles.multiplierDetailName} numberOfLines={1}>{detail.name}</Text>
                    <Text style={styles.multiplierDetailValue}>×{detail.multiplier.toFixed(2)}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {chainPreview.length > 0 ? (
              chainPreview.map((entry, index) => (
                <View key={`${entry.name}-${index}`} style={styles.chainPreviewRow}>
                  <Text style={styles.chainPreviewIndex}>{index + 1}</Text>
                  <Text style={styles.chainPreviewName} numberOfLines={1}>{entry.name}</Text>
                  <Text style={styles.chainPreviewArrow}>{entry.arrow}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.chainPreviewEmpty}>Deploy a unit to preview the chain</Text>
            )}
            <View style={styles.chainPreviewDamage}>
              <Text style={styles.chainPreviewDamageLabel}>EST. DAMAGE</Text>
              <Text style={styles.chainPreviewDamageValue}>{estimatedDamage}</Text>
            </View>
          </View>

          <View style={[styles.battleLayout, wide && styles.battleLayoutWide, phoneLandscape && styles.battleLayoutPhone]}>
          <View style={[styles.statusRail, wide && styles.statusRailWide, compact && styles.statusRailCompact, phoneLandscape && styles.statusRailPhone]}>
            <View style={[styles.statusPanel, wide && styles.statusPanelWide, phoneLandscape && styles.statusPanelPhone]}>
              <View style={styles.statusPanelTop}>
                <View style={styles.statusIdentity}>
                  <View style={[styles.portrait, styles.playerPortrait]}>
                    <Text style={styles.portraitText}>Z</Text>
                  </View>
                <View>
                  <Text style={styles.statusKicker}>PLAYER DASHBOARD</Text>
                  <Text style={styles.statusName}>ZERO / 玩家单位</Text>
                </View>
                </View>
                <Text style={styles.statusValue}>
                  {session.playerLp}/{session.playerLpMax}
                </Text>
              </View>
              <View style={styles.statusLabelRow}>
                <Ionicons name="heart" size={13} color="#c6e0e4" />
                <Text style={styles.statusLabel}>CORE INTEGRITY</Text>
              </View>
              <ProgressBar
                progress={playerHpRatio}
                color="#c6e0e4"
                style={styles.paperMeter}
              />
              <View style={styles.statusInline}>
                <View style={[styles.statPill, styles.energyPill]}>
                  <Ionicons name="flash" size={12} color="#b7c89a" />
                  <Text style={styles.statLabel}>
                    {session.mana ?? 1}/{session.maxMana ?? 3}
                  </Text>
                </View>
                <View style={[styles.statPill, styles.linkPill]}>
                  <Ionicons name="link" size={12} color="#e8d5a3" />
                  <Text style={styles.statLabel}>{pending?.links.length ?? 0}</Text>
                </View>
                <Text style={styles.statusMeta}>
                  法力 {session.mana ?? 1}/{session.maxMana ?? 3}
                </Text>
                <Text style={styles.statusMeta}>LINK {pending?.links.length ?? 0}</Text>
              </View>
              <ProgressBar
                progress={spellRatio}
                color="#b7c89a"
                style={styles.paperMeterSmall}
              />
            </View>

            {!compact && !phoneLandscape ? (<View style={[styles.statusPanel, styles.enemyPanel, wide && styles.statusPanelWide, wide && styles.wideHidden]}>
              <View style={styles.statusPanelTop}>
                <View style={styles.statusIdentity}>
                  <View style={[styles.portrait, styles.enemyPortrait]}>
                    <Text style={styles.portraitText}>E</Text>
                  </View>
                <View>
                  <Text style={styles.statusKicker}>ENEMY INTEL</Text>
                  <Text style={styles.statusName}>{session.enemyName}</Text>
                </View>
                </View>
                <Text style={[styles.statusValue, styles.enemyValue]}>
                  {session.enemyHp}/{session.enemyMaxHp}
                </Text>
              </View>
              <Text style={styles.statusLabel}>CORE INTEGRITY</Text>
              <ProgressBar
                progress={enemyHpRatio}
                color="#c58d87"
                style={styles.paperMeter}
              />
              <View style={[styles.intentBox, intentDealsDamage(session.intent) && styles.intentUrgent]}>
                <Text style={styles.intentLabel}>NEXT TURN FORECAST</Text>
                <Text style={styles.intentValue}>
                  {formatIntent(session.intent, session.enemyAtkBonus)}
                </Text>
              </View>
            </View>) : null}
          </View>

          <ScrollView
            style={[
              styles.board,
              compact && styles.boardCompact,
              phoneLandscape && styles.boardPhone,
              phoneLandscape && {
                top: landscapeArenaTopReserve,
                right: landscapeActionReserve,
                bottom: landscapeHandHeight,
              },
            ]}
            contentContainerStyle={[
              styles.boardContent,
              phoneLandscape && styles.boardContentPhone,
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <>
                <Animated.View
                  ref={gridRef}
                  pointerEvents={tacticalViewActive ? 'auto' : 'none'}
                  style={[
                    styles.gridWrap,
                    styles.gridWrapArena,
                    phoneLandscape && styles.gridWrapPhone,
                    phoneLandscape && {
                      width: gridHitSize,
                      height: gridHitSize,
                      left: '50%',
                      top: '50%',
                      marginLeft: -gridHitSize / 2,
                      marginTop: -gridHitSize / 2,
                    },
                    !phoneLandscape && { width: gridHitSize },
                  ]}
                  layout={
                    enableMountAnimations ? Layout.springify().damping(16) : undefined
                  }
                >
              {[0, 1, 2].map((row) => (
                <View key={`r${row}`} style={styles.gridRow}>
                  {[0, 1, 2].map((col) => {
                    const i = row * 3 + col;
                    const unit = session.grid[i];
                    const follow =
                      pending?.followCells.includes(i) === true;
                    const isLinkedCell = linkedCells.has(i);
                    const isSelected = selectedCell === i;
                    return (
                      <Pressable
                        key={`c${i}`}
                        disabled={!tacticalViewActive}
                        style={({ pressed }) => [
                          styles.cell,
                          styles.cellArena,
                          { width: cellSize, height: cellSize },
                          unit && styles.cellFilled,
                          isLinkedCell && styles.cellLinked,
                          isSelected && styles.cellSelected,
                          follow && styles.cellFollow,
                          dragOverCell === i && styles.cellDragOver,
                          (placingUnit || placingSpell) && !unit && styles.cellPlace,
                          pressed && styles.pressed,
                        ]}
                        onPress={() => {
                          if (pending && follow) {
                            void tapHaptic('medium');
                            onFollowCell(i);
                            return;
                          }
                          if (!unit && session.phase === 'main' && !pending && placesLeft > 0) {
                            void tapHaptic();
                            let targetHandIdx = selectedHand;
                            if (targetHandIdx == null) {
                              targetHandIdx = session.hand.findIndex(
                                (card) => ['unit', 'spell'].includes(getGridCardKit(card.cardId)?.role ?? ''),
                              );
                            }
                            if (targetHandIdx >= 0 && ['unit', 'spell'].includes(getGridCardKit(session.hand[targetHandIdx]?.cardId ?? '')?.role ?? '')) {
                              const handInstanceId = session.hand[targetHandIdx]?.instanceId;
                              if (handInstanceId) onPlace(handInstanceId, i);
                              setSelectedHandInstanceId(null);
                            }
                            return;
                          }
                          if (unit && session.phase === 'main' && !pending) {
                            void tapHaptic();
                            setSelectedCell(selectedCell === i ? null : i);
                          }
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={
                          unit
                            ? `格子 ${i + 1}，${unit.name}，攻击 ${unit.atk}，防御 ${unit.def}`
                            : `空格子 ${i + 1}${placingUnit ? '，可部署' : ''}`
                        }
                        accessibilityState={{
                          selected: isSelected,
                          disabled: !tacticalViewActive,
                        }}
                      >
                        {!unit ? (
                          <View style={styles.emptyWrap}>
                            <Text style={styles.cellEmpty}>{i + 1}</Text>
                            {placesLeft > 0 && !pending ? (
                              <Text style={styles.cellEmptyHint}>点击放置</Text>
                            ) : null}
                          </View>
                        ) : (
                          <Animated.View
                            entering={
                              enableMountAnimations
                                ? ZoomIn.duration(220).delay(i * 35)
                                : undefined
                            }
                            style={styles.cellInner}
                          >
                            <CardLinkEdges arrows={unit.arrows} activated={isMonsterActivated(session, i)} spentArrows={unit.spentArrows} emphasized={tacticalViewActive} />
                            <Text style={styles.cellName} numberOfLines={1}>
                              {unit.name}
                            </Text>
                            <Text style={styles.cellStats}>
                              {unit.atk}/{unit.def}
                            </Text>
                            <Text style={styles.cellUses}>
                              LINK {unit.chainUses ?? 0}/{unit.chainLimit ?? unit.arrows.length}
                            </Text>
                            {isLinkedCell ? (
                              <Text style={styles.cellLinkedBadge}>⚡连锁成立</Text>
                            ) : unit.chainedThisTurn ? (
                              <Text style={styles.cellUsed}>已连锁</Text>
                            ) : null}
                          </Animated.View>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
              {draggingHand != null ? (
                <Text style={styles.dragBanner}>
                  拖动至虚拟场地节点释放 · 松开取消
                </Text>
              ) : null}
                </Animated.View>
            </>

            {/* Quick Action Bar for Selected Grid Cell */}
            {tacticalViewActive && selectedCell != null &&
            session.grid[selectedCell] &&
            session.phase === 'main' &&
            !pending ? (
              <View style={[styles.quickBar, phoneLandscape && styles.quickBarPhone]}>
                <Text style={styles.quickTitle}>
                  选中: {session.grid[selectedCell]?.name}（格 {selectedCell + 1}）
                </Text>
                <View style={styles.quickBtns}>
                  <Pressable
                    style={styles.quickBtn}
                    onPress={() => {
                      void tapHaptic();
                      onRotate(selectedCell);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`旋转${session.grid[selectedCell]?.name ?? '选中格子'}`}
                    accessibilityHint="旋转选中格子的方向"
                    accessibilityState={{ busy: cameraBusy }}
                  >
                    <Text style={styles.quickBtnText}>旋转 ↻</Text>
                  </Pressable>
                  <Pressable
                    style={styles.quickBtnCancel}
                    onPress={() => setSelectedCell(null)}
                    accessibilityRole="button"
                    accessibilityLabel="取消选择格子"
                    accessibilityHint="清除当前选中的格子"
                    accessibilityState={{ busy: cameraBusy }}
                  >
                    <Text style={styles.quickBtnCancelText}>取消</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <View style={[styles.playerHp, Platform.OS === 'web' && styles.playerHpWeb, phoneLandscape && styles.playerHpPhone]}>
              <View style={styles.hpIconBadge}>
                <Ionicons name="heart" size={14} color="#c6e0e4" />
              </View>
              <View style={styles.playerHpVisual}>
                <Text style={styles.hpValue}>{session.playerLp}</Text>
                <Text style={styles.hpMax}>/ {session.playerLpMax}</Text>
              </View>
              {session.playerBlock > 0 ? (
                <View style={styles.blockBadge}>
                  <Ionicons name="shield" size={12} color="#e8d5a3" />
                  <Text style={styles.blockValue}>{session.playerBlock}</Text>
                </View>
              ) : null}
            </View>

            {pending ? (
              <Animated.View
                style={styles.chainBox}
              entering={enableMountAnimations ? FadeInDown.duration(360) : undefined}
              >
                <Text style={styles.chainTitle}>
                  连锁{' '}
                  {pending.links
                    .map((l) => `CL${l.depth}${l.linked ? '↑' : ''}`)
                    .join(' → ')}
                </Text>
                <Pressable
                  style={styles.passBtn}
                  onPress={() => {
                    void tapHaptic();
                    onPassChain();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="通过连锁"
                  accessibilityHint="跳过当前连锁并继续战斗"
                  accessibilityState={{ busy: cameraBusy }}
                >
                  <Text style={styles.passText}>通过连锁</Text>
                </Pressable>
              </Animated.View>
            ) : null}

            {canItems ? (
              <View style={styles.itemRow}>
                {healItems.map((row) => (
                  <Pressable
                    key={row.id}
                    style={styles.itemBtn}
                    onPress={() => {
                      void tapHaptic();
                      onUseItem(row.id);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`使用${row.def.name}`}
                    accessibilityHint={`使用 1 个${row.def.name}，剩余 ${row.qty} 个`}
                    accessibilityState={{ busy: cameraBusy }}
                  >
                    <Text style={styles.itemText}>
                      {row.def.name}×{row.qty}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {!pending && session.phase === 'main' && (session.itemsUsedThisTurn ?? 0) >= 1 ? (
              <Text style={styles.itemLimitHint}>本道具已使用 · 下回合恢复</Text>
            ) : null}

            {notice ? (
              <Animated.Text
                entering={enableMountAnimations ? FadeIn.duration(220) : undefined}
                style={styles.notice}
              >
                {notice}
              </Animated.Text>
            ) : null}
          </ScrollView>

          {contextLog.length > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={styles.contextFeedback}
              exiting={enableMountAnimations ? FadeOut.duration(300) : undefined}
            >
              {contextLog.map((line, i) => (
                <Animated.Text
                  key={`${line.turn}-${line.text}-${i}`}
                  entering={enableMountAnimations ? FadeInDown.duration(220) : undefined}
                  style={[styles.contextFeedbackLine, i === contextLog.length - 1 && styles.contextFeedbackLatest]}
                  numberOfLines={1}
                >
                  {line.text}
                </Animated.Text>
              ))}
            </Animated.View>
          ) : null}

          {wide || phoneLandscape ? (
            <View style={[styles.enemyRail, phoneLandscape && styles.enemyRailPhone]}>
              <View style={[styles.statusPanel, styles.enemyPanel, styles.statusPanelWide, phoneLandscape && styles.statusPanelPhone]}>
                <View style={styles.statusPanelTop}>
                  <View style={styles.statusIdentity}>
                    <View style={[styles.portrait, styles.enemyPortrait]}>
                      <Text style={styles.portraitText}>E</Text>
                    </View>
                    <View>
                      <Text style={styles.statusKicker}>ENEMY INTEL</Text>
                      <Text style={styles.statusName}>{session.enemyName}</Text>
                    </View>
                  </View>
                  <Text style={[styles.statusValue, styles.enemyValue]}>
                    {session.enemyHp}/{session.enemyMaxHp}
                  </Text>
                </View>
                <Text style={styles.statusLabel}>CORE INTEGRITY</Text>
                <ProgressBar
                  progress={enemyHpRatio}
                  color="#c58d87"
                  style={styles.paperMeter}
                />
                <View style={[styles.intentBox, intentDealsDamage(session.intent) && styles.intentUrgent]}>
                  <Text style={styles.intentLabel}>NEXT TURN FORECAST</Text>
                  <Text style={styles.intentValue}>
                    {formatIntent(session.intent, session.enemyAtkBonus)}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}
          </View>

          <View
            style={[
              styles.handDock,
              compact && styles.handDockCompact,
              phoneLandscape && styles.handDockPhone,
              handExpanded && styles.handDockExpanded,
              phoneLandscape && handTrayMinimized && styles.handDockMinimized,
              phoneLandscape && {
                height: landscapeHandHeight,
                right: landscapeActionReserve,
                paddingRight: 8,
                bottom: Math.max(0, insets.bottom),
              },
              Platform.OS === 'web' && !phoneLandscape && styles.handDockWeb,
            ]}
          >
          {handExpanded ? (
            <>
            <Pressable
              style={({ pressed }) => [styles.handCollapseButton, draggingHand != null && styles.controlDisabled, pressed && draggingHand == null && styles.pressed]}
              disabled={draggingHand != null}
              onPress={() => {
                void tapHaptic();
                setSelectedHandInstanceId(null);
                setHandExpanded(false);
              }}
              accessibilityRole="button"
              accessibilityLabel="收起手牌"
              accessibilityHint="折友牌组并返回手牌摘要"
              accessibilityState={{
                disabled: draggingHand != null,
                expanded: true,
                busy: cameraBusy,
              }}
            >
              <Ionicons name="chevron-down" size={15} color="#d8e5c2" />
              <Text style={styles.handCollapseText}>收起</Text>
            </Pressable>
            <View
              style={[styles.handTop, phoneLandscape && shortLandscape && styles.handTopShortLandscape]}
            >
              <View>
              <Text style={[styles.handSub, phoneLandscape && styles.handSubPhone]}>
                  手牌 {session.hand.length}/{session.rules.handLimit}
                  {selectedHand != null ? ` · 已选 #${selectedHand + 1}` : ''}
                </Text>
              </View>
            </View>
            <Text style={styles.handLabel}>
              手牌
              {selectedHand != null ? ` · 已选 #${selectedHand + 1}` : ''}
            </Text>
            <ScrollView
              style={[
                Platform.OS === 'web' && styles.handScrollWeb,
                phoneLandscape && styles.handScrollPhone,
                handTrayMinimized && styles.handScrollPhoneMinimized,
              ]}
              horizontal
              scrollEnabled={draggingHand == null}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[
                styles.handRow,
                Platform.OS === 'web' && styles.handRowWeb,
                phoneLandscape && shortLandscape && styles.handRowPhone,
                phoneLandscape && shortLandscape && styles.handRowShortLandscape,
                handTrayMinimized && styles.handRowMinimized,
                styles.handRowWithCollapse,
              ]}
            >
              {session.hand.map((handCard, i) => {
                const id = handCard.cardId;
                const card = getCard(id);
                const kit = getGridCardKit(id);
                const isUnit = kit?.role === 'unit';
                const canFollow =
                  pending?.followHandInstanceIds.includes(handCard.instanceId) === true;
                  const canOpenHand =
                    !pending &&
                    session.phase === 'main' &&
                    !!kit &&
                    kit.role !== 'field' &&
                    kit.role !== 'unit' &&
                    kit.canOpen;
                const selected = selectedHandInstanceId === handCard.instanceId;
                const cardReceding = handTrayMinimized && draggingHand !== i;
                const cardMinimized = handTrayMinimized && draggingHand !== i;
                const activeDragSource = handTrayMinimized && draggingHand === i;
                const entrance = getHandEntranceValue(handKey(handCard));
                return (
                  <RNAnimated.View
                    key={handKey(handCard)}
                    pointerEvents={draggingHand != null && draggingHand !== i ? 'none' : 'auto'}
                    style={[
                      styles.handCardSlot,
                      i > 0 && styles.handCardSlotOverlap,
                      cardReceding && styles.handCardReceding,
                      selected && styles.handCardSlotSelected,
                      { zIndex: selected ? 100 : i + 1 },
                      {
                        opacity: cardReceding ? RNAnimated.multiply(
                          entrance.interpolate({
                            inputRange: [0, 0.3, 1],
                            outputRange: [0, 0.9, 1],
                            extrapolate: 'clamp',
                          }),
                          handRecedeProgress.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 0.12],
                            extrapolate: 'clamp',
                          }),
                        ) : entrance.interpolate({
                          inputRange: [0, 0.3, 1],
                          outputRange: [0, 0.9, 1],
                          extrapolate: 'clamp',
                        }),
                        transform: [
                          { translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [42, 0] }) },
                          { scale: entrance.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0.88, 1.04, 1] }) },
                          ...(cardReceding ? [
                            { translateY: handRecedeProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 28], extrapolate: 'clamp' }) },
                            { scale: handRecedeProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.62], extrapolate: 'clamp' }) },
                          ] : []),
                        ],
                      },
                    ]}
                  >
                  <DraggableBattleCard
                    index={i}
                    linkDirections={isUnit ? kit!.arrows : []}
                    enabled={
                      (isUnit || kit?.role === 'spell' || kit?.role === 'field') &&
                      session.phase === 'main' &&
                      !pending &&
                      (selected || draggingHand === i)
                    }
                    priority={selected || draggingHand === i}
                    onDragStart={beginCardDrag}
                    onDragMove={updateCardDrag}
                    onDrop={endCardDrag}
                    onDragCancel={cancelCardDrag}
                  >
                  <Pressable
                    style={[
                      styles.handCard,
                      compact && styles.handCardCompact,
                      phoneLandscape && styles.handCardPhone,
                      phoneLandscape && shortLandscape && styles.handCardShortLandscape,
                      cardMinimized && styles.handCardShortLandscapeMinimized,
                      activeDragSource && styles.handCardDragSource,
                      { width: handCardW },
                       selected && styles.handSelected,
                       canFollow && styles.handFollow,
                       kit?.role === 'spell' && styles.handSpell,
                        kit?.role === 'field' && styles.handField,
                        {
                          transform: [
                            {
                              rotate:
                                phoneLandscape && shortLandscape
                                  ? '0deg'
                                  : `${draggingHand === i ? 0 : (i - (session.hand.length - 1) / 2) * 5}deg`,
                            },
                            {
                              translateY:
                                phoneLandscape && shortLandscape
                                  ? 0
                                  : draggingHand === i
                                    ? 0
                                    : Math.abs(i - (session.hand.length - 1) / 2) * 5,
                            },
                          ],
                        },
                     ]}
                    onPress={() => {
                      if (dropHandledRef.current) {
                        dropHandledRef.current = false;
                        return;
                      }
                      dragInstanceIdRef.current = null;
                      if (session.phase === 'discard') {
                        void tapHaptic();
                        onDiscard(handCard.instanceId);
                        return;
                      }
                      if (canFollow) {
                        void tapHaptic('medium');
                        onFollowHand(handCard.instanceId);
                        return;
                      }
                      if (kit?.role === 'field') {
                        void tapHaptic();
                        setSelectedHandInstanceId(selected ? null : handCard.instanceId);
                        return;
                      }
                      if (canOpenHand && kit?.role !== 'spell') {
                        void tapHaptic('medium');
                        onOpenHand(handCard.instanceId);
                        return;
                      }
                      if ((isUnit || kit?.role === 'spell') && session.phase === 'main' && !pending) {
                        void tapHaptic();
                        setSelectedHandInstanceId(selected ? null : handCard.instanceId);
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${kit?.name ?? id}，${card ? cardKindLabel(card.kind) : '未知卡牌'}`}
                    accessibilityState={{ selected }}
                  >
                    {isUnit ? <CardLinkEdges arrows={kit!.arrows} variant="hand" /> : null}
                    <View
                      style={[
                        styles.handTitleBar,
                        phoneLandscape && (shortLandscape || activeDragSource) && styles.handTitleBarShortLandscape,
                        cardMinimized && styles.handTitleBarMinimized,
                      ]}
                    >
                      <Text
                        style={[
                          styles.handName,
                          kit?.role === 'spell' && styles.handNameSpell,
                          kit?.role === 'field' && styles.handNameField,
                        ]}
                        numberOfLines={1}
                      >
                        {kit?.name ?? id}
                      </Text>
                      <View style={styles.handAttributeBadge}>
                        <Text style={styles.handAttributeText}>
                          {kit?.role === 'unit' ? 'MEMORY' : kit?.role === 'spell' ? 'ARCANA' : 'FIELD'}
                        </Text>
                      </View>
                    </View>
                    <View
                      style={[
                        styles.handTypeLine,
                        phoneLandscape && (shortLandscape || activeDragSource) && styles.handTypeLineShortLandscape,
                        cardMinimized && styles.handTypeLineMinimized,
                      ]}
                    >
                      <Text style={styles.handKind}>{card ? cardKindLabel(card.kind) : '?'}</Text>
                      <Text style={styles.handRarity}>{kit?.role === 'unit' ? 'CREATURE' : kit?.role === 'spell' ? 'TACTIC' : 'AURA'}</Text>
                    </View>
                    <View
                      style={[
                        styles.handArt,
                        kit?.role === 'spell' && styles.handArtSpell,
                        kit?.role === 'field' && styles.handArtField,
                        phoneLandscape && (shortLandscape || activeDragSource) && styles.handArtShortLandscape,
                        cardMinimized && styles.handArtMinimized,
                      ]}
                    >
                      <Text style={styles.handArtGlyph}>
                        {kit?.role === 'unit' ? '✦' : kit?.role === 'spell' ? '✧' : '◈'}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.handName,
                        kit?.role === 'spell' && styles.handNameSpell,
                        kit?.role === 'field' && styles.handNameField,
                        phoneLandscape && (shortLandscape || activeDragSource) && styles.handNameSecondaryShortLandscape,
                      ]}
                      numberOfLines={1}
                    >
                      {kit?.name ?? id}
                    </Text>
                    <Text
                      style={[
                        styles.handMeta,
                        kit?.role === 'spell' && styles.handMetaSpell,
                        kit?.role === 'field' && styles.handMetaField,
                        phoneLandscape && (shortLandscape || activeDragSource) && styles.handMetaShortLandscape,
                        cardMinimized && styles.handTextMinimized,
                      ]}
                      numberOfLines={1}
                    >
                      {isUnit ? `ATK ${kit!.atk}  ·  DEF ${kit!.def}  ·  LINK ${kit!.chainLimit ?? kit!.arrows.length}` : card && 'text' in card ? card.text : '—'}
                    </Text>
                    <View
                      style={[
                        styles.handStatsStrip,
                        phoneLandscape && shortLandscape && styles.handStatsStripShortLandscape,
                        (cardMinimized || activeDragSource) && styles.handTextMinimized,
                      ]}
                    >
                      <Text style={styles.handStat}><Text style={styles.handStatLabel}>ATK </Text>{isUnit ? kit!.atk : '—'}</Text>
                      <Text style={styles.handStat}><Text style={styles.handStatLabel}>DEF </Text>{isUnit ? kit!.def : '—'}</Text>
                      <Text style={styles.handStat}><Text style={styles.handStatLabel}>LINK </Text>{kit?.chainLimit ?? 0}</Text>
                    </View>
                    <Text
                      style={[
                        styles.handRules,
                        kit?.role === 'spell' && styles.handMetaSpell,
                        kit?.role === 'field' && styles.handMetaField,
                        phoneLandscape && shortLandscape && styles.handRulesShortLandscape,
                        (cardMinimized || activeDragSource) && styles.handTextMinimized,
                      ]}
                      numberOfLines={2}
                    >
                      {card && 'text' in card ? card.text : isUnit ? 'Chain unit - arrows open adjacent links.' : 'No additional rules.'}
                    </Text>
                    {isUnit && placesLeft > 0 && !pending ? (
                      <Text style={[styles.handHint, kit?.role === 'spell' && styles.handHintSpell, phoneLandscape && shortLandscape && styles.handHintShortLandscape, (cardMinimized || activeDragSource) && styles.handTextMinimized]}>
                        {selected ? '已选 · 拖动部署' : '点击后拖动'}
                      </Text>
                    ) : null}
                    {canOpenHand ? (
                      <Text style={[styles.handHint, phoneLandscape && shortLandscape && styles.handHintShortLandscape, (cardMinimized || activeDragSource) && styles.handTextMinimized]}>使用</Text>
                    ) : null}
                    {canFollow ? (
                      <Text style={[styles.handHint, phoneLandscape && shortLandscape && styles.handHintShortLandscape, (cardMinimized || activeDragSource) && styles.handTextMinimized]}>接连锁</Text>
                    ) : null}
                  </Pressable>
                  </DraggableBattleCard>
                  </RNAnimated.View>
                );
              })}
            </ScrollView>
            </>
          ) : (
            <Pressable
              style={({ pressed }) => [styles.handEntry, phoneLandscape && styles.handEntryPhone, pressed && styles.pressed]}
              onPress={() => {
                void tapHaptic();
                setHandExpanded(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`展开手牌，${session.hand.length} 张`}
              accessibilityHint="展开手牌以查看和操作卡牌"
              accessibilityState={{ expanded: false, busy: cameraBusy }}
            >
              <View style={styles.handEntryCopy}>
                <Text style={styles.handEntryKicker}>手牌</Text>
                <Text style={styles.handEntryCount}>{session.hand.length}/{session.rules.handLimit}</Text>
              </View>
              <View style={styles.handEntryActionLockup}>
                <Text style={styles.handEntryAction}>点击展开</Text>
                <Ionicons name="chevron-up" size={15} color="#d8e5c2" />
              </View>
            </Pressable>
          )}
          </View>

          {session.phase !== 'discard' && !pending ? (
            <Pressable
              style={[
                styles.advance,
                draggingHand != null && styles.controlDisabled,
                phoneLandscape && styles.advancePhone,
                phoneLandscape && {
                  bottom: Math.max(0, insets.bottom),
                  width: Math.min(150, landscapeActionReserve - 8),
                },
                Platform.OS === 'web' && !phoneLandscape && styles.advanceWeb,
              ]}
              disabled={draggingHand != null}
              onPress={() => {
                void tapHaptic(
                  session.phase === 'main' ? 'medium' : 'light',
                );
                onEndTurn();
              }}
              accessibilityRole="button"
              accessibilityLabel={`结束第 ${session.turn} 回合`}
              accessibilityHint="结束当前回合并执行战斗结算"
              accessibilityState={{
                disabled: draggingHand != null,
                busy: cameraBusy,
              }}
            >
              <View style={styles.advanceCopy}>
                <Text style={styles.advanceText}>结束回合</Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color="#e8d5a3" />
            </Pressable>
          ) : null}
        </Animated.View>
        <InventoryPanel
          visible={battleBagOpen}
          backpack={backpack}
          health={session.playerLp}
          stamina={stamina}
          notice={notice}
          canUseItem={canUseBattleItem}
          unavailableLabel={pending ? '连锁中不可用' : '战斗中不可用'}
          onUse={(itemId) => {
            void tapHaptic('medium');
            onUseItem(itemId);
          }}
          onClose={() => setBattleBagOpen(false)}
        />
        {cameraBusy ? (
          <View
            pointerEvents={draggingHand != null ? 'none' : 'auto'}
            style={styles.cameraInputBlocker}
            accessibilityRole="progressbar"
            accessibilityLabel="Camera moving"
          />
        ) : null}
      </RNAnimated.View>
      ) : null}
    </Portal>
  );
}

const styles = StyleSheet.create({
  // Keep the first-person GL camera visible beneath the battle layer. The
  // Portal still owns input, so the exploration camera is visual-only here.
  backdrop: {
    flex: 1,
    backgroundColor: '#2e2b25',
    paddingHorizontal: 10,
  },
  arenaLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
  },
  // Keep the shared 3x3 stage above the bottom hand tray on short landscape
  // screens. The tray remains interactive and the arena never renders under it.
  arenaLayerPhone: {
    bottom: 112,
  },
  cameraInputBlocker: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
    backgroundColor: 'transparent',
  },
  sheet: {
    zIndex: 1,
    flex: 1,
    backgroundColor: 'transparent',
    borderRadius: 0,
    borderWidth: 0,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 8,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 18,
    elevation: 10,
  },
  sheetCompact: {
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
    borderRadius: 12,
  },
  sheetPhoneLandscape: {
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 6,
    borderRadius: 12,
  },
  header: { marginBottom: 2, gap: 2 },
  headerCompact: {
    marginBottom: 5,
    gap: 2,
  },
  headerPhoneLandscape: {
    position: 'absolute',
    zIndex: 8,
    top: 0,
    left: 0,
    width: '48%',
    maxWidth: 390,
    marginBottom: 0,
    gap: 4,
  },
  phoneHidden: {
    display: 'none',
  },
  titleLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
    backgroundColor: '#b7c89a',
    shadowColor: '#b7c89a',
    shadowOpacity: 0.8,
    shadowRadius: 5,
  },
  commandStrip: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 1320,
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(32,30,29,0.12)',
    backgroundColor: 'rgba(245,234,216,0.92)',
    shadowColor: '#14120f',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 3,
  },
  commandStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  commandLabel: {
    color: 'rgba(32,30,29,0.52)',
    fontSize: 9,
    fontWeight: '700',
  },
  commandValue: {
    color: '#201e1d',
    fontSize: 11,
    fontFamily: 'monospace',
    fontWeight: '800',
  },
  commandDivider: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(32,30,29,0.16)',
  },
  battleLayout: {
    flex: 1,
    minHeight: 0,
  },
  battleLayoutWide: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 0,
  },
  battleLayoutPhone: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 0,
  },
  statusRail: {
    display: 'none',
    gap: 8,
    marginBottom: 8,
    flexShrink: 0,
  },
  statusRailCompact: {
    gap: 4,
    marginBottom: 4,
  },
  statusRailWide: {
    width: 190,
    flexDirection: 'column',
    justifyContent: 'flex-start',
  },
  statusRailPhone: {
    width: 146,
    gap: 0,
    marginBottom: 0,
  },
  statusPanel: {
    flex: 0,
    minWidth: 0,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(225,234,235,0.18)',
    backgroundColor: 'rgba(24,29,33,0.92)',
    padding: 11,
    gap: 5,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 2,
  },
  statusPanelWide: {
    flex: 1,
    minHeight: 106,
  },
  statusPanelPhone: {
    padding: 7,
    borderRadius: 9,
    gap: 4,
    minHeight: 0,
  },
  enemyPanel: {
    borderColor: 'rgba(197,141,135,0.4)',
    backgroundColor: 'rgba(42,25,28,0.9)',
  },
  wideHidden: {
    display: 'none',
  },
  enemyRail: {
    display: 'none',
    width: 220,
    gap: 8,
  },
  enemyRailPhone: {
    width: 146,
    gap: 0,
  },
  statusPanelTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  portrait: {
    width: 34,
    height: 34,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  playerPortrait: {
    backgroundColor: 'rgba(157,191,201,0.2)',
    borderColor: 'rgba(198,224,228,0.65)',
  },
  enemyPortrait: {
    backgroundColor: 'rgba(197,141,135,0.2)',
    borderColor: 'rgba(197,141,135,0.7)',
  },
  portraitText: {
    color: '#eef3f3',
    fontSize: 18,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  statusKicker: {
    color: '#9aa8ad',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
  },
  statusName: {
    color: '#eef3f3',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  statusValue: {
    color: '#eef3f3',
    fontSize: 12,
    fontFamily: 'monospace',
    fontWeight: '700',
  },
  enemyValue: {
    color: '#dfb0aa',
  },
  statusLabel: {
    color: '#9aa8ad',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  statusLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  meter: {
    height: 6,
    overflow: 'hidden',
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(224,234,234,0.15)',
    backgroundColor: 'rgba(5,8,10,0.7)',
  },
  meterSmall: {
    height: 4,
    overflow: 'hidden',
    borderRadius: 99,
    backgroundColor: 'rgba(5,8,10,0.7)',
  },
  meterFill: {
    height: '100%',
    borderRadius: 99,
  },
  meterPlayer: {
    backgroundColor: '#c6e0e4',
  },
  meterEnemy: {
    backgroundColor: '#c58d87',
  },
  meterEnergy: {
    backgroundColor: '#b7c89a',
  },
  paperMeter: {
    height: 6,
    borderRadius: 99,
    backgroundColor: 'rgba(5,8,10,0.7)',
  },
  paperMeterSmall: {
    height: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(5,8,10,0.7)',
  },
  statusInline: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusMeta: {
    display: 'none',
    color: '#c4ced0',
    fontSize: 10,
    fontFamily: 'monospace',
  },
  statLabel: {
    color: '#eef3f3',
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '700',
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  energyPill: {
    borderColor: 'rgba(183,200,154,0.32)',
    backgroundColor: 'rgba(183,200,154,0.09)',
  },
  linkPill: {
    borderColor: 'rgba(232,213,163,0.32)',
    backgroundColor: 'rgba(232,213,163,0.09)',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: { color: 'rgba(238,243,243,0.84)', fontSize: 15, fontWeight: '600' },
  phaseChip: {
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderColor: 'transparent',
  },
  turnPhase: {
    color: '#f5ead8',
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  battleBagButton: {
    minWidth: 34,
    height: 28,
    paddingHorizontal: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(244,232,215,0.32)',
    backgroundColor: 'rgba(162,106,61,0.78)',
  },
  battleBagCount: {
    color: '#f4e8d7',
    fontFamily: 'monospace',
    fontSize: 10,
    fontWeight: '700',
  },
  rules: { color: colors.inkMuted, fontSize: 11 },
  hint: { color: colors.inkMuted, fontSize: 11 },
  fieldStatus: {
    color: '#8fba9a',
    fontSize: 10,
    fontWeight: '700',
  },
  fieldStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fieldSlot: { flexDirection: 'row', alignItems: 'center', minHeight: 28, paddingHorizontal: 8, borderRadius: 7, borderWidth: 1, gap: 7 },
  fieldSlotFilled: { borderColor: 'rgba(143,186,154,0.38)', backgroundColor: 'rgba(58,79,61,0.42)' },
  fieldSlotEmpty: { borderColor: 'rgba(183,200,154,0.3)', backgroundColor: 'rgba(35,45,39,0.72)' },
  fieldSlotHidden: { display: 'none' },
  fieldSlotActive: { borderColor: '#d4e6a8', backgroundColor: 'rgba(112,139,79,0.58)' },
  fieldSlotInvalid: { borderColor: '#c58d87', backgroundColor: 'rgba(93,48,47,0.5)' },
  fieldSlotLabel: { color: '#c4ced0', fontSize: 9, fontWeight: '700' },
  fieldDropHint: { color: '#e5a39a', fontSize: 9, fontWeight: '700' },
  fieldClearButton: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5, borderWidth: 1, borderColor: 'rgba(245,234,216,0.22)' },
  fieldClearText: { color: '#c4ced0', fontSize: 9, fontWeight: '700' },
  board: { flex: 1, minHeight: 0 },
  boardCompact: {
    marginTop: 0,
  },
  boardPhone: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    marginTop: 0,
  },
  boardContent: {
    paddingBottom: 8,
    gap: 6,
    alignItems: 'center',
  },
  boardContentPhone: {
    flexGrow: 1,
    position: 'relative',
    paddingTop: 0,
    paddingBottom: 0,
    gap: 2,
    alignItems: 'center',
  },
  intentBox: {
    marginTop: 4,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.2)',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  intentUrgent: {
    borderColor: 'rgba(201,120,120,0.7)',
    backgroundColor: 'rgba(201,120,120,0.12)',
  },
  intentLabel: { color: colors.inkMuted, fontSize: 10 },
  intentValue: { color: '#e8a0a0', fontSize: 14, fontWeight: '700' },
  gridWrap: {
    position: 'relative',
    alignItems: 'center',
    gap: 6,
    marginTop: 0,
    padding: 0,
    borderRadius: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  gridWrapPhone: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    marginTop: 0,
    marginLeft: 0,
    padding: 0,
    borderRadius: 0,
    gap: 0,
  },
  gridWrapArena: {
    minHeight: 0,
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  gridRow: { flexDirection: 'row', gap: 6 },
  cell: {
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(245,245,245,0.2)',
    backgroundColor: 'rgba(0,0,0,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  // The logical 3×3 hit surface remains for placement resolution, while the
  // Visible nodes are rendered by BattleArenaStage over the shared arena.
  cellArena: {
    opacity: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  cellFilled: {
    borderStyle: 'solid',
    borderColor: 'rgba(232,213,163,0.45)',
    backgroundColor: 'rgba(27,34,38,0.96)',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 5,
  },
  cellLinked: {
    borderColor: '#e8d5a3',
    borderWidth: 2,
    shadowColor: '#e8d5a3',
    shadowOpacity: 0.5,
    shadowRadius: 6,
    backgroundColor: 'rgba(232,213,163,0.12)',
  },
  cellSelected: {
    borderColor: '#9dcea8',
    borderWidth: 2.5,
  },
  cellFollow: {
    borderColor: 'rgba(122,158,201,0.9)',
    borderStyle: 'solid',
  },
  cellDragOver: {
    borderColor: '#c6e0e4',
    borderWidth: 2.5,
    backgroundColor: 'rgba(198,224,228,0.18)',
    shadowColor: '#c6e0e4',
    shadowOpacity: 0.6,
    shadowRadius: 8,
  },
  cellPlace: {
    borderColor: 'rgba(157,206,168,0.7)',
  },
  emptyWrap: { alignItems: 'center', justifyContent: 'center' },
  cellEmpty: { color: 'rgba(245,245,245,0.25)', fontWeight: '700' },
  cellEmptyHint: { color: 'rgba(157,206,168,0.6)', fontSize: 9, marginTop: 2 },
  cellInner: { flex: 1, width: '100%', justifyContent: 'space-between' },
  cellName: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  cellStats: {
    color: colors.inkMuted,
    fontSize: 10,
    fontFamily: 'monospace',
    textAlign: 'center',
  },
  cellUses: {
    color: '#b7c89a',
    fontSize: 8,
    fontFamily: 'monospace',
    textAlign: 'center',
    letterSpacing: 0.4,
  },
  dragBanner: {
    color: '#d8e5c2',
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 2,
  },
  cellLinkedBadge: {
    color: '#e8d5a3',
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'center',
  },
  cellUsed: {
    color: colors.inkMuted,
    fontSize: 9,
    textAlign: 'center',
  },
  quickBar: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(232,213,163,0.3)',
    backgroundColor: 'rgba(28,24,18,0.9)',
    padding: 8,
    gap: 6,
  },
  quickBarPhone: {
    position: 'absolute',
    zIndex: 7,
    left: 0,
    top: '34%',
    width: 190,
    padding: 7,
  },
  quickTitle: { color: '#e8d5a3', fontSize: 11, fontWeight: '700' },
  quickBtns: { flexDirection: 'row', gap: 8 },
  quickBtn: {
    flex: 1,
    minWidth: 44,
    minHeight: 44,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(245,245,245,0.1)',
    alignItems: 'center',
  },
  quickBtnText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  quickBtnPrimary: { backgroundColor: 'rgba(232,213,163,0.3)' },
  quickBtnPrimaryText: { color: '#e8d5a3', fontSize: 12, fontWeight: '700' },
  quickBtnCancel: { minWidth: 44, minHeight: 44, paddingHorizontal: 12, paddingVertical: 6, justifyContent: 'center' },
  quickBtnCancelText: { color: colors.inkMuted, fontSize: 11 },
  playerHp: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(32,30,29,0.12)',
    backgroundColor: 'rgba(245,234,216,0.94)',
    shadowColor: '#14120f',
    shadowOpacity: 0.24,
    shadowRadius: 10,
    elevation: 3,
  },
  playerHpPhone: {
    position: 'absolute',
    zIndex: 7,
    left: 0,
    bottom: 4,
    width: 146,
    marginTop: 0,
  },
  // Desktop Web keeps player HP in a quiet edge cluster so the tactical board
  // and lower-middle hand remain readable at wide widths.
  playerHpWeb: {
    position: 'absolute',
    zIndex: 6,
    left: 18,
    top: 18,
    marginTop: 0,
  },
  hpIconBadge: {
    width: 25,
    height: 25,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(198,224,228,0.12)',
  },
  playerHpVisual: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginLeft: 7,
  },
  hpValue: {
    color: '#201e1d',
    fontSize: 16,
    fontFamily: 'monospace',
    fontWeight: '800',
  },
  hpMax: {
    color: 'rgba(32,30,29,0.45)',
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '700',
  },
  blockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 'auto',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(86,99,63,0.35)',
    backgroundColor: '#e1eecc',
  },
  blockValue: {
    color: '#56633f',
    fontSize: 11,
    fontFamily: 'monospace',
    fontWeight: '800',
  },
  chainBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(122,138,94,0.5)',
    backgroundColor: 'rgba(225,238,204,0.9)',
    padding: 11,
    gap: 8,
    shadowColor: '#7a8a5e',
    shadowOpacity: 0.18,
    shadowRadius: 10,
  },
  chainTitle: { color: '#3d472b', fontSize: 13, fontWeight: '700' },
  passBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#7a8a5e',
  },
  passText: { color: '#f0fae1', fontWeight: '700' },
  itemRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  itemBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(157,206,168,0.4)',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  itemText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  itemLimitHint: { color: colors.inkMuted, fontSize: 10, textAlign: 'center', paddingVertical: 4 },
  logToggle: { color: colors.inkMuted, fontSize: 11, paddingVertical: 4 },
  logBox: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.1)',
    backgroundColor: 'rgba(0,0,0,0.35)',
    padding: 8,
    gap: 3,
  },
  logLine: { color: colors.inkMuted, fontSize: 11 },
  notice: { color: '#e8a0a0', fontSize: 12 },
  handDock: {
    // The arena must remain visible between and behind cards; only the cards
    // themselves provide a readable surface.
    paddingTop: 6,
    marginTop: 4,
    backgroundColor: 'transparent',
  },
  handDockExpanded: {
    marginTop: 4,
    paddingTop: 4,
    paddingHorizontal: 4,
    paddingBottom: 2,
    borderTopWidth: 0,
    borderRadius: 0,
    backgroundColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  enemyFocus: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 392,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(32,30,29,0.12)',
    backgroundColor: 'rgba(245,234,216,0.94)',
    marginTop: 20,
    marginBottom: 4,
    shadowColor: '#14120f',
    shadowOpacity: 0.34,
    shadowRadius: 16,
    elevation: 5,
  },
  enemyFocusPhone: {
    position: 'absolute',
    zIndex: 8,
    top: 0,
    right: 0,
    width: '42%',
    maxWidth: 300,
    paddingVertical: 5,
    paddingHorizontal: 10,
    gap: 8,
    borderRadius: 10,
  },
  enemyFocusIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 120,
  },
  enemyFocusKicker: {
    color: '#d9a7a2',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  enemyFocusName: {
    color: '#201e1d',
    fontSize: 16,
    fontFamily: 'Georgia',
    fontWeight: '800',
    maxWidth: 150,
  },
  enemyFocusStats: {
    flex: 1,
    maxWidth: 260,
    minWidth: 120,
  },
  enemyFocusHp: {
    color: 'rgba(32,30,29,0.62)',
    fontSize: 12,
    fontFamily: 'monospace',
    textAlign: 'right',
  },
  enemyFocusMeter: {
    height: 3,
    borderRadius: 99,
    backgroundColor: '#dcd3c4',
  },
  enemyFocusIntent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#8c491a',
  },
  intentLabelLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  enemyFocusIntentLabel: {
    color: 'rgba(255,242,235,0.74)',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  enemyFocusIntentValue: {
    color: '#fff2eb',
    fontSize: 11,
    fontWeight: '800',
  },
  chainPreviewPanel: {
    position: 'absolute',
    zIndex: 6,
    top: 92,
    right: 24,
    width: 196,
    padding: 16,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(32,30,29,0.12)',
    backgroundColor: 'rgba(245,234,216,0.94)',
    shadowColor: '#14120f',
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 5,
  },
  chainPreviewPanelPhone: {
    top: 86,
    right: 8,
    width: 148,
    padding: 10,
    borderRadius: 20,
  },
  chainPreviewKicker: {
    color: 'rgba(32,30,29,0.52)',
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '700',
    letterSpacing: 1,
  },
  chainPreviewHeadline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
    marginTop: 8,
    marginBottom: 10,
  },
  chainPreviewTier: {
    color: '#56633f',
    fontSize: 23,
    fontFamily: 'Georgia',
    fontWeight: '700',
  },
  chainPreviewMultiplier: {
    color: '#3d472b',
    fontSize: 12,
    fontWeight: '700',
  },
  chainPreviewMultiplierButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(122,138,94,0.12)',
  },
  multiplierDetailsPanel: {
    gap: 5,
    padding: 7,
    marginTop: -2,
    marginBottom: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(32,30,29,0.06)',
  },
  multiplierDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  multiplierDetailIndex: {
    width: 16,
    color: '#56633f',
    fontSize: 10,
    fontWeight: '800',
  },
  multiplierDetailName: {
    flex: 1,
    color: '#201e1d',
    fontSize: 10,
  },
  multiplierDetailValue: {
    color: '#8c491a',
    fontSize: 10,
    fontWeight: '800',
  },
  chainPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 6,
  },
  chainPreviewIndex: {
    width: 19,
    height: 19,
    borderRadius: 99,
    backgroundColor: '#7a8a5e',
    color: '#f0fae1',
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 19,
  },
  chainPreviewName: {
    flex: 1,
    color: '#201e1d',
    fontSize: 10,
    fontWeight: '700',
  },
  chainPreviewArrow: {
    color: '#8c491a',
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '700',
  },
  chainPreviewEmpty: {
    color: 'rgba(32,30,29,0.56)',
    fontSize: 10,
    lineHeight: 14,
  },
  chainPreviewDamage: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(32,30,29,0.14)',
  },
  chainPreviewDamageLabel: {
    color: 'rgba(32,30,29,0.55)',
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '700',
  },
  chainPreviewDamageValue: {
    color: '#8c491a',
    fontSize: 20,
    fontFamily: 'Georgia',
    fontWeight: '700',
  },
  handDockCompact: {
    paddingTop: 6,
    marginTop: 2,
  },
  handDockPhone: {
    position: 'absolute',
    zIndex: 9,
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 4,
    paddingBottom: 4,
    marginTop: 0,
    overflow: 'visible',
  },
  handDockMinimized: {
    paddingTop: 2,
    paddingBottom: 2,
  },
  handDockWeb: {
    position: 'absolute',
    zIndex: 12,
    left: 12,
    right: 12,
    bottom: 18,
    width: 'auto',
    maxWidth: 780,
    marginTop: 0,
    paddingTop: 4,
    paddingHorizontal: 4,
    paddingBottom: 2,
    borderRadius: 0,
    borderWidth: 0,
    borderColor: 'transparent',
    backgroundColor: 'transparent',
  },
  handTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 7,
    backgroundColor: 'transparent',
  },
  handTopShortLandscape: {
    height: 0,
    marginBottom: 0,
    opacity: 0,
    overflow: 'hidden',
  },
  handEntry: {
    alignSelf: 'center',
    minWidth: 44,
    width: '100%',
    maxWidth: 280,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(198,224,228,0.42)',
    backgroundColor: 'rgba(10,13,16,0.62)',
  },
  handEntryPhone: {
    minHeight: 44,
    maxWidth: 340,
    borderColor: 'rgba(198,224,228,0.58)',
    backgroundColor: 'rgba(10,13,16,0.82)',
  },
  handEntryCopy: {
    gap: 2,
  },
  handEntryKicker: {
    color: '#aebfc3',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  handEntryCount: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  handEntryAction: {
    color: '#d8e5c2',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  handEntryActionLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  handCollapseButton: {
    minWidth: 44,
    minHeight: 44,
    position: 'absolute',
    zIndex: 120,
    top: 2,
    right: 4,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(198,224,228,0.32)',
    backgroundColor: 'rgba(10,13,16,0.84)',
  },
  handCollapseText: {
    color: '#d8e5c2',
    fontSize: 10,
    fontWeight: '800',
  },
  handTitle: {
    color: '#aebfc3',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  handSub: {
    color: 'rgba(255,242,235,0.82)',
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 2,
    textShadowColor: 'rgba(20,18,15,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  handSubPhone: {
    fontSize: 10,
    marginTop: 0,
  },
  handCount: {
    color: '#c6e0e4',
    fontSize: 22,
    fontFamily: undefined,
    fontWeight: '700',
  },
  handLabel: { display: 'none', color: colors.inkMuted, fontSize: 11, marginBottom: 6 },
  handRow: {
    gap: 6,
    paddingTop: 4,
    paddingHorizontal: 2,
    paddingBottom: 8,
    paddingRight: 24,
    alignItems: 'flex-end',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  handRowWithCollapse: {
    paddingRight: 50,
  },
  handScrollWeb: {
    width: '100%',
  },
  handScrollPhone: {
    flex: 1,
    minHeight: 0,
  },
  handScrollPhoneMinimized: {
    marginTop: 0,
  },
  handRowWeb: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingRight: 28,
  },
  handRowPhone: {
    paddingRight: 8,
  },
  handRowShortLandscape: {
    // CardLinkEdges deliberately extends 7px beyond the card at N/S. Keep
    // those markers inside the horizontal ScrollView's visible cross-axis.
    paddingTop: 8,
    paddingBottom: 8,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  handRowMinimized: {
    // The compact card is 94px high; keep its 7px link markers inside the
    // horizontal ScrollView without exceeding the 120px drag tray.
    paddingTop: 8,
    paddingBottom: 8,
  },
  handCardSlot: {
    position: 'relative',
  },
  handCardDim: {
    opacity: 0.52,
  },
  handCardReceding: {
    zIndex: 0,
  },
  controlDisabled: {
    opacity: 0.42,
  },
  handCardSlotOverlap: {
    marginLeft: -22,
  },
  handCardSlotSelected: {
    marginLeft: 0,
    marginRight: 4,
  },
  handCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(32,30,29,0.24)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,242,235,0.8)',
    padding: 9,
    backgroundColor: '#fff2eb',
    minHeight: 190,
    shadowColor: '#14120f',
    shadowOpacity: 0.32,
    shadowRadius: 12,
    elevation: 4,
  },
  handCardCompact: {
    minHeight: 168,
    padding: 7,
  },
  handCardPhone: {
    minHeight: 156,
    padding: 7,
    borderRadius: 9,
  },
  handCardShortLandscape: {
    height: 150,
    minHeight: 0,
    padding: 6,
    borderRadius: 9,
    // The hand link markers intentionally render outside the card edge.
    overflow: 'visible',
  },
  handCardShortLandscapeMinimized: {
    height: 94,
    minHeight: 0,
    padding: 5,
    borderRadius: 8,
  },
  handCardDragSource: {
    height: 118,
    minHeight: 0,
    padding: 5,
    borderRadius: 9,
  },
  handSelected: {
    zIndex: 50,
    borderColor: '#f6a06b',
    borderWidth: 1.5,
    borderTopWidth: 1,
    transform: [{ translateY: -3 }, { scale: 1.025 }],
    backgroundColor: '#fff2eb',
    shadowColor: '#c67139',
    shadowOpacity: 0.42,
    shadowRadius: 10,
    elevation: 5,
  },
  handFollow: {
    borderColor: '#7a8a5e',
    borderWidth: 1.5,
    borderTopWidth: 3,
    shadowColor: '#7a8a5e',
    shadowOpacity: 0.28,
    shadowRadius: 8,
  },
  handSpell: {
    borderColor: '#8c491a',
    borderTopColor: '#c67139',
    backgroundColor: '#8c491a',
  },
  handField: {
    borderColor: '#7a8a5e',
    borderTopColor: '#aebf92',
    backgroundColor: '#e1eecc',
  },
  handHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  handTitleBar: {
    minHeight: 27,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(140,73,26,0.28)',
    backgroundColor: 'rgba(255,242,235,0.64)',
  },
  handTitleBarShortLandscape: {
    minHeight: 22,
    paddingHorizontal: 5,
    paddingVertical: 2,
    gap: 3,
  },
  handTitleBarMinimized: {
    minHeight: 20,
    paddingVertical: 1,
  },
  handAttributeBadge: {
    flexShrink: 0,
    paddingHorizontal: 5,
    paddingVertical: 3,
    borderRadius: 99,
    backgroundColor: '#7a8a5e',
  },
  handAttributeText: {
    color: '#f0fae1',
    fontSize: 7,
    fontFamily: 'monospace',
    fontWeight: '900',
    letterSpacing: 0.45,
  },
  handTypeLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 3,
    paddingHorizontal: 2,
  },
  handTypeLineShortLandscape: {
    marginTop: 1,
    paddingHorizontal: 1,
  },
  handTypeLineMinimized: {
    marginTop: 0,
  },
  handKind: { color: 'rgba(32,30,29,0.52)', fontSize: 9, fontFamily: 'monospace', fontWeight: '700' },
  handRarity: {
    color: '#8c491a',
    fontSize: 7,
    fontFamily: 'monospace',
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  /** Reserved art window: can later be replaced by per-card illustration assets. */
  handArt: {
    height: 62,
    marginTop: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(140,73,26,0.30)',
    backgroundColor: '#e7c9ad',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  handArtShortLandscape: {
    height: 38,
    marginTop: 3,
    borderRadius: 6,
  },
  handArtMinimized: {
    height: 30,
    marginTop: 2,
  },
  handArtSpell: { borderColor: 'rgba(255,198,165,0.42)', backgroundColor: '#a04f28' },
  handArtField: { borderColor: 'rgba(61,71,43,0.38)', backgroundColor: '#bacb97' },
  handArtGlyph: { color: 'rgba(32,30,29,0.72)', fontSize: 21, fontWeight: '700' },
  handName: {
    color: '#201e1d',
    fontSize: 12,
    fontFamily: 'Georgia',
    fontWeight: '700',
    marginTop: 2,
  },
  handNameSecondaryShortLandscape: {
    display: 'none',
  },
  handNameSpell: { color: '#fff2eb' },
  handNameField: { color: '#3d472b' },
  handMeta: { color: 'rgba(32,30,29,0.58)', fontSize: 10, marginTop: 2 },
  handMetaShortLandscape: {
    fontSize: 8,
    lineHeight: 10,
    marginTop: 1,
  },
  handMetaSpell: { color: 'rgba(255,242,235,0.74)' },
  handMetaField: { color: 'rgba(61,71,43,0.72)' },
  handStatsStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(32,30,29,0.18)',
    backgroundColor: 'rgba(232,213,163,0.22)',
  },
  handStatsStripShortLandscape: {
    marginTop: 3,
    paddingHorizontal: 4,
    paddingVertical: 3,
  },
  handStat: {
    color: '#201e1d',
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '800',
  },
  handStatLabel: {
    color: 'rgba(32,30,29,0.55)',
    fontSize: 7,
    fontWeight: '900',
  },
  handRules: {
    minHeight: 27,
    color: 'rgba(32,30,29,0.68)',
    fontSize: 9,
    lineHeight: 13,
    marginTop: 5,
  },
  handRulesShortLandscape: {
    minHeight: 0,
    height: 20,
    fontSize: 8,
    lineHeight: 10,
    marginTop: 3,
    overflow: 'hidden',
  },
  handTextMinimized: {
    display: 'none',
  },
  handHint: {
    color: '#8c491a',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 6,
  },
  handHintShortLandscape: {
    display: 'none',
  },
  handHintSpell: { color: '#ffc6a5' },
  advance: {
    minWidth: 44,
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginTop: 10,
    borderRadius: 999,
    borderWidth: 0,
    borderColor: 'transparent',
    backgroundColor: '#c67139',
    paddingVertical: 13,
    alignItems: 'center',
    shadowColor: '#14120f',
    shadowOpacity: 0.36,
    shadowRadius: 12,
    elevation: 4,
  },
  advancePhone: {
    position: 'absolute',
    zIndex: 10,
    right: 0,
    bottom: 0,
    width: 150,
    marginTop: 4,
    minHeight: 44,
    paddingVertical: 6,
    borderRadius: 9,
  },
  advanceWeb: {
    position: 'absolute',
    zIndex: 13,
    right: 18,
    bottom: 18,
    width: 220,
    marginTop: 0,
    minHeight: 44,
    paddingVertical: 8,
    borderRadius: 10,
  },
  advanceCopy: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  advanceKicker: {
    color: 'rgba(232,213,163,0.58)',
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  advanceText: { color: '#fff2eb', fontSize: 16, fontFamily: 'Georgia', fontWeight: '700' },
  placementQuiet: {
    opacity: 0.48,
  },
  contextFeedback: {
    position: 'absolute',
    left: 16,
    bottom: 68,
    maxWidth: 260,
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(198,224,228,0.22)',
  },
  contextFeedbackLine: {
    color: 'rgba(238,243,243,0.62)',
    fontSize: 10,
  },
  contextFeedbackLatest: {
    color: 'rgba(238,243,243,0.86)',
  },
  pressed: { opacity: 0.85 },
});
