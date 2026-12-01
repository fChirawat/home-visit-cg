import { StoreProvider } from '@/components/store';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <StoreProvider>{children}</StoreProvider>;
}
