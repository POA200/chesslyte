import { describe, expect, it } from "vitest";
import { getSafeRedirectPath } from "@/lib/redirect";

describe("getSafeRedirectPath", () => {
  it("keeps a safe internal path", () => {
    expect(getSafeRedirectPath("/learn/openings")).toBe("/learn/openings");
  });

  it("falls back for missing or non-string input", () => {
    expect(getSafeRedirectPath(undefined)).toBe("/dashboard");
    expect(getSafeRedirectPath(null)).toBe("/dashboard");
    expect(getSafeRedirectPath(42)).toBe("/dashboard");
  });

  it("rejects external and protocol-relative URLs", () => {
    expect(getSafeRedirectPath("https://evil.example")).toBe("/dashboard");
    expect(getSafeRedirectPath("//evil.example")).toBe("/dashboard");
    expect(getSafeRedirectPath("/\\evil.example")).toBe("/dashboard");
  });

  it("rejects values containing line breaks", () => {
    expect(getSafeRedirectPath("/dashboard\r\nSet-Cookie: a=b")).toBe(
      "/dashboard",
    );
  });

  it("rejects auth pages to avoid redirect loops", () => {
    expect(getSafeRedirectPath("/login")).toBe("/dashboard");
    expect(getSafeRedirectPath("/register?next=/dashboard")).toBe("/dashboard");
  });

  it("uses a custom fallback when provided", () => {
    expect(getSafeRedirectPath("http://evil.example", "/learn")).toBe("/learn");
  });
});
