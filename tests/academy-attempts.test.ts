import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  interface State {
    existingAttempt: Record<string, unknown> | null;
    existingProgress: Record<string, unknown> | null;
    savedProgress: Record<string, unknown>;
    lesson: Record<string, unknown> | null;
  }
  const state: State = {
    existingAttempt: null,
    existingProgress: null,
    savedProgress: {
      attempts: 1,
      correct: 1,
      mastery: 1,
      exerciseCompleted: true,
      status: "COMPLETED",
      bestTimeSeconds: 12,
      lastPracticedAt: new Date("2026-01-02T03:04:05.000Z"),
    },
    lesson: { id: "lesson-1" },
  };
  const tx = {
    academyPracticeAttempt: {
      findUnique: vi.fn(async () => state.existingAttempt),
      create: vi.fn(async () => ({ id: "attempt-1" })),
    },
    lessonProgress: {
      findUnique: vi.fn(async () => state.existingProgress),
      upsert: vi.fn(async () => state.savedProgress),
    },
    trainingLesson: {
      findFirst: vi.fn(async () => state.lesson),
    },
    userStatistics: {
      upsert: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    dailyActivity: {
      upsert: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
  };
  const $transaction = vi.fn(
    async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
  );
  return { state, tx, $transaction };
});

vi.mock("server-only", () => ({}));
vi.mock("@/server/db/client", () => ({
  prisma: { $transaction: mocks.$transaction },
}));

import {
  recordAcademyAttempt,
  setAcademyLessonCompletion,
} from "@/server/academy/attempts";

const BASE_INPUT = {
  userId: "user-1",
  lessonId: "lesson-1",
  attemptToken: "11111111-1111-4111-8111-111111111111",
  kind: "best-move",
  success: true,
  moves: [{ san: "Nf3", uci: "g1f3" }],
  timeSeconds: 12,
};

describe("recordAcademyAttempt idempotency and progress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state.existingAttempt = null;
    mocks.state.existingProgress = null;
    mocks.state.lesson = { id: "lesson-1" };
    mocks.state.savedProgress = {
      attempts: 1,
      correct: 1,
      mastery: 1,
      exerciseCompleted: true,
      status: "COMPLETED",
      bestTimeSeconds: 12,
      lastPracticedAt: new Date("2026-01-02T03:04:05.000Z"),
    };
  });

  it("returns an existing attempt without writing progress, attempts, or study stats", async () => {
    mocks.state.existingAttempt = {
      id: "existing-attempt",
      userId: BASE_INPUT.userId,
      lessonId: BASE_INPUT.lessonId,
      success: true,
    };
    mocks.state.existingProgress = {
      attempts: 1,
      correct: 1,
      mastery: 1,
      exerciseCompleted: true,
      status: "COMPLETED",
      bestTimeSeconds: 12,
      lastPracticedAt: new Date("2026-01-02T03:04:05.000Z"),
    };

    const result = await recordAcademyAttempt(BASE_INPUT);

    expect(result.duplicate).toBe(true);
    expect(result.success).toBe(true);
    expect(result.progress).toMatchObject({
      attempts: 1,
      correct: 1,
      mastery: 1,
      completed: true,
      bestTimeSeconds: 12,
    });
    expect(mocks.tx.lessonProgress.upsert).not.toHaveBeenCalled();
    expect(mocks.tx.academyPracticeAttempt.create).not.toHaveBeenCalled();
    expect(mocks.tx.userStatistics.upsert).not.toHaveBeenCalled();
    expect(mocks.tx.dailyActivity.upsert).not.toHaveBeenCalled();
  });

  it("rejects reusing an attempt token for another user or lesson", async () => {
    mocks.state.existingAttempt = {
      id: "existing-attempt",
      userId: "someone-else",
      lessonId: BASE_INPUT.lessonId,
      success: true,
    };

    await expect(recordAcademyAttempt(BASE_INPUT)).rejects.toThrow(
      /does not match/i,
    );
    expect(mocks.tx.lessonProgress.upsert).not.toHaveBeenCalled();
  });

  it("records a successful first attempt, increments mastery, and updates completion stats once", async () => {
    const result = await recordAcademyAttempt(BASE_INPUT);

    expect(result).toMatchObject({
      duplicate: false,
      success: true,
      attemptId: "attempt-1",
      progress: {
        attempts: 1,
        correct: 1,
        mastery: 1,
        exerciseCompleted: true,
        completed: true,
      },
    });
    expect(mocks.tx.lessonProgress.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          userId: "user-1",
          lessonId: "lesson-1",
          mastery: 1,
          attempts: 1,
          correct: 1,
          exerciseCompleted: true,
          status: "COMPLETED",
        }),
      }),
    );
    expect(mocks.tx.academyPracticeAttempt.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          attemptToken: BASE_INPUT.attemptToken,
          kind: "best-move",
          success: true,
          timeSeconds: 12,
        }),
      }),
    );
    expect(mocks.tx.userStatistics.upsert).toHaveBeenCalledTimes(1);
    expect(mocks.tx.dailyActivity.upsert).toHaveBeenCalledTimes(1);
  });

  it("records a failed attempt without increasing mastery or completing the exercise", async () => {
    mocks.state.existingProgress = {
      attempts: 2,
      correct: 1,
      mastery: 2,
      exerciseCompleted: false,
      status: "IN_PROGRESS",
      bestTimeSeconds: 20,
      lastPracticedAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    mocks.state.savedProgress = {
      attempts: 3,
      correct: 1,
      mastery: 2,
      exerciseCompleted: false,
      status: "IN_PROGRESS",
      bestTimeSeconds: 20,
      lastPracticedAt: new Date("2026-01-02T03:04:05.000Z"),
    };

    const result = await recordAcademyAttempt({
      ...BASE_INPUT,
      kind: "engine-play",
      success: false,
      moves: [{ san: "Kf3" }],
    });

    expect(result.success).toBe(false);
    expect(result.progress.mastery).toBe(2);
    expect(result.progress.exerciseCompleted).toBe(false);
    expect(mocks.tx.lessonProgress.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          attempts: 3,
          correct: 1,
          mastery: 2,
          status: "IN_PROGRESS",
          exerciseCompleted: false,
        }),
      }),
    );
    expect(mocks.tx.userStatistics.upsert).not.toHaveBeenCalled();
    expect(mocks.tx.dailyActivity.upsert).not.toHaveBeenCalled();
  });

  it("errors when the lesson does not exist", async () => {
    mocks.state.lesson = null;
    await expect(recordAcademyAttempt(BASE_INPUT)).rejects.toThrow(
      /Lesson not found/i,
    );
    expect(mocks.tx.lessonProgress.upsert).not.toHaveBeenCalled();
  });
});

