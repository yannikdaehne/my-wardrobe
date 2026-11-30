import { BottomNav } from "./bottom-nav";
import { MobileHeader } from "./mobile-header";
import { Sidebar } from "./sidebar";

export function AppShell({ email, children }: { email: string | null; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-sm focus:bg-ink focus:px-4 focus:py-2 focus:text-on-ink"
      >
        Zum Inhalt springen
      </a>
      <Sidebar email={email} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader />
        <main id="main" className="flex-1 pb-tabbar lg:pb-0">
          <div className="mx-auto w-full max-w-7xl px-page pt-6 pb-10 md:px-10 md:pt-10 lg:px-14 lg:pt-14">
            {children}
          </div>
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
