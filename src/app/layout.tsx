import type { Metadata, Viewport } from 'next';
import '@/styles/globals.css';
import '@/styles/loading.css';
import '@/styles/notify.css';
import '@/styles/mobile.css';
import '@/styles/sign.css';
import '@/styles/overlay.css';
import '@/styles/print.css';
import '@/styles/steps.css';
import '@/styles/missed.css';
import { LoadingBar } from '@/components/LoadingBar';
import { LinkForward } from '@/components/SetPassword';

export const metadata: Metadata = {
  title: 'ระบบเยี่ยมบ้าน CG อ.เชียงของ',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <head>
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;700&display=swap" />
      </head>
      <body>
        {children}
        <LoadingBar />
        <LinkForward />
      </body>
    </html>
  );
}
