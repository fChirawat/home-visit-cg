import 'server-only';
import { notFound } from 'next/navigation';
import { worldFor } from '@/lib/auth/session';
import type { Role } from '@/lib/domain/types';
import { App } from './App';

type Props = { params: Promise<Record<string, string>> };

/** Server page factory: loads the permission-filtered world and renders Reference page `<role>.<pg>`. */
export function rolePage(role: Role, pg: string, arg?: 'code' | 'id') {
  return async function Page({ params }: Props) {
    const w = await worldFor(role);
    let x: string | null = null;
    if (arg) {
      x = decodeURIComponent((await params)[arg]);
      const found = arg === 'code' ? w.PT.some((p) => p.id === x) : w.V.some((v) => v.id === x);
      if (!found) notFound();
    }
    return <App world={w} pg={pg} x={x} />;
  };
}
