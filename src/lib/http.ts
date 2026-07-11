import { NextRequest, NextResponse } from "next/server";
import { LIMITS } from "./constants";

export async function readJsonLimited<T = unknown>(
  req: NextRequest,
  maxBytes = LIMITS.maxBodyBytes
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  const declared = req.headers.get("content-length");
  if (declared && Number(declared) > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Payload too large (max ${maxBytes} bytes)` },
        { status: 413 }
      ),
    };
  }

  const reader = req.body?.getReader();
  if (!reader) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Empty body" }, { status: 400 }),
    };
  }

  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        // no-op
      }
      return {
        ok: false,
        response: NextResponse.json(
          { error: `Payload too large (max ${maxBytes} bytes)` },
          { status: 413 }
        ),
      };
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder("utf-8").decode(merged);
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid JSON" }, { status: 400 }),
    };
  }
}

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}
