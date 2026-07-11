import { connectDB } from "./db";
import { Document, type DocumentLean, type RoleName } from "@/models";
import { CAN_PUSH_ROLES } from "./constants";
import { asLeanDoc, asLeanList } from "./mongo";
import mongoose from "mongoose";

export async function getMembership(documentId: string, userId: string) {
  await connectDB();
  if (!mongoose.isValidObjectId(documentId) || !mongoose.isValidObjectId(userId)) {
    return null;
  }

  const doc = asLeanDoc<Pick<DocumentLean, "members">>(
    await Document.findOne(
      { _id: documentId, "members.userId": userId },
      { members: { $elemMatch: { userId } } }
    ).lean()
  );

  const member = doc?.members?.[0];
  if (!member) return null;

  return {
    id: String(member._id),
    documentId,
    userId,
    role: member.role as RoleName,
  };
}

export async function requireMembership(documentId: string, userId: string) {
  return getMembership(documentId, userId);
}

export function canPush(role: RoleName | string) {
  return CAN_PUSH_ROLES.includes(role as RoleName);
}

export function canManageMembers(role: RoleName | string) {
  return role === "OWNER";
}

export function canCreateVersion(role: RoleName | string) {
  return role === "OWNER" || role === "EDITOR";
}

export async function listAccessibleDocuments(userId: string) {
  await connectDB();

  const docs = asLeanList<DocumentLean>(
    await Document.find({ "members.userId": userId }).sort({ updatedAt: -1 }).lean()
  );

  return docs.map((d) => {
    const mine = d.members.find((m) => String(m.userId) === userId);
    return {
      id: String(d._id),
      title: d.title,
      content: d.content,
      revision: d.revision,
      lamport: d.lamportClock,
      updatedAt: d.updatedAt,
      createdAt: d.createdAt,
      role: (mine?.role ?? "VIEWER") as RoleName,
      memberCount: d.members.length,
      members: mine
        ? [{ role: mine.role as RoleName }]
        : [{ role: "VIEWER" as RoleName }],
      _count: {
        members: d.members.length,
        versions: 0,
      },
    };
  });
}
