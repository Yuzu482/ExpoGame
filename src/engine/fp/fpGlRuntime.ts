/**
 * FP GL runtime — programs, FBO targets, scene + post paint.
 * No React. Consumed by `FirstPersonGlStage`.
 */

import type { ExpoWebGLRenderingContext } from 'expo-gl';

import {
  aaNeedsPostProcess,
  type FpAaMode,
} from './aaModes';
import {
  AA_VERT,
  BLIT_FRAG,
  FXAA_FRAG,
} from './aaShaders';
import { COLUMN_DIST_PACK_MAX, COLUMN_DIST_SCALE } from './columnTexel';
import type { MapPropInstance } from './collectMapProps';
import { MAP_PROP } from '../../game/art/mapProps';
import { PROP_FRAG, PROP_UNIFORM_NAMES, PROP_VERT } from './propShaders';
import { SCENE_FRAG, SCENE_UNIFORM_NAMES } from './sceneShaders';
import {
  DEFAULT_THEME_LOOK,
  type ThemeLook,
} from '../../game/art/themes/themeTypes';
import {
  destroyThemeGlTextures,
  type ThemeGlTextures,
} from './themeTextures';

export type ColumnStrip = {
  width: number;
  data: Uint8Array<ArrayBufferLike>;
};

export type ProgramBundle = {
  program: WebGLProgram;
  aPos: number;
  uniforms: Record<string, WebGLUniformLocation | null>;
};

export type FboTarget = {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
};

export type FpGlState = {
  gl: ExpoWebGLRenderingContext;
  buf: WebGLBuffer;
  colTex: WebGLTexture;
  colWidth: number;
  mapTex: WebGLTexture;
  mapKey: string;
  themeTex: ThemeGlTextures | null;
  /** GL clearColor from active theme. */
  clearColor: readonly [number, number, number, number];
  /** Sky / fog / UV / light from active theme. */
  themeLook: ThemeLook;
  /** Stone-ruins uses procedural surfaces because its source textures are spheres. */
  proceduralSurfaces: boolean;
  scene: ProgramBundle;
  props: ProgramBundle;
  blit: ProgramBundle;
  fxaa: ProgramBundle;
  sceneTarget: FboTarget | null;
  destroyed: boolean;
};

export type FpCamUniforms = {
  posX: number;
  posY: number;
  dirX: number;
  dirY: number;
  planeX: number;
  planeY: number;
  /** Eye height / wall projection scale (must match COLUMN_DIST_SCALE). */
  camZ?: number;
  /** Same lens warp as buildRayFrameAt (0..1). */
  lensWarp?: number;
};

export type FpMapStrip = {
  width: number;
  height: number;
  data: Uint8Array<ArrayBufferLike>;
  key: string;
};

export type FpPaintOpts = {
  packed: ColumnStrip;
  aaMode: FpAaMode;
  map?: FpMapStrip;
  cam?: FpCamUniforms;
  /** Depth-sorted map billboards (far→near). */
  props?: MapPropInstance[];
};

function compile(
  gl: ExpoWebGLRenderingContext,
  type: number,
  src: string,
): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error('createShader failed');
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader compile: ${log}`);
  }
  return sh;
}

export function linkProgram(
  gl: ExpoWebGLRenderingContext,
  vertSrc: string,
  fragSrc: string,
  uniformNames: readonly string[],
): ProgramBundle {
  let vert: WebGLShader | null = null;
  let frag: WebGLShader | null = null;
  let program: WebGLProgram | null = null;
  try {
    vert = compile(gl, gl.VERTEX_SHADER, vertSrc);
    frag = compile(gl, gl.FRAGMENT_SHADER, fragSrc);
    program = gl.createProgram();
    if (!program) throw new Error('createProgram failed');
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Program link: ${gl.getProgramInfoLog(program)}`);
    }
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    vert = null;
    frag = null;
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const name of uniformNames) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    return {
      program,
      aPos: gl.getAttribLocation(program, 'aPos'),
      uniforms,
    };
  } catch (error) {
    if (vert) gl.deleteShader(vert);
    if (frag) gl.deleteShader(frag);
    if (program) gl.deleteProgram(program);
    throw error;
  }
}

