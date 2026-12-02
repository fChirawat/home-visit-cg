/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverActions: { bodySizeLimit: '10mb' },
    // Re-use a visited page from the client router cache for 30 s instead of re-loading it from the server
    // (every role page is dynamic, so Next 15's default is 0 s = always re-fetch). Our own saves are never
    // stale: every server action calls revalidatePath('/', 'layout'), and login/logout set cookies — both
    // purge this cache. Changes made by *other* users show up after at most 30 s (or on F5).
    staleTimes: { dynamic: 30 },
  },
};

export default nextConfig;
