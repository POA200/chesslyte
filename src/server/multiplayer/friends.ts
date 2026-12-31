import "server-only";
import { NotificationType, type Prisma } from "@/generated/prisma/client";
import { getTimeControl } from "@/modules/multiplayer/types";
import type { FriendRelationship, FriendSearchResult } from "@/modules/multiplayer/types";
import {
  ROOM_EXPIRY_MS,
} from "@/modules/multiplayer/logic";
import { generateInvitationCode } from "@/server/multiplayer/codes";
import {
  createRoom,
  joinRoomByCode,
  type OperationResult,
} from "@/server/multiplayer/engine";
import { expireStaleRooms, friendSummary, isUuid } from "@/server/multiplayer/queries";
import { prisma } from "@/server/db/client";
import { createNotification } from "@/server/notifications/service";

async function displayNameForUser(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { username: true, profile: { select: { displayName: true } } },
  });
  return user?.profile?.displayName?.trim() || user?.username || "A player";
}

export const searchUserSelect = {
  id: true,
  username: true,
  lastSeenAt: true,
  profile: { select: { displayName: true, avatarUrl: true } },
  settings: { select: { showOnlineStatus: true } },
} satisfies Prisma.UserSelect;

export async function searchUsersForFriend(
  userId: string,
  rawQuery: string,
): Promise<OperationResult<FriendSearchResult[]>> {
  const query = rawQuery.trim();
  if (query.length < 2) {
    return { ok: false, error: "Enter at least 2 characters to search." };
  }
  if (query.length > 30) {
    return { ok: false, error: "Search terms must be 30 characters or fewer." };
  }
  const users = await prisma.user.findMany({
    where: {
      id: { not: userId },
      OR: [
        { username: { contains: query, mode: "insensitive" } },
        {
          profile: {
            displayName: { contains: query, mode: "insensitive" },
          },
        },
      ],
    },
    select: searchUserSelect,
    take: 8,
    orderBy: { username: "asc" },
  });
  if (users.length === 0) return { ok: true, data: [] };
  const ids = users.map((user) => user.id);
  const links = await prisma.friendship.findMany({
    where: {
      OR: [
        { requesterId: userId, addresseeId: { in: ids } },
        { addresseeId: userId, requesterId: { in: ids } },
      ],
    },
    select: {
      requesterId: true,
      addresseeId: true,
      status: true,
    },
  });
  const relationshipFor = (otherId: string): FriendRelationship => {
    const link = links.find(
      (row) =>
        (row.requesterId === userId && row.addresseeId === otherId) ||
        (row.requesterId === otherId && row.addresseeId === userId),
    );
    if (!link) return "none";
    if (link.status === "ACCEPTED") return "friends";
    return link.requesterId === userId ? "outgoing" : "incoming";
  };
  const now = new Date();
  return {
    ok: true,
    data: users.map((user) => ({
      ...friendSummary(user, now),
      relationship: relationshipFor(user.id),
    })),
  };
}

export async function sendFriendRequest(
  userId: string,
  username: string,
): Promise<OperationResult<{ autoAccepted: boolean; targetName: string }>> {
  const normalized = username.trim();
  if (!normalized) return { ok: false, error: "Enter a username." };
  const target = await prisma.user.findFirst({
    where: { username: { equals: normalized, mode: "insensitive" } },
    select: {
      id: true,
      username: true,
      lastSeenAt: true,
      profile: { select: { displayName: true, avatarUrl: true } },
      settings: { select: { allowFriendRequests: true, showOnlineStatus: true } },
    },
  });
  if (!target) return { ok: false, error: "No player found with that username." };
  if (target.id === userId) {
    return { ok: false, error: "You cannot add yourself as a friend." };
  }
  const targetName = target.profile?.displayName?.trim() || target.username;
  if (target.settings?.allowFriendRequests === false) {
    return { ok: false, error: "This player is not accepting friend requests." };
  }

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.friendship.findFirst({
      where: {
        OR: [
          { requesterId: userId, addresseeId: target.id },
          { requesterId: target.id, addresseeId: userId },
        ],
      },
    });
    if (existing) {
      if (existing.status === "ACCEPTED") {
        return { ok: false as const, error: "You are already friends." };
      }
      if (existing.requesterId === userId) {
        return { ok: false as const, error: "Friend request already sent." };
      }
      await tx.friendship.update({
        where: { id: existing.id },
        data: { status: "ACCEPTED" },
      });
      return { ok: true as const, data: { autoAccepted: true, targetName } };
    }
    await tx.friendship.create({
      data: { requesterId: userId, addresseeId: target.id },
    });
    return { ok: true as const, data: { autoAccepted: false, targetName } };
  });
  if (result.ok) {
    const senderName = await displayNameForUser(userId);
    if (result.data.autoAccepted) {
      await createNotification({
        userId: target.id,
        type: NotificationType.FRIEND_ACCEPTED,
        title: "Friend request accepted",
        body: `You and ${senderName} are now friends.`,
        href: "/play/friend",
        metadata: { userId },
      });
    } else {
      await createNotification({
        userId: target.id,
        type: NotificationType.FRIEND_REQUEST,
        title: "New friend request",
        body: `${senderName} sent you a friend request.`,
        href: "/play/friend",
        metadata: { requesterId: userId },
      });
    }
  }
  return result;
}

