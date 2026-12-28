import { describe, expect, it } from "vitest";
import {
  hashPassword,
  verifyDummyPassword,
  verifyPassword,
} from "@/server/auth/password";
import {
  generateSessionToken,
  hashSessionToken,
} from "@/server/auth/session-token";

describe("password hashing", () => {
  it("hashes with Argon2id and never stores the plain text", async () => {
    const password = "correct horse battery staple";
    const digest = await hashPassword(password);

    expect(digest).not.toContain(password);
    expect(digest.startsWith("$argon2id$")).toBe(true);
  });

  it("verifies the correct password and rejects the wrong one", async () => {
    const digest = await hashPassword("strong-pass-123");

    await expect(verifyPassword(digest, "strong-pass-123")).resolves.toBe(true);
    await expect(verifyPassword(digest, "wrong-pass-123")).resolves.toBe(false);
  });

  it("returns false for malformed hashes instead of throwing", async () => {
    await expect(verifyPassword("not-a-hash", "anything")).resolves.toBe(
      false,
    );
  });

  it("does not throw when verifying against the dummy hash", async () => {
    await expect(
      verifyDummyPassword("any-password"),
    ).resolves.toBeUndefined();
  });
});

describe("session tokens", () => {
  it("generates unique, high-entropy tokens", () => {
    const first = generateSessionToken();
    const second = generateSessionToken();

    expect(first).not.toBe(second);
    expect(first.length).toBeGreaterThanOrEqual(40);
  });

  it("hashes tokens deterministically for database lookup", () => {
    const token = generateSessionToken();
    const hash = hashSessionToken(token);

    expect(hash).toHaveLength(64);
    expect(hashSessionToken(token)).toBe(hash);
    expect(hash).not.toBe(token);
  });
});
