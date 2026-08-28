/**
 * Load theme PNGs into GL textures via expo-asset.
 *
 * Web: must pass a loaded HTMLImageElement — `{ localUri }` is Expo-native only
 * and causes "Overload resolution failed" on WebGL2.
 * Native: `{ localUri }` after downloadAsync (Expo GL image decode).
 *
 * @see https://docs.expo.dev/versions/v54.0.0/sdk/gl-view/
 */

import { Asset } from 'expo-asset';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { Platform } from 'react-native';

import type { ExploreTheme } from '../../game/art/themes/themeTypes';

export type ThemeGlTextures = {
  wallStone: WebGLTexture;
  wallMoss: WebGLTexture;
  wallWood: WebGLTexture;
  floorMoss: WebGLTexture;
  nodesAtlas: WebGLTexture;
  propsAtlas: WebGLTexture;
};

type UploadSource =
  | HTMLImageElement
  | { localUri: string };

/**
 * expo-asset's web `downloadAsync` reads image dimensions via a plain
 * `<img>` and does `img.onerror = reject` (ImageAssets.js), so a failed
 * texture load rejects with the raw DOM `Event`, not an `Error` — that
 * stringifies to the uninformative "[object Event]". Recover the failing
 * `<img>`'s `src` when we can so the GL error box says which asset broke.
 */
function describeAssetLoadFailure(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof Event !== 'undefined' && e instanceof Event) {
    const src = (e.target as { src?: string } | null)?.src;
    return src ? `image failed to load: ${src}` : 'image failed to load';
  }
  return String(e);
}

/**
 * `require('*.png')` is typed as `number` (the RN asset-registry id used on
 * native), but Metro's web target actually resolves it to an already-formed
 * `{ uri, width, height, ... }` object at runtime — so logging the raw
 * `moduleId` on web previously printed the useless "[object Object]".
 */
function describeModuleId(moduleId: unknown): string {
  if (typeof moduleId === 'number') return String(moduleId);
  if (moduleId && typeof moduleId === 'object' && 'uri' in moduleId) {
    return String((moduleId as { uri: unknown }).uri);
  }
  return String(moduleId);
}

async function resolveAsset(moduleId: number, label: string): Promise<Asset> {
  const asset = Asset.fromModule(moduleId);
  try {
    await asset.downloadAsync();
  } catch (e) {
    throw new Error(
      `Theme texture "${label}" (${describeModuleId(moduleId)}) failed to download: ${describeAssetLoadFailure(e)}`,
    );
  }
  if (!asset.localUri && !asset.uri) {
    throw new Error(
      `Theme texture "${label}" (${describeModuleId(moduleId)}) has no uri after download`,
    );
  }
  return asset;
}

/**
 * A cold web load can fire six concurrent large-PNG requests at the dev
 * server while it's still warming up (or serving other bundle traffic);
 * one of them failing shouldn't permanently blank the GL view. Retry the
 * whole batch a couple of times with backoff before giving up.
 */
async function withRetries<T>(
  fn: () => Promise<T>,
  attempts: number,
  delayMs: number,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await fn();
    } catch (e) {
      lastError = e;
      if (attempt < attempts - 1) {
        await new Promise((resolve) =>
          setTimeout(resolve, delayMs * (attempt + 1)),
        );
      }
    }
  }
  throw lastError;
}

/** Web: decode to HTMLImageElement. Native: Expo `{ localUri }` payload. */
async function toUploadSource(asset: Asset): Promise<UploadSource> {
  const uri = asset.localUri ?? asset.uri;
  if (!uri) throw new Error('Theme asset missing uri after download');

  if (Platform.OS === 'web') {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () =>
        reject(new Error(`Failed to decode theme image: ${uri}`));
      img.src = uri;
    });
  }

  return { localUri: uri };
}

function createEmptyTex(gl: ExpoWebGLRenderingContext): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error('createTexture failed');
  return tex;
}

function uploadSource(
  gl: ExpoWebGLRenderingContext,
  tex: WebGLTexture,
  source: UploadSource,
  wrap: number = gl.REPEAT,
  opts?: { mipmap?: boolean },
) {
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    source as TexImageSource,
  );
  const wantMip = opts?.mipmap !== false && wrap === gl.REPEAT;
  if (wantMip) {
    gl.generateMipmap(gl.TEXTURE_2D);
    const err = gl.getError();
    if (err === gl.NO_ERROR) {
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      );
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
  } else {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.bindTexture(gl.TEXTURE_2D, null);
}

/** Download theme modules and upload as Color albedo maps. */
export async function loadThemeGlTextures(
  gl: ExpoWebGLRenderingContext,
  theme: ExploreTheme,
): Promise<ThemeGlTextures> {
  const assets = await withRetries(
    () =>
      Promise.all([
        resolveAsset(theme.textures.wallStone, 'wallStone'),
        resolveAsset(theme.textures.wallMoss, 'wallMoss'),
        resolveAsset(theme.textures.wallWood, 'wallWood'),
        resolveAsset(theme.textures.floorMoss, 'floorMoss'),
        resolveAsset(theme.textures.nodesAtlas, 'nodesAtlas'),
        resolveAsset(theme.textures.propsAtlas, 'propsAtlas'),
      ]),
    3,
    350,
  );
  const sources = await Promise.all(assets.map(toUploadSource));

  const partial: Partial<ThemeGlTextures> = {};
  try {
    partial.wallStone = createEmptyTex(gl);
    partial.wallMoss = createEmptyTex(gl);
    partial.wallWood = createEmptyTex(gl);
    partial.floorMoss = createEmptyTex(gl);
    partial.nodesAtlas = createEmptyTex(gl);
    partial.propsAtlas = createEmptyTex(gl);

    uploadSource(gl, partial.wallStone, sources[0]);
    uploadSource(gl, partial.wallMoss, sources[1]);
    uploadSource(gl, partial.wallWood, sources[2]);
    uploadSource(gl, partial.floorMoss, sources[3]);
    uploadSource(
      gl,
      partial.nodesAtlas,
      sources[4],
      gl.CLAMP_TO_EDGE,
      { mipmap: false },
    );
    uploadSource(
      gl,
      partial.propsAtlas,
      sources[5],
      gl.CLAMP_TO_EDGE,
      { mipmap: false },
    );
  } catch (e) {
    destroyThemeGlTextures(gl, partial);
    throw e;
  }

  return partial as ThemeGlTextures;
}

export function destroyThemeGlTextures(
  gl: ExpoWebGLRenderingContext,
  tex: Partial<ThemeGlTextures> | null | undefined,
) {
  if (!tex) return;
  if (tex.wallStone) gl.deleteTexture(tex.wallStone);
  if (tex.wallMoss) gl.deleteTexture(tex.wallMoss);
  if (tex.wallWood) gl.deleteTexture(tex.wallWood);
  if (tex.floorMoss) gl.deleteTexture(tex.floorMoss);
  if (tex.nodesAtlas) gl.deleteTexture(tex.nodesAtlas);
  if (tex.propsAtlas) gl.deleteTexture(tex.propsAtlas);
}
