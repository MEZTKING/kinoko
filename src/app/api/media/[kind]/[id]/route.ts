import { getDetail } from "@/lib/media";
import { spend, tooMany } from "@/lib/ratelimit";

export async function GET(req: Request, ctx: RouteContext<"/api/media/[kind]/[id]">) {
  const wait = spend(req, "media", 1, 120, 60_000);
  if (wait) return tooMany(wait);
  const { kind, id } = await ctx.params;
  const m = await getDetail(kind, id).catch(() => undefined);
  if (m === undefined) return Response.json({ error: "The catalogue didn't answer" }, { status: 502 });
  if (!m) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(m);
}
