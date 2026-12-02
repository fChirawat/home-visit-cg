// Runs §11 verification steps 7 -> 1, records per-suite status, regenerates PARITY.md, exits non-zero on any failure.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const env = {
  ...process.env,
  DATA_BACKEND: 'memory',
  NEXT_PUBLIC_DEMO_MODE: 'true',
  REFERENCE_MODE: 'true',
  APP_FIXED_TODAY: '2026-12-01',
  APP_TZ: 'Asia/Bangkok',
  CG_CODE_PREFIX: '6911',
  NEXT_TELEMETRY_DISABLED: '1',
};

// [suite key, label, command, args]
const steps = [
  ['typecheck', '7a typecheck (tsc --noEmit)', 'pnpm', ['exec', 'tsc', '--noEmit']],
  ['lint', '7b lint (eslint)', 'pnpm', ['run', 'lint']],
  ['build', '7c next build', 'pnpm', ['exec', 'next', 'build']],
  ['db', '6 db tests (supabase, needs docker)', 'node', ['scripts/db-test.mjs']],
  ['unit', '5 unit: domain equivalence, permissions, SQL (PGlite), CSS', 'pnpm', ['exec', 'vitest', 'run']],
  ['e2e', '4 e2e behaviour flows (Reference + App)', 'pnpm', ['exec', 'playwright', 'test', '--project=e2e']],
  ['parity', '1-3 parity: text, DOM-class, visual', 'pnpm', ['exec', 'playwright', 'test', '--project=parity']],
  ['extras', 'owner-requested additions: bell, CG phone (REFERENCE_MODE=false server)', 'pnpm', ['exec', 'playwright', 'test', '--project=extras']],
];

fs.rmSync('reference/extract/coverage', { recursive: true, force: true });
const results = [];
const status = {};
let failed = false;
for (const [key, name, cmd, args] of steps) {
  console.log(`\n=== ${name} ===`);
  const pipe = key === 'db';
  const r = spawnSync(cmd, args, { stdio: pipe ? 'pipe' : 'inherit', encoding: 'utf8', env, shell: process.platform === 'win32' });
  if (pipe) process.stdout.write((r.stdout || '') + (r.stderr || ''));
  const pass = r.status === 0;
  const skipped = pipe && /SKIPPED/.test(r.stdout || '');
  status[key] = pass;
  if (skipped) status[key + '_skipped'] = true;
  results.push(`${skipped ? 'SKIP' : pass ? 'PASS' : 'FAIL'}  ${name}${skipped ? ' — ' + (r.stdout || '').trim() : ''}`);
  if (!pass) failed = true;
}
fs.mkdirSync('test-results', { recursive: true });
fs.writeFileSync('test-results/verify-status.json', JSON.stringify(status, null, 2));
console.log('\n=== PARITY.md ===');
const gp = spawnSync('node', ['scripts/gen-parity.mjs'], { stdio: 'inherit', env, shell: process.platform === 'win32' });
results.push(`${gp.status === 0 ? 'PASS' : 'FAIL'}  PARITY.md generation`);
if (gp.status !== 0) failed = true;
console.log('\n=== verify summary ===\n' + results.join('\n'));
process.exit(failed ? 1 : 0);
