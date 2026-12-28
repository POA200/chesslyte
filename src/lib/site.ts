function normalizeUrl(url: string): string {
  return url.replace(/\/+$/, "");
}

/**
 * Resolves the public application URL. Prefers NEXT_PUBLIC_APP_URL and falls
 * back to the Vercel-provided deployment URLs so metadata and secure-cookie
 * detection work on Vercel even when the variable is not explicitly set.
 */
export function resolveAppUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return normalizeUrl(process.env.NEXT_PUBLIC_APP_URL);
  }

  const vercelUrl =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercelUrl) {
    return normalizeUrl(`https://${vercelUrl}`);
  }

  return "http://localhost:3000";
}

export const siteConfig = {
  name: "Chesslyte",
  tagline: "Learn chess with intention.",
  description:
    "A calm, structured workspace to learn chess, train tactics, and play with friends.",
  url: resolveAppUrl(),
  version: "0.1.0",
} as const;

export const siteMetadata = {
  title: "Chesslyte",
  titleTemplate: "%s · Chesslyte",
  description: siteConfig.description,
} as const;
