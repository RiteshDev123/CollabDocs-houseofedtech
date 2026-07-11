import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Document, SyncOperation } from "@/models";
import { asLeanList } from "@/lib/mongo";
import { applyOps, type SyncOp } from "@/lib/sync/merge";
import type { SyncOpInput } from "@/lib/validation";

function serializeDoc(doc: {
  _id: mongoose.Types.ObjectId | string;
  title: string;
  content: string;
  revision: number;
  lamportClock: number;
  updatedAt: Date;
  createdAt: Date;
}) {
  return {
    id: String(doc._id),
    title: doc.title,
    content: doc.content,
    revision: doc.revision,
    lamport: doc.lamportClock,
    updatedAt: doc.updatedAt.toISOString(),
    createdAt: doc.createdAt.toISOString(),
  };
}

type LeanOpId = { _id: string };

type LeanSyncOp = {
  _id: string;
  clientId: string;
  userId: unknown;
  lamport: number;
  baseRevision: number;
  opType: string;
  payload?: { title?: string; content?: string };
};

export async function acceptSyncOps(params: {
  documentId: string;
  userId: string;
  ops: SyncOpInput[];
}) {
  const { documentId, userId, ops } = params;
  await connectDB();

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const doc = await Document.findById(documentId).session(session);
    if (!doc) throw new Error("NOT_FOUND");

    const ids = ops.map((o) => o.id);
    const existing = asLeanList<LeanOpId>(
      await SyncOperation.find({ _id: { $in: ids } })
        .select("_id")
        .session(session)
        .lean()
    );
    const existingIds = new Set(existing.map((e) => String(e._id)));
    const fresh = ops.filter((o) => !existingIds.has(o.id));

    if (fresh.length === 0) {
      await session.commitTransaction();
      return {
        document: serializeDoc(doc),
        accepted: [] as string[],
        duplicate: ops.map((o) => o.id),
      };
    }

    const syncOps: SyncOp[] = fresh.map((o) => ({
      id: o.id,
      clientId: o.clientId,
      userId,
      lamport: o.lamport,
      baseRevision: o.baseRevision,
      opType: o.opType,
      payload: o.payload,
    }));

    const next = applyOps(
      {
        title: doc.title,
        content: doc.content,
        revision: doc.revision,
        lamport: doc.lamportClock,
      },
      syncOps
    );

    await SyncOperation.insertMany(
      fresh.map((o) => ({
        _id: o.id,
        documentId,
        userId,
        clientId: o.clientId,
        lamport: o.lamport,
        baseRevision: o.baseRevision,
        opType: o.opType,
        payload: o.payload,
      })),
      { session, ordered: false }
    );

    doc.title = next.title;
    doc.content = next.content;
    doc.revision = next.revision;
    doc.lamportClock = next.lamport;
    await doc.save({ session });
    await session.commitTransaction();

    return {
      document: serializeDoc(doc),
      accepted: fresh.map((o) => o.id),
      duplicate: [...existingIds],
    };
  } catch (err) {
    await session.abortTransaction();
    if (
      err instanceof Error &&
      (err.message.includes("Transaction numbers") ||
        err.message.includes("replica set") ||
        err.message.includes("transaction"))
    ) {
      return acceptSyncOpsNoTx(params);
    }
    throw err;
  } finally {
    session.endSession();
  }
}

async function acceptSyncOpsNoTx(params: {
  documentId: string;
  userId: string;
  ops: SyncOpInput[];
}) {
  const { documentId, userId, ops } = params;
  await connectDB();

  const doc = await Document.findById(documentId);
  if (!doc) throw new Error("NOT_FOUND");

  const ids = ops.map((o) => o.id);
  const existing = asLeanList<LeanOpId>(
    await SyncOperation.find({ _id: { $in: ids } }).select("_id").lean()
  );
  const existingIds = new Set(existing.map((e) => String(e._id)));
  const fresh = ops.filter((o) => !existingIds.has(o.id));

  if (fresh.length === 0) {
    return {
      document: serializeDoc(doc),
      accepted: [] as string[],
      duplicate: ops.map((o) => o.id),
    };
  }

  const syncOps: SyncOp[] = fresh.map((o) => ({
    id: o.id,
    clientId: o.clientId,
    userId,
    lamport: o.lamport,
    baseRevision: o.baseRevision,
    opType: o.opType,
    payload: o.payload,
  }));

  const next = applyOps(
    {
      title: doc.title,
      content: doc.content,
      revision: doc.revision,
      lamport: doc.lamportClock,
    },
    syncOps
  );

  try {
    await SyncOperation.insertMany(
      fresh.map((o) => ({
        _id: o.id,
        documentId,
        userId,
        clientId: o.clientId,
        lamport: o.lamport,
        baseRevision: o.baseRevision,
        opType: o.opType,
        payload: o.payload,
      })),
      { ordered: false }
    );
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code !== 11000) throw err;
  }

  doc.title = next.title;
  doc.content = next.content;
  doc.revision = next.revision;
  doc.lamportClock = next.lamport;
  await doc.save();

  return {
    document: serializeDoc(doc),
    accepted: fresh.map((o) => o.id),
    duplicate: [...existingIds],
  };
}

export async function pullOps(documentId: string, afterLamport: number) {
  await connectDB();

  const doc = await Document.findById(documentId);
  if (!doc) return null;

  const ops = asLeanList<LeanSyncOp>(
    await SyncOperation.find({
      documentId,
      lamport: { $gt: afterLamport },
    })
      .sort({ lamport: 1, clientId: 1 })
      .limit(200)
      .lean()
  );

  return {
    document: serializeDoc(doc),
    ops: ops.map((o) => ({
      id: String(o._id),
      clientId: o.clientId,
      userId: String(o.userId),
      lamport: o.lamport,
      baseRevision: o.baseRevision,
      opType: o.opType as SyncOp["opType"],
      payload: {
        title: o.payload?.title,
        content: o.payload?.content,
      },
    })),
  };
}
