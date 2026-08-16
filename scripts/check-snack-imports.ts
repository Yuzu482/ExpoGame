import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';

const root = resolve('scripts/src');
const sourceExtensions = ['.ts', '.tsx', '.js', '.jsx'];
const platformExtensions = ['', '.native', '.web'];
const failures: string[] = [];

function walk(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory()
      ? walk(path)
      : sourceExtensions.includes(extname(path))
        ? [path]
        : [];
  });
}

function resolvesImport(fromFile: string, importPath: string): boolean {
  const base = resolve(dirname(fromFile), importPath);
  if (existsSync(base)) return true;
  return platformExtensions.some((platform) =>
    sourceExtensions.some((extension) => existsSync(`${base}${platform}${extension}`)),
  ) || platformExtensions.some((platform) => {
    const directory = `${base}${platform}`;
    return existsSync(directory) && statSync(directory).isDirectory() &&
      sourceExtensions.some((extension) => existsSync(join(directory, `index${extension}`)));
  });
}

for (const file of walk(root)) {
  const source = readFileSync(file, 'utf8');
  if (/from\s+['"]expo-router['"]|require\(['"]expo-router['"]\)/.test(source)) {
    failures.push(`${file}: direct expo-router runtime import`);
  }
  for (const match of source.matchAll(/(?:from\s+|import\s*\(|require\s*\()['"](\.[^'"]+)['"]/g)) {
    if (!resolvesImport(file, match[1])) failures.push(`${file}: unresolved ${match[1]}`);
  }
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}

console.log(`Checked ${walk(root).length} Snack source files; imports are valid.`);
