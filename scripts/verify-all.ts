import { spawnSync } from 'node:child_process';

const checks = [
  ['typecheck', 'npm run typecheck'],
  ['typecheck:scripts', 'npm run typecheck:scripts'],
  ['check:imports', 'npm run check:imports'],
  ['test:unit', 'npm run test:unit'],
  ['test:field-staging', 'npm run test:field-staging'],
  ['test:map', 'npm run test:map'],
  ['test:battle-loop', 'npx tsx scripts/verify-battle-loop.ts'],
  ['test:encounter-ui', 'npm run test:encounter-ui'],
  ['test:reanimated-web', 'npm run test:reanimated-web'],
  ['test:checkpoint', 'npx tsx scripts/verify-checkpoint.ts'],
  ['test:run-feedback', 'npx tsx scripts/verify-run-feedback.ts'],
  ['test:battle-layout', 'npx tsx scripts/verify-battle-layout.ts'],
  ['test:audio-lifecycle', 'npx tsx scripts/verify-audio-lifecycle.ts'],
  ['test:app-lifecycle', 'npx tsx scripts/verify-app-lifecycle.ts'],
  ['test:touch-guide', 'npx tsx scripts/verify-touch-guide.ts'],
] as const;

let failed = 0;
for (const [name, command] of checks) {
  const startedAt = Date.now();
  const result = spawnSync(command, { shell: true, stdio: 'inherit', windowsHide: true });
  const code = result.error ? 1 : result.status ?? 1;
  const elapsedMs = Date.now() - startedAt;
  console.log(`[test:all] ${name}: exit ${code} in ${elapsedMs}ms (${command})`);
  if (code !== 0) failed += 1;
}

process.exitCode = failed === 0 ? 0 : 1;
