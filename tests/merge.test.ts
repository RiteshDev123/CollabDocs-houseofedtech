import { describe, expect, it } from "vitest";
import {
  applyOps,
  compareOps,
  mergeLocalAndRemote,
  nextLamport,
  sortOpsDeterministic,
  threeWayMergeContent,
  type SyncOp,
} from "../src/lib/sync/merge";

function op(
  partial: Partial<SyncOp> & Pick<SyncOp, "id" | "clientId" | "lamport" | "opType">
): SyncOp {
  return {
    baseRevision: 0,
    payload: {},
    ...partial,
  };
}

describe("deterministic op ordering", () => {
  it("orders by lamport then clientId", () => {
    const a = op({
      id: "1",
      clientId: "b",
      lamport: 1,
      opType: "SET_TITLE",
      payload: { title: "A" },
    });
    const b = op({
      id: "2",
      clientId: "a",
      lamport: 1,
      opType: "SET_TITLE",
      payload: { title: "B" },
    });
    const c = op({
      id: "3",
      clientId: "a",
      lamport: 2,
      opType: "SET_TITLE",
      payload: { title: "C" },
    });

    expect(compareOps(a, b)).toBeGreaterThan(0);
    expect(sortOpsDeterministic([c, a, b]).map((o) => o.id)).toEqual([
      "2",
      "1",
      "3",
    ]);
  });

  it("applies LWW title/content deterministically", () => {
    const base = { title: "T0", content: "C0", revision: 0, lamport: 0 };
    const ops = [
      op({
        id: "x",
        clientId: "c2",
        lamport: 5,
        opType: "SET_CONTENT",
        payload: { content: "from-c2" },
      }),
      op({
        id: "y",
        clientId: "c1",
        lamport: 5,
        opType: "SET_CONTENT",
        payload: { content: "from-c1" },
      }),
    ];
    const state = applyOps(base, ops);
    // clientId c1 < c2 so c2 wins at equal lamport when sorted then applied
    expect(state.content).toBe("from-c2");
    expect(state.revision).toBe(2);
  });
});

describe("offline merge", () => {
  it("keeps local pending ops that are not on the server", () => {
    const base = { title: "T", content: "base", revision: 1, lamport: 1 };
    const remote: SyncOp[] = [
      op({
        id: "remote-1",
        clientId: "other",
        lamport: 2,
        opType: "SET_TITLE",
        payload: { title: "Remote title" },
      }),
    ];
    const local: SyncOp[] = [
      op({
        id: "local-1",
        clientId: "me",
        lamport: 3,
        opType: "SET_CONTENT",
        payload: { content: "offline edit" },
      }),
    ];

    const { state, remainingLocal } = mergeLocalAndRemote({
      base,
      remoteOps: remote,
      localPending: local,
    });

    expect(state.title).toBe("Remote title");
    expect(state.content).toBe("offline edit");
    expect(remainingLocal).toHaveLength(1);
  });

  it("drops local ops already acknowledged remotely", () => {
    const shared = op({
      id: "same",
      clientId: "me",
      lamport: 4,
      opType: "SET_CONTENT",
      payload: { content: "done" },
    });
    const { remainingLocal } = mergeLocalAndRemote({
      base: { title: "", content: "", revision: 0, lamport: 0 },
      remoteOps: [shared],
      localPending: [shared],
    });
    expect(remainingLocal).toHaveLength(0);
  });
});

describe("helpers", () => {
  it("advances lamport past remote hint", () => {
    expect(nextLamport(3, 10)).toBe(11);
    expect(nextLamport(5, 2)).toBe(6);
  });

  it("three-way merges content without data loss markers when needed", () => {
    expect(threeWayMergeContent("a", "a", "b")).toBe("b");
    expect(threeWayMergeContent("a", "b", "a")).toBe("b");
    expect(threeWayMergeContent("base", "local\nline", "remote\nline")).toContain(
      "Local (offline)"
    );
  });
});
