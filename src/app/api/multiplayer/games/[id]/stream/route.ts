import { getSessionUser } from "@/server/auth/session";
import { subscribeGame } from "@/server/multiplayer/events";
import { loadGameStateForViewer } from "@/server/multiplayer/queries";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const encoder = new TextEncoder();
const POLL_INTERVAL_MS = 2_000;
const HEARTBEAT_INTERVAL_MS = 15_000;

function signatureFor(state: Record<string, unknown>): string {
  const { serverNowMs: _serverNowMs, ...rest } = state;
  return JSON.stringify(rest);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const url = new URL(request.url);
  const spectatorCode = url.searchParams.get("spectate");

  let closed = false;
  let wakeRequested = false;
  let wakeResolver: (() => void) | null = null;
  const wake = () => {
    wakeRequested = true;
    wakeResolver?.();
    wakeResolver = null;
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let unsubscribe = () => {};
      const onAbort = () => wake();
      request.signal.addEventListener("abort", onAbort);
      try {
        // Verify access before subscribing to updates.
        const initial = await loadGameStateForViewer({
          gameId: id,
          viewerId: user.id,
          spectatorCode,
        });
        if (!initial.ok) {
          controller.enqueue(
            encoder.encode(
              `event: error\ndata: ${JSON.stringify({ error: initial.error })}\n\n`,
            ),
          );
          controller.close();
          return;
        }
        let lastSignature = "";
        let lastSentAt = 0;
        const send = (payload: string) => {
          controller.enqueue(encoder.encode(`event: state\ndata: ${payload}\n\n`));
          lastSignedAndSent(payload);
        };
        const lastSignedAndSent = (payload: string) => {
          try {
            const parsed = JSON.parse(payload) as Record<string, unknown>;
            lastSignature = signatureFor(parsed);
          } catch {
            lastSignature = payload;
          }
          lastSentAt = Date.now();
        };

        const initialPayload = JSON.stringify(initial.state);
        send(initialPayload);

        unsubscribe = subscribeGame(id, wake);

        while (!closed && !request.signal.aborted) {
          if (wakeRequested) {
            wakeRequested = false;
          } else {
            await new Promise<void>((resolve) => {
              wakeResolver = resolve;
              setTimeout(resolve, POLL_INTERVAL_MS);
            });
          }
          if (closed || request.signal.aborted) break;
          const loaded = await loadGameStateForViewer({
            gameId: id,
            viewerId: user.id,
            spectatorCode,
          });
          if (!loaded.ok) {
            controller.enqueue(
              encoder.encode(
                `event: error\ndata: ${JSON.stringify({ error: loaded.error })}\n\n`,
              ),
            );
            break;
          }
          const payload = JSON.stringify(loaded.state);
          const signature = signatureFor(loaded.state as unknown as Record<string, unknown>);
          const now = Date.now();
          if (signature !== lastSignature) {
            send(payload);
          } else if (now - lastSentAt >= HEARTBEAT_INTERVAL_MS) {
            controller.enqueue(
              encoder.encode(
                `event: state\ndata: ${payload}\n\n`,
              ),
            );
            lastSignature = signature;
            lastSentAt = now;
          }
        }
        controller.close();
      } catch {
        try {
          controller.close();
        } catch {
          // already closed
        }
      } finally {
        closed = true;
        unsubscribe();
        request.signal.removeEventListener("abort", onAbort);
      }
    },
    cancel() {
      closed = true;
      wake();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
