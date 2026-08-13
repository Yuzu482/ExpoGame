import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  PanResponder,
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
} from '../src/storage/runSaveIO';
import type { RunSaveMeta } from '../src/storage/runSave';
import { useExploreStore } from '../src/store/exploreStore';
import { MenuBackdrop, MenuHeader, goToMainMenu } from '../src/components/MenuSurface';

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
        <Pressable style={styles.deleteAction} onPress={onDelete}>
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
            <Text style={styles.slotTitle}>{meta ? 'PRIMARY RECORD' : 'EMPTY SLOT'}</Text>
            {meta ? (
              <>
                <Text style={styles.slotDetail}>{meta.mapName ?? meta.mapId}</Text>
                <Text style={styles.slotMeta}>
                  HP {meta.health} · GOLD {meta.money} · LV {meta.level}
                </Text>
              </>
            ) : (
              <Text style={styles.slotMeta}>Available for a future expedition</Text>
            )}
          </View>
          {!meta ? <Text style={styles.newSlotHint}>NEW</Text> : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}

export default function SaveSelectScreen() {
  const insets = useSafeAreaInsets();
  const [slots, setSlots] = useState<Record<SaveSlotId, RunSaveMeta | null>>({
    slot1: null,
    slot2: null,
    slot3: null,
  });
  const selectSave = useExploreStore((s) => s.selectSave);

  const refreshSlots = async () => {
    setSlots(await listRunSaveMetas());
  };

  useEffect(() => {
    void refreshSlots();
  }, []);

  const chooseSlot = (slotId: SaveSlotId) => {
    if (!slots[slotId]) return;
    selectSave(slotId);
    router.replace('/mainmenu' as Href);
  };

  const createSlot = (slotId: SaveSlotId) => {
    selectSave(slotId);
    router.replace('/difficulty' as Href);
  };

  const confirmDelete = (slotId: SaveSlotId) => {
    Alert.alert(
      'Delete this record?',
      'This expedition will be permanently removed from this slot.',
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
    <View style={styles.screen}>
      <MenuBackdrop />
      <View
        style={[
          styles.content,
          {
            paddingTop: insets.top + 18,
            paddingBottom: insets.bottom + 24,
          },
        ]}
      >
        <MenuHeader kicker="SAVE SELECT" onBack={goToMainMenu} />

        <View style={styles.center}>
          <Text style={styles.title}>Choose a record</Text>
          <Text style={styles.subtitle}>
            Tap a record to select it. Swipe left to manage a saved expedition.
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
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8f9fd' },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  center: { flex: 1, justifyContent: 'center', gap: 12 },
  title: { color: '#191927', fontFamily: 'serif', fontSize: 34, fontWeight: '900' },
  subtitle: { color: 'rgba(25,25,39,0.58)', fontSize: 12, lineHeight: 18 },
  slots: { gap: 10, marginTop: 8 },
  rowShell: {
    minHeight: 82,
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#d94b52',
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
    borderColor: 'rgba(25,25,39,0.16)',
    backgroundColor: 'rgba(255,255,255,0.94)',
  },
  emptySlot: { backgroundColor: 'rgba(255,255,255,0.58)' },
  slotMark: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: 'rgba(25,25,39,0.08)',
  },
  slotMarkFilled: { backgroundColor: '#191927' },
  slotMarkText: { color: 'rgba(25,25,39,0.6)', fontFamily: 'monospace', fontSize: 14, fontWeight: '800' },
  slotMarkTextFilled: { color: '#f8f9fd' },
  slotCopy: { flex: 1, gap: 3 },
  slotTitle: { color: '#191927', fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  slotDetail: { color: 'rgba(25,25,39,0.72)', fontSize: 13 },
  slotMeta: { color: 'rgba(25,25,39,0.48)', fontSize: 10 },
  newSlotHint: { color: 'rgba(25,25,39,0.4)', fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  deleteAction: {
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
