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

async function resolveAsset(moduleId: number): Promise<Asset> {
  const asset = Asset.fromModule(moduleId);
  await asset.downloadAsync();
  if (!asset.localUri && !asset.uri) {
    throw new Error('Theme asset has no uri');
  }
  return asset;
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
  const assets = await Promise.all([
    resolveAsset(theme.textures.wallStone),
    resolveAsset(theme.textures.wallMoss),
    resolveAsset(theme.textures.wallWood),
    resolveAsset(theme.textures.floorMoss),
    resolveAsset(theme.textures.nodesAtlas),
    resolveAsset(theme.textures.propsAtlas),
  ]);
  const sources = await Promise.all(assets.map(toUploadSource));

  const wallStone = createEmptyTex(gl);
  const wallMoss = createEmptyTex(gl);
  const wallWood = createEmptyTex(gl);
  const floorMoss = createEmptyTex(gl);
  const nodesAtlas = createEmptyTex(gl);
  const propsAtlas = createEmptyTex(gl);

  uploadSource(gl, wallStone, sources[0]);
  uploadSource(gl, wallMoss, sources[1]);
  uploadSource(gl, wallWood, sources[2]);
  uploadSource(gl, floorMoss, sources[3]);
  uploadSource(gl, nodesAtlas, sources[4], gl.CLAMP_TO_EDGE, { mipmap: false });
  uploadSource(gl, propsAtlas, sources[5], gl.CLAMP_TO_EDGE, { mipmap: false });

  return { wallStone, wallMoss, wallWood, floorMoss, nodesAtlas, propsAtlas };
}

export function destroyThemeGlTextures(
  gl: ExpoWebGLRenderingContext,
  tex: ThemeGlTextures | null,
) {
  if (!tex) return;
  gl.deleteTexture(tex.wallStone);
  gl.deleteTexture(tex.wallMoss);
  gl.deleteTexture(tex.wallWood);
  gl.deleteTexture(tex.floorMoss);
  gl.deleteTexture(tex.nodesAtlas);
  gl.deleteTexture(tex.propsAtlas);
}
