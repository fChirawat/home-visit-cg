// Thai / Buddhist-era formatting constants and helpers (verbatim from the Reference).

export const AB = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const MN = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
export const DN = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
export const DAYF = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
export const PRN: Record<string, string> = { ช: 'เช้า', ก: 'กลางวัน', ย: 'เย็น' };
export const RN = PRN;
export const CL: Record<string, string> = { รอตรวจ: 'w', ตรวจแล้ว: 'o', รอเยี่ยม: '', เปิดใช้งาน: 'o', ระงับใช้งาน: 'g' };
export const ROUNDS = ['ช', 'ก', 'ย'] as const;
export const ROUND_BTNS: [string, string][] = [
  ['ช', 'เช้า'],
  ['ก', 'กลางวัน'],
  ['ย', 'เย็น'],
];

/** TL(s): round names joined by ', ' */
export const TL = (s: string) => [...s].map((c) => PRN[c]).join(', ');

/** 'D MMM YYYY(BE) · HH:mm' from Y/M/D/h/m parts */
export const visitDateStr = (y: number, m: number, d: number, hh: number, mm: number) =>
  `${d} ${AB[m]} ${y + 543} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

/** 'D MMM YYYY(BE)' */
export const shortDate = (y: number, m: number, d: number) => `${d} ${AB[m]} ${y + 543}`;

const TZ = () => process.env['APP' + '_TZ'] || 'Asia/Bangkok';

/** Calendar parts of an instant in the app time zone. */
export function zonedParts(date: Date, tz = TZ()) {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(date)) o[p.type] = p.value;
  return { y: +o.year, m: +o.month - 1, d: +o.day, hh: +o.hour, mm: +o.minute };
}

/** Today in the app time zone, or APP_FIXED_TODAY. */
export function todayParts(): { TY: number; TM: number; TD: number } {
  const fixed = process.env['APP' + '_FIXED_TODAY'];
  if (fixed && /^\d{4}-\d{2}-\d{2}$/.test(fixed)) {
    const [y, m, d] = fixed.split('-').map(Number);
    return { TY: y, TM: m - 1, TD: d };
  }
  const p = zonedParts(new Date());
  return { TY: p.y, TM: p.m, TD: p.d };
}

/** Name prefixes (Reference PFD / PFX / sp). */
export const PFD = ['นาย', 'นาง', 'นางสาว', 'เด็กชาย', 'เด็กหญิง'];
export const PFX = ['เด็กหญิง', 'เด็กชาย', 'นางสาว', 'นาง', 'นาย'];
export const splitPrefix = (n: string): [string, string] => {
  const p = PFX.find((x) => (n || '').startsWith(x)) || '';
  return [p, (n || '').slice(p.length).trim()];
};
export const sp = splitPrefix;

/** Reference esc() */
export const esc = (t: unknown) =>
  String(t == null ? '' : t)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
