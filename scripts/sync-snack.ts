/**
 * Generate the Expo Snack mirror from the canonical tree.
 *
 * Layout mapping — Snack's copy is rooted one directory deeper than the repo:
 *
 *   src/         ->  snack-out/scripts/src/      (src/assets excluded)
 *   assets/      ->  snack-out/scripts/assets/   \ merged into one directory
 *   src/assets/  ->  snack-out/scripts/assets/   /
 *
 * Two consequences drive the rewrite step:
 *
 *   1. The source tree gains a directory level, so a specifier pointing at
 *      `<repo>/src/assets/...` needs one more `../`.
 *   2. The two asset roots collapse into one directory, so `<repo>/assets/...`
 *      and `<repo>/src/assets/...` become siblings.
 *
 * Specifiers are therefore recomputed by *resolving* each one to an absolute
 * path in the canonical tree and re-expressing it from the mirrored file's
 * location — never by string substitution. `../../../assets/` means
 * `<repo>/assets/` when written from `src/a/b/` but `<repo>/src/assets/` when
 * written from `src/game/art/themes/`, and a textual replace cannot tell those
 * two apart.
 *
 * The mirror is a build artifact: gitignored, never hand-edited. Run
 * `npm run sync:snack` and upload the result — see docs/SNACK_SYNC.md.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  checkSnackImports,
  relativeSpecifierPattern,
  walkSources,
} from './check-snack-imports.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const canonicalSrc = path.join(repoRoot, 'src');
const canonicalSrcAssets = path.join(canonicalSrc, 'assets');
const canonicalRootAssets = path.join(repoRoot, 'assets');
const stagingRoot = path.join(repoRoot, 'snack-out');
const mirrorSrc = path.join(stagingRoot, 'scripts', 'src');
const mirrorAssets = path.join(stagingRoot, 'scripts', 'assets');
const SOFT_PAYLOAD_LIMIT = 8 * 1024 * 1024;

const REQUIRED_MIRROR_PATHS = [
  'scripts/src/engine/fp/sceneShaders.ts',
  'scripts/src/engine/fp/collectMapProps.ts',
  'scripts/src/engine/fp/propShaders.ts',
  'scripts/src/engine/fp/fpGlRuntime.ts',
  'scripts/src/game/art/themes/stoneRuins.ts',
  'scripts/assets/themes/stone-ruins/props_atlas.png',
];

/** The prop shader indexes a 4x8 grid of 128px cells; non-power-of-two breaks mipmaps. */
const ATLAS = {
  relativePath: 'scripts/assets/themes/stone-ruins/props_atlas.png',
  width: 512,
  height: 1024,
  bitDepth: 8,
  colorType: 6,
} as const;

function fail(message: string): never {
  console.error(`sync:snack failed — ${message}`);
  process.exit(1);
}

function requireDirectory(directory: string): void {
  if (!fs.existsSync(directory)) {
    fail(`missing canonical directory: ${path.relative(repoRoot, directory)}`);
  }
}

function listFilesRelative(root: string): string[] {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(root, entry.name);
    return entry.isDirectory()
      ? listFilesRelative(absolute).map((child) => path.join(entry.name, child))
      : [entry.name];
  });
}

function isInside(parent: string, candidate: string): boolean {
  const rel = path.relative(parent, candidate);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function toPosix(specifier: string): string {
  return specifier.split(path.sep).join('/');
}

function directorySize(root: string): number {
  return listFilesRelative(root).reduce(
    (total, rel) => total + fs.statSync(path.join(root, rel)).size,
    0,
  );
}

function fileSizes(root: string): Array<{ relativePath: string; bytes: number }> {
  return listFilesRelative(root)
    .map((relativePath) => ({
      relativePath,
      bytes: fs.statSync(path.join(root, relativePath)).size,
    }))
    .sort((a, b) => b.bytes - a.bytes);
}

function megabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/** Where a canonical absolute path ends up inside the mirror, or null if nowhere. */
function mirrorLocationOf(absolute: string): string | null {
  // src/assets must be tested before src — it is nested inside it.
  if (isInside(canonicalSrcAssets, absolute)) {
    return path.join(mirrorAssets, path.relative(canonicalSrcAssets, absolute));
  }
  if (isInside(canonicalRootAssets, absolute)) {
    return path.join(mirrorAssets, path.relative(canonicalRootAssets, absolute));
  }
  if (isInside(canonicalSrc, absolute)) {
    return path.join(mirrorSrc, path.relative(canonicalSrc, absolute));
  }
  return null;
}

function stagingAssetLocationOf(absolute: string): string | null {
  if (isInside(canonicalSrcAssets, absolute)) {
    return path.join(mirrorAssets, path.relative(canonicalSrcAssets, absolute));
  }
  if (isInside(canonicalRootAssets, absolute)) {
    return path.join(mirrorAssets, path.relative(canonicalRootAssets, absolute));
  }
  return null;
}

function rewriteAppJsonPaths(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(rewriteAppJsonPaths);
  if (value === null || typeof value !== 'object') {
    if (typeof value !== 'string' || !value.startsWith('./')) return value;
    const target = stagingAssetLocationOf(path.resolve(repoRoot, value));
    return target === null ? value : `./${toPosix(path.relative(stagingRoot, target))}`;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, rewriteAppJsonPaths(child)]),
  );
}

