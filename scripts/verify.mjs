// Runs §11 verification steps 7 -> 1 and exits non-zero on any failure.
import { spawnSync } from 'node:child_process';

const env = {
  ...process.env,
  DATA_BACKEND: 'memory',
  NEXT_PUBLIC_DEMO_MODE: 'true',
  APP_FIXED_TODAY: '2026-12-01',
  APP_TZ: 'Asia/Bangkok',
  CG_CODE_PREFIX: '6911',
  NEXT_TELEMETRY_DISABLED: '1',
};

const steps = [
  ['7a typecheck', 'pnpm', ['exec', 'tsc', '--noEmit']],
  ['7b lint', 'pnpm', ['run', 'lint']],
  ['7c build', 'pnpm', ['exec', 'next', 'build']],
  ['6 db tests', 'node', ['scripts/db-test.mjs']],
  ['5 unit + domain equivalence', 'pnpm', ['exec', 'vitest', 'run']],
  ['4 e2e behaviour flows', 'pnpm', ['exec', 'playwright', 'test', '--project=e2e']],
  ['1-3 parity (text, DOM-class, visual)', 'pnpm', ['exec', 'playwright', 'test', '--project=parity']],
];

const results = [];
let failed = false;
for (const [name, cmd, args] of steps) {
  console.log(`\n=== ${name} ===`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });
  const ok = r.status === 0;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed = true;
}
console.log('\n=== verify summary ===\n' + results.join('\n'));
process.exit(failed ? 1 : 0);
