import { getSessionUser } from "@/server/auth/session";
import { getExportablePgn } from "@/server/multiplayer/queries";

export const dynamic = "force-dynamic";

function safeFilePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 40) || "game";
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
  const exported = await getExportablePgn({
    gameId: id,
    viewerId: user.id,
    spectatorCode: url.searchParams.get("spectate"),
  });
  if (!exported) {
    return Response.json({ error: "PGN not available." }, { status: 404 });
  }
  const filename = `${safeFilePart(exported.whiteName)}-vs-${safeFilePart(exported.blackName)}.pgn`;
  return new Response(exported.pgn, {
    headers: {
      "Content-Type": "application/x-chess-pgn; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
