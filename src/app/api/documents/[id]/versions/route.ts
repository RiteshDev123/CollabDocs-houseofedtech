import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Document, DocumentVersion, User } from "@/models";
import {
  canCreateVersion,
  canPush,
  requireMembership,
} from "@/lib/access";
import { readJsonLimited, jsonError } from "@/lib/http";
import { asLeanDoc, asLeanList, type LeanUser } from "@/lib/mongo";
import { createVersionSchema } from "@/lib/validation";
import { acceptSyncOps } from "@/lib/sync/server";
import { nextLamport } from "@/lib/sync/merge";

type Ctx = { params: Promise<{ id: string }> };

type LeanVersion = {
  _id: unknown;
  label?: string | null;
  title: string;
  content: string;
  revision: number;
  createdAt: Date;
  createdById: unknown;
};

export async function GET(_req: NextRequest, ctx: Ctx) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const { id } = await ctx.params;
  const membership = await requireMembership(id, userId);
  if (!membership) return jsonError("Not found", 404);

  await connectDB();

  const versions = asLeanList<LeanVersion>(
    await DocumentVersion.find({ documentId: id }).sort({ createdAt: -1 }).lean()
  );

  const creators = asLeanList<LeanUser>(
    await User.find({
      _id: { $in: versions.map((v) => v.createdById) },
    })
      .select("name email")
      .lean()
  );
  const creatorMap = new Map(creators.map((u) => [String(u._id), u]));

  return NextResponse.json({
    versions: versions.map((v) => {
      const createdBy = creatorMap.get(String(v.createdById));
      return {
        id: String(v._id),
        label: v.label ?? null,
        title: v.title,
        content: v.content,
        revision: v.revision,
        createdAt: v.createdAt.toISOString(),
        createdBy: {
          id: String(v.createdById),
          name: createdBy?.name ?? "Unknown",
          email: createdBy?.email ?? "",
        },
      };
    }),
  });
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const { id } = await ctx.params;
  const membership = await requireMembership(id, userId);
  if (!membership) return jsonError("Not found", 404);
  if (!canCreateVersion(membership.role)) {
    return jsonError("Viewers cannot create versions", 403);
  }

  const body = await readJsonLimited(req);
  if (!body.ok) return body.response;

  const parsed = createVersionSchema.safeParse(body.data ?? {});
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }

  await connectDB();
  const doc = await Document.findById(id);
  if (!doc) return jsonError("Not found", 404);

  const version = await DocumentVersion.create({
    documentId: id,
    label: parsed.data.label || `Revision ${doc.revision}`,
    title: doc.title,
    content: doc.content,
    revision: doc.revision,
    createdById: userId,
  });

  const createdBy = asLeanDoc<LeanUser>(
    await User.findById(userId).select("name email").lean()
  );

  return NextResponse.json({
    version: {
      id: String(version._id),
      label: version.label ?? null,
      title: version.title,
      content: version.content,
      revision: version.revision,
      createdAt: version.createdAt.toISOString(),
      createdBy: {
        id: userId,
        name: createdBy?.name ?? "Unknown",
        email: createdBy?.email ?? "",
      },
    },
  });
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const { id } = await ctx.params;
  const membership = await requireMembership(id, userId);
  if (!membership) return jsonError("Not found", 404);
  if (!canPush(membership.role)) {
    return jsonError("Viewers cannot restore versions", 403);
  }

  const body = await readJsonLimited<{ versionId?: string; clientId?: string }>(req);
  if (!body.ok) return body.response;

  const versionId = body.data.versionId;
  const clientId = body.data.clientId;
  if (!versionId || !clientId) {
    return jsonError("versionId and clientId are required", 400);
  }

  await connectDB();

  const version = await DocumentVersion.findOne({
    _id: versionId,
    documentId: id,
  });
  if (!version) return jsonError("Version not found", 404);

  const doc = await Document.findById(id);
  if (!doc) return jsonError("Not found", 404);

  const lamport = nextLamport(doc.lamportClock);
  const result = await acceptSyncOps({
    documentId: id,
    userId,
    ops: [
      {
        id: crypto.randomUUID(),
        clientId,
        lamport,
        baseRevision: doc.revision,
        opType: "SET_TITLE",
        payload: { title: version.title },
      },
      {
        id: crypto.randomUUID(),
        clientId,
        lamport: lamport + 1,
        baseRevision: doc.revision,
        opType: "SET_CONTENT",
        payload: { content: version.content },
      },
    ],
  });

  return NextResponse.json({
    restoredFrom: String(version._id),
    document: result.document,
  });
}
