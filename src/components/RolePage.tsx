import 'server-only';
import { notFound } from 'next/navigation';
import { canOpen } from '@/lib/auth/session';
import type { Role } from '@/lib/domain/types';
import { App } from './App';

type Props = { params: Promise<Record<string, string>> };

/**
 * Server page factory for Reference page `<role>.<pg>`. The data comes from the role layout (loaded once,
 * see RoleShell), so list pages need no database work on navigation. Pages with an argument only run a
 * small permission-aware existence check so a URL the user may not open still answers 404.
 */
export function rolePage(role: Role, pg: string, arg?: 'code' | 'id') {
  return async function Page({ params }: Props) {
    let x: string | null = null;
    if (arg) {
      x = decodeURIComponent((await params)[arg]);
      if (!(await canOpen(role, arg === 'code' ? 'patient' : 'visit', x))) notFound();
    }
    return <App pg={pg} x={x} />;
  };
}
