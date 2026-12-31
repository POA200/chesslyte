import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import {
  PRESENCE_WINDOW_MS,
  resultLabel,
  terminationLabel,
  viewerColorFor,
} from "@/modules/multiplayer/logic";
import type {
  ActiveGameSummary,
  FriendRequestSummary,
  FriendSummary,
  GameHistoryDetail,
  GameHistorySummary,
  GameInvitationSummary,
  MultiplayerLandingData,
  PublicGameSummary,
  RoomPreview,
} from "@/modules/multiplayer/types";
import {
  getTimeControlByClock,
  type MultiplayerColor,
} from "@/modules/multiplayer/types";
import { normalizeRoomCode } from "@/server/multiplayer/codes";
import {
  buildGameState,
  canViewGame,
  gameWithPlayersInclude,
  type GameWithPlayers,
  type PlayerSummary,
} from "@/server/multiplayer/state";
import {
  needsSettlement,
  settleGameById,
} from "@/server/multiplayer/engine";
import { prisma } from "@/server/db/client";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

const friendUserSelect = {
  id: true,
  username: true,
  lastSeenAt: true,
  profile: { select: { displayName: true, avatarUrl: true } },
  settings: { select: { showOnlineStatus: true } },
} satisfies Prisma.UserSelect;

type FriendUser = Prisma.UserGetPayload<{ select: typeof friendUserSelect }>;

export function friendSummary(
  user: FriendUser,
  now: Date = new Date(),
): FriendSummary {
  const hidden = user.settings?.showOnlineStatus === false;
  const online =
    !hidden &&
    user.lastSeenAt !== null &&
    now.getTime() - user.lastSeenAt.getTime() <= PRESENCE_WINDOW_MS;
  return {
    id: user.id,
    username: user.username,
    displayName: user.profile?.displayName?.trim() || user.username,
    avatarUrl: user.profile?.avatarUrl ?? null,
    online,
    statusHidden: hidden,
  };
}

export async function touchUserPresence(userId: string): Promise<void> {
  const now = new Date();
  const threshold = new Date(now.getTime() - 8_000);
  await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: threshold } }],
    },
    data: { lastSeenAt: now },
  });
}

export async function expireStaleRooms(): Promise<void> {
  const now = new Date();
  const stale = await prisma.game.findMany({
    where: { status: "PENDING", expiresAt: { lte: now } },
    select: { id: true },
  });
  if (stale.length > 0) {
    const ids = stale.map((row) => row.id);
    await prisma.game.updateMany({
      where: { id: { in: ids }, status: "PENDING" },
      data: {
        status: "ABANDONED",
        termination: "room_expired",
        result: null,
        endedAt: now,
      },
    });
    await prisma.friendInvitation.updateMany({
      where: { gameId: { in: ids }, status: "PENDING" },
      data: { status: "EXPIRED" },
    });
  }
  await prisma.friendInvitation.updateMany({
    where: { status: "PENDING", expiresAt: { lte: now } },
    data: { status: "EXPIRED" },
  });
}

function nameFor(
  player: PlayerSummary | null,
  fallback: string | null,
): string {
  return player?.profile?.displayName?.trim() || player?.username || fallback || "Player";
}

export interface LoadedGameState {
  ok: true;
  state: ReturnType<typeof buildGameState>;
}

export interface GameStateError {
  ok: false;
  error: string;
  status: 403 | 404;
}

