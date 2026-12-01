// HMAC-signed tokens (Web Crypto: works in middleware/edge and in node).
const enc = new TextEncoder();

async function key(secret: string) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}
const b64 = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export async function sign(value: string, secret: string) {
  const s = await crypto.subtle.sign('HMAC', await key(secret), enc.encode(value));
  return `${value}.${b64(s)}`;
}

export async function unsign(token: string | undefined, secret: string): Promise<string | null> {
  if (!token) return null;
  const i = token.lastIndexOf('.');
  if (i < 1) return null;
  const value = token.slice(0, i);
  const good = await sign(value, secret);
  return good === token ? value : null;
}

export const ROLE_COOKIE = 'hv_role';
export const SESSION_COOKIE = 'hv_session';
export const HOME: Record<string, string> = { admin: '/admin', hosp: '/hosp', cg: '/cg' };