function createTarget(
  gl: ExpoWebGLRenderingContext,
  w: number,
  h: number,
): FboTarget {
  const tex = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!tex || !fbo) throw new Error('create FBO failed');
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    w,
    h,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    tex,
    0,
  );
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error(`Framebuffer incomplete: ${status}`);
  }
  return { fbo, tex, w, h };
}

function destroyTarget(gl: ExpoWebGLRenderingContext, t: FboTarget | null) {
  if (!t) return;
  gl.deleteFramebuffer(t.fbo);
  gl.deleteTexture(t.tex);
}

function ensureTargets(state: FpGlState, w: number, h: number) {
  const { gl } = state;
  if (state.sceneTarget && state.sceneTarget.w === w && state.sceneTarget.h === h) {
    return;
  }
  destroyTarget(gl, state.sceneTarget);
  state.sceneTarget = createTarget(gl, w, h);
}

function bindQuad(
  gl: ExpoWebGLRenderingContext,
  state: FpGlState,
  aPos: number,
) {
  gl.bindBuffer(gl.ARRAY_BUFFER, state.buf);
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
}

function uploadColumns(
  gl: ExpoWebGLRenderingContext,
  colTex: WebGLTexture,
  currentWidth: number,
  packed: ColumnStrip,
): number {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, colTex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (currentWidth === packed.width) {
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      packed.width,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      packed.data,
    );
  } else {
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      packed.width,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      packed.data,
    );
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return packed.width;
}

function uploadMap(
  gl: ExpoWebGLRenderingContext,
  mapTex: WebGLTexture,
  map: FpMapStrip,
) {
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, mapTex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    map.width,
    map.height,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    map.data,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

/** Build programs + column/map textures; call once per GL context. */
export function createFpGlState(gl: ExpoWebGLRenderingContext): FpGlState {
  let buf: WebGLBuffer | null = null;
  let colTex: WebGLTexture | null = null;
  let mapTex: WebGLTexture | null = null;
  let scene: ProgramBundle | null = null;
  let props: ProgramBundle | null = null;
  let blit: ProgramBundle | null = null;
  let fxaa: ProgramBundle | null = null;
  try {
    buf = gl.createBuffer();
    if (!buf) throw new Error('createBuffer failed');
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    colTex = gl.createTexture();
    if (!colTex) throw new Error('createTexture failed');
    mapTex = gl.createTexture();
    if (!mapTex) throw new Error('createTexture failed');

    scene = linkProgram(gl, AA_VERT, SCENE_FRAG, SCENE_UNIFORM_NAMES);
    props = linkProgram(gl, PROP_VERT, PROP_FRAG, PROP_UNIFORM_NAMES);
    blit = linkProgram(gl, AA_VERT, BLIT_FRAG, ['uTex']);
    fxaa = linkProgram(gl, AA_VERT, FXAA_FRAG, ['uTex', 'uInvRes']);

    return {
      gl,
      buf,
      colTex,
      colWidth: 0,
      mapTex,
      mapKey: '',
      themeTex: null,
      clearColor: [0.55, 0.68, 0.72, 1],
      themeLook: { ...DEFAULT_THEME_LOOK },
      proceduralSurfaces: false,
      scene,
      props,
      blit,
      fxaa,
      sceneTarget: null,
      destroyed: false,
    };
  } catch (error) {
    if (buf) gl.deleteBuffer(buf);
    if (colTex) gl.deleteTexture(colTex);
    if (mapTex) gl.deleteTexture(mapTex);
    if (scene) gl.deleteProgram(scene.program);
    if (props) gl.deleteProgram(props.program);
    if (blit) gl.deleteProgram(blit.program);
    if (fxaa) gl.deleteProgram(fxaa.program);
    throw error;
  }
}

export function destroyFpGlState(state: FpGlState): void {
  if (state.destroyed) return;

  const { gl } = state;
  destroyTarget(gl, state.sceneTarget);
  state.sceneTarget = null;
  destroyThemeGlTextures(gl, state.themeTex);
  state.themeTex = null;
  gl.deleteBuffer(state.buf);
  gl.deleteTexture(state.colTex);
  gl.deleteTexture(state.mapTex);
  gl.deleteProgram(state.scene.program);
  gl.deleteProgram(state.props.program);
  gl.deleteProgram(state.blit.program);
  gl.deleteProgram(state.fxaa.program);
  state.destroyed = true;
}

function bindThemeTextures(state: FpGlState) {
  const { gl, themeTex } = state;
  const use = themeTex ? 1 : 0;
  gl.uniform1f(state.scene.uniforms.uUseTex, use);
  if (!themeTex) return;
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, themeTex.wallStone);
  gl.uniform1i(state.scene.uniforms.uWallStone, 2);
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, themeTex.wallMoss);
  gl.uniform1i(state.scene.uniforms.uWallMoss, 3);
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, themeTex.wallWood);
  gl.uniform1i(state.scene.uniforms.uWallWood, 4);
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D, themeTex.floorMoss);
  gl.uniform1i(state.scene.uniforms.uFloor, 5);
  gl.activeTexture(gl.TEXTURE6);
  gl.bindTexture(gl.TEXTURE_2D, themeTex.nodesAtlas);
  gl.uniform1i(state.scene.uniforms.uNodeAtlas, 6);
}

