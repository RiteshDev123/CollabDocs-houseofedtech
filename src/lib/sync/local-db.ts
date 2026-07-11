import Dexie, { type Table } from "dexie";
import type { SyncOp } from "@/lib/sync/merge";

export type LocalDocument = {
  id: string;
  title: string;
  content: string;
  revision: number;
  lamport: number;
  role: "OWNER" | "EDITOR" | "VIEWER";
  updatedAt: string;
  dirty: boolean;
};

export type PendingOp = SyncOp & {
  documentId: string;
  createdAt: string;
};

export type MetaRow = { key: string; value: string };

class CollabDB extends Dexie {
  documents!: Table<LocalDocument, string>;
  pendingOps!: Table<PendingOp, string>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super("collab_docs_v1");
    this.version(1).stores({
      documents: "id, updatedAt, dirty",
      pendingOps: "id, documentId, lamport, createdAt",
      meta: "key",
    });
  }
}

let db: CollabDB | null = null;

export function getLocalDb() {
  if (typeof window === "undefined") {
    throw new Error("IndexedDB is only available in the browser");
  }
  if (!db) db = new CollabDB();
  return db;
}

export async function getOrCreateClientId(): Promise<string> {
  const store = getLocalDb();
  const existing = await store.meta.get("clientId");
  if (existing?.value) return existing.value;
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `client_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  await store.meta.put({ key: "clientId", value: id });
  return id;
}

export async function upsertLocalDocument(doc: LocalDocument) {
  await getLocalDb().documents.put(doc);
}

export async function getLocalDocument(id: string) {
  return getLocalDb().documents.get(id);
}

export async function listLocalDocuments() {
  return getLocalDb().documents.orderBy("updatedAt").reverse().toArray();
}

export async function enqueueOp(op: PendingOp) {
  await getLocalDb().pendingOps.put(op);
}

export async function listPendingOps(documentId: string) {
  return getLocalDb()
    .pendingOps.where("documentId")
    .equals(documentId)
    .sortBy("lamport");
}

export async function removePendingOps(ids: string[]) {
  if (ids.length === 0) return;
  await getLocalDb().pendingOps.bulkDelete(ids);
}

export async function clearDocumentLocal(documentId: string) {
  const store = getLocalDb();
  await store.documents.delete(documentId);
  await store.pendingOps.where("documentId").equals(documentId).delete();
}
