import { getSessionUserId } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Document, DocumentVersion } from "@/models";
import { listAccessibleDocuments } from "@/lib/access";
import { readJsonLimited, jsonError } from "@/lib/http";
import { createDocumentSchema } from "@/lib/validation";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const docs = await listAccessibleDocuments(userId);

  await connectDB();
  const objectIds = docs
    .map((d) => d.id)
    .filter((id) => mongoose.isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const versionCounts =
    objectIds.length === 0
      ? []
      : await DocumentVersion.aggregate([
          { $match: { documentId: { $in: objectIds } } },
          { $group: { _id: "$documentId", count: { $sum: 1 } } },
        ]);
  const countMap = new Map(
    versionCounts.map((v) => [String(v._id), v.count as number])
  );

  return NextResponse.json({
    documents: docs.map((d) => ({
      id: d.id,
      title: d.title,
      content: d.content,
      revision: d.revision,
      lamport: d.lamport,
      updatedAt: d.updatedAt.toISOString(),
      createdAt: d.createdAt.toISOString(),
      role: d.role,
      memberCount: d.memberCount,
      versionCount: countMap.get(d.id) ?? 0,
    })),
  });
}

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const body = await readJsonLimited(req as never);
  if (!body.ok) return body.response;

  const parsed = createDocumentSchema.safeParse(body.data ?? {});
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }

  await connectDB();
  const doc = await Document.create({
    title: parsed.data.title?.trim() || "Untitled document",
    content: parsed.data.content ?? "",
    members: [{ userId, role: "OWNER" }],
  });

  return NextResponse.json({
    document: {
      id: String(doc._id),
      title: doc.title,
      content: doc.content,
      revision: doc.revision,
      lamport: doc.lamportClock,
      updatedAt: doc.updatedAt.toISOString(),
      createdAt: doc.createdAt.toISOString(),
      role: "OWNER" as const,
    },
  });
}
