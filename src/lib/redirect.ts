const AUTH_PATHS = new Set(["/login", "/register"]);

/**
 * Only allow same-origin, absolute-path redirects. Rejects protocol-relative
 * URLs, absolute URLs, backslashes, and auth pages to avoid redirect loops.
 */
export function getSafeRedirectPath(
  value: unknown,
  fallback = "/dashboard",
): string {
  if (typeof value !== "string") return fallback;

  const path = value.trim();
  if (!path.startsWith("/") || path.startsWith("//")) return fallback;
  if (path.includes("\\") || /[\r\n]/.test(path)) return fallback;
  if (AUTH_PATHS.has(path.split("?")[0])) return fallback;

  return path;
}
