import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  userSettingsFindUnique: vi.fn(),
  aiConversationFindMany: vi.fn(),
  aiConversationFindFirst: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/db/client", () => ({
  prisma: {
    userSettings: { findUnique: mocks.userSettingsFindUnique },
    aiConversation: {
      findMany: mocks.aiConversationFindMany,
      findFirst: mocks.aiConversationFindFirst,
    },
  },
}));

import {
  changeUsernameSchema,
  deleteAccountSchema,
  notificationSettingsSchema,
  preferencesSchema,
  privacySchema,
  themePreferenceSchema,
} from "@/server/validation/settings";
import {
  BOARD_THEME_OPTIONS,
  BOARD_THEME_NAMES,
  boardThemeNameFromSetting,
} from "@/components/chess/board-theme";
import {
  PIECE_SET_OPTIONS,
  pieceSetNameFromSetting,
} from "@/components/chess/board-pieces";
import { DEFAULT_PREFERENCES, getPreferences } from "@/server/db/queries/settings";
import {
  getAiConversationDetail,
  listAiConversations,
} from "@/server/ai/conversations";

const COMPLETE_PREFERENCES = {
  boardTheme: "FOREST",
  pieceSet: "CLASSIC",
  soundEnabled: "on",
  showCoordinates: "true",
  animationsEnabled: "true",
  legalMoveIndicators: "true",
  highlightLastMove: "true",
  highlightCheck: "true",
  animationSpeed: "NORMAL",
  premoveMode: "MULTI",
  autoQueen: "false",
  confirmResignation: "true",
  confirmDrawOffers: "true",
  boardOrientation: "WHITE",
  defaultTimeControl: "10+0",
  defaultEngineStrength: "12",
  dailyGoalMinutes: "30",
  puzzleDifficulty: "INTERMEDIATE",
  preferredTrainingCategories: ["tactics", "endgames"],
  defaultLessonDifficulty: "BEGINNER",
  timezone: "Europe/Berlin",
  aiEnabled: "true",
  explanationStyle: "ADVANCED",
};

describe("settings validation", () => {
  it("accepts all supported board themes and piece sets", () => {
    for (const theme of BOARD_THEME_OPTIONS) {
      expect(
        preferencesSchema.safeParse({
          ...COMPLETE_PREFERENCES,
          boardTheme: theme.value,
        }).success,
      ).toBe(true);
    }
    for (const set of PIECE_SET_OPTIONS) {
      expect(
        preferencesSchema.safeParse({
          ...COMPLETE_PREFERENCES,
          pieceSet: set.value,
        }).success,
      ).toBe(true);
    }
  });

  it("normalizes strings and numbers from form data", () => {
    const parsed = preferencesSchema.safeParse(COMPLETE_PREFERENCES);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.soundEnabled).toBe(true);
    expect(parsed.data.premoveMode).toBe("MULTI");
    expect(parsed.data.autoQueen).toBe(false);
    expect(parsed.data.dailyGoalMinutes).toBe(30);
    expect(parsed.data.defaultEngineStrength).toBe(12);
    expect(parsed.data.preferredTrainingCategories).toEqual(["tactics", "endgames"]);
    expect(parsed.data.timezone).toBe("Europe/Berlin");
    expect(parsed.data.aiEnabled).toBe(true);
    expect(parsed.data.explanationStyle).toBe("ADVANCED");
  });

  it("rejects invalid themes, engines, goals, and timezones", () => {
    expect(
      preferencesSchema.safeParse({ ...COMPLETE_PREFERENCES, boardTheme: "NEON" }).success,
    ).toBe(false);
    expect(
      preferencesSchema.safeParse({ ...COMPLETE_PREFERENCES, pieceSet: "FUTURISTIC" }).success,
    ).toBe(false);
    expect(
      preferencesSchema.safeParse({ ...COMPLETE_PREFERENCES, defaultEngineStrength: "21" }).success,
    ).toBe(false);
    expect(
      preferencesSchema.safeParse({ ...COMPLETE_PREFERENCES, defaultEngineStrength: "-1" }).success,
    ).toBe(false);
    expect(
      preferencesSchema.safeParse({ ...COMPLETE_PREFERENCES, dailyGoalMinutes: "2" }).success,
    ).toBe(false);
    expect(
      preferencesSchema.safeParse({ ...COMPLETE_PREFERENCES, timezone: "Mars/Olympus" }).success,
    ).toBe(false);
    expect(
      preferencesSchema.safeParse({ ...COMPLETE_PREFERENCES, defaultTimeControl: "7+4" }).success,
    ).toBe(false);
    expect(
      preferencesSchema.safeParse({ ...COMPLETE_PREFERENCES, premoveMode: "ALWAYS" }).success,
    ).toBe(false);
  });

  it("applies safe defaults when optional new fields are absent", () => {
    const parsed = preferencesSchema.safeParse({
      boardTheme: "WOOD",
      pieceSet: "MINIMAL",
      soundEnabled: undefined,
      showCoordinates: "false",
      animationsEnabled: false,
      dailyGoalMinutes: "20",
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.soundEnabled).toBe(false);
    expect(parsed.data.showCoordinates).toBe(false);
    expect(parsed.data.legalMoveIndicators).toBe(true);
    expect(parsed.data.highlightLastMove).toBe(true);
    expect(parsed.data.highlightCheck).toBe(true);
    expect(parsed.data.animationSpeed).toBe("NORMAL");
    expect(parsed.data.premoveMode).toBe("ONE");
    expect(parsed.data.autoQueen).toBe(false);
    expect(parsed.data.boardOrientation).toBe("WHITE");
    expect(parsed.data.timezone).toBe("UTC");
    expect(parsed.data.aiEnabled).toBe(true);
  });

  it("validates privacy, notification, theme, and destructive operation schemas", () => {
    const privacy = privacySchema.safeParse({
      profileVisibility: "FRIENDS",
      gameVisibility: "PRIVATE",
      allowFriendRequests: "on",
      showOnlineStatus: null,
      aiHistoryEnabled: "true",
    });
    expect(privacy.success).toBe(true);
    if (privacy.success) {
      expect(privacy.data.allowFriendRequests).toBe(true);
      expect(privacy.data.showOnlineStatus).toBe(false);
      expect(privacy.data.aiHistoryEnabled).toBe(true);
    }
    expect(
      privacySchema.safeParse({
        profileVisibility: "EVERYONE",
        gameVisibility: "PUBLIC",
      }).success,
    ).toBe(false);

    const notifications = notificationSettingsSchema.safeParse({
      notifyFriendRequests: "on",
      notifyGameInvitations: null,
      notifyRematches: "true",
      notifyAchievements: "false",
      notifyTrainingMilestones: "on",
      notifyDailyReminders: "on",
    });
    expect(notifications.success).toBe(true);
    if (notifications.success) {
      expect(notifications.data.notifyFriendRequests).toBe(true);
      expect(notifications.data.notifyAchievements).toBe(false);
    }

    expect(themePreferenceSchema.safeParse({ theme: "DARK" }).success).toBe(true);
    expect(themePreferenceSchema.safeParse({ theme: "MIDNIGHT" }).success).toBe(false);
    expect(
      deleteAccountSchema.safeParse({
        currentPassword: "password-1",
        confirmation: "DELETE",
      }).success,
    ).toBe(true);
    expect(
      deleteAccountSchema.safeParse({
        currentPassword: "password-1",
        confirmation: "delete",
      }).success,
    ).toBe(false);
    expect(
      changeUsernameSchema.safeParse({ username: "new_name", currentPassword: "x" }).success,
    ).toBe(true);
  });
});

