import { AppShell } from "@/components/app-shell";
import { FarmProvider } from "@/lib/farm-context";

/**
 * Layout for every in-app module page: sidebar + top bar + farm selection.
 * The marketing landing page lives outside this group at `/`.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <FarmProvider>
      <AppShell>{children}</AppShell>
    </FarmProvider>
  );
}
