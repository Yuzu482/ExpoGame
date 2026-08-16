import { useEffect, useMemo, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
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
  formatIntent,
  getGridCardKit,
  intentDealsDamage,
  neighborCell,
  phaseLabel,
  type GridDuelSession,
  type GridLogLine,
} from '../game/battle/grid';
import { cardKindLabel, getCard } from '../game/cards/registry';
import { stackBackpack } from '../game/items/defs';
import { colors } from '../theme/colors';
import { triggerHaptic } from '../platform/haptics';
import { isPhoneLandscapeViewport } from '../platform/mobileLayout';
import {
  BattleArenaStage,
  type BattleArenaFrame,
} from '../components/BattleArenaStage';
import { DraggableBattleCard } from '../components/DraggableBattleCard';

type Props = {
  visible: boolean;
  session: GridDuelSession;
  backpack: string[];
  notice?: string | null;
  onPlace: (handIndex: number, cell: number) => void;
  onRotate: (cell: number) => void;
  onOpenHand: (handIndex: number) => void;
  onFollowHand: (handIndex: number) => void;
  onFollowCell: (cell: number) => void;
  onPassChain: () => void;
  onEndTurn: () => void;
  onDiscard: (handIndex: number) => void;
  onUseItem: (itemId: string) => void;
};

async function tapHaptic(kind: 'light' | 'medium' = 'light') {
  try {
    await triggerHaptic(kind);
  } catch {
    // web / unsupported
  }
}

function handKey(hand: string[], index: number, id: string): string {
  const dup = hand.slice(0, index).filter((x) => x === id).length;
  return `${id}#${dup}`;
}

