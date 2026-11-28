import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { Spinner } from "@/components/ui";

export const instant = false;

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<Spinner />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
