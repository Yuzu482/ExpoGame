/**
 * Scene pass — Color albedo + stylized shade (no PBR, no cut-out walls).
 * Wall UV is continuous along the hit face (REPEAT wrap, no fract seams).
 *
 * Walls: R=dist G=wallU B=shade A=(mat<<4)|(accent<<1)|side
 * Floor: map-cast + uFloor / node atlas.
 */

export const SCENE_UNIFORM_NAMES = [
  'uColumns',
  'uMap',
  'uWallStone',
  'uWallMoss',
  'uWallWood',
  'uFloor',
  'uNodeAtlas',
  'uUseTex',
  'uCols',
  'uDistMax',
  'uCamZ',
  'uPxY',
  'uSsaa',
  'uJitter',
  'uMapSize',
  'uCamPos',
  'uCamDir',
  'uCamPlane',
  'uLensWarp',
  'uSkyZ',
  'uSkyH',
  'uFog',
  'uGrade',
  'uWallUv',
  'uFloorUv',
  'uCanopy',
  'uNodeFromFloor',
  'uWallVar',
  'uWallSaturation',
  'uWallContrast',
  'uProceduralWalls',
  'uProceduralFloor',
] as const;

export const SCENE_FRAG = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uColumns;
uniform sampler2D uMap;
uniform sampler2D uWallStone;
uniform sampler2D uWallMoss;
uniform sampler2D uWallWood;
uniform sampler2D uFloor;
uniform sampler2D uNodeAtlas;
uniform float uUseTex;
uniform float uCols;
uniform float uDistMax;
uniform float uCamZ;
uniform float uPxY;
uniform float uSsaa;
uniform vec2 uJitter;
uniform vec2 uMapSize;
uniform vec2 uCamPos;
uniform vec2 uCamDir;
uniform vec2 uCamPlane;
uniform float uLensWarp;
uniform vec3 uSkyZ;
uniform vec3 uSkyH;
uniform vec3 uFog;
uniform vec3 uGrade;
uniform float uWallUv;
uniform float uFloorUv;
uniform float uCanopy;
uniform float uNodeFromFloor;
uniform float uWallVar;
uniform float uWallSaturation;
uniform float uWallContrast;
uniform float uProceduralWalls;
uniform float uProceduralFloor;

const vec3 C_WATER = vec3(0.35, 0.58, 0.62);
const vec3 C_RUNE  = vec3(0.55, 0.85, 0.95);
const vec3 C_STONE_L = vec3(0.72, 0.66, 0.54);
const vec3 C_STONE_D = vec3(0.48, 0.42, 0.34);
const vec3 C_WOOD  = vec3(0.52, 0.34, 0.20);
const vec3 C_LEAF  = vec3(0.32, 0.55, 0.28);
const vec3 C_LEAF_D = vec3(0.18, 0.38, 0.20);

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float n2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec3 softSat(vec3 c, float amount) {
  float luma = dot(c, vec3(0.299, 0.587, 0.114));
  return mix(vec3(luma), c, amount);
}

vec3 proceduralStone(vec2 p, float mat) {
  float large = n2(p * 0.72);
  float medium = n2(p * 2.1 + vec2(1.7, 3.4));
  float grit = n2(p * 8.0 + vec2(4.2, 0.8));
  vec3 stone = mix(vec3(0.22, 0.21, 0.19), vec3(0.5, 0.46, 0.39), large);
  stone = mix(stone, stone * vec3(0.72, 0.76, 0.7), smoothstep(0.68, 0.86, medium) * 0.35);
  stone *= mix(0.9, 1.08, grit);
  if (mat > 4.5 && mat < 5.5) {
    float seam = smoothstep(0.08, 0.02, abs(fract(p.x * 0.7 + medium * 0.18) - 0.5));
    stone = mix(stone, vec3(0.16, 0.15, 0.14), seam * 0.5);
  }
  if (mat > 5.5) stone *= vec3(0.74, 0.72, 0.68);
  return stone;
}

