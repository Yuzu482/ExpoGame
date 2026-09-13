import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  PanResponder,
  ScrollView,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  clearRunSave,
  listRunSaveMetas,
  SAVE_SLOT_IDS,
  type SaveSlotId,
} from '../storage/runSaveIO';
import type { RunSaveMeta } from '../storage/runSave';
import { useExploreStore } from '../store/exploreStore';
import { MenuBackdrop, MenuHeader, MenuTransition, goToMainMenu } from '../components/MenuSurface';
import { eventSurface } from '../theme/eventSurface';
import { replace } from '../nav/route';

type SlotRowProps = {
  slotId: SaveSlotId;
  meta: RunSaveMeta | null;
  onSelect: () => void;
  onCreate: () => void;
  onDelete: () => void;
};

function SlotRow({ slotId, meta, onSelect, onCreate, onDelete }: SlotRowProps) {
  const translateX = useRef(new Animated.Value(0)).current;
  const didSwipeRef = useRef(false);
  const isDeleteOpenRef = useRef(false);
  const closeDeleteAction = () => {
    isDeleteOpenRef.current = false;
    Animated.spring(translateX, {
      toValue: 0,
      useNativeDriver: true,
      bounciness: 5,
    }).start();
  };
  const responder = useRef(
    PanResponder.create({
      onPanResponderGrant: () => {
        didSwipeRef.current = false;
      },
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: (_, gesture) => {
        if (Math.abs(gesture.dx) > 12) didSwipeRef.current = true;
        if (gesture.dx < 0) translateX.setValue(Math.max(-96, gesture.dx));
      },
      onPanResponderRelease: (_, gesture) => {
        isDeleteOpenRef.current = gesture.dx < -48;
        Animated.spring(translateX, {
          toValue: isDeleteOpenRef.current ? -96 : 0,
          useNativeDriver: true,
          bounciness: 5,
        }).start();
        if (didSwipeRef.current) {
          setTimeout(() => {
            didSwipeRef.current = false;
          }, 180);
        }
      },
      onPanResponderTerminate: () => {
        closeDeleteAction();
        didSwipeRef.current = false;
      },
    }),
  ).current;

  return (
    <View style={styles.rowShell} {...responder.panHandlers}>
      {meta ? (
        <Pressable
         style={styles.deleteAction}
         onPress={onDelete}
         accessibilityRole="button"
         accessibilityLabel={`Delete ${slotId} save`}
         accessibilityHint="Delete this save after confirmation"
         accessibilityState={{ disabled: false }}
       >
          <Text style={styles.deleteIcon}>×</Text>
          <Text style={styles.deleteText}>DELETE</Text>
        </Pressable>
      ) : null}
      <Animated.View style={[styles.slotCardWrap, { transform: [{ translateX }] }]}>
        <Pressable
          style={[styles.slotCard, !meta && styles.emptySlot]}
          onPress={() => {
            if (isDeleteOpenRef.current) {
              closeDeleteAction();
              return;
            }
            if (didSwipeRef.current) return;
            if (meta) onSelect();
            else onCreate();
          }}
        >
          <View style={[styles.slotMark, meta && styles.slotMarkFilled]}>
            <Text style={[styles.slotMarkText, meta && styles.slotMarkTextFilled]}>
              {slotId.slice(-1)}
            </Text>
          </View>
          <View style={styles.slotCopy}>
            <Text style={styles.slotTitle}>{meta ? 'Saved run' : 'Empty slot'}</Text>
            {meta ? (
              <>
                <Text style={styles.slotDetail}>{meta.mapName ?? meta.mapId}</Text>
                <Text style={styles.slotMeta}>
                  HP {meta.health} · GOLD {meta.money} · LV {meta.level}
                </Text>
              </>
            ) : (
              <Text style={styles.slotMeta}>Start a new run here</Text>
            )}
          </View>
          {!meta ? <Text style={styles.newSlotHint}>NEW</Text> : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}

export function SavesScreen() {
  const insets = useSafeAreaInsets();
  const [slots, setSlots] = useState<Record<SaveSlotId, RunSaveMeta | null>>({
    slot1: null,
    slot2: null,
    slot3: null,
  });
  const selectSave = useExploreStore((s) => s.selectSave);
  const [leavingMenu, setLeavingMenu] = useState(false);

  const refreshSlots = async () => {
    setSlots(await listRunSaveMetas());
  };

  useEffect(() => {
    void refreshSlots();
  }, []);

  const chooseSlot = (slotId: SaveSlotId) => {
    if (!slots[slotId]) return;
    selectSave(slotId);
    replace('mainmenu');
  };

  const createSlot = (slotId: SaveSlotId) => {
    selectSave(slotId);
    replace('difficulty');
  };

  const confirmDelete = (slotId: SaveSlotId) => {
    Alert.alert(
      'Delete this record?',
      'Delete this saved run? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              await clearRunSave(slotId);
              if (useExploreStore.getState().selectedSaveId === slotId) {
                selectSave(null);
              }
              await refreshSlots();
            })();
          },
        },
      ],
    );
  };

  return (
    <MenuTransition exiting={leavingMenu} onExited={goToMainMenu}><View style={styles.screen}>
      <MenuBackdrop />
      <View
        style={[
          styles.content,
          {
            paddingTop: insets.top + 18,
            paddingBottom: insets.bottom + 24,
            paddingLeft: insets.left + 24,
            paddingRight: insets.right + 24,
          },
        ]}
      >
        <MenuHeader kicker="SAVE SELECT" onBack={() => setLeavingMenu(true)} />

        <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={styles.center}>
          <Text style={styles.title}>Choose a save</Text>
          <Text style={styles.subtitle}>
            Tap to select. Swipe left to delete.
          </Text>
          <View style={styles.slots}>
            {SAVE_SLOT_IDS.map((slotId) => (
              <SlotRow
                key={slotId}
                slotId={slotId}
                meta={slots[slotId]}
                onSelect={() => chooseSlot(slotId)}
                onCreate={() => createSlot(slotId)}
                onDelete={() => confirmDelete(slotId)}
              />
            ))}
          </View>
        </ScrollView>
      </View>
    </View></MenuTransition>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: eventSurface.panel },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  center: { flexGrow: 1, justifyContent: 'center', gap: 12, paddingTop: 24, paddingBottom: 12 },
  title: { color: eventSurface.ink, fontFamily: 'serif', fontSize: 34, fontWeight: '900' },
  subtitle: { color: eventSurface.inkMuted, fontSize: 12, lineHeight: 18 },
  slots: { gap: 10, marginTop: 8 },
  rowShell: {
    minHeight: 82,
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#7d3d32',
  },
  slotCardWrap: { zIndex: 1 },
  slotCard: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: eventSurface.hairline,
    backgroundColor: eventSurface.panelRaised,
  },
  emptySlot: { backgroundColor: eventSurface.panelInset },
  slotMark: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: 'rgba(212,178,120,0.12)',
  },
  slotMarkFilled: { backgroundColor: eventSurface.rune },
  slotMarkText: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 14, fontWeight: '800' },
  slotMarkTextFilled: { color: eventSurface.panel },
  slotCopy: { flex: 1, gap: 3 },
  slotTitle: { color: eventSurface.rune, fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  slotDetail: { color: eventSurface.ink, fontSize: 13 },
  slotMeta: { color: eventSurface.inkMuted, fontSize: 10 },
  newSlotHint: { color: eventSurface.runeDim, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  deleteAction: {
    minWidth: 44,
    minHeight: 44,
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  deleteIcon: { color: '#fff', fontSize: 22, lineHeight: 20, fontWeight: '300' },
  deleteText: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
});
