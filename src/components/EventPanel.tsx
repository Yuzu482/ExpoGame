import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { MapScriptEvent } from '../game/event/demoEvent';
import { colors } from '../theme/colors';

type Props = {
  visible: boolean;
  event: MapScriptEvent;
  money: number;
  onChoose: (choiceId: string) => void;
  notice?: string | null;
};

export function EventPanel({
  visible,
  event,
  money,
  onChoose,
  notice,
}: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{event.title}</Text>
          <Text style={styles.body}>{event.body}</Text>
          <Text style={styles.money}>金钱 {money}</Text>

          <View style={styles.list}>
            {event.choices.map((choice) => {
              const cost =
                choice.effect.money !== undefined && choice.effect.money < 0
                  ? -choice.effect.money
                  : 0;
              const locked = cost > 0 && money < cost;
              return (
                <Pressable
                  key={choice.id}
                  style={({ pressed }) => [
                    styles.choice,
                    locked && styles.choiceLocked,
                    pressed && !locked && styles.pressed,
                  ]}
                  onPress={() => onChoose(choice.id)}
                  disabled={locked}
                  accessibilityRole="button"
                  accessibilityLabel={choice.label}
                >
                  <Text
                    style={[styles.choiceLabel, locked && styles.lockedText]}
                  >
                    {choice.label}
                  </Text>
                  {choice.hint ? (
                    <Text
                      style={[styles.choiceHint, locked && styles.lockedText]}
                    >
                      {choice.hint}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  sheet: {
    backgroundColor: '#161616',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.16)',
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
  },
  title: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: '700',
  },
  body: {
    color: colors.inkMuted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
    marginBottom: 12,
  },
  money: {
    color: colors.inkMuted,
    fontSize: 12,
    marginBottom: 14,
  },
  list: {
    gap: 8,
  },
  choice: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.18)',
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 4,
  },
  choiceLocked: {
    opacity: 0.45,
  },
  choiceLabel: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
  },
  choiceHint: {
    color: colors.inkMuted,
    fontSize: 12,
  },
  lockedText: {
    color: colors.inkMuted,
  },
  notice: {
    color: '#e8a0a0',
    fontSize: 12,
    marginTop: 12,
  },
  pressed: {
    opacity: 0.85,
  },
});