vec3 proceduralFloor(vec2 p) {
  float large = n2(p * 0.45);
  float grit = n2(p * 5.0 + vec2(2.0, 1.0));
  vec3 floor = mix(vec3(0.16, 0.15, 0.14), vec3(0.32, 0.3, 0.26), large);
  floor *= mix(0.9, 1.08, grit);
  return floor;
}

vec3 skyVista(vec2 uv) {
  float x = uv.x;
  float y = uv.y;
  float mid = 0.5;
  float skyT = clamp((y - mid) / max(1.0 - mid, 0.001), 0.0, 1.0);
  vec3 sky = mix(uSkyH, uSkyZ, smoothstep(0.0, 0.6, skyT));
  sky = mix(sky, uSkyZ * 0.62, pow(smoothstep(0.45, 1.0, skyT), 1.15));
  float cloud = smoothstep(0.48, 0.72, n2(vec2(x * 2.6, y * 1.8)));
  sky = mix(sky, mix(uSkyH, vec3(0.9, 0.91, 0.93), 0.45), cloud * (1.0 - skyT) * 0.22);

  float canopy = clamp(uCanopy, 0.0, 1.0);
  if (canopy > 0.01) {
    float h0 = 0.52 + 0.02 * sin(x * 5.0);
    float h1 = 0.495 + 0.04 * abs(sin(x * 2.4 + 0.3));
    float h2 = 0.475 + 0.05 * pow(abs(sin(x * 1.7 + 0.9)), 1.2);
    if (y < h0) sky = mix(sky, C_LEAF, 0.55 * canopy);
    if (y < h1) sky = mix(sky, C_LEAF_D, 0.7 * canopy);
    if (y < h2) sky = mix(sky, vec3(0.12, 0.22, 0.14), 0.82 * canopy);
  } else {
    float ridge = 0.478 + 0.035 * abs(sin(x * 1.9)) + 0.02 * n2(vec2(x * 5.0, 0.15));
    float cliff = smoothstep(ridge + 0.02, ridge - 0.05, y);
    sky = mix(sky, mix(uFog * 0.42, uSkyH * 0.35, 0.4), cliff * 0.9);
  }
  return softSat(sky, 1.05);
}

// Multi-scale wall albedo; along is world-continuous (seamless across cells).
vec3 sampleWallAlbedo(float mat, float along, float v01) {
  float tile = max(uWallUv, 0.25);
  float varAmt = clamp(uWallVar, 0.0, 1.0);

  // World-continuous UV — REPEAT joins neighboring cells smoothly
  vec2 uv0 = vec2(along * tile, (1.0 - v01) * tile);
  vec2 uv1 = uv0 * 2.17 + vec2(0.19, 0.37);
  vec2 uv2 = vec2(uv0.y, uv0.x) * 1.53 + vec2(0.61, 0.11);

  if (uProceduralWalls > 0.5) return proceduralStone(vec2(along, v01) * 2.4, mat);

  vec3 a = texture2D(uWallStone, uv0).rgb;
  vec3 b = texture2D(uWallStone, uv1).rgb;
  vec3 c = texture2D(uWallMoss, uv2).rgb;
  vec3 wood = texture2D(uWallWood, uv2).rgb;

  // Soft masks (value noise) — no hard cell boundaries
  float m1 = smoothstep(0.28, 0.72, n2(vec2(along * 0.48, v01 * 0.9)));
  float m2 = smoothstep(0.35, 0.8, n2(vec2(along * 0.21 + 3.1, v01 * 0.55 + 1.7)));
  vec3 base = mix(a, b, m1 * varAmt);
  base = mix(base, c, m2 * varAmt * 0.7);
  // Pillars use the theme's wood channel when available; other materials keep
  // the shared stone/moss treatment and receive their existing tint below.
  if (mat > 4.5 && mat < 5.5) base = mix(base, wood, 0.72);

  // Large-scale brightness drift along the corridor wall
  float blot = n2(vec2(along * 0.17, v01 * 0.3));
  base *= mix(0.88, 1.1, mix(0.5, blot, varAmt));

  // Fine grit (still continuous)
  float grit = n2(vec2(along * 1.35, v01 * 2.1));
  base *= mix(0.94, 1.06, mix(0.5, grit, varAmt * 0.85));

  if (mat > 5.5) return base * vec3(0.82, 0.78, 0.72);
  if (mat > 4.5) return base * vec3(0.95, 0.93, 0.88);
  if (mat > 3.5) return mix(base, C_RUNE * 0.45, 0.18);
  if (mat > 2.5) return base * vec3(0.88, 0.86, 0.82);
  if (mat > 1.5) return base * vec3(1.02, 1.0, 0.96);
  if (mat > 0.5) return base * vec3(0.9, 0.92, 0.86);
  return base;
}

