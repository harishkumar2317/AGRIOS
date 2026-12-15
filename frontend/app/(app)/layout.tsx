import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { FarmProvider } from "@/lib/farm-context";

/**
 * Layout for every in-app module page: sidebar + top bar + farm selection.
 * The marketing landing page lives outside this group at `/`.
 *
 * AppShell reads the current pathname (a runtime value) for nav highlighting,
 * so it is wrapped in Suspense to satisfy Next.js 16 cacheComponents prerendering.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <FarmProvider>
      <Suspense fallback={<div className="min-h-screen bg-stone-50" />}>
        <AppShell>{children}</AppShell>
      </Suspense>
    </FarmProvider>
  );
}
