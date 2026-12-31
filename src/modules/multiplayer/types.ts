import type { PieceType } from "@/modules/chess/types";
import type { MoveInput } from "@/modules/chess/game";

export type MultiplayerColor = "white" | "black";
export type ColorPreference = "white" | "black" | "random";
export type ViewerRole = "white" | "black" | "spectator";
export type MultiplayerStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "ABANDONED";
export type MultiplayerResult = "WHITE_WIN" | "BLACK_WIN" | "DRAW" | null;

export interface TimeControlOption {
  key: string;
  label: string;
  baseSeconds: number | null;
  incrementSeconds: number | null;
}

export const TIME_CONTROLS: readonly TimeControlOption[] = [
  { key: "unlimited", label: "Unlimited", baseSeconds: null, incrementSeconds: null },
  { key: "1+0", label: "1+0 · Bullet", baseSeconds: 60, incrementSeconds: 0 },
  { key: "2+1", label: "2+1 · Bullet", baseSeconds: 120, incrementSeconds: 1 },
  { key: "3+0", label: "3+0 · Blitz", baseSeconds: 180, incrementSeconds: 0 },
  { key: "3+2", label: "3+2 · Blitz", baseSeconds: 180, incrementSeconds: 2 },
  { key: "5+0", label: "5+0 · Blitz", baseSeconds: 300, incrementSeconds: 0 },
  { key: "5+3", label: "5+3 · Blitz", baseSeconds: 300, incrementSeconds: 3 },
  { key: "10+0", label: "10+0 · Rapid", baseSeconds: 600, incrementSeconds: 0 },
  { key: "15+10", label: "15+10 · Rapid", baseSeconds: 900, incrementSeconds: 10 },
  { key: "30+0", label: "30+0 · Classical", baseSeconds: 1800, incrementSeconds: 0 },
] as const;

export function getTimeControl(key: string): TimeControlOption | null {
  return TIME_CONTROLS.find((option) => option.key === key) ?? null;
}

export function getTimeControlByClock(
  baseSeconds: number | null,
  incrementSeconds: number | null,
): TimeControlOption {
  if (baseSeconds === null) return TIME_CONTROLS[0];
  const inc = incrementSeconds ?? 0;
  return (
    TIME_CONTROLS.find(
      (option) =>
        option.baseSeconds === baseSeconds && option.incrementSeconds === inc,
    ) ?? {
      key: `${Math.round(baseSeconds / 60)}+${inc}`,
      label: `${Math.round(baseSeconds / 60)}+${inc}`,
      baseSeconds,
      incrementSeconds: inc,
    }
  );
}

export interface MultiplayerPlayerInfo {
  id: string | null;
  username: string | null;
  displayName: string | null;
  connected: boolean;
  presenceHidden: boolean;
  ready: boolean;
  isViewer: boolean;
}

export interface MultiplayerMoveInfo {
  ply: number;
  moveNumber: number;
  color: MultiplayerColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  clockMsRemaining: number | null;
  createdAt: string;
}

export interface MultiplayerGameState {
  id: string;
  roomCode: string | null;
  spectatorCode: string | null;
  isPublic: boolean;
  status: MultiplayerStatus;
  hostId: string | null;
  viewerIsHost: boolean;
  result: MultiplayerResult;
  resultLabel: string | null;
  termination: string | null;
  terminationLabel: string | null;
  rated: boolean;
  timeControl: TimeControlOption;
  initialFen: string;
  fen: string;
  finalFen: string | null;
  pgn: string | null;
  turn: MultiplayerColor;
  inCheck: boolean;
  checkSquare: string | null;
  lastMove: { from: string; to: string } | null;
  moves: MultiplayerMoveInfo[];
  white: MultiplayerPlayerInfo;
  black: MultiplayerPlayerInfo;
  whiteTimeMs: number | null;
  blackTimeMs: number | null;
  clockActive: boolean;
  turnStartedAt: string | null;
  serverNowMs: number;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  expiresAt: string | null;
  drawOfferedBy: string | null;
  rematchRequestedBy: string | null;
  rematchGameId: string | null;
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
  viewerRole: ViewerRole;
}

export type MultiplayerGameAction =
  | { type: "ready"; ready: boolean }
  | { type: "move"; move: MoveInput }
  | { type: "resign" }
  | { type: "offer-draw" }
  | { type: "respond-draw"; accept: boolean }
  | { type: "request-rematch" }
  | { type: "respond-rematch"; accept: boolean }
  | { type: "cancel-rematch" };

export interface FriendSummary {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  online: boolean;
  statusHidden: boolean;
}

export type FriendRelationship = "friends" | "incoming" | "outgoing" | "none";

export interface FriendSearchResult extends FriendSummary {
  relationship: FriendRelationship;
}

export interface FriendRequestSummary {
  id: string;
  user: FriendSummary;
  createdAt: string;
}

export interface GameInvitationSummary {
  id: string;
  code: string;
  gameId: string | null;
  sender: FriendSummary;
  recipient: FriendSummary | null;
  timeControl: TimeControlOption;
  rated: boolean;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED" | "EXPIRED";
  createdAt: string;
  expiresAt: string;
}

export interface ActiveGameSummary {
  id: string;
  roomCode: string | null;
  status: MultiplayerStatus;
  opponentName: string | null;
  viewerColor: MultiplayerColor | null;
  timeControl: TimeControlOption;
  rated: boolean;
  createdAt: string;
  expiresAt: string | null;
  whiteName: string | null;
  blackName: string | null;
  result: MultiplayerResult;
  termination: string | null;
}

export interface PublicGameSummary {
  id: string;
  whiteName: string;
  blackName: string;
  status: MultiplayerStatus;
  timeControl: TimeControlOption;
  rated: boolean;
  startedAt: string | null;
}

export interface MultiplayerLandingData {
  activeGames: ActiveGameSummary[];
  incomingInvitations: GameInvitationSummary[];
  outgoingInvitations: GameInvitationSummary[];
  friends: FriendSummary[];
  incomingFriendRequests: FriendRequestSummary[];
  outgoingFriendRequests: FriendRequestSummary[];
  recentGames: GameHistorySummary[];
  publicGames: PublicGameSummary[];
  privacy: { allowFriendRequests: boolean; showOnlineStatus: boolean };
}

export interface GameHistorySummary {
  id: string;
  roomCode: string | null;
  whiteName: string;
  blackName: string;
  result: MultiplayerResult;
  resultLabel: string | null;
  termination: string | null;
  terminationLabel: string | null;
  timeControl: TimeControlOption;
  rated: boolean;
  startedAt: string | null;
  endedAt: string | null;
  plies: number;
  viewerColor: MultiplayerColor | null;
}

export interface GameHistoryDetail extends GameHistorySummary {
  initialFen: string;
  finalFen: string;
  pgn: string;
  moves: MultiplayerMoveInfo[];
  whiteId: string | null;
  blackId: string | null;
  viewerColor: MultiplayerColor | null;
  isPublic: boolean;
}

export interface RoomPreview {
  gameId: string;
  roomCode: string;
  hostName: string;
  opponentName: string | null;
  viewerColor: MultiplayerColor | null;
  viewerInRoom: boolean;
  viewerIsHost: boolean;
  timeControl: TimeControlOption;
  rated: boolean;
  status: MultiplayerStatus;
  expiresAt: string | null;
  isPublic: boolean;
  full: boolean;
}