vec3 fallbackWall(float mat, float px, float py, float v) {
  vec2 p = vec2(px * 6.0, py * 7.0);
  float macro = n2(p * 0.42);
  float grain = n2(p * 3.8 + vec2(1.7, 4.1));
  float chips = n2(p * 11.0 + vec2(8.0, 2.0));
  float panel = smoothstep(0.18, 0.82, macro);
  vec3 body = mix(C_STONE_D * 0.82, C_STONE_L * 1.08, panel);
  body *= mix(0.84, 1.12, grain);
  body *= mix(0.92, 1.08, chips);
  if (mat > 0.5 && mat < 1.5) {
    float moss = smoothstep(0.46, 0.76, n2(p * 1.35 + vec2(2.0, 5.0)));
    body = mix(body, mix(C_LEAF * 0.7, body, grain), moss * 0.42);
  }
  if (mat > 2.5 && mat < 3.5) {
    float brick = smoothstep(0.42, 0.58, fract(py * 5.0));
    body = mix(body, C_WOOD * (0.72 + 0.32 * grain), brick * 0.45);
  }
  if (mat > 3.5 && mat < 4.5) body = mix(body, C_RUNE * 0.6, 0.35);
  body = mix(body, body * 0.78, (1.0 - smoothstep(0.0, 0.2, v)) * 0.25);
  return body;
}

vec3 floorTint(float tid, vec3 base) {
  if (tid > 11.5 && tid < 12.5) return mix(base, C_WATER, 0.7);
  if (tid > 16.5 && tid < 17.5) return mix(base, vec3(0.22, 0.65, 0.18), 0.72);
  if (tid > 17.5 && tid < 18.5) return mix(base, vec3(0.92, 0.24, 0.06), 0.78);
  if (tid > 2.5 && tid < 3.5) return mix(base, vec3(0.45, 0.62, 0.55), 0.22);
  if (tid > 3.5 && tid < 4.5) return mix(base, vec3(0.5, 0.42, 0.58), 0.2);
  if (tid > 4.5 && tid < 5.5) return mix(base, vec3(0.58, 0.36, 0.32), 0.24);
  if (tid > 5.5 && tid < 6.5) return mix(base, vec3(0.48, 0.58, 0.6), 0.2);
  if (tid > 6.5 && tid < 7.5) return mix(base, vec3(0.58, 0.48, 0.34), 0.22);
  if (tid > 7.5 && tid < 8.5) return mix(base, vec3(0.5, 0.36, 0.42), 0.24);
  if (tid > 8.5 && tid < 9.5) return mix(base, vec3(0.62, 0.52, 0.32), 0.22);
  return base;
}

