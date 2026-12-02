// Runtime env access (dynamic keys so Next.js does not inline values at build time).
const e = (k: string) => process.env[k];

export const env = {
  backend: () => (e('DATA' + '_BACKEND') || 'supabase') as 'supabase' | 'memory' | 'postgres',
  demo: () => e('NEXT_PUBLIC' + '_DEMO_MODE') === 'true',
  /** owner-requested notification bell (not in the Reference); parity runs set NOTIFY_BELL=false */
  bell: () => e('NOTIFY' + '_BELL') !== 'false',
  cgPrefix: () => e('CG_CODE' + '_PREFIX') || '',
  supabaseUrl: () => e('NEXT_PUBLIC' + '_SUPABASE_URL') || '',
  supabaseAnon: () => e('NEXT_PUBLIC' + '_SUPABASE_ANON_KEY') || '',
  serviceRole: () => e('SUPABASE' + '_SERVICE_ROLE_KEY') || '',
  sessionSecret: () => e('SESSION' + '_SECRET') || 'dev-insecure-session-secret',
  testReset: () => e('ENABLE' + '_TEST_RESET') === '1',
};
