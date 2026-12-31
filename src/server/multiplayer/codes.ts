import "server-only";
import { randomBytes, randomInt } from "node:crypto";

const ROOM_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateRoomCode(): string {
  let code = "";
  for (let index = 0; index < 6; index += 1) {
    code += ROOM_ALPHABET[randomInt(ROOM_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 12);
}

export function generateSpectatorCode(): string {
  return randomBytes(18).toString("base64url");
}

export function generateInvitationCode(): string {
  return randomBytes(12).toString("base64url");
}

export function randomColor(): "white" | "black" {
  return randomInt(2) === 0 ? "white" : "black";
}