// Hazard floors keep the shared floor texture/procedural fallback, then add a
// cell-local silhouette. This makes venom and lava readable even when the
// source floor PNG is unavailable on WebGL/mobile, without adding geometry or
// changing walkability.
vec3 decorateHazardFloor(float tid, vec2 local, vec2 world, vec3 base) {
  if (tid > 16.5 && tid < 17.5) {
    // Venom: a dark green puddle with irregular edge, luminous veins and
    // small bubbles. The cell-local coordinates keep the mark tile-shaped.
    vec2 p = local - 0.5;
    float edgeNoise = n2(world * 3.6 + vec2(4.0, 1.0));
    float puddle = 1.0 - smoothstep(0.28 + edgeNoise * 0.12, 0.5, length(p));
    float vein = (1.0 - smoothstep(0.015, 0.07, abs(p.x + 0.22 * sin(p.y * 18.0))))
      + (1.0 - smoothstep(0.012, 0.055, abs(p.y - 0.18 * sin(p.x * 16.0 + 1.4))));
    float bubble = 1.0 - smoothstep(0.018, 0.045, abs(length(p - vec2(0.18, -0.12)) - 0.055));
    vec3 toxic = mix(vec3(0.035, 0.12, 0.045), vec3(0.16, 0.68, 0.18), puddle);
    toxic += vec3(0.18, 0.58, 0.1) * min(1.0, vein * 0.42 + bubble * 0.8);
    return mix(base, toxic, 0.82);
  }
  if (tid > 17.5 && tid < 18.5) {
    // Lava: a hot, uneven tile with dark crust and bright branching cracks.
    vec2 p = local - 0.5;
    float crust = smoothstep(0.18, 0.52, n2(world * 2.2 + vec2(8.0, 3.0)));
    float crackA = 1.0 - smoothstep(0.008, 0.035, abs(p.y - 0.11 * sin(p.x * 15.0 + 0.7)));
    float crackB = 1.0 - smoothstep(0.006, 0.03, abs(p.x + 0.1 * sin(p.y * 18.0 + 2.0)));
    float cracks = min(1.0, crackA + crackB) * (0.55 + 0.45 * crust);
    vec3 molten = mix(vec3(0.28, 0.035, 0.008), vec3(0.95, 0.22, 0.025), 1.0 - crust);
    molten = mix(molten, vec3(1.0, 0.68, 0.08), cracks * 0.72);
    return mix(base, molten, 0.86);
  }
  return base;
}

/** Stone-plate + glyph marks on event cells (uses cell-local UV). */
vec3 decorateNodeFloor(float slot, vec2 local, vec3 base) {
  vec2 p = local - 0.5;
  float ax = abs(p.x);
  float ay = abs(p.y);
  float r = length(p);

  // Recessed stone plate with fake relief (no dFdx — ES2-safe)
  float m = max(ax, ay);
  float plate = smoothstep(0.48, 0.4, m);
  float rim = smoothstep(0.46, 0.42, m) * (1.0 - smoothstep(0.4, 0.36, m));
  // Slope points outward from plate center near the rim
  vec2 gdir = ax > ay ? vec2(sign(p.x), 0.0) : vec2(0.0, sign(p.y));
  float slope = smoothstep(0.34, 0.46, m) * (1.0 - smoothstep(0.46, 0.5, m));
  vec3 Nf = normalize(vec3(gdir * slope * 1.8, 0.65));
  vec3 Lf = normalize(vec3(0.35, 0.55, 0.75));
  float relief = 0.74 + 0.38 * max(dot(Nf, Lf), 0.0);

  base = mix(base * 0.78, base * 1.06, plate) * mix(1.0, relief, 0.9);
  base = mix(base, base * vec3(0.85, 0.82, 0.76), rim * 0.85);

  vec3 accent = vec3(0.55, 0.52, 0.46);
  if (slot < 0.5) accent = vec3(0.42, 0.62, 0.55);       // entrance
  else if (slot < 1.5) accent = vec3(0.55, 0.45, 0.65);  // exit
  else if (slot < 2.5) accent = vec3(0.7, 0.38, 0.34);   // battle
  else if (slot < 3.5) accent = vec3(0.5, 0.68, 0.7);    // event
  else if (slot < 4.5) accent = vec3(0.72, 0.58, 0.35);  // shop
  else if (slot < 5.5) accent = vec3(0.62, 0.4, 0.5);    // boss
  else if (slot < 6.5) accent = vec3(0.78, 0.62, 0.32);  // chest
  else accent = C_WATER;                                   // river

  float mark = 0.0;
  if (slot > 6.5) {
    // river ripple
    mark = smoothstep(0.4, 0.15, r) * (0.55 + 0.45 * sin(local.x * 28.0 + local.y * 10.0));
  } else if (slot > 5.5 && slot < 6.5) {
    // chest — small diamond
    float d = abs(p.x) + abs(p.y);
    mark = smoothstep(0.2, 0.14, d) * smoothstep(0.06, 0.1, d);
  } else if (slot > 4.5 && slot < 5.5) {
    // boss — heavy ring
    mark = smoothstep(0.34, 0.3, r) * smoothstep(0.18, 0.22, r);
    mark = max(mark, smoothstep(0.12, 0.05, r) * 0.7);
  } else if (slot > 2.5 && slot < 3.5) {
    // event — rune dots
    float a = atan(p.y, p.x);
    float spokes = smoothstep(0.12, 0.04, abs(fract(a / 6.2832 * 5.0 + 0.5) - 0.5));
    mark = spokes * smoothstep(0.32, 0.2, r) * smoothstep(0.08, 0.14, r);
    mark = max(mark, smoothstep(0.1, 0.04, r));
  } else if (slot > 1.5 && slot < 2.5) {
    // battle — crossed blades hint
    float x1 = abs(p.x - p.y);
    float x2 = abs(p.x + p.y);
    mark = (smoothstep(0.06, 0.02, x1) + smoothstep(0.06, 0.02, x2))
      * smoothstep(0.36, 0.12, r);
  } else {
    // entrance / exit / shop — ring seal
    mark = smoothstep(0.34, 0.3, r) * smoothstep(0.2, 0.24, r);
    if (slot > 3.5 && slot < 4.5) {
      // shop — add center coin
      mark = max(mark, smoothstep(0.1, 0.04, r));
    }
  }

  base = mix(base, accent, mark * 0.55);
  base += accent * mark * 0.08;
  return base;
}