export async function respondFriendRequest(
  userId: string,
  requestId: string,
  accept: boolean,
): Promise<OperationResult> {
  if (!isUuid(requestId)) return { ok: false, error: "Request not found." };
  const request = await prisma.friendship.findUnique({
    where: { id: requestId },
    select: { id: true, requesterId: true, addresseeId: true, status: true },
  });
  if (!request || request.addresseeId !== userId) {
    return { ok: false, error: "Friend request not found." };
  }
  if (request.status !== "PENDING") {
    return { ok: false, error: "This friend request is no longer pending." };
  }
  if (accept) {
    await prisma.friendship.update({
      where: { id: request.id },
      data: { status: "ACCEPTED" },
    });
    const accepterName = await displayNameForUser(userId);
    await createNotification({
      userId: request.requesterId,
      type: NotificationType.FRIEND_ACCEPTED,
      title: "Friend request accepted",
      body: `${accepterName} accepted your friend request.`,
      href: "/play/friend",
      metadata: { userId },
    });
  } else {
    await prisma.friendship.delete({ where: { id: request.id } });
  }
  return { ok: true, data: undefined };
}

export async function removeFriend(
  userId: string,
  friendId: string,
): Promise<OperationResult> {
  if (!isUuid(friendId)) return { ok: false, error: "Friend not found." };
  const result = await prisma.$transaction(async (tx) => {
    const deleted = await tx.friendship.deleteMany({
      where: {
        status: "ACCEPTED",
        OR: [
          { requesterId: userId, addresseeId: friendId },
          { requesterId: friendId, addresseeId: userId },
        ],
      },
    });
    if (deleted.count === 0) {
      return { ok: false as const, error: "That player is not in your friends list." };
    }
    await tx.friendInvitation.updateMany({
      where: {
        status: "PENDING",
        OR: [
          { senderId: userId, recipientId: friendId },
          { senderId: friendId, recipientId: userId },
        ],
      },
      data: { status: "CANCELLED", respondedAt: new Date() },
    });
    return { ok: true as const, data: undefined };
  });
  return result;
}

export async function updatePrivacySettings(
  userId: string,
  input: { allowFriendRequests: boolean; showOnlineStatus: boolean },
): Promise<OperationResult> {
  await prisma.userSettings.upsert({
    where: { userId },
    create: {
      userId,
      allowFriendRequests: input.allowFriendRequests,
      showOnlineStatus: input.showOnlineStatus,
    },
    update: {
      allowFriendRequests: input.allowFriendRequests,
      showOnlineStatus: input.showOnlineStatus,
    },
  });
  return { ok: true, data: undefined };
}

async function areFriends(userId: string, otherId: string): Promise<boolean> {
  const link = await prisma.friendship.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { requesterId: userId, addresseeId: otherId },
        { requesterId: otherId, addresseeId: userId },
      ],
    },
    select: { id: true },
  });
  return Boolean(link);
}

export interface SendGameInvitationInput {
  userId: string;
  friendId: string;
  gameId?: string;
  timeControlKey?: string;
  rated?: boolean;
  isPublic?: boolean;
}

async function notifyGameInvitation(
  recipientId: string,
  senderId: string,
  gameId: string,
  roomCode: string,
): Promise<void> {
  const senderName = await displayNameForUser(senderId);
  await createNotification({
    userId: recipientId,
    type: NotificationType.GAME_INVITATION,
    title: "Game invitation",
    body: `${senderName} invited you to a chess game.`,
    href: `/play/friend/game/${gameId}`,
    metadata: { gameId, roomCode, senderId },
  });
}

