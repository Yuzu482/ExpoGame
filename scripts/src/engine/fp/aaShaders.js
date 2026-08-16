/** Shared fullscreen triangle strip UVs — WebGL1 / GLES2. */

export const AA_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

/** Passthrough blit. */
export const BLIT_FRAG = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
void main() {
  gl_FragColor = texture2D(uTex, vUv);
}
`;

/**
 * Compact FXAA (luma-edge) — mobile-friendly, no derivatives extension required.
 * Not full FXAA 3.11 quality, but stable on GLES2 / WebGL1.
 */
export const FXAA_FRAG = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uInvRes;

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

void main() {
  vec3 rgbM = texture2D(uTex, vUv).rgb;
  vec3 rgbN = texture2D(uTex, vUv + vec2(0.0, -uInvRes.y)).rgb;
  vec3 rgbS = texture2D(uTex, vUv + vec2(0.0,  uInvRes.y)).rgb;
  vec3 rgbE = texture2D(uTex, vUv + vec2( uInvRes.x, 0.0)).rgb;
  vec3 rgbW = texture2D(uTex, vUv + vec2(-uInvRes.x, 0.0)).rgb;

  float lM = luma(rgbM);
  float lN = luma(rgbN);
  float lS = luma(rgbS);
  float lE = luma(rgbE);
  float lW = luma(rgbW);

  float lMin = min(lM, min(min(lN, lS), min(lE, lW)));
  float lMax = max(lM, max(max(lN, lS), max(lE, lW)));
  float range = lMax - lMin;
  if (range < max(0.0312, lMax * 0.125)) {
    gl_FragColor = vec4(rgbM, 1.0);
    return;
  }

  float dirX = -((lN + lS) - (lE + lW) * 2.0);
  float dirY =  ((lE + lW) - (lN + lS) * 2.0);
  float dirReduce = max((lN + lS + lE + lW) * 0.03125, 0.0078125);
  float rcp = 1.0 / (min(abs(dirX), abs(dirY)) + dirReduce);
  vec2 dir = clamp(vec2(dirX, dirY) * rcp, -8.0, 8.0) * uInvRes;

  vec3 rgbA = 0.5 * (
    texture2D(uTex, vUv + dir * (1.0 / 3.0 - 0.5)).rgb +
    texture2D(uTex, vUv + dir * (2.0 / 3.0 - 0.5)).rgb
  );
  vec3 rgbB = rgbA * 0.5 + 0.25 * (
    texture2D(uTex, vUv + dir * -0.5).rgb +
    texture2D(uTex, vUv + dir *  0.5).rgb
  );
  float lB = luma(rgbB);
  gl_FragColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
}
`;