export async function loadGameStateForViewer(args: {
  gameId: string;
  viewerId: string;
  spectatorCode?: string | null;
}): Promise<LoadedGameState | GameStateError> {
  if (!isUuid(args.gameId)) {
    return { ok: false, error: "Game not found.", status: 404 };
  }
  let game = await prisma.game.findUnique({
    where: { id: args.gameId },
    include: gameWithPlayersInclude,
  });
  if (!game) return { ok: false, error: "Game not found.", status: 404 };
  if (!canViewGame(game, args.viewerId, args.spectatorCode ?? null)) {
    return {
      ok: false,
      error: "You do not have permission to view this game.",
      status: 403,
    };
  }

  const now = new Date();
  const nowMs = now.getTime();
  const color = viewerColorFor(
    args.viewerId,
    game.whitePlayerId,
    game.blackPlayerId,
  );
  if (color) {
    const lastSeen =
      color === "white" ? game.whiteLastSeenAt : game.blackLastSeenAt;
    if (!lastSeen || nowMs - lastSeen.getTime() > 8_000) {
      await prisma.game.update({
        where: { id: game.id },
        data:
          color === "white"
            ? { whiteLastSeenAt: now }
            : { blackLastSeenAt: now },
      });
      if (color === "white") game.whiteLastSeenAt = now;
      else game.blackLastSeenAt = now;
      const player = color === "white" ? game.whitePlayer : game.blackPlayer;
      if (player) player.lastSeenAt = now;
      await touchUserPresence(args.viewerId).catch(() => undefined);
    }
  }

  if (needsSettlement(game, now)) {
    const settled = await settleGameById(game.id, now);
    if (settled) game = settled;
  }

  return {
    ok: true,
    state: buildGameState(game, args.viewerId, new Date()),
  };
}

export async function loadRoomPreview(
  rawCode: string,
  viewerId: string,
): Promise<RoomPreview | null> {
  const code = normalizeRoomCode(rawCode);
  if (!code) return null;
  const found = await prisma.game.findUnique({
    where: { roomCode: code },
    select: { id: true },
  });
  if (!found) return null;
  const game = await prisma.game.findUnique({
    where: { id: found.id },
    include: gameWithPlayersInclude,
  });
  if (!game) return null;
  const now = new Date();
  if (needsSettlement(game, now)) {
    const settled = await settleGameById(game.id, now);
    if (settled) {
      return buildPreview(settled, viewerId);
    }
  }
  return buildPreview(game, viewerId);
}

async function buildPreview(
  game: GameWithPlayers,
  viewerId: string,
): Promise<RoomPreview> {
  let hostName = "Host";
  if (game.hostId) {
    const host = await prisma.user.findUnique({
      where: { id: game.hostId },
      select: {
        username: true,
        profile: { select: { displayName: true } },
      },
    });
    if (host) {
      hostName = host.profile?.displayName?.trim() || host.username;
    }
  }
  const whiteName = nameFor(game.whitePlayer, game.whiteName);
  const blackName = nameFor(game.blackPlayer, game.blackName);
  let opponentName: string | null = null;
  if (game.whitePlayerId && game.blackPlayerId) {
    opponentName =
      game.whitePlayerId === game.hostId ? blackName : whiteName;
  }
  const viewerColor = viewerColorFor(
    viewerId,
    game.whitePlayerId,
    game.blackPlayerId,
  );
  return {
    gameId: game.id,
    roomCode: game.roomCode ?? "",
    hostName,
    opponentName,
    viewerColor,
    viewerInRoom:
      viewerColor !== null || game.hostId === viewerId,
    viewerIsHost: game.hostId === viewerId,
    timeControl: getTimeControlByClock(
      game.timeControlBaseSeconds,
      game.timeControlIncrementSeconds,
    ),
    rated: game.rated,
    status: game.status,
    expiresAt: game.expiresAt?.toISOString() ?? null,
    isPublic: game.isPublic,
    full: Boolean(game.whitePlayerId && game.blackPlayerId),
  };
}

