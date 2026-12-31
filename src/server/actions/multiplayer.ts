"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { MoveInput } from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import type {
  FriendSearchResult,
  MultiplayerGameState,
} from "@/modules/multiplayer/types";
import { getTimeControl } from "@/modules/multiplayer/types";
import { getSessionUser } from "@/server/auth/session";
import {
  applyMove,
  cancelPendingRoom,
  cancelRematchRequest,
  createRoom,
  joinRoomByCode,
  requestRematch,
  resignGame,
  respondToDraw,
  setPlayerReady,
  toggleDrawOffer,
  type OperationResult,
} from "@/server/multiplayer/engine";
import {
  respondToGameInvitation,
  removeFriend,
  respondFriendRequest,
  searchUsersForFriend,
  sendFriendRequest,
  sendGameInvitation,
  updatePrivacySettings,
} from "@/server/multiplayer/friends";
import { loadGameStateForViewer } from "@/server/multiplayer/queries";

export type MultiplayerActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

export type GameStateActionResult<T = undefined> =
  | { ok: true; state: MultiplayerGameState; data?: T }
  | { ok: false; error: string; state?: MultiplayerGameState };

function firstIssue(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

function revalidateMultiplayer(gameId?: string) {
  revalidatePath("/play/friend");
  revalidatePath("/play/friend/history");
  revalidatePath("/dashboard");
  if (gameId) revalidatePath(`/play/friend/game/${gameId}`);
}

async function withState(
  userId: string,
  gameId: string,
  result: { ok: true } | { ok: false; error: string },
): Promise<GameStateActionResult> {
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  const loaded = await loadGameStateForViewer({ gameId, viewerId: userId });
  if (!loaded.ok) {
    return { ok: false, error: loaded.error };
  }
  revalidateMultiplayer(gameId);
  return { ok: true, state: loaded.state };
}

async function withStateData<T>(
  userId: string,
  gameId: string,
  result: OperationResult<T>,
): Promise<GameStateActionResult<T>> {
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  const loaded = await loadGameStateForViewer({ gameId, viewerId: userId });
  if (!loaded.ok) {
    return { ok: false, error: loaded.error };
  }
  revalidateMultiplayer(gameId);
  return { ok: true, state: loaded.state, data: result.data };
}

const uuidSchema = z.string().trim().uuid("Invalid identifier.");

const createRoomSchema = z.object({
  colorPreference: z.enum(["white", "black", "random"]),
  timeControlKey: z.string().trim().min(1).max(24),
  rated: z.boolean(),
  isPublic: z.boolean(),
});

export async function createRoomAction(input: {
  colorPreference: "white" | "black" | "random";
  timeControlKey: string;
  rated: boolean;
  isPublic: boolean;
}): Promise<MultiplayerActionResult<{ gameId: string; roomCode: string }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to create a room." };
  const parsed = createRoomSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid room settings.") };
  }
  const timeControl = getTimeControl(parsed.data.timeControlKey);
  if (!timeControl) return { ok: false, error: "Invalid time control." };
  const result = await createRoom({
    userId: user.id,
    colorPreference: parsed.data.colorPreference,
    baseSeconds: timeControl.baseSeconds,
    incrementSeconds: timeControl.incrementSeconds,
    rated: parsed.data.rated,
    isPublic: parsed.data.isPublic,
  });
  if (!result.ok) return result;
  revalidateMultiplayer(result.data.gameId);
  return { ok: true, data: result.data };
}

export async function joinRoomByCodeAction(input: {
  code: string;
}): Promise<MultiplayerActionResult<{ gameId: string }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to join a room." };
  const parsed = z
    .object({ code: z.string().trim().min(1).max(16) })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Enter a room code.") };
  }
  const result = await joinRoomByCode(user.id, parsed.data.code);
  if (!result.ok) return result;
  revalidateMultiplayer(result.data.gameId);
  return { ok: true, data: result.data };
}

export async function setReadyAction(input: {
  gameId: string;
  ready: boolean;
}): Promise<GameStateActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z
    .object({ gameId: uuidSchema, ready: z.boolean() })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid request.") };
  }
  const result = await setPlayerReady(user.id, parsed.data.gameId, parsed.data.ready);
  return withState(user.id, parsed.data.gameId, result);
}

const promotionSchema = z.enum(["queen", "rook", "bishop", "knight"]).optional();

export async function submitMoveAction(input: {
  gameId: string;
  from: string;
  to: string;
  promotion?: "queen" | "rook" | "bishop" | "knight";
  expectedPly?: number;
}): Promise<GameStateActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z
    .object({
      gameId: uuidSchema,
      from: z.string().regex(/^[a-h][1-8]$/),
      to: z.string().regex(/^[a-h][1-8]$/),
      promotion: promotionSchema,
      expectedPly: z.number().int().min(0).max(600).optional(),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid move.") };
  }
  const move: MoveInput = {
    from: parsed.data.from as Square,
    to: parsed.data.to as Square,
    ...(parsed.data.promotion ? { promotion: parsed.data.promotion } : {}),
  };
  const result = await applyMove({
    userId: user.id,
    gameId: parsed.data.gameId,
    move,
    expectedPly: parsed.data.expectedPly,
  });
  return withState(user.id, parsed.data.gameId, result);
}

export async function resignAction(input: {
  gameId: string;
}): Promise<GameStateActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z.object({ gameId: uuidSchema }).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid request.") };
  }
  const result = await resignGame(user.id, parsed.data.gameId);
  return withState(user.id, parsed.data.gameId, result);
}

