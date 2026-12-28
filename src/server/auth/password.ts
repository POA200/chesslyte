import { hash, verify, type Algorithm } from "@node-rs/argon2";

// OWASP-recommended Argon2id baseline (19 MiB, 2 iterations, 1 lane).
// The numeric value 2 matches Algorithm.Argon2id; the package exposes its enum
// as an ambient const enum, which cannot be referenced by value with isolatedModules.
const ARGON2ID: Algorithm = 2 as Algorithm;

const ARGON2_OPTIONS = {
  algorithm: ARGON2ID,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const;

// Used to equalise timing when an account does not exist. Never a real password.
const DUMMY_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$K69cwMsFXrkWkv7ideTF2w$ht77Kq7cQxKArlXP6ocShzbu8q8G6OYfs1z2P3Y2FGw";

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

export async function verifyDummyPassword(password: string): Promise<void> {
  try {
    await verify(DUMMY_HASH, password);
  } catch {
    // Intentionally ignore mismatches and malformed input.
  }
}
