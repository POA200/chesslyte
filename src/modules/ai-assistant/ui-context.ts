"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { AiUiContext } from "./types";

const owners = new Map<string, AiUiContext>();
const listeners = new Set<() => void>();
let snapshot: AiUiContext = {};

function recompute() {
  const merged: AiUiContext = {};
  for (const context of owners.values()) {
    for (const [key, value] of Object.entries(context)) {
      if (value !== undefined && value !== null) {
        (merged as Record<string, unknown>)[key] = value;
      }
    }
  }
  snapshot = merged;
  for (const listener of listeners) listener();
}

export function publishAiUiContext(owner: string, context: AiUiContext): void {
  owners.set(owner, context);
  recompute();
}

export function clearAiUiContext(owner: string): void {
  if (!owners.has(owner)) return;
  owners.delete(owner);
  recompute();
}

export function getAiUiContextSnapshot(): AiUiContext {
  return snapshot;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const serverSnapshot: AiUiContext = {};

function getServerSnapshot(): AiUiContext {
  return serverSnapshot;
}

export function useAiUiContext(): AiUiContext {
  return useSyncExternalStore(subscribe, getAiUiContextSnapshot, getServerSnapshot);
}

export function useAiContextPublisher(
  owner: string,
  context: AiUiContext | null,
): void {
  const serialized = context === null ? null : JSON.stringify(context);
  useEffect(() => {
    if (serialized === null) {
      clearAiUiContext(owner);
      return;
    }
    try {
      publishAiUiContext(owner, JSON.parse(serialized) as AiUiContext);
    } catch {
      // Ignore malformed context payloads.
    }
    return () => clearAiUiContext(owner);
  }, [owner, serialized]);
}
