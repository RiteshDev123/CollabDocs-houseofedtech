import { describe, expect, it } from "vitest";
import { syncPushSchema, signupSchema } from "../src/lib/validation";

describe("sync payload validation", () => {
  it("rejects oversized op batches", () => {
    const ops = Array.from({ length: 51 }, (_, i) => ({
      id: "00000000-0000-4000-8000-000000000000",
      clientId: "client-abcdefgh",
      lamport: i,
      baseRevision: 0,
      opType: "SET_TITLE" as const,
      payload: { title: "x" },
    }));
    expect(syncPushSchema.safeParse({ ops }).success).toBe(false);
  });

  it("accepts a valid op", () => {
    const parsed = syncPushSchema.safeParse({
      ops: [
        {
          id: "123e4567-e89b-12d3-a456-426614174000",
          clientId: "client-abcdefgh",
          lamport: 1,
          baseRevision: 0,
          opType: "SET_CONTENT",
          payload: { content: "hello" },
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it("enforces password length on signup", () => {
    expect(
      signupSchema.safeParse({
        name: "Ritesh Choudhary",
        email: "ritesh@example.com",
        password: "short",
      }).success
    ).toBe(false);
  });
});
