import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { readJsonLimited, jsonError } from "@/lib/http";
import { aiTextSchema } from "@/lib/validation";
import { improveWriting, suggestTitle, summarizeDocument } from "@/lib/ai";

export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  const body = await readJsonLimited<{
    action?: string;
    content?: string;
    instruction?: string;
  }>(req as never);
  if (!body.ok) return body.response;

  const action = body.data.action;
  const parsed = aiTextSchema.safeParse({
    content: body.data.content,
    instruction: body.data.instruction,
  });
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  }

  try {
    if (action === "summarize") {
      const summary = await summarizeDocument(parsed.data.content);
      return NextResponse.json({ result: summary });
    }
    if (action === "improve") {
      const result = await improveWriting(
        parsed.data.content,
        parsed.data.instruction
      );
      return NextResponse.json({ result });
    }
    if (action === "title") {
      const result = await suggestTitle(parsed.data.content);
      return NextResponse.json({ result });
    }
    return jsonError("Unknown action. Use summarize | improve | title", 400);
  } catch (err) {
    console.error("AI error", err);
    return jsonError("AI request failed", 502);
  }
}