function unbindThemeTextures(gl: ExpoWebGLRenderingContext) {
  for (let u = 2; u <= 6; u++) {
    gl.activeTexture(gl.TEXTURE0 + u);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
  gl.activeTexture(gl.TEXTURE0);
}

function bindThemeLook(state: FpGlState) {
  const look = state.themeLook ?? DEFAULT_THEME_LOOK;
  const u = state.scene.uniforms;
  const { gl } = state;
  gl.uniform3f(u.uSkyZ, look.skyZenith[0], look.skyZenith[1], look.skyZenith[2]);
  gl.uniform3f(
    u.uSkyH,
    look.skyHorizon[0],
    look.skyHorizon[1],
    look.skyHorizon[2],
  );
  gl.uniform3f(u.uFog, look.fog[0], look.fog[1], look.fog[2]);
  gl.uniform3f(u.uGrade, look.grade[0], look.grade[1], look.grade[2]);
  gl.uniform1f(u.uWallUv, look.wallUv);
  gl.uniform1f(u.uFloorUv, look.floorUv);
  gl.uniform1f(u.uCanopy, look.canopy);
  gl.uniform1f(u.uNodeFromFloor, look.nodeFromFloor ?? 0);
  gl.uniform1f(u.uWallVar, look.wallVar ?? DEFAULT_THEME_LOOK.wallVar ?? 0.55);
  gl.uniform1f(u.uWallSaturation, look.wallSaturation ?? 1);
  gl.uniform1f(u.uWallContrast, look.wallContrast ?? 1);
  gl.uniform1f(u.uProceduralWalls, state.proceduralSurfaces ? 1 : 0);
  gl.uniform1f(u.uProceduralFloor, state.proceduralSurfaces ? 1 : 0);
}

/**
 * Layered paint:
 * 1) scene (column strip + map floor) → default FB or scene FBO
 * 2) optional FXAA / TAA post
 */
export function paintFpFrame(state: FpGlState, opts: FpPaintOpts) {
  const { gl } = state;
  const { packed, aaMode } = opts;
  const w = gl.drawingBufferWidth;
  const h = gl.drawingBufferHeight;
  if (w <= 0 || h <= 0 || packed.width <= 0) return;

  const post = aaNeedsPostProcess(aaMode);
  if (post) ensureTargets(state, w, h);

  if (post && state.sceneTarget) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, state.sceneTarget.fbo);
  } else {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  gl.viewport(0, 0, w, h);
  state.colWidth = uploadColumns(gl, state.colTex, state.colWidth, packed);

  if (opts.map && opts.map.key !== state.mapKey) {
    uploadMap(gl, state.mapTex, opts.map);
    state.mapKey = opts.map.key;
  } else if (opts.map) {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, state.mapTex);
  }

  gl.useProgram(state.scene.program);
  bindQuad(gl, state, state.scene.aPos);
  gl.uniform1i(state.scene.uniforms.uColumns, 0);
  gl.uniform1i(state.scene.uniforms.uMap, 1);
  bindThemeTextures(state);
  bindThemeLook(state);
  gl.uniform1f(state.scene.uniforms.uCols, packed.width);
  gl.uniform1f(state.scene.uniforms.uDistMax, COLUMN_DIST_PACK_MAX);
  gl.uniform1f(state.scene.uniforms.uPxY, 1.0 / Math.max(h, 1));
  gl.uniform1f(state.scene.uniforms.uSsaa, 0);
  gl.uniform2f(state.scene.uniforms.uJitter, 0, 0);

  const mapW = opts.map?.width ?? 0;
  const mapH = opts.map?.height ?? 0;
  gl.uniform2f(state.scene.uniforms.uMapSize, mapW, mapH);

  const cam = opts.cam;
  if (cam) {
    gl.uniform2f(state.scene.uniforms.uCamPos, cam.posX, cam.posY);
    gl.uniform2f(state.scene.uniforms.uCamDir, cam.dirX, cam.dirY);
    gl.uniform2f(state.scene.uniforms.uCamPlane, cam.planeX, cam.planeY);
    gl.uniform1f(
      state.scene.uniforms.uCamZ,
      cam.camZ ?? COLUMN_DIST_SCALE,
    );
    gl.uniform1f(state.scene.uniforms.uLensWarp, cam.lensWarp ?? 0);
  } else {
    gl.uniform2f(state.scene.uniforms.uCamPos, 0, 0);
    gl.uniform2f(state.scene.uniforms.uCamDir, 1, 0);
    gl.uniform2f(state.scene.uniforms.uCamPlane, 0, 0.5);
    gl.uniform1f(state.scene.uniforms.uCamZ, COLUMN_DIST_SCALE);
    gl.uniform1f(state.scene.uniforms.uLensWarp, 0);
  }

  const [cr, cg, cb, ca] = state.clearColor;
  gl.clearColor(cr, cg, cb, ca);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 6);

  // Map props (billboards) after walls/floor, before AA
  if (state.themeTex && opts.props && opts.props.length > 0) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(state.props.program);
    bindQuad(gl, state, state.props.aPos);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, state.colTex);
    gl.uniform1i(state.props.uniforms.uColumns, 0);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, state.themeTex.propsAtlas);
    gl.uniform1i(state.props.uniforms.uPropAtlas, 7);
    gl.uniform1f(state.props.uniforms.uCols, packed.width);
    gl.uniform1f(state.props.uniforms.uDistMax, COLUMN_DIST_PACK_MAX);
    gl.uniform1f(state.props.uniforms.uAtlasCols, MAP_PROP.cols);
    gl.uniform1f(state.props.uniforms.uAtlasRows, MAP_PROP.rows);
    const fog = state.themeLook?.fog ?? DEFAULT_THEME_LOOK.fog;
    gl.uniform3f(state.props.uniforms.uFog, fog[0], fog[1], fog[2]);
    gl.uniform1f(
      state.props.uniforms.uPropMute,
      state.themeLook?.propMute ?? DEFAULT_THEME_LOOK.propMute ?? 0,
    );
    for (const p of opts.props) {
      gl.uniform1f(state.props.uniforms.uKindRow, p.kindRow);
      gl.uniform1f(state.props.uniforms.uFace, p.face);
      gl.uniform1f(state.props.uniforms.uPropDist, p.dist);
      gl.uniform2f(state.props.uniforms.uCenter, p.ndcX, p.ndcY);
      gl.uniform2f(state.props.uniforms.uScale, p.halfW, p.halfH);
      gl.uniform1f(state.props.uniforms.uKind, p.kind);
      gl.uniform1f(state.props.uniforms.uPropAccent, p.kind === 0 ? p.accent : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
  }

  unbindThemeTextures(gl);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.activeTexture(gl.TEXTURE0);

  if (aaMode === 'fxaa' && state.sceneTarget) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, state.sceneTarget.tex);
    gl.useProgram(state.fxaa.program);
    bindQuad(gl, state, state.fxaa.aPos);
    gl.uniform1i(state.fxaa.uniforms.uTex, 0);
    gl.uniform2f(state.fxaa.uniforms.uInvRes, 1 / w, 1 / h);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  gl.flush();
  gl.endFrameEXP();
}
