import { Login } from '@/components/Login';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';

export default function LoginPage() {
  return <Login demo={env.demo()} />;
}
