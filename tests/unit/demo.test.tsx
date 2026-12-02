// §14.2: DEMO_MODE=false removes the prototype paragraph, the role cards and the footer note; true keeps them.
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push() {}, replace() {}, refresh() {}, back() {} }) }));
vi.mock('@/app/actions', () => ({}));

import { Login } from '@/components/Login';
import { App } from '@/components/App';
import { StoreProvider } from '@/components/store';
import { WorldProvider } from '@/components/world';
import type { World } from '@/lib/domain/types';

const world = (demo: boolean): World => ({
  today: { TY: 2026, TM: 11, TD: 1 },
  role: 'admin',
  me: '',
  meName: 'ผู้ดูแลระบบ',
  hospName: '',
  PT: [],
  V: [],
  CGS: [],
  AC: [{ n: 'รพ.สต. บ้านเวียง', c: 'HC001', e: 'wiang@example.com', s: 'เปิดใช้งาน' }],
  nextCgCode: '',
  demo,
});

describe('demo mode switch', () => {
  it('login: demo=true renders paragraph + 3 role cards, demo=false renders neither', () => {
    const on = renderToString(<Login demo={true} />);
    const off = renderToString(<Login demo={false} />);
    expect(on).toContain('ต้นแบบนี้ยังไม่ตรวจรหัสผ่านจริง เลือก role ด้านล่างเพื่อทดลองใช้ ข้อมูลทั้งหมดเป็นตัวอย่าง');
    expect(on.match(/class="rb"/g)?.length).toBe(3);
    expect(off).not.toContain('ต้นแบบนี้');
    expect(off).not.toContain('class="rb"');
    expect(off).toContain('id="l1"');
    expect(off).toContain('id="l2"');
  });
  it('shell: footer note only in demo mode', () => {
    const on = renderToString(
      <StoreProvider>
        <WorldProvider world={world(true)}>
          <App pg="h" />
        </WorldProvider>
      </StoreProvider>,
    );
    const off = renderToString(
      <StoreProvider>
        <WorldProvider world={world(false)}>
          <App pg="h" />
        </WorldProvider>
      </StoreProvider>,
    );
    expect(on).toContain('ข้อมูลตัวอย่างสำหรับการออกแบบ');
    expect(off).not.toContain('ข้อมูลตัวอย่างสำหรับการออกแบบ');
    expect(off).toContain('ภาพรวมบัญชี รพ.สต.');
  });
});