describe("board customization mappings", () => {
  it("exposes eight primary themes and maps every stored setting safely", () => {
    expect(BOARD_THEME_NAMES).toHaveLength(8);
    expect(BOARD_THEME_OPTIONS.map((option) => option.value)).toEqual([
      "FOREST",
      "BROWN",
      "BLUE",
      "PURPLE",
      "GRAY",
      "WOOD",
      "TOURNAMENT",
      "MINIMAL",
    ]);
    for (const theme of BOARD_THEME_OPTIONS) {
      expect(boardThemeNameFromSetting(theme.value)).toBe(
        theme.value.toLowerCase(),
      );
    }
    expect(boardThemeNameFromSetting(null)).toBe("forest");
    expect(boardThemeNameFromSetting("unknown")).toBe("forest");
  });

  it("maps all four piece sets safely", () => {
    expect(PIECE_SET_OPTIONS.map((option) => option.value)).toEqual([
      "CLASSIC",
      "MODERN",
      "MINIMAL",
      "WOOD",
    ]);
    expect(pieceSetNameFromSetting("CLASSIC")).toBe("classic");
    expect(pieceSetNameFromSetting("MODERN")).toBe("modern");
    expect(pieceSetNameFromSetting("MINIMAL")).toBe("minimal");
    expect(pieceSetNameFromSetting("WOOD")).toBe("wood");
    expect(pieceSetNameFromSetting(undefined)).toBe("classic");
    expect(pieceSetNameFromSetting("bogus")).toBe("classic");
  });
});

describe("settings queries and AI history privacy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns defaults when a user has no saved settings", async () => {
    mocks.userSettingsFindUnique.mockResolvedValue(null);
    await expect(getPreferences("user-1")).resolves.toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES.premoveMode).toBe("ONE");
  });

  it("hides AI history and refuses conversation detail when history is disabled", async () => {
    mocks.userSettingsFindUnique.mockResolvedValue({ aiHistoryEnabled: false });
    await expect(listAiConversations("user-1")).resolves.toEqual([]);
    await expect(getAiConversationDetail("user-1", "conv-1")).resolves.toBeNull();
    expect(mocks.aiConversationFindMany).not.toHaveBeenCalled();
    expect(mocks.aiConversationFindFirst).not.toHaveBeenCalled();
  });

  it("lists saved conversations when AI history is enabled", async () => {
    mocks.userSettingsFindUnique.mockResolvedValue({ aiHistoryEnabled: true });
    mocks.aiConversationFindMany.mockResolvedValue([
      {
        id: "conv-1",
        title: "Ruy Lopez",
        kind: "GENERAL",
        explanationStyle: "ADVANCED",
        updatedAt: new Date("2026-01-02T00:00:00.000Z"),
        _count: { messages: 2 },
      },
    ]);
    const list = await listAiConversations("user-1");
    expect(list).toEqual([
      {
        id: "conv-1",
        title: "Ruy Lopez",
        kind: "GENERAL",
        explanationStyle: "ADVANCED",
        updatedAt: "2026-01-02T00:00:00.000Z",
        messageCount: 2,
      },
    ]);
  });
});
