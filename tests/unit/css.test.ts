// §3: the Reference <style> is ported verbatim (byte-identical, same order) and the shell markup matches.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const ref = fs.readFileSync('reference/prototype.html', 'utf8');
const refCss = ref.match(/<style>\n([\s\S]*?)<\/style>/)![1];

describe('visual system', () => {
  it('globals.css === Reference <style> (verbatim)', () => {
    expect(fs.readFileSync('src/styles/globals.css', 'utf8')).toBe(refCss);
  });
  it('design tokens exist exactly in :root', () => {
    expect(refCss).toContain(':root{color-scheme:light;--bg:#f7f7f7;--cd:#F6F4EF;--bd:#d9d5cb;--tx:#000000;--mu:#38524c;--tl:#087e8b;--tn:#e5f2ee;--th:#EDEAE2;');
  });
  it('Reference files are untouched (copy === original)', () => {
    expect(fs.readFileSync('reference/prototype.html', 'utf8')).toBe(fs.readFileSync('home-visit-cg.html', 'utf8'));
  });
  it('layout keeps lang/viewport/title/font link', () => {
    const l = fs.readFileSync('src/app/layout.tsx', 'utf8');
    expect(l).toContain('<html lang="th">');
    expect(l).toContain("title: 'ระบบเยี่ยมบ้าน CG อ.เชียงของ'");
    expect(l).toContain("viewportFit: 'cover'");
    expect(l).toContain('https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;700&display=swap');
  });
});