export async function sendGameInvitation(
  input: SendGameInvitationInput,
): Promise<OperationResult<{ invitationId: string; gameId: string; roomCode: string }>> {
  if (!isUuid(input.friendId)) {
    return { ok: false, error: "Friend not found." };
  }
  if (input.friendId === input.userId) {
    return { ok: false, error: "You cannot invite yourself." };
  }
  if (!(await areFriends(input.userId, input.friendId))) {
    return { ok: false, error: "You can only invite friends to a game." };
  }

  let gameId: string;
  let roomCode: string;
  let expiresAt: Date;
  let existingInvitation: {
    id: string;
    recipientId: string | null;
    status: string;
  } | null = null;

  if (input.gameId) {
    if (!isUuid(input.gameId)) return { ok: false, error: "Room not found." };
    const game = await prisma.game.findUnique({
      where: { id: input.gameId },
      select: {
        id: true,
        roomCode: true,
        hostId: true,
        status: true,
        whitePlayerId: true,
        blackPlayerId: true,
        expiresAt: true,
      },
    });
    if (!game) return { ok: false, error: "Room not found." };
    if (game.hostId !== input.userId) {
      return { ok: false, error: "Only the room host can invite friends." };
    }
    if (game.status !== "PENDING") {
      return { ok: false, error: "This room is no longer waiting for players." };
    }
    if (game.whitePlayerId && game.blackPlayerId) {
      return { ok: false, error: "This room is already full." };
    }
    if (game.expiresAt && game.expiresAt.getTime() <= Date.now()) {
      await expireStaleRooms();
      return { ok: false, error: "This room has expired." };
    }
    const existingInvite = await prisma.friendInvitation.findUnique({
      where: { gameId: game.id },
      select: { id: true, recipientId: true, status: true },
    });
    if (existingInvite && existingInvite.status === "PENDING") {
      if (existingInvite.recipientId === input.friendId) {
        return {
          ok: true,
          data: {
            invitationId: existingInvite.id,
            gameId: game.id,
            roomCode: game.roomCode ?? "",
          },
        };
      }
      return { ok: false, error: "This room already has a pending invitation." };
    }
    existingInvitation = existingInvite;
    gameId = game.id;
    roomCode = game.roomCode ?? "";
    expiresAt = game.expiresAt ?? new Date(Date.now() + ROOM_EXPIRY_MS);
  } else {
    const timeControl = getTimeControl(input.timeControlKey ?? "10+0");
    if (!timeControl) return { ok: false, error: "Invalid time control." };
    const created = await createRoom({
      userId: input.userId,
      colorPreference: "random",
      baseSeconds: timeControl.baseSeconds,
      incrementSeconds: timeControl.incrementSeconds,
      rated: input.rated ?? false,
      isPublic: input.isPublic ?? false,
    });
    if (!created.ok) return created;
    gameId = created.data.gameId;
    roomCode = created.data.roomCode;
    expiresAt = new Date(Date.now() + ROOM_EXPIRY_MS);
  }

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateInvitationCode();
    try {
      if (existingInvitation) {
        await prisma.friendInvitation.update({
          where: { id: existingInvitation.id },
          data: {
            senderId: input.userId,
            recipientId: input.friendId,
            code,
            status: "PENDING",
            expiresAt,
            respondedAt: null,
          },
        });
        await notifyGameInvitation(input.friendId, input.userId, gameId, roomCode);
        return {
          ok: true,
          data: { invitationId: existingInvitation.id, gameId, roomCode },
        };
      }
      const invitation = await prisma.friendInvitation.create({
        data: {
          senderId: input.userId,
          recipientId: input.friendId,
          code,
          gameId,
          status: "PENDING",
          expiresAt,
        },
        select: { id: true },
      });
      await notifyGameInvitation(input.friendId, input.userId, gameId, roomCode);
      return {
        ok: true,
        data: { invitationId: invitation.id, gameId, roomCode },
      };
    } catch (error) {
      const unique =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "P2002";
      if (unique && attempt < 5) continue;
      console.error("Failed to create game invitation:", error);
      return { ok: false, error: "Could not send the invitation. Please try again." };
    }
  }
  return { ok: false, error: "Could not send the invitation. Please try again." };
}

export async function respondToGameInvitation(
  userId: string,
  invitationId: string,
  accept: boolean,
): Promise<OperationResult<{ gameId: string | null }>> {
  if (!isUuid(invitationId)) {
    return { ok: false, error: "Invitation not found." };
  }
  const invitation = await prisma.friendInvitation.findUnique({
    where: { id: invitationId },
    select: {
      id: true,
      senderId: true,
      recipientId: true,
      status: true,
      gameId: true,
      expiresAt: true,
    },
  });
  if (!invitation) return { ok: false, error: "Invitation not found." };
  if (invitation.recipientId !== userId) {
    return { ok: false, error: "This invitation is for another player." };
  }
  if (!accept) {
    if (invitation.status !== "PENDING") {
      return { ok: false, error: "This invitation is no longer pending." };
    }
    await prisma.friendInvitation.update({
      where: { id: invitation.id },
      data: { status: "DECLINED", respondedAt: new Date() },
    });
    return { ok: true, data: { gameId: null } };
  }
  if (!invitation.gameId) {
    return { ok: false, error: "This invitation is no longer linked to a room." };
  }
  if (invitation.status === "PENDING" && invitation.expiresAt.getTime() <= Date.now()) {
    await prisma.friendInvitation.update({
      where: { id: invitation.id },
      data: { status: "EXPIRED" },
    });
    await expireStaleRooms();
    return { ok: false, error: "This invitation has expired." };
  }
  if (invitation.status !== "PENDING" && invitation.status !== "ACCEPTED") {
    return { ok: false, error: "This invitation is no longer available." };
  }
  const game = await prisma.game.findUnique({
    where: { id: invitation.gameId },
    select: { roomCode: true },
  });
  if (!game?.roomCode) {
    return { ok: false, error: "Room not found." };
  }
  const joined = await joinRoomByCode(userId, game.roomCode);
  if (!joined.ok) return joined;
  if (invitation.status === "PENDING") {
    await prisma.friendInvitation.update({
      where: { id: invitation.id },
      data: { status: "ACCEPTED", respondedAt: new Date() },
    });
  }
  return { ok: true, data: { gameId: joined.data.gameId } };
}
