import Link from "next/link";
import { BrandLogo } from "@/components/shared/brand-logo";
import { requireGuest } from "@/server/auth/session";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireGuest();

  return (
    <div className="flex min-h-dvh flex-col bg-muted/30">
      <header className="flex h-16 shrink-0 items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo href="/" />
        <Link
          href="/"
          className="rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Back to home
        </Link>
      </header>
      <main
        id="main-content"
        className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6"
      >
        <div className="w-full max-w-md">{children}</div>
      </main>
      <footer className="shrink-0 px-4 py-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Chesslyte
      </footer>
    </div>
  );
}