function copyRootFiles(): void {
  fs.copyFileSync(path.join(repoRoot, 'App.js'), path.join(stagingRoot, 'App.js'));

  const appJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'app.json'), 'utf8'));
  fs.writeFileSync(
    path.join(stagingRoot, 'app.json'),
    `${JSON.stringify(rewriteAppJsonPaths(appJson), null, 2)}\n`,
  );

  const packageJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  packageJson.main = 'App.js';
  // Snack installs runtime dependencies only; development packages are build tooling.
  delete packageJson.devDependencies;
  // Snack does not run repository development scripts.
  delete packageJson.scripts;
  // Snack selects its own supported Node runtime.
  delete packageJson.engines;
  // Snack projects are not published packages.
  delete packageJson.private;
  fs.writeFileSync(
    path.join(stagingRoot, 'package.json'),
    `${JSON.stringify(packageJson, null, 2)}\n`,
  );
}

function assertAppJsonAssets(): void {
  const config = JSON.parse(fs.readFileSync(path.join(stagingRoot, 'app.json'), 'utf8'));
  const paths: string[] = [];
  const collect = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(collect);
    if (value !== null && typeof value === 'object') return Object.values(value).forEach(collect);
    if (typeof value === 'string' && value.includes('assets/')) paths.push(value);
  };
  collect(config);
  const missing = paths.filter((assetPath) => !fs.existsSync(path.resolve(stagingRoot, assetPath)));
  if (missing.length > 0) fail(`staging app.json has missing asset path(s): ${missing.join(', ')}`);
}

/** Recompute every relative specifier for the mirror. Returns files touched. */
function rewriteSpecifiers(): number {
  let touched = 0;

  for (const mirrorFile of walkSources(mirrorSrc)) {
    const canonicalFile = path.join(
      canonicalSrc,
      path.relative(mirrorSrc, mirrorFile),
    );
    const source = fs.readFileSync(mirrorFile, 'utf8');
    let changed = false;

    const next = source.replace(
      relativeSpecifierPattern(),
      (match: string, quote: string, specifier: string) => {
        const absolute = path.resolve(path.dirname(canonicalFile), specifier);
        const target = mirrorLocationOf(absolute);
        if (target === null) {
          fail(
            `${toPosix(path.relative(repoRoot, canonicalFile))} imports "${specifier}", ` +
              `which resolves to ${toPosix(path.relative(repoRoot, absolute))} — outside ` +
              `src/ and assets/, so Snack would never receive that file`,
          );
        }
        let updated = toPosix(path.relative(path.dirname(mirrorFile), target));
        if (!updated.startsWith('.')) updated = `./${updated}`;
        if (updated === specifier) return match;
        changed = true;
        return match.replace(
          `${quote}${specifier}${quote}`,
          `${quote}${updated}${quote}`,
        );
      },
    );

    if (changed) {
      fs.writeFileSync(mirrorFile, next);
      touched += 1;
    }
  }

  return touched;
}

function assertAtlas(): void {
  const file = path.join(stagingRoot, ATLAS.relativePath);
  const header = Buffer.alloc(33);
  const handle = fs.openSync(file, 'r');
  try {
    fs.readSync(handle, header, 0, 33, 0);
  } finally {
    fs.closeSync(handle);
  }

  const width = header.readUInt32BE(16);
  const height = header.readUInt32BE(20);
  const bitDepth = header[24];
  const colorType = header[25];

  if (
    width !== ATLAS.width ||
    height !== ATLAS.height ||
    bitDepth !== ATLAS.bitDepth ||
    colorType !== ATLAS.colorType
  ) {
    fail(
      `${ATLAS.relativePath} is ${width}x${height} bitDepth=${bitDepth} ` +
        `colorType=${colorType}; expected ${ATLAS.width}x${ATLAS.height} ` +
        `bitDepth=${ATLAS.bitDepth} colorType=${ATLAS.colorType}. ` +
        `Re-run "npm run gen:stone-props".`,
    );
  }
}