export async function offerDrawAction(input: {
  gameId: string;
}): Promise<GameStateActionResult<{ offered: boolean }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z.object({ gameId: uuidSchema }).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid request.") };
  }
  const result = await toggleDrawOffer(user.id, parsed.data.gameId);
  return withStateData(user.id, parsed.data.gameId, result);
}

export async function respondDrawAction(input: {
  gameId: string;
  accept: boolean;
}): Promise<GameStateActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z
    .object({ gameId: uuidSchema, accept: z.boolean() })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid request.") };
  }
  const result = await respondToDraw(user.id, parsed.data.gameId, parsed.data.accept);
  return withState(user.id, parsed.data.gameId, result);
}

export async function requestRematchAction(input: {
  gameId: string;
}): Promise<GameStateActionResult<{ newGameId: string | null; waiting: boolean }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z.object({ gameId: uuidSchema }).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid request.") };
  }
  const result = await requestRematch(user.id, parsed.data.gameId);
  if (!result.ok) return result;
  if (result.data.newGameId) revalidateMultiplayer(result.data.newGameId);
  const response = await withStateData<
    { newGameId: string | null; waiting: boolean }
  >(user.id, parsed.data.gameId, {
    ok: true,
    data: { newGameId: result.data.newGameId, waiting: result.data.waiting },
  });
  return response;
}

export async function cancelRematchAction(input: {
  gameId: string;
}): Promise<GameStateActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z.object({ gameId: uuidSchema }).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid request.") };
  }
  const result = await cancelRematchRequest(user.id, parsed.data.gameId);
  return withState(user.id, parsed.data.gameId, result);
}

export async function cancelRoomAction(input: {
  gameId: string;
}): Promise<MultiplayerActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z.object({ gameId: uuidSchema }).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid request.") };
  }
  const result = await cancelPendingRoom(user.id, parsed.data.gameId);
  if (!result.ok) return result;
  revalidateMultiplayer(parsed.data.gameId);
  return { ok: true };
}

export async function searchFriendsAction(input: {
  query: string;
}): Promise<MultiplayerActionResult<FriendSearchResult[]>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z.object({ query: z.string().max(40) }).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid search.") };
  }
  const result = await searchUsersForFriend(user.id, parsed.data.query);
  if (!result.ok) return result;
  return { ok: true, data: result.data };
}

export async function sendFriendRequestAction(input: {
  username: string;
}): Promise<MultiplayerActionResult<{ autoAccepted: boolean; targetName: string }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z
    .object({ username: z.string().trim().min(1).max(30) })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Enter a username.") };
  }
  const result = await sendFriendRequest(user.id, parsed.data.username);
  if (!result.ok) return result;
  revalidateMultiplayer();
  return { ok: true, data: result.data };
}

export async function respondFriendRequestAction(input: {
  requestId: string;
  accept: boolean;
}): Promise<MultiplayerActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z
    .object({ requestId: uuidSchema, accept: z.boolean() })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid request.") };
  }
  const result = await respondFriendRequest(
    user.id,
    parsed.data.requestId,
    parsed.data.accept,
  );
  if (!result.ok) return result;
  revalidateMultiplayer();
  return { ok: true };
}

export async function removeFriendAction(input: {
  friendId: string;
}): Promise<MultiplayerActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z.object({ friendId: uuidSchema }).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid request.") };
  }
  const result = await removeFriend(user.id, parsed.data.friendId);
  if (!result.ok) return result;
  revalidateMultiplayer();
  return { ok: true };
}

export async function updatePrivacyAction(input: {
  allowFriendRequests: boolean;
  showOnlineStatus: boolean;
}): Promise<MultiplayerActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z
    .object({
      allowFriendRequests: z.boolean(),
      showOnlineStatus: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid settings.") };
  }
  const result = await updatePrivacySettings(user.id, parsed.data);
  if (!result.ok) return result;
  revalidateMultiplayer();
  return { ok: true };
}

export async function sendGameInvitationAction(input: {
  friendId: string;
  gameId?: string;
  timeControlKey?: string;
}): Promise<MultiplayerActionResult<{ invitationId: string; gameId: string; roomCode: string }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z
    .object({
      friendId: uuidSchema,
      gameId: uuidSchema.optional(),
      timeControlKey: z.string().trim().max(24).optional(),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid invitation.") };
  }
  if (parsed.data.timeControlKey) {
    const tc = getTimeControl(parsed.data.timeControlKey);
    if (!tc) return { ok: false, error: "Invalid time control." };
  }
  const result = await sendGameInvitation({
    userId: user.id,
    friendId: parsed.data.friendId,
    gameId: parsed.data.gameId,
    timeControlKey: parsed.data.timeControlKey,
  });
  if (!result.ok) return result;
  revalidateMultiplayer(result.data.gameId);
  return { ok: true, data: result.data };
}

export async function respondGameInvitationAction(input: {
  invitationId: string;
  accept: boolean;
}): Promise<MultiplayerActionResult<{ gameId: string | null }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z
    .object({ invitationId: uuidSchema, accept: z.boolean() })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid invitation.") };
  }
  const result = await respondToGameInvitation(
    user.id,
    parsed.data.invitationId,
    parsed.data.accept,
  );
  if (!result.ok) {
    revalidateMultiplayer();
    return result;
  }
  revalidateMultiplayer(result.data.gameId ?? undefined);
  return {
    ok: true,
    data: { gameId: result.data.gameId },
  };
}
