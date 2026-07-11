import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Document, User, type DocumentLean, type MemberLean } from "@/models";
import { requireMembership, canManageMembers } from "@/lib/access";
import { jsonError } from "@/lib/http";
import { asLeanDoc, asLeanList, type LeanUser } from "@/lib/mongo";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const { id } = await ctx.params;
  const membership = await requireMembership(id, userId);
  if (!membership) return jsonError("Not found", 404);

  await connectDB();

  const doc = asLeanDoc<DocumentLean>(await Document.findById(id).lean());
  if (!doc) return jsonError("Not found", 404);

  const users = asLeanList<LeanUser>(
    await User.find({ _id: { $in: doc.members.map((m) => m.userId) } })
      .select("name email")
      .lean()
  );
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return NextResponse.json({
    document: {
      id: String(doc._id),
      title: doc.title,
      content: doc.content,
      revision: doc.revision,
      lamport: doc.lamportClock,
      updatedAt: doc.updatedAt.toISOString(),
      createdAt: doc.createdAt.toISOString(),
      role: membership.role,
      members: doc.members.map((m: MemberLean) => {
        const u = userMap.get(String(m.userId));
        return {
          id: String(m._id),
          role: m.role,
          user: {
            id: String(m.userId),
            name: u?.name ?? "Unknown",
            email: u?.email ?? "",
          },
        };
      }),
    },
  });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const { id } = await ctx.params;
  const membership = await requireMembership(id, userId);
  if (!membership) return jsonError("Not found", 404);
  if (!canManageMembers(membership.role)) {
    return jsonError("Only the owner can delete this document", 403);
  }

  await connectDB();
  await Document.findByIdAndDelete(id);
  return NextResponse.json({ ok: true });
}
