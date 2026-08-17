/**
 * Map-prop pass — one of four planar faces (front/right/back/left).
 * Atlas: uFace = column, uKindRow = row.
 */

export const PROP_UNIFORM_NAMES = [
  'uPropAtlas',
  'uColumns',
  'uCols',
  'uDistMax',
  'uKindRow',
  'uFace',
  'uAtlasCols',
  'uAtlasRows',
  'uPropDist',
  'uCenter',
  'uScale',
  'uFog',
  'uPropMute',
  'uKind',
  'uPropAccent',
] as const;

export const PROP_VERT = `
precision mediump float;
attribute vec2 aPos;
uniform vec2 uCenter;
uniform vec2 uScale;
varying vec2 vUv;
varying vec2 vLocal;
varying float vScreenX;
void main() {
  vLocal = aPos;
  vUv = aPos * 0.5 + 0.5;
  vec2 p = uCenter + aPos * uScale;
  vScreenX = clamp(p.x * 0.5 + 0.5, 0.0, 1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

export const PROP_FRAG = `
precision mediump float;
varying vec2 vUv;
varying vec2 vLocal;
varying float vScreenX;
uniform sampler2D uPropAtlas;
uniform sampler2D uColumns;
uniform float uCols;
uniform float uDistMax;
uniform float uKindRow;
uniform float uFace;
uniform float uAtlasCols;
uniform float uAtlasRows;
uniform float uPropDist;
uniform vec3 uFog;
uniform float uPropMute;
uniform float uKind;
uniform float uPropAccent;

const vec3 PROP_ACCENT_COLOR = vec3(0.72, 0.24, 0.12);
const float PROP_ACCENT_STRENGTH = 0.28;

bool occluded() {
  float col = floor(vScreenX * uCols);
  col = clamp(col, 0.0, uCols - 1.0);
  float uSamp = (col + 0.5) / uCols;
  float wallDist = texture2D(uColumns, vec2(uSamp, 0.5)).r * uDistMax;
  return uPropDist > wallDist - 0.02;
}

void main() {
  if (occluded()) discard;

  if (uKind > 0.5 && uKind < 1.5) {
    vec2 q = (vUv - 0.5) * vec2(1.05, 1.55);
    float e = 1.0 - clamp(dot(q, q) * 4.0, 0.0, 1.0);
    e = smoothstep(0.0, 0.85, e);
    if (e < 0.04) discard;
    gl_FragColor = vec4(0.02, 0.02, 0.02, e * 0.42);
    return;
  }

  if (uKind > 1.5) {
    vec2 p = vUv - 0.5;
    float box = max(abs(p.x) * 1.15, abs(p.y) * 1.6);
    if (box > 0.48) discard;
    float topFace = smoothstep(0.08, 0.22, p.y);
    vec3 stone = mix(vec3(0.28, 0.26, 0.23), vec3(0.48, 0.44, 0.38), topFace);
    float bevel = smoothstep(0.48, 0.4, box);
    stone *= mix(0.65, 1.0, bevel);
    gl_FragColor = vec4(stone, smoothstep(0.48, 0.42, box) * 0.95);
    return;
  }

  float sx = clamp(floor(uFace + 0.5), 0.0, uAtlasCols - 1.0);
  float sy = clamp(floor(uKindRow + 0.5), 0.0, uAtlasRows - 1.0);
  vec2 inset = vec2(vUv.x * 0.9 + 0.05, (1.0 - vUv.y) * 0.9 + 0.05);
  vec2 uv = vec2((sx + inset.x) / uAtlasCols, (sy + inset.y) / uAtlasRows);
  vec4 c = texture2D(uPropAtlas, uv);
  if (c.a < 0.08) discard;

  float accentLuma = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  float accentWeight = uPropAccent * smoothstep(0.35, 0.9, accentLuma);
  c.rgb = mix(c.rgb, mix(c.rgb, PROP_ACCENT_COLOR, PROP_ACCENT_STRENGTH), accentWeight);

  vec3 N = normalize(vec3((vUv.x - 0.5) * 2.0, (vUv.y - 0.4) * 1.1, 0.9));
  vec3 L = normalize(vec3(0.35, 0.85, 0.55));
  float ndl = max(dot(N, L), 0.0);
  float hemi = 0.42 + 0.58 * ndl;
  vec3 H = normalize(L + vec3(0.0, 0.15, 1.0));
  float spec = pow(max(dot(N, H), 0.0), 26.0) * 0.16 * ndl;
  float rim = pow(1.0 - max(N.z, 0.0), 2.0) * 0.12;

  float foot = smoothstep(0.0, 0.25, vUv.y);
  float top = smoothstep(1.0, 0.5, vUv.y);
  float lit = hemi * mix(0.72, 1.06, foot) * mix(0.92, 1.06, top);
  // Side / back faces slightly cooler
  float faceTone = sx < 0.5 ? 1.0 : (sx > 1.5 && sx < 2.5 ? 0.88 : 0.94);
  lit *= faceTone;

  c.rgb = c.rgb * lit + vec3(spec) + uFog * rim;

  float mute = clamp(uPropMute, 0.0, 1.0);
  float luma = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  vec3 muted = mix(vec3(luma), uFog * 1.05, 0.45);
  c.rgb = mix(c.rgb, muted, mute);

  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  c.a *= smoothstep(0.0, 0.035, edge) * smoothstep(0.06, 0.14, c.a);

  float fog = clamp(uPropDist * 0.048, 0.0, 0.45);
  c.rgb = mix(c.rgb, uFog, fog);
  gl_FragColor = c;
}
`;
