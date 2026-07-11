import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { canPush, requireMembership } from "@/lib/access";
import { readJsonLimited, jsonError } from "@/lib/http";
import { syncPushSchema } from "@/lib/validation";
import { acceptSyncOps, pullOps } from "@/lib/sync/server";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const { id } = await ctx.params;
  const membership = await requireMembership(id, userId);
  if (!membership) return jsonError("Not found", 404);

  const afterLamport = Number(req.nextUrl.searchParams.get("afterLamport") ?? "0");
  if (!Number.isFinite(afterLamport) || afterLamport < 0) {
    return jsonError("Invalid afterLamport", 400);
  }

  const result = await pullOps(id, afterLamport);
  if (!result) return jsonError("Not found", 404);

  return NextResponse.json(result);
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const { id } = await ctx.params;
  const membership = await requireMembership(id, userId);
  if (!membership) return jsonError("Not found", 404);

  if (!canPush(membership.role)) {
    return jsonError("Viewers cannot push state updates", 403);
  }

  const body = await readJsonLimited(req);
  if (!body.ok) return body.response;

  const parsed = syncPushSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? "Invalid sync payload",
      400
    );
  }

  try {
    const result = await acceptSyncOps({
      documentId: id,
      userId,
      ops: parsed.data.ops,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return jsonError("Not found", 404);
    }
    console.error("sync push failed", err);
    return jsonError("Sync failed", 500);
  }
}
