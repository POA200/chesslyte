import { getSessionUser } from "@/server/auth/session";
import { getVariationAnnotations } from "@/server/db/queries/openings";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "Invalid variation id" }, { status: 400 });
  }
  const variation = await getVariationAnnotations(id);
  if (!variation) {
    return Response.json({ error: "Variation not found" }, { status: 404 });
  }
  return Response.json(variation, {
    headers: { "Cache-Control": "private, max-age=300" },
  });
}