float nodeSlot(float tid) {
  if (tid > 2.5 && tid < 3.5) return 0.0;
  if (tid > 3.5 && tid < 4.5) return 1.0;
  if (tid > 4.5 && tid < 5.5) return 2.0;
  if (tid > 5.5 && tid < 6.5) return 3.0;
  if (tid > 6.5 && tid < 7.5) return 4.0;
  if (tid > 7.5 && tid < 8.5) return 5.0;
  if (tid > 8.5 && tid < 9.5) return 6.0;
  if (tid > 11.5 && tid < 12.5) return 7.0;
  return -1.0;
}

vec2 nodeAtlasUv(float slot, vec2 local) {
  float cols = 4.0;
  float rows = 2.0;
  float sx = mod(slot, cols);
  float sy = floor(slot / cols);
  vec2 inset = local * 0.9 + 0.05;
  return vec2((sx + inset.x) / cols, (sy + inset.y) / rows);
}

vec3 floorCast(vec2 uv, float col, float wallDist) {
  float mid = 0.5;
  float p = mid - uv.y;
  float cameraX = uCols <= 1.0 ? 0.0 : (2.0 * col) / (uCols - 1.0) - 1.0;
  vec2 ray = uCamDir + uCamPlane * cameraX;
  float rayLen = max(length(ray), 0.0001);

  float rowDist = min(uCamZ / max(p, 0.0012), 24.0);
  rowDist = min(rowDist, wallDist * 0.998);

  float warp = clamp(uLensWarp, 0.0, 1.0);
  // Near walls stay rectilinear; only distant floor rays receive the
  // optional wide-angle warp, preventing the floor from ballooning at edges.
  float warpFade = smoothstep(0.9, 1.8, wallDist);
  float geoDist = rowDist / max(1.0 + warp * warpFade * (rayLen - 1.0), 0.05);
  vec2 world = uCamPos + ray * geoDist;

  float fog = clamp(rowDist * 0.034, 0.0, 0.5);
  float shade = mix(0.52, 0.92, 1.0 / (1.0 + rowDist * 0.095));
  shade *= 1.0 - abs(cameraX) * 0.08;

  if (world.x < 0.0 || world.y < 0.0 ||
      world.x >= uMapSize.x || world.y >= uMapSize.y ||
      uMapSize.x < 1.0) {
    return mix(uFog * 0.5, uFog, fog);
  }

  vec2 cell = floor(world);
  vec2 local = fract(world);
  vec2 mapUv = (cell + 0.5) / uMapSize;
  vec4 mt = texture2D(uMap, mapUv);
  float tid = floor(mt.g * 255.0 + 0.5);

  float fUv = max(uFloorUv, 0.05);
  // Continuous world UV — REPEAT wrap, no fract() (avoids mipmap seams)
  vec2 floorUv = world * fUv;

  vec3 albedo;
  float slot = nodeSlot(tid);
  if (uUseTex > 0.5 && slot >= 0.0 && uNodeFromFloor < 0.5) {
    albedo = texture2D(uNodeAtlas, nodeAtlasUv(slot, local)).rgb;
  } else if (uUseTex > 0.5) {
    albedo = uProceduralFloor > 0.5
      ? proceduralFloor(world)
      : texture2D(uFloor, floorUv).rgb;
    if (slot >= 0.0) {
      albedo = floorTint(tid, albedo);
      if (uNodeFromFloor > 0.5) {
        albedo = decorateNodeFloor(slot, local, albedo);
      }
    }
  } else {
    vec2 fp = world * 6.0;
    float large = n2(fp * 0.35);
    float grit = n2(fp * 3.2 + vec2(2.0, 1.0));
    float pebbles = n2(fp * 12.0 + vec2(6.0, 3.0));
    albedo = mix(vec3(0.25, 0.23, 0.19), vec3(0.44, 0.39, 0.30), large);
    albedo *= mix(0.84, 1.14, grit);
    albedo *= mix(0.94, 1.06, pebbles);
    albedo = floorTint(tid, albedo);
  }

  // Apply hazard geometry after the atlas/procedural branch so both texture
  // modes expose the same venom/lava silhouettes.
  albedo = decorateHazardFloor(tid, local, world, albedo);

  albedo *= shade;
  albedo *= 1.0 + (1.0 - abs(cameraX)) * 0.04;
  return mix(albedo, uFog, fog);
}

