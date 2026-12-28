import Link from "next/link";
import { BrandMark } from "@/components/shared/brand-mark";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  href?: string;
  className?: string;
  textClassName?: string;
}

export function BrandLogo({
  href = "/",
  className,
  textClassName,
}: BrandLogoProps) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex w-fit items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      <BrandMark />
      <span
        className={cn(
          "font-heading text-[1.05rem] font-semibold tracking-tight",
          textClassName,
        )}
      >
        Chesslyte
      </span>
    </Link>
  );
}
