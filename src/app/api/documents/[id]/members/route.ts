import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Document, User, type DocumentLean, type MemberLean } from "@/models";
import { canManageMembers, requireMembership } from "@/lib/access";
import { readJsonLimited, jsonError } from "@/lib/http";
import { asLeanDoc, asLeanList, type LeanUser } from "@/lib/mongo";
import { inviteMemberSchema, updateMemberSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

async function serializeMembers(documentId: string) {
  const doc = asLeanDoc<DocumentLean>(await Document.findById(documentId).lean());
  if (!doc) return [];

  const users = asLeanList<LeanUser>(
    await User.find({
      _id: { $in: doc.members.map((m) => m.userId) },
    })
      .select("name email")
      .lean()
  );
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return doc.members.map((m: MemberLean) => {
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
  });
}

export async function GET(_req: NextRequest, ctx: Ctx) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const { id } = await ctx.params;
  const membership = await requireMembership(id, userId);
  if (!membership) return jsonError("Not found", 404);

  await connectDB();
  return NextResponse.json({ members: await serializeMembers(id) });
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const { id } = await ctx.params;
  const membership = await requireMembership(id, userId);
  if (!membership) return jsonError("Not found", 404);
  if (!canManageMembers(membership.role)) {
    return jsonError("Only the owner can invite members", 403);
  }

  const body = await readJsonLimited(req);
  if (!body.ok) return body.response;

  const parsed = inviteMemberSchema.safeParse(body.data);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }

  await connectDB();

  const invitee = await User.findOne({ email: parsed.data.email.toLowerCase() });
  if (!invitee) return jsonError("User not found — they must sign up first", 404);
  if (String(invitee._id) === userId) {
    return jsonError("Cannot invite yourself", 400);
  }

  const doc = await Document.findById(id);
  if (!doc) return jsonError("Not found", 404);

  const members = doc.members as unknown as Array<{
    _id?: unknown;
    userId: unknown;
    role: string;
  }>;

  const existing = members.find((m) => String(m.userId) === String(invitee._id));
  if (existing) {
    if (existing.role === "OWNER") {
      return jsonError("Cannot change the owner role", 400);
    }
    existing.role = parsed.data.role;
  } else {
    members.push({ userId: invitee._id, role: parsed.data.role });
  }

  doc.markModified("members");
  await doc.save();

  const serialized = await serializeMembers(id);
  const member = serialized.find((m) => m.user.id === String(invitee._id));
  return NextResponse.json({ member });
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const { id } = await ctx.params;
  const membership = await requireMembership(id, userId);
  if (!membership) return jsonError("Not found", 404);
  if (!canManageMembers(membership.role)) {
    return jsonError("Only the owner can change roles", 403);
  }

  const body = await readJsonLimited<{ memberId?: string; role?: string }>(req);
  if (!body.ok) return body.response;

  const parsed = updateMemberSchema.safeParse({ role: body.data.role });
  if (!parsed.success || !body.data.memberId) {
    return jsonError("memberId and role (EDITOR|VIEWER) required", 400);
  }

  await connectDB();
  const doc = await Document.findById(id);
  if (!doc) return jsonError("Not found", 404);

  const target = (
    doc.members as unknown as {
      id(id: string): { role: string } | null;
    }
  ).id(body.data.memberId);

  if (!target) return jsonError("Member not found", 404);
  if (target.role === "OWNER") {
    return jsonError("Cannot change the owner role", 400);
  }

  target.role = parsed.data.role;
  doc.markModified("members");
  await doc.save();

  const serialized = await serializeMembers(id);
  const member = serialized.find((m) => m.id === body.data.memberId);
  return NextResponse.json({ member });
}