export function GridDuelPanel({
  visible,
  session,
  backpack,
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
}: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [selectedHand, setSelectedHand] = useState<number | null>(null);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [draggingHand, setDraggingHand] = useState<number | null>(null);
  const [dragOverCell, setDragOverCell] = useState<number | null>(null);
  const [contextLog, setContextLog] = useState<GridLogLine[]>([]);
  // Master Duel-style hand: always visible in the bottom tray. The hand is
  // no longer a modal drawer that must be opened before interacting.
  const [handExpanded] = useState(true);
  const [arenaCell, setArenaCell] = useState<number | null>(null);
  const [cameraBusy, setCameraBusy] = useState(false);
  const dragIndexRef = useRef<number | null>(null);
  const dropHandledRef = useRef(false);
  const gridRef = useRef<View | null>(null);
  const gridFrameRef = useRef({ x: 0, y: 0, width: 0, height: 0 });

  const compact = height < 740 || width < 380;
  const wide = width >= 900;
  // iPhone 17 Pro Max landscape is a wide, short viewport. Use the aspect
  // ratio so iOS display scaling and other modern phones behave consistently.
  const phoneLandscape = isPhoneLandscapeViewport(width, height);
  // iOS can crash when Reanimated layout builders mount in the same frame as
  // the GL encounter transition. Keep the battle surface stable there while
  // retaining the interaction animations on web and Android.
  const enableMountAnimations = Platform.OS !== 'ios';
  const cellSize = phoneLandscape
    ? Math.min(76, Math.max(52, Math.floor((height - 178) / 3)))
    : Math.min(wide ? 124 : 104, Math.max(68, Math.floor((width - 96) / 3)));
  const handCardW = phoneLandscape
    ? Math.min(94, Math.max(68, Math.floor((width - 180) / 6)))
    : Math.min(108, Math.max(84, Math.floor((width - 48) / 4.2)));
  const gridGap = 6;
  // The hit surface has no visual padding. The visible arena's map canvas
  // uses the same 3x3 content box, so both coordinate systems share origin.
  const gridPadding = 0;
  const gridHitSize = cellSize * 3 + gridGap * 2;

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
    healItems.length > 0;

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
    dragIndexRef.current = index;
    setDraggingHand(index);
    setSelectedHand(index);
    setSelectedCell(null);
    setDragOverCell(null);
    setArenaCell(null);
    void tapHaptic('medium');
  };

  const updateCardDrag = (index: number, x: number, y: number) => {
    if (dragIndexRef.current !== index) return;
    const cell = resolveDragCell(x, y);
    setDragOverCell(cell);
    setArenaCell(cell);
  };

  const endCardDrag = (index: number, x: number, y: number) => {
    if (dragIndexRef.current !== index) return;
    const cell = resolveDragCell(x, y);
    const canDrop =
      session.phase === 'main' &&
      !pending &&
      placesLeft > 0 &&
      cell != null &&
      !session.grid[cell] &&
      getGridCardKit(session.hand[index] ?? '')?.role === 'unit';
    if (canDrop && cell != null) {
      void tapHaptic('medium');
      onPlace(index, cell);
    }
    dropHandledRef.current = true;
    dragIndexRef.current = null;
    setDraggingHand(null);
    setSelectedHand(null);
    setSelectedCell(null);
    setDragOverCell(null);
    setArenaCell(null);
  };

  const cancelCardDrag = (index: number) => {
    if (dragIndexRef.current !== index) return;
    dragIndexRef.current = null;
    setDraggingHand(null);
    setSelectedHand(null);
    setSelectedCell(null);
    setDragOverCell(null);
    setArenaCell(null);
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
      ? getGridCardKit(session.hand[selectedHand] ?? '')
      : null;
  const placingUnit =
    session.phase === 'main' &&
    !pending &&
    selectedKit?.role === 'unit' &&
    placesLeft > 0;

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
      (session.spellEnergy ?? 0) / Math.max(1, session.maxSpellEnergy ?? 10),
    ),
  );

  return (
    <Portal>
      {visible ? (
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, 8),
            paddingBottom: Math.max(insets.bottom, 8),
            paddingLeft: Math.max(insets.left, 10),
            paddingRight: Math.max(insets.right, 10),
          },
        ]}
      >
        <View pointerEvents="none" style={styles.arenaLayer}>
          <BattleArenaStage
            cameraMode={tacticalViewActive ? 'tactical' : 'first_person'}
            cellSize={cellSize}
            activeCell={arenaCell}
            placementActive={draggingHand != null}
            grid={session.grid}
            onCameraBusyChange={setCameraBusy}
            onArenaFrameChange={(frame: BattleArenaFrame) => {
              gridFrameRef.current = frame;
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
              <View style={styles.phaseChip}>
                <Text style={styles.turnPhase}>
                  回合 {session.turn} · {phaseLabel(session.phase)}
                </Text>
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
                <Text style={styles.commandValue}>{session.spellEnergy ?? 0}/{session.maxSpellEnergy ?? 10}</Text>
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
                    {session.spellEnergy ?? 0}/{session.maxSpellEnergy ?? 10}
                  </Text>
                </View>
                <View style={[styles.statPill, styles.linkPill]}>
                  <Ionicons name="link" size={12} color="#e8d5a3" />
                  <Text style={styles.statLabel}>{pending?.links.length ?? 0}</Text>
                </View>
                <Text style={styles.statusMeta}>
                  能量 {session.spellEnergy ?? 0}/{session.maxSpellEnergy ?? 10}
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
            style={[styles.board, compact && styles.boardCompact, phoneLandscape && styles.boardPhone]}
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
                          placingUnit && !unit && styles.cellPlace,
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
                                (id) => getGridCardKit(id)?.role === 'unit',
                              );
                            }
                            if (targetHandIdx >= 0) {
                              onPlace(targetHandIdx, i);
                              setSelectedHand(null);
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
                            <Text style={styles.cellArrows}>
                              {unit.arrows.map((a) => (
                                <Text
                                  key={a}
                                  style={
                                    unit.spentArrows?.includes(a)
                                      ? styles.arrowSpent
                                      : styles.arrowActive
                                  }
                                >
                                  {ARROW_GLYPH[a]}
                                </Text>
                              ))}
                            </Text>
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
                  >
                    <Text style={styles.quickBtnText}>旋转 ↻</Text>
                  </Pressable>
                  <Pressable
                    style={styles.quickBtnCancel}
                    onPress={() => setSelectedCell(null)}
                  >
                    <Text style={styles.quickBtnCancelText}>取消</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <View style={[styles.playerHp, phoneLandscape && styles.playerHpPhone]}>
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
                  >
                    <Text style={styles.itemText}>
                      {row.def.name}×{row.qty}
                    </Text>
                  </Pressable>
                ))}
              </View>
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
              Platform.OS === 'web' && styles.handDockWeb,
            ]}
          >
          {handExpanded ? (
            <>
            <View
              style={styles.handTop}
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
              style={Platform.OS === 'web' ? styles.handScrollWeb : undefined}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[
                styles.handRow,
                Platform.OS === 'web' && styles.handRowWeb,
              ]}
            >
              {session.hand.map((id, i) => {
                const card = getCard(id);
                const kit = getGridCardKit(id);
                const isUnit = kit?.role === 'unit';
                const canFollow =
                  pending?.followHand.includes(i) === true;
                const canOpenHand =
                  !pending &&
                  session.phase === 'main' &&
                  !!kit &&
                  kit.role !== 'unit' &&
                  kit.canOpen;
                const selected = selectedHand === i;
                return (
                  <Animated.View
                    key={handKey(session.hand, i, id)}
                    style={[
                      styles.handCardSlot,
                      i > 0 && styles.handCardSlotOverlap,
                      draggingHand != null && draggingHand !== i && styles.handCardDim,
                      selected && styles.handCardSlotSelected,
                      { zIndex: selected ? 100 : i + 1 },
                    ]}
                  entering={
                    enableMountAnimations
                      ? SlideInDown.duration(320).delay(i * 45)
                      : undefined
                  }
                  layout={
                    enableMountAnimations
                      ? Layout.springify().damping(14)
                      : undefined
                  }
                  >
                  <DraggableBattleCard
                    index={i}
                    enabled={
                      isUnit &&
                      session.phase === 'main' &&
                      !pending &&
                      selected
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
                      { width: handCardW },
                      selected && styles.handSelected,
                      canFollow && styles.handFollow,
                      kit?.role === 'spell' && styles.handSpell,
                      kit?.role === 'field' && styles.handField,
                    ]}
                    onPress={() => {
                      if (dropHandledRef.current) {
                        dropHandledRef.current = false;
                        return;
                      }
                      dragIndexRef.current = null;
                      if (session.phase === 'discard') {
                        void tapHaptic();
                        onDiscard(i);
                        return;
                      }
                      if (canFollow) {
                        void tapHaptic('medium');
                        onFollowHand(i);
                        return;
                      }
                      if (canOpenHand) {
                        void tapHaptic('medium');
                        onOpenHand(i);
                        return;
                      }
                      if (isUnit && session.phase === 'main' && !pending) {
                        void tapHaptic();
                        setSelectedHand(selected ? null : i);
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${kit?.name ?? id}，${card ? cardKindLabel(card.kind) : '未知卡牌'}`}
                    accessibilityState={{ selected }}
                  >
                    <Text style={styles.handKind}>
                      {card ? cardKindLabel(card.kind) : '?'}
                      {kit && kit.arrows.length > 0
                        ? ` ${kit.arrows.map((a) => ARROW_GLYPH[a]).join('')}`
                        : ''}
                      {kit?.chainLimit ? ` · LINK ${kit.chainLimit}` : ''}
                    </Text>
                    <Text style={styles.handName} numberOfLines={1}>
                      {kit?.name ?? id}
                    </Text>
                    <Text style={styles.handMeta} numberOfLines={2}>
                      {isUnit
                        ? `${kit!.atk}/${kit!.def}`
                        : card && 'text' in card
                          ? card.text
                          : '—'}
                    </Text>
                    {isUnit && placesLeft > 0 && !pending ? (
                      <Text style={styles.handHint}>
                        {selected ? '已选 · 拖动部署' : '点击后拖动'}
                      </Text>
                    ) : null}
                    {canOpenHand ? (
                      <Text style={styles.handHint}>使用</Text>
                    ) : null}
                    {canFollow ? (
                      <Text style={styles.handHint}>接连锁</Text>
                    ) : null}
                  </Pressable>
                  </DraggableBattleCard>
                  </Animated.View>
                );
              })}
            </ScrollView>
            </>
          ) : null}
          </View>

          {session.phase !== 'discard' && !pending ? (
            <Pressable
              style={[
                styles.advance,
                phoneLandscape && styles.advancePhone,
                Platform.OS === 'web' && styles.advanceWeb,
              ]}
              onPress={() => {
                void tapHaptic(
                  session.phase === 'main' ? 'medium' : 'light',
                );
                onEndTurn();
              }}
              accessibilityRole="button"
              accessibilityLabel={`结束第 ${session.turn} 回合`}
            >
              <View style={styles.advanceCopy}>
                <Text style={styles.advanceText}>结束回合</Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color="#e8d5a3" />
            </Pressable>
          ) : null}
        </Animated.View>
        {cameraBusy ? (
          <View
            pointerEvents={draggingHand != null ? 'none' : 'auto'}
            style={styles.cameraInputBlocker}
            accessibilityRole="progressbar"
            accessibilityLabel="Camera moving"
          />
        ) : null}
      </View>
      ) : null}
    </Portal>
  );
}

const styles = StyleSheet.create({
  // Keep the first-person GL camera visible beneath the battle layer. The
  // Portal still owns input, so the exploration camera is visual-only here.
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.12)',
    paddingHorizontal: 10,
  },
  arenaLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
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
    borderRadius: 0,
    borderWidth: 0,
    borderColor: 'transparent',
    backgroundColor: 'transparent',
  },
  commandStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  commandLabel: {
    color: '#9aa8ad',
    fontSize: 9,
    fontWeight: '700',
  },
  commandValue: {
    color: '#eef3f3',
    fontSize: 11,
    fontFamily: 'monospace',
    fontWeight: '800',
  },
  commandDivider: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(198,224,228,0.14)',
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
  title: { color: 'rgba(238,243,243,0.84)', fontSize: 15, fontWeight: '600' },
  phaseChip: {
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderColor: 'transparent',
  },
  turnPhase: { color: '#e8d5a3', fontSize: 13, fontWeight: '700' },
  rules: { color: colors.inkMuted, fontSize: 11 },
  hint: { color: colors.inkMuted, fontSize: 11 },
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
  cellArrows: {
    color: '#a8c4e8',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  arrowActive: {
    color: '#a8c4e8',
  },
  arrowSpent: {
    color: 'rgba(168,196,232,0.28)',
  },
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
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(245,245,245,0.1)',
    alignItems: 'center',
  },
  quickBtnText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  quickBtnPrimary: { backgroundColor: 'rgba(232,213,163,0.3)' },
  quickBtnPrimaryText: { color: '#e8d5a3', fontSize: 12, fontWeight: '700' },
  quickBtnCancel: { paddingHorizontal: 12, paddingVertical: 6, justifyContent: 'center' },
  quickBtnCancelText: { color: colors.inkMuted, fontSize: 11 },
  playerHp: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(198,224,228,0.18)',
    backgroundColor: 'rgba(198,224,228,0.05)',
  },
  playerHpPhone: {
    position: 'absolute',
    zIndex: 7,
    left: 0,
    bottom: 4,
    width: 146,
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
    color: '#eef3f3',
    fontSize: 16,
    fontFamily: 'monospace',
    fontWeight: '800',
  },
  hpMax: {
    color: '#9aa8ad',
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
    borderColor: 'rgba(232,213,163,0.34)',
    backgroundColor: 'rgba(232,213,163,0.1)',
  },
  blockValue: {
    color: '#e8d5a3',
    fontSize: 11,
    fontFamily: 'monospace',
    fontWeight: '800',
  },
  chainBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(155,107,184,0.5)',
    backgroundColor: 'rgba(155,107,184,0.17)',
    padding: 11,
    gap: 8,
    shadowColor: '#9b6bb8',
    shadowOpacity: 0.18,
    shadowRadius: 10,
  },
  chainTitle: { color: '#e8d5a3', fontSize: 13, fontWeight: '700' },
  passBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: 'rgba(122,158,201,0.25)',
  },
  passText: { color: colors.ink, fontWeight: '700' },
  itemRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  itemBtn: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(157,206,168,0.4)',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  itemText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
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
    maxWidth: 420,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 0,
    borderWidth: 0,
    borderBottomWidth: 1,
    borderColor: 'rgba(197,141,135,0.28)',
    backgroundColor: 'transparent',
    marginTop: 44,
    marginBottom: -28,
    transform: [{ translateY: 44 }],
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
    color: colors.ink,
    fontSize: 16,
    fontWeight: '800',
    maxWidth: 150,
  },
  enemyFocusStats: {
    flex: 1,
    maxWidth: 260,
    minWidth: 120,
  },
  enemyFocusHp: {
    color: '#f0cbc7',
    fontSize: 12,
    fontFamily: 'monospace',
    textAlign: 'right',
  },
  enemyFocusMeter: {
    height: 3,
    borderRadius: 99,
    backgroundColor: 'rgba(245,245,245,0.12)',
  },
  enemyFocusIntent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 3,
    paddingHorizontal: 0,
    paddingVertical: 2,
    borderRadius: 0,
    backgroundColor: 'transparent',
  },
  intentLabelLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  enemyFocusIntentLabel: {
    color: colors.inkMuted,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  enemyFocusIntentValue: {
    color: '#f0cbc7',
    fontSize: 11,
    fontWeight: '800',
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
    marginTop: 0,
  },
  handDockWeb: {
    position: 'absolute',
    zIndex: 12,
    left: '50%',
    bottom: 52,
    width: 660,
    maxWidth: 660,
    marginTop: 0,
    paddingTop: 4,
    paddingHorizontal: 4,
    paddingBottom: 2,
    borderRadius: 0,
    borderWidth: 0,
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    transform: [{ translateX: -330 }],
  },
  handTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 7,
  },
  handEntry: {
    alignSelf: 'center',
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
  handTitle: {
    color: '#aebfc3',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  handSub: {
    color: '#eef3f3',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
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
    paddingRight: 4,
    alignItems: 'flex-end',
  },
  handScrollWeb: {
    width: '100%',
  },
  handRowWeb: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  handCardSlot: {
    position: 'relative',
  },
  handCardDim: {
    opacity: 0.52,
  },
  handCardSlotOverlap: {
    marginLeft: -9,
  },
  handCardSlotSelected: {
    marginLeft: 0,
    marginRight: 4,
  },
  handCard: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.16)',
    padding: 11,
    backgroundColor: 'rgba(255,255,255,0.025)',
    minHeight: 122,
    shadowColor: '#000',
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 2,
  },
  handCardCompact: {
    minHeight: 88,
    padding: 7,
  },
  handCardPhone: {
    minHeight: 72,
    padding: 6,
    borderRadius: 7,
  },
  handSelected: {
    zIndex: 50,
    borderColor: '#c6e0e4',
    borderWidth: 1.5,
    borderTopWidth: 1,
    transform: [{ translateY: -3 }, { scale: 1.025 }],
    backgroundColor: 'rgba(198,224,228,0.12)',
    shadowColor: '#c6e0e4',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  handFollow: {
    borderColor: '#7a9ec9',
    borderWidth: 1.5,
    borderTopWidth: 3,
    shadowColor: '#7a9ec9',
    shadowOpacity: 0.28,
    shadowRadius: 8,
  },
  handSpell: {
    borderColor: 'rgba(155,107,184,0.75)',
    borderTopColor: '#9b6bb8',
    backgroundColor: 'rgba(155,107,184,0.12)',
  },
  handField: {
    borderColor: 'rgba(212,160,23,0.75)',
    borderTopColor: '#d4a017',
    backgroundColor: 'rgba(212,160,23,0.12)',
  },
  handKind: { color: '#a8c4e8', fontSize: 10, fontWeight: '700' },
  handName: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  handMeta: { color: colors.inkMuted, fontSize: 10, marginTop: 2 },
  handHint: {
    color: '#e8d5a3',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 6,
  },
  advance: {
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginTop: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingVertical: 13,
    alignItems: 'center',
    shadowOpacity: 0,
    shadowRadius: 0,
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
    right: 0,
    bottom: 0,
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
  advanceText: { color: '#e8d5a3', fontSize: 15, fontWeight: '700' },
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
