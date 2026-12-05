import { getDetail } from "@/lib/media";

export async function GET(_req: Request, ctx: RouteContext<"/api/media/[kind]/[id]">) {
  const { kind, id } = await ctx.params;
  const m = await getDetail(kind, id);
  if (!m) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(m);
}
