"use client";

import {
  applyOps,
  mergeLocalAndRemote,
  nextLamport,
  type SyncOp,
} from "@/lib/sync/merge";
import {
  enqueueOp,
  getLocalDocument,
  getOrCreateClientId,
  listPendingOps,
  removePendingOps,
  upsertLocalDocument,
  type LocalDocument,
} from "@/lib/sync/local-db";

export type ConnectionStatus = "online" | "offline" | "syncing" | "error";

function newOpId() {
  return crypto.randomUUID();
}

export async function applyLocalEdit(params: {
  documentId: string;
  opType: "SET_TITLE" | "SET_CONTENT";
  title?: string;
  content?: string;
  role: LocalDocument["role"];
}): Promise<LocalDocument> {
  const { documentId, opType, role } = params;
  const existing = await getLocalDocument(documentId);
  if (!existing) throw new Error("Document not in local store");
  if (role === "VIEWER") throw new Error("Viewers cannot edit");

  const clientId = await getOrCreateClientId();
  const lamport = nextLamport(existing.lamport);
  const op: SyncOp & { documentId: string; createdAt: string } = {
    id: newOpId(),
    documentId,
    clientId,
    lamport,
    baseRevision: existing.revision,
    opType,
    payload: {
      title: params.title,
      content: params.content,
    },
    createdAt: new Date().toISOString(),
  };

  const next = applyOps(
    {
      title: existing.title,
      content: existing.content,
      revision: existing.revision,
      lamport: existing.lamport,
    },
    [op]
  );

  const local: LocalDocument = {
    ...existing,
    title: next.title,
    content: next.content,
    revision: next.revision,
    lamport: next.lamport,
    dirty: true,
    updatedAt: new Date().toISOString(),
  };

  await enqueueOp(op);
  await upsertLocalDocument(local);
  return local;
}

export async function syncDocument(
  documentId: string
): Promise<{ status: ConnectionStatus; document?: LocalDocument; error?: string }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { status: "offline" };
  }

  const local = await getLocalDocument(documentId);
  if (!local) return { status: "error", error: "Missing local document" };

  try {
    const pending = await listPendingOps(documentId);

    if (pending.length > 0 && local.role !== "VIEWER") {
      const pushRes = await fetch(`/api/documents/${documentId}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ops: pending.map((row) => ({
            id: row.id,
            clientId: row.clientId,
            lamport: row.lamport,
            baseRevision: row.baseRevision,
            opType: row.opType,
            payload: row.payload,
          })),
        }),
      });

      if (pushRes.status === 403) {
        return { status: "error", error: "Not allowed to push changes" };
      }
      if (!pushRes.ok) {
        const body = await pushRes.json().catch(() => ({}));
        return {
          status: "error",
          error: body.error ?? `Push failed (${pushRes.status})`,
        };
      }

      const pushBody = await pushRes.json();
      const accepted: string[] = [
        ...(pushBody.accepted ?? []),
        ...(pushBody.duplicate ?? []),
      ];
      await removePendingOps(accepted);
    }

    const pullRes = await fetch(
      `/api/documents/${documentId}/sync?afterLamport=${local.lamport}`,
      { method: "GET" }
    );
    if (!pullRes.ok) {
      return { status: "error", error: `Pull failed (${pullRes.status})` };
    }

    const pullBody = await pullRes.json();
    const remoteOps: SyncOp[] = pullBody.ops ?? [];
    const stillPending = await listPendingOps(documentId);

    const { state, remainingLocal } = mergeLocalAndRemote({
      base: {
        title: local.title,
        content: local.content,
        revision: local.revision,
        lamport: local.lamport,
      },
      remoteOps,
      localPending: stillPending,
    });

    const serverDoc = pullBody.document;
    const merged: LocalDocument = {
      ...local,
      title: remainingLocal.length === 0 && serverDoc ? serverDoc.title : state.title,
      content:
        remainingLocal.length === 0 && serverDoc ? serverDoc.content : state.content,
      revision:
        remainingLocal.length === 0 && serverDoc
          ? serverDoc.revision
          : Math.max(state.revision, serverDoc?.revision ?? 0),
      lamport: Math.max(state.lamport, serverDoc?.lamport ?? 0),
      dirty: remainingLocal.length > 0,
      updatedAt: serverDoc?.updatedAt ?? new Date().toISOString(),
    };

    await upsertLocalDocument(merged);
    return { status: "online", document: merged };
  } catch (err) {
    return {
      status: "error",
      error: err instanceof Error ? err.message : "Sync failed",
    };
  }
}
