/**
 * Snack mirror guard.
 *
 * Resolves every relative import / require in a source tree and fails on
 * anything Snack's bundler could not resolve at runtime.
 *
 * Why this exists: `tsconfig.json` excludes `scripts/`, so `tsc --noEmit`
 * never type-checks the generated Snack mirror under `scripts/src`. Without
 * this guard, a broken relative path only surfaces as a runtime
 * `Cannot find file './themeTypes'` *after* uploading to Snack.
 *
 * Usage:
 *   tsx scripts/check-snack-imports.ts          # checks snack-out/scripts/src
 *   tsx scripts/check-snack-imports.ts src      # checks the canonical tree
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx'];
const PLATFORM_SUFFIXES = ['', '.native', '.web', '.ios', '.android'];

/**
 * `from '...'`, `import('...')` and `require('...')` with a relative specifier.
 * Group 2 is the specifier. Build a fresh instance per file — a shared global
 * regex would carry `lastIndex` between callers.
 */
export function relativeSpecifierPattern(): RegExp {
  return /(?:from\s*|import\s*\(\s*|require\s*\(\s*)(['"])(\.[^'"]+)\1/g;
}

export function walkSources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return walkSources(path);
    return SOURCE_EXTENSIONS.includes(extname(path)) ? [path] : [];
  });
}

/** True when Metro could resolve `specifier` from `fromFile`. */
export function resolvesSpecifier(fromFile: string, specifier: string): boolean {
  const base = resolve(dirname(fromFile), specifier);

  // Fully-qualified paths: asset requires (.png / .mp3) and explicit extensions.
  if (existsSync(base) && statSync(base).isFile()) return true;

  const asFile = PLATFORM_SUFFIXES.some((platform) =>
    SOURCE_EXTENSIONS.some((extension) =>
      existsSync(`${base}${platform}${extension}`),
    ),
  );
  if (asFile) return true;

  return PLATFORM_SUFFIXES.some((platform) => {
    const directory = `${base}${platform}`;
    if (!existsSync(directory) || !statSync(directory).isDirectory()) return false;
    return SOURCE_EXTENSIONS.some((extension) =>
      existsSync(join(directory, `index${extension}`)),
    );
  });
}

/** One human-readable line per problem. Empty array means the tree is clean. */
export function checkSnackImports(rootDir: string): string[] {
  const root = resolve(rootDir);
  if (!existsSync(root)) return [`missing source root: ${rootDir}`];

  const failures: string[] = [];

  for (const file of walkSources(root)) {
    const label = relative(process.cwd(), file);
    const source = readFileSync(file, 'utf8');

    if (/from\s+['"]expo-router['"]|require\(\s*['"]expo-router['"]\s*\)/.test(source)) {
      failures.push(
        `${label}: direct expo-router runtime import — Snack boots from App.js and has no router entry`,
      );
    }
    if (/from\s+['"]@\/|require\(\s*['"]@\//.test(source)) {
      failures.push(
        `${label}: '@/' path alias — Snack's bundler does not read tsconfig paths`,
      );
    }
    for (const match of source.matchAll(relativeSpecifierPattern())) {
      const specifier = match[2]!;
      if (!resolvesSpecifier(file, specifier)) {
        failures.push(`${label}: unresolved ${specifier}`);
      }
    }
  }

  return failures;
}

function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return resolve(entry) === resolve(fileURLToPath(import.meta.url));
}

if (isDirectRun()) {
  const target = process.argv[2] ?? 'snack-out/scripts/src';
  const failures = checkSnackImports(target);
  if (failures.length > 0) {
    console.error(`check:imports — ${failures.length} problem(s) in ${target}:`);
    console.error(failures.map((line) => `  ${line}`).join('\n'));
    process.exit(1);
  }
  const checked = walkSources(resolve(target)).length;
  console.log(`check:imports — ${checked} source files in ${target}; every import resolves.`);
}