describe("setAcademyLessonCompletion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state.lesson = { id: "lesson-1" };
    mocks.state.existingProgress = null;
    mocks.state.savedProgress = {
      attempts: 0,
      correct: 0,
      mastery: 0,
      exerciseCompleted: false,
      status: "COMPLETED",
      bestTimeSeconds: null,
      lastPracticedAt: null,
    };
  });

  it("marks a lesson complete manually and increments lesson stats once", async () => {
    const progress = await setAcademyLessonCompletion("user-1", "lesson-1", true);
    expect(progress.completed).toBe(true);
    expect(mocks.tx.userStatistics.upsert).toHaveBeenCalledTimes(1);
    expect(mocks.tx.dailyActivity.upsert).toHaveBeenCalledTimes(1);
  });

  it("does not double count stats when a lesson is already completed", async () => {
    mocks.state.existingProgress = {
      status: "COMPLETED",
      completedAt: new Date("2026-01-01T00:00:00.000Z"),
      exerciseCompleted: false,
      attempts: 0,
      correct: 0,
      mastery: 0,
      bestTimeSeconds: null,
      lastPracticedAt: null,
    };
    await setAcademyLessonCompletion("user-1", "lesson-1", true);
    expect(mocks.tx.userStatistics.upsert).not.toHaveBeenCalled();
    expect(mocks.tx.dailyActivity.upsert).not.toHaveBeenCalled();
  });

  it("decrements lesson and daily activity stats when a manual completion is undone", async () => {
    mocks.state.existingProgress = {
      status: "COMPLETED",
      completedAt: new Date("2026-01-01T00:00:00.000Z"),
      exerciseCompleted: false,
      attempts: 0,
      correct: 0,
      mastery: 0,
      bestTimeSeconds: null,
      lastPracticedAt: null,
    };
    mocks.state.savedProgress = {
      ...mocks.state.existingProgress,
      status: "IN_PROGRESS",
      completedAt: null,
    };

    const progress = await setAcademyLessonCompletion("user-1", "lesson-1", false);
    expect(progress.completed).toBe(false);
    expect(mocks.tx.userStatistics.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { lessonsCompleted: { decrement: 1 } },
      }),
    );
    expect(mocks.tx.dailyActivity.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { lessonsCompleted: { decrement: 1 } },
      }),
    );
  });

  it("keeps a lesson completed when it was completed by the exercise", async () => {
    mocks.state.existingProgress = {
      status: "COMPLETED",
      completedAt: new Date("2026-01-01T00:00:00.000Z"),
      exerciseCompleted: true,
      attempts: 1,
      correct: 1,
      mastery: 1,
      bestTimeSeconds: 12,
      lastPracticedAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    mocks.state.savedProgress = {
      ...mocks.state.existingProgress,
      status: "COMPLETED",
      completedAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    const progress = await setAcademyLessonCompletion("user-1", "lesson-1", false);
    expect(progress.completed).toBe(true);
    expect(mocks.tx.userStatistics.updateMany).not.toHaveBeenCalled();
  });
});
