// Runtime env access (dynamic keys so Next.js does not inline values at build time).
const e = (k: string) => process.env[k];

export const env = {
  backend: () => (e('DATA' + '_BACKEND') || 'supabase') as 'supabase' | 'memory' | 'postgres',
  demo: () => e('NEXT_PUBLIC' + '_DEMO_MODE') === 'true',
  cgPrefix: () => e('CG_CODE' + '_PREFIX') || '',
  supabaseUrl: () => e('NEXT_PUBLIC' + '_SUPABASE_URL') || '',
  supabaseAnon: () => e('NEXT_PUBLIC' + '_SUPABASE_ANON_KEY') || '',
  serviceRole: () => e('SUPABASE' + '_SERVICE_ROLE_KEY') || '',
  sessionSecret: () => e('SESSION' + '_SECRET') || 'dev-insecure-session-secret',
  /** optional public base URL for e-mailed links (e.g. https://homevisit.example.com); default = request origin */
  appUrl: () => e('APP' + '_URL') || '',
  /** owner request: which รพ.สต. account the demo card "เจ้าหน้าที่ รพ.สต." signs in as (default the seeded บ้านเวียง) */
  demoHosp: () => e('DEMO' + '_HOSP_EMAIL') || 'wiang@example.com',
  /** owner request: which CG account the demo card "ผู้ดูแลคนไข้ (CG)" signs in as (default the seeded สายใจ) */
  demoCg: () => e('DEMO' + '_CG_EMAIL') || 'saijai@example.com',
  testReset: () => e('ENABLE' + '_TEST_RESET') === '1',
  /** owner request: daily job (Vercel Cron) — its secret, and the file-storage size of the plan in MB (Free = 1024) */
  cronSecret: () => e('CRON' + '_SECRET') || '',
  storageLimitMb: () => Number(e('STORAGE' + '_LIMIT_MB')) || 1024,
};
