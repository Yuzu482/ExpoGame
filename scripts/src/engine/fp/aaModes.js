export const FP_AA_MODES = ['off', 'fxaa'];
export function isFpAaMode(v) { return FP_AA_MODES.includes(v); }
export function aaNeedsPostProcess(mode) { return mode === 'fxaa'; }
export function aaShortLabel(mode) { return mode; }
