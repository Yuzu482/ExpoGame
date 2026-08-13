import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  aaShortLabel,
  type FpAaMode,
} from '../engine/fp/aaModes';
import {
  FP_DEBUG_AA_MODES,
  FP_DEBUG_COLUMN_PRESETS,
  FP_DEBUG_FOV_PRESETS_DEG,
  FP_DEBUG_WARP_PRESETS,
  clampLensWarpPct,
  nudgeColumns,
  nudgeFovDeg,
  type FpDebugOverrides,
} from '../engine/fp/fpDebug';
import { colors } from '../theme/colors';

type Props = {
  value: FpDebugOverrides;
  onChange: (next: FpDebugOverrides) => void;
  onReset: () => void;
};

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.chip,
        active && styles.chipActive,
        pressed && styles.pressed,
      ]}
      onPress={onPress}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function FpDebugPanel({ value, onChange, onReset }: Props) {
  const setFov = (fovDeg: number) => onChange({ ...value, fovDeg });
  const setCols = (columns: number) => onChange({ ...value, columns });
  const setAa = (aaMode: FpAaMode) => onChange({ ...value, aaMode });
  const setWarp = (lensWarpPct: number) =>
    onChange({ ...value, lensWarpPct: clampLensWarpPct(lensWarpPct) });

  return (
    <View style={styles.root}>
      <Text style={styles.title}>FP debug</Text>
      <Text style={styles.meta}>
        fov {value.fovDeg}° · cols {value.columns} · warp {value.lensWarpPct}% ·
        aa {aaShortLabel(value.aaMode)}
      </Text>

      <Text style={styles.rowLabel}>FOV</Text>
      <View style={styles.row}>
        <Chip label="−2°" onPress={() => setFov(nudgeFovDeg(value.fovDeg, -2))} />
        {FP_DEBUG_FOV_PRESETS_DEG.map((d) => (
          <Chip
            key={d}
            label={`${d}°`}
            active={value.fovDeg === d}
            onPress={() => setFov(d)}
          />
        ))}
        <Chip label="+2°" onPress={() => setFov(nudgeFovDeg(value.fovDeg, 2))} />
      </View>

      <Text style={styles.rowLabel}>Lens warp</Text>
      <View style={styles.row}>
        {FP_DEBUG_WARP_PRESETS.map((p) => (
          <Chip
            key={p}
            label={p === 0 ? 'flat' : `${p}%`}
            active={value.lensWarpPct === p}
            onPress={() => setWarp(p)}
          />
        ))}
      </View>

      <Text style={styles.rowLabel}>AA</Text>
      <View style={styles.row}>
        {FP_DEBUG_AA_MODES.map((m) => (
          <Chip
            key={m}
            label={aaShortLabel(m)}
            active={value.aaMode === m}
            onPress={() => setAa(m)}
          />
        ))}
      </View>

      <Text style={styles.rowLabel}>Columns</Text>
      <View style={styles.row}>
        <Chip
          label="−16"
          onPress={() => setCols(nudgeColumns(value.columns, -16))}
        />
        {FP_DEBUG_COLUMN_PRESETS.map((n) => (
          <Chip
            key={n}
            label={`${n}`}
            active={value.columns === n}
            onPress={() => setCols(n)}
          />
        ))}
        <Chip
          label="+16"
          onPress={() => setCols(nudgeColumns(value.columns, 16))}
        />
      </View>

      <View style={styles.row}>
        <Chip label="Reset" onPress={onReset} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.12)',
    backgroundColor: 'rgba(0,0,0,0.35)',
    gap: 6,
  },
  title: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  meta: {
    color: colors.inkMuted,
    fontSize: 11,
    marginBottom: 2,
  },
  rowLabel: {
    color: colors.inkMuted,
    fontSize: 10,
    letterSpacing: 0.4,
    marginTop: 2,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.16)',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  chipActive: {
    borderColor: 'rgba(232,213,163,0.55)',
    backgroundColor: 'rgba(232,213,163,0.14)',
  },
  chipText: {
    color: colors.inkMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#e8d5a3',
  },
  pressed: {
    opacity: 0.75,
  },
});
