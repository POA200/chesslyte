"use client";

import { useCallback, useState } from "react";
import type { BotProfile } from "@/modules/practice/bots";
import { BotGame } from "./bot-game";
import { BotRoster, type PlayerColorChoice } from "./bot-roster";

interface ActiveGame {
  bot: BotProfile;
  playerSide: "white" | "black";
  gameKey: number;
}

function resolvePlayerSide(choice: PlayerColorChoice): "white" | "black" {
  if (choice === "white" || choice === "black") return choice;
  return Math.random() < 0.5 ? "white" : "black";
}

export function BotPractice() {
  const [colorChoice, setColorChoice] = useState<PlayerColorChoice>("white");
  const [game, setGame] = useState<ActiveGame | null>(null);

  const startGame = useCallback(
    (bot: BotProfile) => {
      setGame((previous) => ({
        bot,
        playerSide: resolvePlayerSide(colorChoice),
        gameKey: (previous?.gameKey ?? 0) + 1,
      }));
    },
    [colorChoice],
  );

  const restart = useCallback(() => {
    setGame((previous) =>
      previous ? { ...previous, gameKey: previous.gameKey + 1 } : previous,
    );
  }, []);

  const rematch = useCallback(() => {
    setGame((previous) =>
      previous
        ? {
            ...previous,
            playerSide: previous.playerSide === "white" ? "black" : "white",
            gameKey: previous.gameKey + 1,
          }
        : previous,
    );
  }, []);

  const leaveGame = useCallback(() => {
    setGame(null);
  }, []);

  if (game) {
    return (
      <BotGame
        key={game.gameKey}
        bot={game.bot}
        playerSide={game.playerSide}
        onExit={leaveGame}
        onRematch={rematch}
        onRestart={restart}
      />
    );
  }

  return (
    <BotRoster
      colorChoice={colorChoice}
      onColorChange={setColorChoice}
      onPlay={startGame}
    />
  );
}