export async function loadMultiplayerLanding(
  userId: string,
): Promise<MultiplayerLandingData> {
  await expireStaleRooms();
  await touchUserPresence(userId).catch(() => undefined);
  const startedAt = Date.now();
  const now = new Date(startedAt);

  const activeRows = await prisma.game.findMany({
    where: {
      status: { in: ["PENDING", "IN_PROGRESS"] },
      OR: [
        { whitePlayerId: userId },
        { blackPlayerId: userId },
        { hostId: userId },
      ],
    },
    include: gameWithPlayersInclude,
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  const activeGames: ActiveGameSummary[] = [];
  for (const row of activeRows) {
    let game = row;
    if (needsSettlement(game, now)) {
      const settled = await settleGameById(game.id, now);
      if (settled) game = settled;
    }
    if (game.status !== "PENDING" && game.status !== "IN_PROGRESS") continue;
    const viewerColor = viewerColorFor(
      userId,
      game.whitePlayerId,
      game.blackPlayerId,
    );
    const whiteName = nameFor(game.whitePlayer, game.whiteName);
    const blackName = nameFor(game.blackPlayer, game.blackName);
    const opponentName =
      viewerColor === "white"
        ? blackName
        : viewerColor === "black"
          ? whiteName
          : game.whitePlayerId
            ? blackName
            : whiteName;
    activeGames.push({
      id: game.id,
      roomCode: game.roomCode,
      status: game.status,
      opponentName,
      viewerColor,
      timeControl: getTimeControlByClock(
        game.timeControlBaseSeconds,
        game.timeControlIncrementSeconds,
      ),
      rated: game.rated,
      createdAt: game.createdAt.toISOString(),
      expiresAt: game.expiresAt?.toISOString() ?? null,
      whiteName,
      blackName,
      result: game.result,
      termination: game.termination,
    });
  }

  const invitationInclude = {
    sender: { select: friendUserSelect },
    recipient: { select: friendUserSelect },
    game: {
      select: {
        timeControlBaseSeconds: true,
        timeControlIncrementSeconds: true,
        rated: true,
      },
    },
  } satisfies Prisma.FriendInvitationInclude;

  const [incomingRows, outgoingRows] = await Promise.all([
    prisma.friendInvitation.findMany({
      where: {
        recipientId: userId,
        status: "PENDING",
        expiresAt: { gt: now },
      },
      include: invitationInclude,
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.friendInvitation.findMany({
      where: {
        senderId: userId,
        status: "PENDING",
        expiresAt: { gt: now },
      },
      include: invitationInclude,
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  function mapInvitation(
    row: (typeof incomingRows)[number],
  ): GameInvitationSummary {
    const game = row.game;
    return {
      id: row.id,
      code: row.code,
      gameId: row.gameId,
      sender: friendSummary(row.sender, now),
      recipient: row.recipient ? friendSummary(row.recipient, now) : null,
      timeControl: getTimeControlByClock(
        game?.timeControlBaseSeconds ?? null,
        game?.timeControlIncrementSeconds ?? null,
      ),
      rated: game?.rated ?? false,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    };
  }

  const [sentFriendships, receivedFriendships] = await Promise.all([
    prisma.friendship.findMany({
      where: { requesterId: userId, status: "ACCEPTED" },
      include: { addressee: { select: friendUserSelect } },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.friendship.findMany({
      where: { addresseeId: userId, status: "ACCEPTED" },
      include: { requester: { select: friendUserSelect } },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const friends = [
    ...sentFriendships.map((row) => friendSummary(row.addressee, now)),
    ...receivedFriendships.map((row) => friendSummary(row.requester, now)),
  ].sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1;
    return a.displayName.localeCompare(b.displayName);
  });

  const [incomingRequests, outgoingRequests] = await Promise.all([
    prisma.friendship.findMany({
      where: { addresseeId: userId, status: "PENDING" },
      include: { requester: { select: friendUserSelect } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.friendship.findMany({
      where: { requesterId: userId, status: "PENDING" },
      include: { addressee: { select: friendUserSelect } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const incomingFriendRequests: FriendRequestSummary[] = incomingRequests.map(
    (row) => ({
      id: row.id,
      user: friendSummary(row.requester, now),
      createdAt: row.createdAt.toISOString(),
    }),
  );
  const outgoingFriendRequests: FriendRequestSummary[] = outgoingRequests.map(
    (row) => ({
      id: row.id,
      user: friendSummary(row.addressee, now),
      createdAt: row.createdAt.toISOString(),
    }),
  );

  const [recentRows, publicRows, settings] = await Promise.all([
    prisma.game.findMany({
      where: {
        status: "COMPLETED",
        OR: [{ whitePlayerId: userId }, { blackPlayerId: userId }],
      },
      include: {
        whitePlayer: { select: { id: true, username: true, profile: { select: { displayName: true } } } },
        blackPlayer: { select: { id: true, username: true, profile: { select: { displayName: true } } } },
        _count: { select: { moves: true } },
      },
      orderBy: { endedAt: "desc" },
      take: 5,
    }),
    prisma.game.findMany({
      where: {
        isPublic: true,
        status: "IN_PROGRESS",
        NOT: {
          OR: [{ whitePlayerId: userId }, { blackPlayerId: userId }],
        },
      },
      include: {
        whitePlayer: { select: { id: true, username: true, profile: { select: { displayName: true } } } },
        blackPlayer: { select: { id: true, username: true, profile: { select: { displayName: true } } } },
        moves: { select: { ply: true, uci: true } },
      },
      orderBy: { startedAt: "desc" },
      take: 8,
    }),
    prisma.userSettings.findUnique({
      where: { userId },
      select: { allowFriendRequests: true, showOnlineStatus: true },
    }),
  ]);

  const recentGames: GameHistorySummary[] = recentRows.map((row) => {
    const whiteName =
      row.whitePlayer?.profile?.displayName?.trim() ||
      row.whitePlayer?.username ||
      row.whiteName ||
      "White";
    const blackName =
      row.blackPlayer?.profile?.displayName?.trim() ||
      row.blackPlayer?.username ||
      row.blackName ||
      "Black";
    return {
      id: row.id,
      roomCode: row.roomCode,
      whiteName,
      blackName,
      result: row.result,
      resultLabel: resultLabel(row.result),
      termination: row.termination,
      terminationLabel: terminationLabel(row.termination),
      timeControl: getTimeControlByClock(
        row.timeControlBaseSeconds,
        row.timeControlIncrementSeconds,
      ),
      rated: row.rated,
      startedAt: row.startedAt?.toISOString() ?? null,
      endedAt: row.endedAt?.toISOString() ?? null,
      plies: row._count.moves,
      viewerColor: viewerColorFor(userId, row.whitePlayerId, row.blackPlayerId),
    };
  });

  const publicGames: PublicGameSummary[] = publicRows.map((row) => ({
    id: row.id,
    whiteName:
      row.whitePlayer?.profile?.displayName?.trim() ||
      row.whitePlayer?.username ||
      row.whiteName ||
      "White",
    blackName:
      row.blackPlayer?.profile?.displayName?.trim() ||
      row.blackPlayer?.username ||
      row.blackName ||
      "Black",
    status: row.status,
    timeControl: getTimeControlByClock(
      row.timeControlBaseSeconds,
      row.timeControlIncrementSeconds,
    ),
    rated: row.rated,
    startedAt: row.startedAt?.toISOString() ?? null,
  }));

  return {
    activeGames,
    incomingInvitations: incomingRows.map(mapInvitation),
    outgoingInvitations: outgoingRows.map(mapInvitation),
    friends,
    incomingFriendRequests,
    outgoingFriendRequests,
    recentGames,
    publicGames,
    privacy: {
      allowFriendRequests: settings?.allowFriendRequests ?? true,
      showOnlineStatus: settings?.showOnlineStatus ?? true,
    },
  };
}

export async function listGameHistory(
  userId: string,
  take = 50,
): Promise<GameHistorySummary[]> {
  await expireStaleRooms();
  const rows = await prisma.game.findMany({
    where: {
      status: "COMPLETED",
      OR: [{ whitePlayerId: userId }, { blackPlayerId: userId }],
    },
    include: {
      whitePlayer: { select: { id: true, username: true, profile: { select: { displayName: true } } } },
      blackPlayer: { select: { id: true, username: true, profile: { select: { displayName: true } } } },
      _count: { select: { moves: true } },
    },
    orderBy: { endedAt: "desc" },
    take,
  });
  return rows.map((row) => ({
    id: row.id,
    roomCode: row.roomCode,
    whiteName:
      row.whitePlayer?.profile?.displayName?.trim() ||
      row.whitePlayer?.username ||
      row.whiteName ||
      "White",
    blackName:
      row.blackPlayer?.profile?.displayName?.trim() ||
      row.blackPlayer?.username ||
      row.blackName ||
      "Black",
    result: row.result,
    resultLabel: resultLabel(row.result),
    termination: row.termination,
    terminationLabel: terminationLabel(row.termination),
    timeControl: getTimeControlByClock(
      row.timeControlBaseSeconds,
      row.timeControlIncrementSeconds,
    ),
    rated: row.rated,
    startedAt: row.startedAt?.toISOString() ?? null,
    endedAt: row.endedAt?.toISOString() ?? null,
    plies: row._count.moves,
    viewerColor: viewerColorFor(userId, row.whitePlayerId, row.blackPlayerId),
  }));
}

export async function loadGameHistoryDetail(
  userId: string,
  gameId: string,
): Promise<GameHistoryDetail | null> {
  if (!isUuid(gameId)) return null;
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: gameWithPlayersInclude,
  });
  if (!game) return null;
  if (
    !canViewGame(game, userId, null) ||
    (game.whitePlayerId !== userId &&
      game.blackPlayerId !== userId &&
      !game.isPublic)
  ) {
    return null;
  }
  if (needGameSettlement(game)) {
    await settleGameById(game.id);
  }
  const refreshed = await prisma.game.findUnique({
    where: { id: gameId },
    include: gameWithPlayersInclude,
  });
  const current = refreshed ?? game;
  const state = buildGameState(current, userId);
  const viewerColor = viewerColorFor(
    userId,
    current.whitePlayerId,
    current.blackPlayerId,
  );
  return {
    id: current.id,
    roomCode: current.roomCode,
    whiteName: nameFor(current.whitePlayer, current.whiteName),
    blackName: nameFor(current.blackPlayer, current.blackName),
    result: current.result,
    resultLabel: resultLabel(current.result),
    termination: current.termination,
    terminationLabel: terminationLabel(current.termination),
    timeControl: getTimeControlByClock(
      current.timeControlBaseSeconds,
      current.timeControlIncrementSeconds,
    ),
    rated: current.rated,
    startedAt: current.startedAt?.toISOString() ?? null,
    endedAt: current.endedAt?.toISOString() ?? null,
    plies: current.moves.length,
    viewerColor,
    initialFen: state.initialFen,
    finalFen: current.finalFen ?? state.fen,
    pgn: current.pgn ?? "",
    moves: state.moves,
    whiteId: current.whitePlayerId,
    blackId: current.blackPlayerId,
    isPublic: current.isPublic,
  };
}

function needGameSettlement(game: GameWithPlayers): boolean {
  return needsSettlement(game, new Date());
}

export async function getExportablePgn(args: {
  gameId: string;
  viewerId: string;
  spectatorCode?: string | null;
}): Promise<{ pgn: string; whiteName: string; blackName: string; result: string } | null> {
  if (!isUuid(args.gameId)) return null;
  let game = await prisma.game.findUnique({
    where: { id: args.gameId },
    include: gameWithPlayersInclude,
  });
  if (!game) return null;
  if (!canViewGame(game, args.viewerId, args.spectatorCode ?? null)) return null;
  if (game.status === "PENDING") return null;
  if (needGameSettlement(game)) {
    const settled = await settleGameById(game.id);
    if (settled) game = settled;
  }
  const whiteName = nameFor(game.whitePlayer, game.whiteName);
  const blackName = nameFor(game.blackPlayer, game.blackName);
  const pgn =
    game.pgn ??
    `[Event "Chesslyte Multiplayer"]\n[White "${whiteName}"]\n[Black "${blackName}"]\n[Result "${resultLabel(game.result) ?? "*"}"]\n\n${resultLabel(game.result) ?? "*"}\n`;
  return {
    pgn,
    whiteName,
    blackName,
    result: resultLabel(game.result) ?? "*",
  };
}

export type { MultiplayerColor };

export async function listFriendsForUser(userId: string): Promise<FriendSummary[]> {
  const [sent, received] = await Promise.all([
    prisma.friendship.findMany({
      where: { requesterId: userId, status: "ACCEPTED" },
      include: { addressee: { select: friendUserSelect } },
    }),
    prisma.friendship.findMany({
      where: { addresseeId: userId, status: "ACCEPTED" },
      include: { requester: { select: friendUserSelect } },
    }),
  ]);
  const now = new Date();
  return [
    ...sent.map((row) => friendSummary(row.addressee, now)),
    ...received.map((row) => friendSummary(row.requester, now)),
  ].sort((a, b) => a.displayName.localeCompare(b.displayName));
}
