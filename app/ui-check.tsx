import { GridDuelPanel } from '../src/components/GridDuelPanel';
import { startGridDuel, applyGridCommand } from '../src/game/battle/grid/engine';
import { battleActionMessage } from '../src/game/battle/grid/feedback';
import type { GridCommand } from '../src/game/battle/grid/types';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { InventoryPanel } from '../src/components/InventoryPanel';
import { DeckBuilderPanel } from '../src/components/DeckBuilderPanel';
import { ShopPanel } from '../src/components/ShopPanel';
import { EventPanel } from '../src/components/EventPanel';
import { SettlementPanel } from '../src/components/SettlementPanel';
import { CardDraftPanel } from '../src/components/CardDraftPanel';
import { MapTravelSurface } from '../src/components/MapTravelSurface';
import { GameOverPanel } from '../src/components/GameOverPanel';
import { RunClearPanel } from '../src/components/RunClearPanel';
import { PathSelectPanel } from '../src/components/PathSelectPanel';
import { DEMO_MAP_EVENT } from '../src/game/event/demoEvent';
import { DEMO_SHOP_OFFERS } from '../src/game/shop/catalog';
import { generateRunPath } from '../src/game/run/path/generatePath';

const cards = ['memento_ember', 'memento_iron', 'memento_link', 'memento_shade', 'spell_ward', 'spell_draught'];
const panels = ['battle', 'inventory', 'deck', 'shop', 'event', 'settlement', 'draft', 'travel', 'defeat', 'victory', 'path'] as const;
type Panel = typeof panels[number];

/** Web-only fixture runner. Does not mutate the player's store or save slots. */
export default function UiCheck() {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [stress, setStress] = useState(false);
  const [insetMode, setInsetMode] = useState(1);
  const [draft, setDraft] = useState(cards);
  const [picks, setPicks] = useState<number[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const close = () => setPanel(null);
  if (!__DEV__ || Platform.OS !== 'web') return null;
  const insets = insetMode === 0 ? { top: 0, bottom: 0, left: 0, right: 0 }
    : { top: 0, bottom: 21, left: insetMode === 1 ? 62 : 34, right: insetMode === 1 ? 34 : 62 };
  return <SafeAreaInsetsContext.Provider value={insets}>
    <View style={{ flex: 1, backgroundColor: '#211e18', padding: 24 }}>
      <Text style={{ color: '#eee', fontSize: 22 }}>UI acceptance fixtures</Text>
      <Text style={{ color: '#eee', marginVertical: 8 }}>Synthetic safe-area stress test; not native device proof. No saved game is modified.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {['No inset', 'Notch left', 'Notch right'].map((name, i) => <Pressable key={name}
          accessibilityRole="button" onPress={() => setInsetMode(i)}
          style={{ padding: 12, backgroundColor: insetMode === i ? '#c09a62' : '#655640' }}><Text>{name}</Text></Pressable>)}
        <Pressable accessibilityRole="button" accessibilityLabel="Toggle long content" accessibilityState={{ selected: stress }} onPress={() => setStress(!stress)} style={{ padding: 12, backgroundColor: stress ? '#c09a62' : '#655640' }}><Text>Long content</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingVertical: 20 }}>
        {panels.map((name) => <Pressable key={name} accessibilityRole="button" accessibilityLabel={`Preview ${name}`}
          onPress={() => { setNotice(null); setPanel(name); }} style={{ minWidth: 120, padding: 16, backgroundColor: '#e2d3b7' }}><Text>{name}</Text></Pressable>)}
      </ScrollView>
      {panel === 'battle' && <BattlePreview />}
      {panel === 'inventory' && <InventoryPanel visible backpack={['item_potion', 'item_ration', 'item_bandage', 'item_potion']} health={64} maxHealth={120} stamina={8} maxStamina={15} onUse={() => setNotice('Preview: item use acknowledged')} notice={notice} onClose={close} />}
      {panel === 'deck' && <DeckBuilderPanel visible owned={cards} draft={draft} onChangeDraft={setDraft} onSave={close} onClose={close} />}
      {panel === 'shop' && <ShopPanel visible money={100} offers={DEMO_SHOP_OFFERS} onBuy={() => setNotice(stress ? "Purchased. The item is in your bag. This longer preview message checks that shop controls remain usable on small screens." : 'Preview: purchase acknowledged')} notice={notice} onClose={close} />}
      {panel === 'event' && <EventPanel visible event={DEMO_MAP_EVENT} money={100} onChoose={close} />}
      {panel === 'settlement' && <SettlementPanel visible growth={stress ? "HP and Stamina restored. Rewards are included in your run totals. Scroll to review all items and cards." : undefined} finale={stress} result={{ source: stress ? 'chest' : 'elite', outcome: 'win', money: 120, experience: 80, items: [{ id: 'item_potion', qty: 3 }, { id: 'item_ration', qty: 2 }], mementos: [{ id: 'memento_iron' }, { id: 'memento_ember' }] }} onConfirm={close} />}
      {panel === 'draft' && <CardDraftPanel visible draft={{ source: 'elite', choices: cards.slice(0, 3), pickLimit: 2 }} selectedIndexes={picks} onToggleIndex={(i) => setPicks((previous) => previous.includes(i) ? previous.filter((n) => n !== i) : [...previous, i])} onConfirm={close} onSkip={close} />}
      {panel === 'travel' && <MapTravelSurface visible fromMapId="Ruins · Floor 1" toMapId="demo2" toMapName="Ruins · Floor 2" onConfirm={close} onCancel={close} />}
      {panel === 'defeat' && <GameOverPanel visible gameOver={{ reason: 'lp_zero', source: 'elite', enemyName: "Stone Captain" }} onAcknowledge={close} />}
      {panel === 'victory' && <RunClearPanel visible clear={{ reason: 'boss', mapId: 'demo', mapName: "Ruins · Floor 1" }} onAcknowledge={close} />}
      {panel === 'path' && <PathSelectPanel visible path={generateRunPath(123)} onChoose={close} />}
    </View>
  </SafeAreaInsetsContext.Provider>;
}