void main() {
  vec2 uv = vUv + uJitter;
  float col = floor(uv.x * uCols);
  col = clamp(col, 0.0, uCols - 1.0);
  float uSamp = (col + 0.5) / uCols;
  vec4 texel = texture2D(uColumns, vec2(uSamp, 0.5));

  float wallDist = max(texel.r * uDistMax, 0.28);
  float wallU = texel.g;
  float shade = texel.b;
  float aByte = floor(texel.a * 255.0 + 0.5);
  float side = mod(aByte, 2.0);
  float accent = mod(floor(aByte * 0.5), 8.0);
  float mat = floor(aByte / 16.0);

  // Full-height walls for every material
  float scale = uCamZ;
  float halfH = scale / wallDist;

  float y = uv.y;
  float mid = 0.5;
  float top = mid + halfH;
  float bot = mid - halfH;

  float farness = clamp((1.0 - shade) * 0.85, 0.0, 1.0);
  farness = max(farness, smoothstep(2.2, 9.5, wallDist));

  vec3 bg = y >= mid ? skyVista(uv) : floorCast(uv, col, wallDist);

  vec3 accentCol = C_RUNE;
  if (accent > 0.5 && accent < 1.5) accentCol = vec3(0.45, 0.78, 0.7);
  else if (accent > 1.5 && accent < 2.5) accentCol = vec3(0.72, 0.48, 0.78);
  else if (accent > 2.5 && accent < 3.5) accentCol = vec3(0.5, 0.75, 0.4);
  else if (accent > 3.5 && accent < 4.5) accentCol = vec3(0.5, 0.65, 0.9);
  else if (accent > 4.5 && accent < 5.5) accentCol = vec3(0.85, 0.4, 0.35);
  else if (accent > 5.5 && accent < 6.5) accentCol = vec3(0.9, 0.75, 0.35);
  else if (accent > 6.5) accentCol = vec3(0.9, 0.55, 0.3);

  float v = (y - bot) / max(2.0 * halfH, 0.001);
  float v01 = clamp(v, 0.0, 1.0);

  // Reconstruct along-wall world coord (matches Lodev: origin + perp * rayDir).
  // Continuous across cells — unlike fract(wallU) which resets every tile.
  float cameraX = uCols <= 1.0 ? 0.0 : (2.0 * col) / (uCols - 1.0) - 1.0;
  vec2 ray = uCamDir + uCamPlane * cameraX;
  float wallRayLen = max(length(ray), 0.0001);
  // wallDist includes the optional lens warp used for projection. Undo it
  // for surface lookup; otherwise grazing a wall changes the texture scale
  // with cameraX and produces the characteristic stretched wall pattern.
  float wallWarpFade = smoothstep(0.9, 1.8, wallDist);
  float wallProjectionDist = wallDist / max(
    1.0 + clamp(uLensWarp, 0.0, 1.0) * wallWarpFade * (wallRayLen - 1.0),
    0.05
  );
  float along = side < 0.5
    ? (uCamPos.y + wallProjectionDist * ray.y)
    : (uCamPos.x + wallProjectionDist * ray.x);
  // The packed hit UV is authoritative for the current wall cell. Keeping
  // its integer part from the reconstructed coordinate preserves continuity
  // across cells while preventing sub-pixel perspective drift near walls.
  along = floor(along) + wallU;

  vec3 body = uUseTex > 0.5
    ? sampleWallAlbedo(mat, along, v01)
    : fallbackWall(mat, along, v01, v01);

  // Theme-controlled colour restraint also applies to missing-texture fallback.
  // Keep floor hazard colours outside this treatment.
  body = softSat(body, clamp(uWallSaturation, 0.0, 1.0));
  body = mix(vec3(0.42), body, clamp(uWallContrast, 0.0, 1.0));

  // Soft accent wash only (no panel lines / cutouts)
  if (accent > 0.5) {
    body = mix(body, accentCol, 0.06);
  }
  if (mat > 3.5 && mat < 4.5) {
    body = mix(body, accentCol, 0.12);
  }

  // Broad base contact shade and a narrow top edge give flat walls weight.
  // This is a static tonal cue, not an additional light or shadow pass.
  float geoAo = mix(0.72, 1.0, smoothstep(0.0, 0.22, v01))
    * mix(0.9, 1.0, smoothstep(0.0, 0.06, 1.0 - v01));
  float lit = mix(0.72, 1.1, shade) * geoAo;
  if (side > 0.5) lit *= 0.84;
  lit *= 1.0 - abs(uv.x - 0.5) * 0.06;
  lit *= mix(0.94, 1.04, smoothstep(0.0, 0.55, v01));

  vec3 wallFinal = body * lit;
  wallFinal = mix(wallFinal, uFog, farness * 0.34);
  wallFinal = softSat(wallFinal, 1.03);

  float hard = step(bot, y) * step(y, top);
  float dy = max(uPxY, 0.0005);
  float m0 = step(bot, y - 0.375 * dy) * step(y - 0.375 * dy, top);
  float m1 = step(bot, y - 0.125 * dy) * step(y - 0.125 * dy, top);
  float m2 = step(bot, y + 0.125 * dy) * step(y + 0.125 * dy, top);
  float m3 = step(bot, y + 0.375 * dy) * step(y + 0.375 * dy, top);
  float softM = (m0 + m1 + m2 + m3) * 0.25;
  float wallMask = mix(hard, softM, clamp(uSsaa, 0.0, 1.0));

  vec3 color = mix(bg, wallFinal, wallMask);
  color *= uGrade;
  color = softSat(color, 1.04);
  float vig = smoothstep(1.05, 0.28, length((uv - 0.5) * vec2(1.08, 1.0)));
  color *= mix(0.92, 1.04, vig);
  color = clamp(color, 0.0, 1.0);

  gl_FragColor = vec4(color, 1.0);
}
`;
