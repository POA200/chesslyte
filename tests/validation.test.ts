import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "@/server/validation/auth";
import {
  changePasswordSchema,
  preferencesSchema,
  profileSchema,
} from "@/server/validation/settings";

describe("registerSchema", () => {
  const valid = {
    username: "  New_Player ",
    email: "Player@Example.COM",
    password: "strong-pass-123",
    confirmPassword: "strong-pass-123",
  };

  it("normalizes username and email", () => {
    const result = registerSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.username).toBe("new_player");
      expect(result.data.email).toBe("player@example.com");
    }
  });

  it("rejects mismatched passwords", () => {
    const result = registerSchema.safeParse({
      ...valid,
      confirmPassword: "different-password",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid usernames and short passwords", () => {
    expect(
      registerSchema.safeParse({ ...valid, username: "no spaces!" }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ ...valid, password: "short", confirmPassword: "short" }).success,
    ).toBe(false);
  });
});

describe("loginSchema", () => {
  it("accepts username or email identifiers", () => {
    expect(
      loginSchema.safeParse({ identifier: "demo", password: "x" }).success,
    ).toBe(true);
    expect(
      loginSchema.safeParse({ identifier: "demo@chesslyte.app", password: "x" })
        .success,
    ).toBe(true);
  });

  it("requires an identifier and password", () => {
    expect(loginSchema.safeParse({ identifier: " ", password: "x" }).success).toBe(
      false,
    );
    expect(loginSchema.safeParse({ identifier: "demo", password: "" }).success).toBe(
      false,
    );
  });
});

describe("profileSchema", () => {
  it("converts an empty bio to null", () => {
    const result = profileSchema.safeParse({ displayName: "Demo", bio: "   " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.bio).toBeNull();
  });

  it("rejects too-short display names", () => {
    expect(
      profileSchema.safeParse({ displayName: "D", bio: "" }).success,
    ).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("rejects reusing the current password", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "same-password-1",
      newPassword: "same-password-1",
      confirmPassword: "same-password-1",
    });
    expect(result.success).toBe(false);
  });
});

describe("preferencesSchema", () => {
  it("coerces checkbox values and numeric strings", () => {
    const result = preferencesSchema.safeParse({
      boardTheme: "FOREST",
      pieceSet: "CLASSIC",
      soundEnabled: "on",
      showCoordinates: undefined,
      animationsEnabled: "true",
      dailyGoalMinutes: "30",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.soundEnabled).toBe(true);
      expect(result.data.showCoordinates).toBe(false);
      expect(result.data.animationsEnabled).toBe(true);
      expect(result.data.dailyGoalMinutes).toBe(30);
    }
  });

  it("rejects out-of-range goals and unknown themes", () => {
    const base = {
      boardTheme: "FOREST",
      pieceSet: "CLASSIC",
      soundEnabled: true,
      showCoordinates: true,
      animationsEnabled: true,
    };
    expect(
      preferencesSchema.safeParse({ ...base, dailyGoalMinutes: 2 }).success,
    ).toBe(false);
    expect(
      preferencesSchema.safeParse({ ...base, dailyGoalMinutes: 500 }).success,
    ).toBe(false);
    expect(
      preferencesSchema.safeParse({ ...base, boardTheme: "NEON" }).success,
    ).toBe(false);
  });
});
