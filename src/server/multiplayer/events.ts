import "server-only";

type Listener = () => void;

const globalForEvents = globalThis as unknown as {
  multiplayerListeners?: Map<string, Set<Listener>>;
};

function getListeners(): Map<string, Set<Listener>> {
  if (!globalForEvents.multiplayerListeners) {
    globalForEvents.multiplayerListeners = new Map();
  }
  return globalForEvents.multiplayerListeners;
}

export function subscribeGame(gameId: string, listener: Listener): () => void {
  const listeners = getListeners();
  const set = listeners.get(gameId) ?? new Set<Listener>();
  set.add(listener);
  listeners.set(gameId, set);
  return () => {
    set.delete(listener);
    if (set.size === 0) listeners.delete(gameId);
  };
}

export function notifyGame(gameId: string): void {
  const listeners = getListeners().get(gameId);
  if (!listeners) return;
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // A broken stream must not break other subscribers.
    }
  }
}
