export type OpType = "SET_TITLE" | "SET_CONTENT";

export type SyncOp = {
  id: string;
  clientId: string;
  userId?: string;
  lamport: number;
  baseRevision: number;
  opType: OpType;
  payload: { title?: string; content?: string };
};

export type DocumentState = {
  title: string;
  content: string;
  revision: number;
  lamport: number;
};

export function compareOps(a: SyncOp, b: SyncOp): number {
  if (a.lamport !== b.lamport) return a.lamport - b.lamport;
  return a.clientId < b.clientId ? -1 : a.clientId > b.clientId ? 1 : 0;
}

export function sortOpsDeterministic(ops: SyncOp[]): SyncOp[] {
  return [...ops].sort(compareOps);
}

export function nextLamport(localClock: number, remoteHint = 0): number {
  return Math.max(localClock, remoteHint) + 1;
}

export function applyOps(base: DocumentState, ops: SyncOp[]): DocumentState {
  let state = { ...base };
  for (const op of sortOpsDeterministic(ops)) {
    if (op.opType === "SET_TITLE" && typeof op.payload.title === "string") {
      state = {
        ...state,
        title: op.payload.title,
        lamport: Math.max(state.lamport, op.lamport),
        revision: state.revision + 1,
      };
    } else if (
      op.opType === "SET_CONTENT" &&
      typeof op.payload.content === "string"
    ) {
      state = {
        ...state,
        content: op.payload.content,
        lamport: Math.max(state.lamport, op.lamport),
        revision: state.revision + 1,
      };
    }
  }
  return state;
}

export function mergeLocalAndRemote(params: {
  base: DocumentState;
  remoteOps: SyncOp[];
  localPending: SyncOp[];
}): { state: DocumentState; remainingLocal: SyncOp[] } {
  const { base, remoteOps, localPending } = params;
  const remoteIds = new Set(remoteOps.map((o) => o.id));
  const stillLocal = localPending.filter((o) => !remoteIds.has(o.id));
  const afterRemote = applyOps(base, remoteOps);
  const afterLocal = applyOps(afterRemote, stillLocal);
  return { state: afterLocal, remainingLocal: stillLocal };
}

export function threeWayMergeContent(
  base: string,
  local: string,
  remote: string
): string {
  if (local === remote) return local;
  if (local === base) return remote;
  if (remote === base) return local;

  const baseLines = base.split("\n");
  const localLines = local.split("\n");
  const remoteLines = remote.split("\n");

  if (remoteLines.length === baseLines.length) return remote;
  if (localLines.length === baseLines.length) return local;

  return [
    "<<<<<<< Local (offline)",
    local,
    "=======",
    remote,
    ">>>>>>> Remote",
  ].join("\n");
}
