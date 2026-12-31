import { getSessionUser } from "@/server/auth/session";
import { loadGameStateForViewer } from "@/server/multiplayer/queries";

export const dynamic = "force-dynamic";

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
  const loaded = await loadGameStateForViewer({
    gameId: id,
    viewerId: user.id,
    spectatorCode: url.searchParams.get("spectate"),
  });
  if (!loaded.ok) {
    return Response.json({ error: loaded.error }, { status: loaded.status });
  }
  return Response.json(
    { state: loaded.state },
    { headers: { "Cache-Control": "no-store" } },
  );
}