// 1. Canonical inputs must exist, and the two asset roots must not collide.
requireDirectory(canonicalSrc);
requireDirectory(canonicalSrcAssets);
requireDirectory(canonicalRootAssets);

const rootAssetFiles = new Set(listFilesRelative(canonicalRootAssets));
const collisions = listFilesRelative(canonicalSrcAssets).filter((rel) =>
  rootAssetFiles.has(rel),
);
if (collisions.length > 0) {
  fail(
    `assets/ and src/assets/ both contain ${collisions.length} identical relative ` +
      `path(s); merging them into scripts/assets/ would silently overwrite:\n  ` +
      collisions.map(toPosix).join('\n  '),
  );
}

// 2. Rebuild the ignored staging tree without src/assets — those files arrive
//    through scripts/assets instead, and copying them twice wastes ~2 MB.
fs.rmSync(stagingRoot, { recursive: true, force: true });
fs.mkdirSync(stagingRoot, { recursive: true });
fs.rmSync(mirrorSrc, { recursive: true, force: true });
fs.cpSync(canonicalSrc, mirrorSrc, {
  recursive: true,
  force: true,
  filter: (source: string) =>
    source !== canonicalSrcAssets && !isInside(canonicalSrcAssets, source),
});

// 3. Merge both asset roots into one directory.
fs.rmSync(mirrorAssets, { recursive: true, force: true });
for (const source of [canonicalRootAssets, canonicalSrcAssets]) {
  fs.cpSync(source, mirrorAssets, { recursive: true, force: true });
}

// 4. Re-express every relative specifier for the mirror's deeper location.
const rewritten = rewriteSpecifiers();

// 5. Copy the root-level Snack contract and rewrite its asset paths.
copyRootFiles();

// 6. Structural checks.
for (const relativePath of REQUIRED_MIRROR_PATHS) {
  if (!fs.existsSync(path.join(stagingRoot, relativePath))) {
    fail(`staging tree is incomplete: ${relativePath}`);
  }
}
assertAtlas();
assertAppJsonAssets();

// 7. The guard tsc cannot provide — tsconfig.json excludes scripts/, so the
//    mirror is never type-checked. Without this, a broken relative path only
//    shows up as a runtime error after uploading to Snack.
const failures = checkSnackImports(mirrorSrc);
if (failures.length > 0) {
  fail(
    `${failures.length} unresolved import(s) in the mirror:\n  ` +
      failures.join('\n  '),
  );
}

// 8. Report the Snack payload — binary assets are the usual upload failure point.
const srcBytes = directorySize(mirrorSrc);
const assetBytes = directorySize(mirrorAssets);
const stagingFiles = fileSizes(stagingRoot);
const payloadBytes = stagingFiles.reduce((total, file) => total + file.bytes, 0);
const topLevelSizes = new Map<string, number>();
for (const file of stagingFiles) {
  const topLevel = file.relativePath.split(path.sep)[0]!;
  topLevelSizes.set(topLevel, (topLevelSizes.get(topLevel) ?? 0) + file.bytes);
}
console.log('sync:snack — complete staging tree generated in snack-out/.');
console.log(
  `  scripts/src     ${listFilesRelative(mirrorSrc).length} files, ${megabytes(srcBytes)}`,
);
console.log(
  `  scripts/assets  ${listFilesRelative(mirrorAssets).length} files, ${megabytes(assetBytes)}`,
);
console.log(`  Snack payload   ${megabytes(payloadBytes)}`);
console.log(`  specifiers rewritten in ${rewritten} file(s)`);
console.log(
  `  import guard    ${walkSources(mirrorSrc).length} source files checked, every import resolves`,
);
console.log('  top-level sizes:');
for (const [directory, bytes] of [...topLevelSizes].sort((a, b) => b[1] - a[1])) {
  console.log(`    ${directory.padEnd(16)} ${megabytes(bytes)}`);
}
console.log('  largest files:');
for (const file of stagingFiles.slice(0, 5)) {
  console.log(`    ${file.relativePath}  ${megabytes(file.bytes)}`);
}
if (payloadBytes > SOFT_PAYLOAD_LIMIT) {
  const largestDirectory = [...topLevelSizes].sort((a, b) => b[1] - a[1])[0];
  console.warn(
    `WARNING: Snack payload exceeds ${megabytes(SOFT_PAYLOAD_LIMIT)}; ` +
      `${largestDirectory?.[0] ?? 'unknown'} is largest. If Snack upload or save fails, reduce here first.`,
  );
}
