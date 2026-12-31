import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [
    account,
    achievements,
    activityEvents,
    games,
    puzzleAttempts,
    lessonProgress,
    styleAssessments,
    friendships,
    conversations,
    notifications,
  ] = await Promise.all([
    prisma.user.findUnique({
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
    }),
    prisma.userAchievement.findMany({
      where: { userId: user.id },
      orderBy: { unlockedAt: "asc" },
      select: {
        unlockedAt: true,
        achievement: {
          select: { slug: true, name: true, description: true, category: true },
        },
      },
    }),
    prisma.activityEvent.findMany({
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
    }),
    prisma.game.findMany({
      where: { OR: [{ whitePlayerId: user.id }, { blackPlayerId: user.id }] },
      orderBy: { createdAt: "desc" },
      take: 5_000,
      select: {
        id: true,
        status: true,
        result: true,
        terminationReason: true,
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
    }),
    prisma.puzzleAttempt.findMany({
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
    }),
    prisma.lessonProgress.findMany({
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
    }),
    prisma.styleAssessmentSession.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        status: true,
        answers: true,
        result: true,
        completedAt: true,
        createdAt: true,
      },
    }),
    prisma.friendship.findMany({
      where: { OR: [{ requesterId: user.id }, { addresseeId: user.id }] },
      select: { requesterId: true, addresseeId: true, status: true, createdAt: true },
    }),
    prisma.aiConversation.findMany({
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
    }),
    prisma.notification.findMany({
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
    }),
  ]);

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
    lessonProgress,
    styleAssessments,
    friendships,
    aiConversations: conversations,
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
