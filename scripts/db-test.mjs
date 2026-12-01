// §11.6 DB tests: applies migrations + seed to a local Supabase (needs Docker + Supabase CLI) and runs the RLS matrix.
// Prints `SKIPPED (no docker)` and exits 0 when Docker is not available.
import { spawnSync } from 'node:child_process';

const sh = (cmd, args) => spawnSync(cmd, args, { stdio: 'pipe', encoding: 'utf8', shell: process.platform === 'win32' });

const docker = sh('docker', ['info', '--format', '{{.ServerVersion}}']);
// `docker info` may exit 0 while printing a connection error when the daemon is down -> require a version string
if (docker.status !== 0 || !/^\d+\.\d+/.test((docker.stdout || '').trim())) {
  console.log('SKIPPED (no docker)');
  process.exit(0);
}
const cli = sh('npx', ['--yes', 'supabase@2', '--version']);
if (cli.status !== 0) {
  console.log('SKIPPED (no supabase CLI)');
  process.exit(0);
}
const run = (args) => {
  const r = spawnSync('npx', ['--yes', 'supabase@2', ...args], { stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) process.exit(r.status || 1);
};
run(['start']);
run(['db', 'reset']);
const psql = spawnSync('psql', ['postgresql://postgres:postgres@127.0.0.1:54322/postgres', '-v', 'ON_ERROR_STOP=1', '-f', 'supabase/tests/rls.sql'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(psql.status || 0);
