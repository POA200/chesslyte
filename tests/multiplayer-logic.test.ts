import { describe, expect, it } from "vitest";
import {
  TIME_CONTROLS,
  computeClockAfterMove,
  effectiveClockMs,
  formatClockMs,
  getTimeControl,
  getTimeControlByClock,
  isAbandoned,
  isRoomExpired,
  otherColor,
  pgnResult,
  playerResultFor,
  resultLabel,
  terminationLabel,
  viewerColorFor,
} from "@/modules/multiplayer";

describe("multiplayer time controls and clocks", () => {
  it("exposes every required time control", () => {
    const keys = TIME_CONTROLS.map((control) => control.key);
    expect(keys).toEqual([
      "unlimited",
      "1+0",
      "2+1",
      "3+0",
      "3+2",
      "5+0",
      "5+3",
      "10+0",
      "15+10",
      "30+0",
    ]);
    expect(getTimeControl("3+2")).toMatchObject({
      baseSeconds: 180,
      incrementSeconds: 2,
    });
    expect(getTimeControl("unlimited")?.baseSeconds).toBeNull();
    expect(getTimeControl("bogus")).toBeNull();
    expect(getTimeControlByClock(300, 3).key).toBe("5+3");
    expect(getTimeControlByClock(null, null).key).toBe("unlimited");
  });

  it("computes authoritative clock deductions and increments", () => {
    const nowMs = 100_000;
    expect(
      effectiveClockMs(60_000, false, 90_000, nowMs),
    ).toBe(60_000);
    expect(
      effectiveClockMs(60_000, true, 90_500, nowMs),
    ).toBe(50_500);
    expect(
      effectiveClockMs(60_000, true, 20_000, nowMs),
    ).toBe(0);

    const moved = computeClockAfterMove({
      remainingMs: 10_000,
      turnStartedAtMs: 95_000,
      incrementSeconds: 2,
      nowMs: 100_000,
    });
    expect(moved).toEqual({ remainingMs: 7_000, flagged: false });

    const flagged = computeClockAfterMove({
      remainingMs: 3_000,
      turnStartedAtMs: 95_000,
      incrementSeconds: 5,
      nowMs: 100_000,
    });
    expect(flagged).toEqual({ remainingMs: 0, flagged: true });

    const unlimited = computeClockAfterMove({
      remainingMs: null,
      turnStartedAtMs: null,
      incrementSeconds: null,
      nowMs,
    });
    expect(unlimited).toEqual({ remainingMs: null, flagged: false });
  });

  it("formats clocks for unlimited, normal, and low time", () => {
    expect(formatClockMs(null)).toBe("∞");
    expect(formatClockMs(600_000)).toBe("10:00");
    expect(formatClockMs(9_400)).toBe("9.4");
    expect(formatClockMs(0)).toBe("0:00");
    expect(formatClockMs(-50)).toBe("0:00");
  });
});

describe("multiplayer status and permissions helpers", () => {
  it("maps results and terminations consistently", () => {
    expect(resultLabel("WHITE_WIN")).toBe("1-0");
    expect(resultLabel("BLACK_WIN")).toBe("0-1");
    expect(resultLabel("DRAW")).toBe("½-½");
    expect(resultLabel(null)).toBeNull();
    expect(pgnResult("DRAW")).toBe("½-½");
    expect(pgnResult(null)).toBe("*");
    expect(terminationLabel("checkmate")).toBe("Checkmate");
    expect(terminationLabel("draw_agreed")).toBe("Draw agreed");
    expect(terminationLabel("room_expired")).toBe("Room expired");
    expect(terminationLabel(null)).toBeNull();
  });

  it("identifies viewer sides and result perspective", () => {
    expect(viewerColorFor("u1", "u1", "u2")).toBe("white");
    expect(viewerColorFor("u2", "u1", "u2")).toBe("black");
    expect(viewerColorFor("u3", "u1", "u2")).toBeNull();
    expect(viewerColorFor("u3", null, null)).toBeNull();
    expect(otherColor("white")).toBe("black");
    expect(playerResultFor("white", "WHITE_WIN")).toBe("win");
    expect(playerResultFor("black", "WHITE_WIN")).toBe("loss");
    expect(playerResultFor("black", "DRAW")).toBe("draw");
    expect(playerResultFor("white", null)).toBeNull();
  });

  it("detects expired rooms and abandoned games", () => {
    const now = 1_000_000;
    expect(isRoomExpired("PENDING", new Date(now - 1), now)).toBe(true);
    expect(isRoomExpired("PENDING", new Date(now + 60_000), now)).toBe(false);
    expect(isRoomExpired("IN_PROGRESS", new Date(now - 1), now)).toBe(false);

    expect(
      isAbandoned({
        status: "IN_PROGRESS",
        hasBothPlayers: true,
        whiteLastSeenAt: new Date(now - 180_000),
        blackLastSeenAt: new Date(now - 180_000),
        nowMs: now,
      }),
    ).toBe(true);
    expect(
      isAbandoned({
        status: "IN_PROGRESS",
        hasBothPlayers: true,
        whiteLastSeenAt: new Date(now - 180_000),
        blackLastSeenAt: new Date(now - 5_000),
        nowMs: now,
      }),
    ).toBe(false);
  });
});
