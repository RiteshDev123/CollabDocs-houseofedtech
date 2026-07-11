import { NextRequest } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { requireMembership } from "@/lib/access";
import { connectDB } from "@/lib/db";
import { asLeanDoc } from "@/lib/mongo";
import { Document } from "@/models";

type Ctx = { params: Promise<{ id: string }> };

type DocRevision = {
  revision: number;
  updatedAt: Date;
  lamportClock: number;
};

export async function GET(req: NextRequest, ctx: Ctx) {
  const userId = await getSessionUserId();
  if (!userId) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
    });
  }

  const { id } = await ctx.params;
  const membership = await requireMembership(id, userId);
  if (!membership) {
    return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
  }

  const encoder = new TextEncoder();
  let lastRevision = -1;
  let closed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      send("hello", { documentId: id, role: membership.role });

      const tick = async () => {
        if (closed) return;
        try {
          await connectDB();
          const doc = asLeanDoc<DocRevision>(
            await Document.findById(id)
              .select("revision updatedAt lamportClock")
              .lean()
          );

          if (doc && doc.revision !== lastRevision) {
            lastRevision = doc.revision;
            send("revision", {
              revision: doc.revision,
              lamport: doc.lamportClock,
              updatedAt: doc.updatedAt.toISOString(),
            });
          } else {
            send("ping", { t: Date.now() });
          }
        } catch {
          send("ping", { t: Date.now() });
        }
      };

      await tick();
      const interval = setInterval(tick, 2500);

      req.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(interval);
        try {
          controller.close();
        } catch {
          // stream already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
