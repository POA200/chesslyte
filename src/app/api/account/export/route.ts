import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      id: true,
      username: true,
      email: true,
      role: true,
      createdAt: true,
      lastLoginAt: true,
      lastSeenAt: true,
      profile: true,
      settings: true,
      statistics: true,
      aiSettings: true,
    },
  });
  const achievements = await prisma.userAchievement.findMany({
    where: { userId: user.id },
    orderBy: { unlockedAt: "asc" },
    select: {
      unlockedAt: true,
      achievement: {
        select: { slug: true, name: true, description: true, category: true },
      },
    },
  });
  const activityEvents = await prisma.activityEvent.findMany({
    where: { userId: user.id },
    orderBy: { occurredAt: "desc" },
    take: 10_000,
    select: {
      type: true,
      module: true,
      result: true,
      occurredAt: true,
      localDate: true,
      durationSeconds: true,
      sourceId: true,
      sourceLabel: true,
      xpAwarded: true,
      qualified: true,
    },
  });
  const games = await prisma.game.findMany({
    where: { OR: [{ whitePlayerId: user.id }, { blackPlayerId: user.id }] },
    orderBy: { createdAt: "desc" },
    take: 5_000,
    select: {
      id: true,
      status: true,
      result: true,
      termination: true,
      pgn: true,
      finalFen: true,
      timeControlBaseSeconds: true,
      timeControlIncrementSeconds: true,
      rated: true,
      startedAt: true,
      endedAt: true,
      createdAt: true,
      whiteName: true,
      blackName: true,
    },
  });
  const puzzleAttempts = await prisma.puzzleAttempt.findMany({
    where: { userId: user.id },
    orderBy: { attemptedAt: "desc" },
    take: 10_000,
    select: {
      puzzleId: true,
      mode: true,
      solved: true,
      ratingDelta: true,
      timeSpentSeconds: true,
      hintsUsed: true,
      attemptedAt: true,
    },
  });
  const lessonProgress = await prisma.lessonProgress.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    take: 5_000,
    select: {
      lessonId: true,
      status: true,
      mastery: true,
      attempts: true,
      correct: true,
      completedAt: true,
      updatedAt: true,
    },
  });
  const styleAssessments = await prisma.styleAssessmentSession.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      startedAt: true,
      completedAt: true,
      createdAt: true,
      responses: {
        orderBy: { createdAt: "asc" },
        select: {
          exerciseSlug: true,
          choiceId: true,
          weights: true,
          createdAt: true,
        },
      },
    },
  });
  const friendships = await prisma.friendship.findMany({
    where: { OR: [{ requesterId: user.id }, { addresseeId: user.id }] },
    select: { requesterId: true, addresseeId: true, status: true, createdAt: true },
  });
  const conversations = await prisma.aiConversation.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    take: 500,
    select: {
      id: true,
      title: true,
      kind: true,
      createdAt: true,
      updatedAt: true,
      messages: {
        orderBy: { createdAt: "asc" },
        take: 200,
        select: {
          role: true,
          content: true,
          model: true,
          inputTokens: true,
          outputTokens: true,
          createdAt: true,
        },
      },
    },
  });
  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 1_000,
    select: {
      type: true,
      title: true,
      body: true,
      href: true,
      readAt: true,
      createdAt: true,
    },
  });
  const dailyActivity = await prisma.dailyActivity.findMany({
    where: { userId: user.id },
    orderBy: { date: "asc" },
    select: {
      date: true,
      minutesStudied: true,
      lessonsCompleted: true,
      puzzlesAttempted: true,
      puzzlesSolved: true,
      gamesPlayed: true,
      xpEarned: true,
      qualified: true,
      activityCount: true,
    },
  });
  const streakHistory = await prisma.streakHistory.findMany({
    where: { userId: user.id },
    orderBy: { startDate: "asc" },
    select: { startDate: true, endDate: true, length: true },
  });
  const puzzleProgress = await prisma.puzzleProgress.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    take: 10_000,
    select: {
      puzzleId: true,
      attempts: true,
      solvedAttempts: true,
      solved: true,
      solvedAt: true,
      lastAttemptedAt: true,
      lastSolved: true,
      bestTimeSeconds: true,
      totalTimeSeconds: true,
      hintsUsed: true,
      ratedAttempted: true,
      ratedSolved: true,
    },
  });
  const puzzleRatingHistory = await prisma.puzzleRatingHistory.findMany({
    where: { userId: user.id },
    orderBy: { recordedAt: "asc" },
    take: 10_000,
    select: {
      puzzleId: true,
      rating: true,
      ratingBefore: true,
      ratingChange: true,
      mode: true,
      recordedAt: true,
    },
  });
  const puzzleSessions = await prisma.puzzleSession.findMany({
    where: { userId: user.id },
    orderBy: { startedAt: "desc" },
    take: 5_000,
    select: {
      mode: true,
      startedAt: true,
      endedAt: true,
      durationSeconds: true,
      score: true,
      attempted: true,
      solved: true,
      bestStreak: true,
      ratingBefore: true,
      ratingAfter: true,
      config: true,
    },
  });
  const academyAttempts = await prisma.academyPracticeAttempt.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 10_000,
    select: {
      lessonId: true,
      attemptToken: true,
      kind: true,
      success: true,
      moves: true,
      timeSeconds: true,
      createdAt: true,
    },
  });
  const learningProgress = await prisma.learningProgress.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    take: 5_000,
    select: {
      lessonKey: true,
      module: true,
      mode: true,
      stepIndex: true,
      completed: true,
      score: true,
      hintsUsed: true,
      mistakes: true,
      timeSeconds: true,
      stepsCompleted: true,
      stepsTotal: true,
      attempts: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  const openingProgress = await prisma.openingProgress.findMany({
    where: { userId: user.id },
    select: {
      openingId: true,
      favorite: true,
      completed: true,
      completedAt: true,
      updatedAt: true,
    },
  });
  const openingPracticeProgress = await prisma.openingPracticeProgress.findMany({
    where: { userId: user.id },
    orderBy: { nextReviewAt: "asc" },
    select: {
      targetKey: true,
      openingId: true,
      variationId: true,
      repertoireItemId: true,
      attempts: true,
      correct: true,
      streak: true,
      bestStreak: true,
      mastery: true,
      easeFactor: true,
      intervalDays: true,
      lastPracticedAt: true,
      nextReviewAt: true,
    },
  });
  const openingRepertoires = await prisma.openingRepertoire.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
    select: {
      name: true,
      side: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      items: {
        orderBy: { sortOrder: "asc" },
        select: {
          openingId: true,
          variationId: true,
          name: true,
          moves: true,
          startFen: true,
          notes: true,
          sortOrder: true,
        },
      },
    },
  });
  const trapProgress = await prisma.trapProgress.findMany({
    where: { userId: user.id },
    select: {
      trapId: true,
      learnCompleted: true,
      practiceCompleted: true,
      defenseCompleted: true,
      attempts: true,
      correct: true,
      lastPracticedAt: true,
      updatedAt: true,
    },
  });
  const friendInvitations = await prisma.friendInvitation.findMany({
    where: {
      OR: [{ senderId: user.id }, { recipientId: user.id }],
    },
    orderBy: { createdAt: "desc" },
    select: {
      senderId: true,
      recipientId: true,
      gameId: true,
      status: true,
      expiresAt: true,
      respondedAt: true,
      createdAt: true,
    },
  });
  const aiUsageEvents = await prisma.aiUsageEvent.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 5_000,
    select: {
      kind: true,
      model: true,
      success: true,
      inputTokens: true,
      outputTokens: true,
      latencyMs: true,
      errorCode: true,
      createdAt: true,
    },
  });
  const voiceUsageEvents = await prisma.voiceUsageEvent.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 5_000,
    select: {
      characterCount: true,
      success: true,
      cached: true,
      errorCode: true,
      createdAt: true,
    },
  });

  if (!account) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const payload = {
    exportedAt: new Date().toISOString(),
    formatVersion: 1,
    account,
    achievements,
    activityEvents,
    games,
    puzzleAttempts,
    puzzleProgress,
    puzzleRatingHistory,
    puzzleSessions,
    lessonProgress,
    academyAttempts,
    learningProgress,
    openingProgress,
    openingPracticeProgress,
    openingRepertoires,
    trapProgress,
    styleAssessments,
    friendships,
    friendInvitations,
    dailyActivity,
    streakHistory,
    aiConversations: conversations,
    aiUsageEvents,
    voiceUsageEvents,
    notifications,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="chesslyte-data-export.json"',
      "Cache-Control": "no-store",
    },
  });
}
