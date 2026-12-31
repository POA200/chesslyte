import { BrandLogo } from "@/components/shared/brand-logo";
import { HeaderBreadcrumbs } from "@/components/layout/header-breadcrumbs";
import { MobileNav } from "@/components/layout/mobile-nav";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { NotificationBell } from "@/components/layout/notification-bell";
import type { NotificationCenterData } from "@/server/notifications/queries";
import { UserMenu } from "@/components/layout/user-menu";
import type { SessionUser } from "@/server/auth/session";

export function AppHeader({
  user,
  notifications,
}: {
  user: SessionUser;
  notifications: NotificationCenterData;
}) {
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-4 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-1.5">
        <MobileNav />
        <BrandLogo href="/dashboard" className="lg:hidden" />
        <HeaderBreadcrumbs />
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <NotificationBell data={notifications} />
        <ThemeToggle />
        <UserMenu
          displayName={user.displayName}
          username={user.username}
          avatarUrl={user.avatarUrl}
        />
      </div>
    </header>
  );
}
