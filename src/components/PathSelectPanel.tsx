import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  availablePathNodeIds,
  getPathNode,
} from '../game/run/path/generatePath';
import type { RunPath } from '../game/run/path/types';
import { PATH_NODE_LABEL } from '../game/run/path/types';
import { colors } from '../theme/colors';

type Props = {
  visible: boolean;
  path: RunPath;
  onChoose: (nodeId: string) => void;
  notice?: string | null;
};

/** Pick the next branching-path room. */
export function PathSelectPanel({
  visible,
  path,
  onChoose,
  notice,
}: Props) {
  const insets = useSafeAreaInsets();
  const available = new Set(availablePathNodeIds(path));
  const maxRow = Math.max(...path.nodes.map((n) => n.row), 0);
  const rows: number[] = [];
  for (let r = 0; r <= maxRow; r++) rows.push(r);

  return (
    <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']} onRequestClose={() => undefined}>
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <View style={styles.sheet}>
          <Text style={styles.kicker}>Act {path.act}</Text>
          <Text style={styles.title}>选择前进路线</Text>
          <Text style={styles.hint}>
            种子 {path.seed} · 点选高亮节点进入遭遇
          </Text>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
          >
            {rows.map((row) => {
              const rowNodes = path.nodes
                .filter((n) => n.row === row)
                .sort((a, b) => a.slot - b.slot);
              return (
                <View key={`row-${row}`} style={styles.row}>
                  {rowNodes.map((node) => {
                    const done = path.completedIds.includes(node.id);
                    const here = path.currentId === node.id;
                    const canPick = available.has(node.id);
                    return (
                      <Pressable
                        key={node.id}
                        disabled={!canPick}
                        onPress={() => onChoose(node.id)}
                         accessibilityRole="button"
                         accessibilityLabel={`${PATH_NODE_LABEL[node.kind]}路线节点`}
                         accessibilityHint={canPick ? '点按选择此路线' : done ? '此路线已完成' : '此路线当前不可用'}
                         accessibilityState={{ disabled: !canPick, selected: here }}
                        style={({ pressed }) => [
                          styles.node,
                          node.kind === 'boss' && styles.nodeBoss,
                          node.kind === 'elite' && styles.nodeElite,
                          done && styles.nodeDone,
                          here && styles.nodeHere,
                          canPick && styles.nodeAvailable,
                          pressed && canPick && styles.pressed,
                        ]}
                      >
                        <Text style={styles.nodeLabel}>
                          {PATH_NODE_LABEL[node.kind]}
                        </Text>
                        {canPick ? (
                          <Text style={styles.nodeCue}>可选</Text>
                        ) : done ? (
                          <Text style={styles.nodeCue}>已过</Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </ScrollView>

          {notice ? <Text style={styles.notice}>{notice}</Text> : null}

          {getPathNode(path, path.currentId) ? (
            <Text style={styles.footer}>
              当前位置：
              {PATH_NODE_LABEL[getPathNode(path, path.currentId)!.kind]}
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.86)',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  sheet: {
    backgroundColor: '#101418',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(168,196,232,0.28)',
    padding: 16,
    maxHeight: '92%',
  },
  kicker: {
    color: '#a8c4e8',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  title: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 4,
  },
  hint: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: 6,
    marginBottom: 12,
  },
  scroll: {
    maxHeight: 420,
  },
  scrollContent: {
    gap: 12,
    paddingBottom: 8,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  node: {
    minWidth: 72,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.16)',
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    opacity: 0.45,
  },
  nodeAvailable: {
    opacity: 1,
    borderColor: '#e8d5a3',
    backgroundColor: 'rgba(232,213,163,0.14)',
  },
  nodeHere: {
    borderColor: '#a8c4e8',
  },
  nodeDone: {
    opacity: 0.55,
    borderColor: 'rgba(157,206,168,0.35)',
  },
  nodeBoss: {
    borderColor: 'rgba(232,160,160,0.55)',
  },
  nodeElite: {
    borderColor: 'rgba(212,160,23,0.55)',
  },
  nodeLabel: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  nodeCue: {
    color: colors.inkMuted,
    fontSize: 10,
    marginTop: 4,
  },
  notice: {
    color: '#e8a0a0',
    fontSize: 12,
    marginTop: 8,
  },
  footer: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: 10,
  },
  pressed: {
    opacity: 0.85,
  },
});