/** Local battle state for copy and icon checks. Reload the fixture route to leave. */
function BattlePreview() {
  const battleCards = [...cards.slice(0, 5), 'field_embers'];
  const [session, setSession] = useState(() => startGridDuel(
    { kind: 'normal_battle', enemyId: 'test_slime', enemyName: 'Slime', enemyAtk: 4, enemyDef: 0, enemyHp: 80 },
    battleCards, battleCards, 100, undefined, () => 0.5,
  )!);
  const [notice, setNotice] = useState<string | null>(null);
  const command = (action: GridCommand) => {
    const result = applyGridCommand(session, action, () => 0.5);
    setSession(result.session);
    setNotice(result.ok ? null : battleActionMessage(result.reason));
  };
  return <GridDuelPanel visible session={session} backpack={[]} stamina={12} maxStamina={15} notice={notice}
    onPlace={(handInstanceId, cell, faceDown) => command({ type: 'place', handInstanceId, cell, faceDown })}
    onFlip={cell => command({ type: 'flip', cell })} onRotate={cell => command({ type: 'rotate', cell })}
    onMonsterSkill={command} onOpenHand={handInstanceId => command({ type: 'open_hand', handInstanceId })}
    onFollowCell={cell => command({ type: 'follow_cell', cell })} onPassChain={() => command({ type: 'pass_chain' })}
    onEndTurn={() => command({ type: 'end_turn' })} onResolveEffect={(effectId, accept) => command({ type: 'resolve_effect', effectId, accept })}
    onDiscard={handInstanceId => command({ type: 'discard', handInstanceId })}
    onUseItem={() => undefined} onClearField={() => command({ type: 'clear_field' })} />;
}
