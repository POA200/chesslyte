"use client";

import { createContext, useContext, type ReactNode } from "react";

export type AnimationSpeedSetting = "OFF" | "FAST" | "NORMAL" | "SLOW";
export type PremoveModeSetting = "OFF" | "ONE" | "MULTI";

export interface UserPreferencesValues {
  boardTheme: string;
  pieceSet: string;
  soundEnabled: boolean;
  showCoordinates: boolean;
  legalMoveIndicators: boolean;
  highlightLastMove: boolean;
  highlightCheck: boolean;
  animationSpeed: AnimationSpeedSetting;
  premoveMode: PremoveModeSetting;
  autoQueen: boolean;
  confirmResignation: boolean;
  confirmDrawOffers: boolean;
  boardOrientation: "WHITE" | "BLACK";
  defaultTimeControl: string;
  defaultEngineStrength: number;
}

export const DEFAULT_USER_PREFERENCES: UserPreferencesValues = {
  boardTheme: "FOREST",
  pieceSet: "CLASSIC",
  soundEnabled: true,
  showCoordinates: true,
  legalMoveIndicators: true,
  highlightLastMove: true,
  highlightCheck: true,
  animationSpeed: "NORMAL",
  premoveMode: "ONE",
  autoQueen: false,
  confirmResignation: true,
  confirmDrawOffers: true,
  boardOrientation: "WHITE",
  defaultTimeControl: "10+0",
  defaultEngineStrength: 20,
};

const UserPreferencesContext = createContext<UserPreferencesValues>(
  DEFAULT_USER_PREFERENCES,
);

export function UserPreferencesProvider({
  preferences,
  children,
}: {
  preferences: UserPreferencesValues;
  children: ReactNode;
}) {
  return (
    <UserPreferencesContext.Provider value={preferences}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences(): UserPreferencesValues {
  return useContext(UserPreferencesContext);
}

export function animationDurationForSpeed(
  speed: AnimationSpeedSetting,
  enabled: boolean,
): number {
  if (!enabled || speed === "OFF") return 0;
  if (speed === "FAST") return 90;
  if (speed === "SLOW") return 320;
  return 180;
}
