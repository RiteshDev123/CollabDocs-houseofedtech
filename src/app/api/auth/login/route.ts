import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models";
import { verifyPassword } from "@/lib/password";
import { setAuthCookie, signToken } from "@/lib/auth";
import { readJsonLimited, jsonError } from "@/lib/http";
import { loginSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const body = await readJsonLimited(req as never);
    if (!body.ok) return body.response;

    const parsed = loginSchema.safeParse(body.data);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
    }

    await connectDB();

    const user = await User.findOne({ email: parsed.data.email.toLowerCase() });
    if (!user) return jsonError("Invalid email or password", 401);

    const ok = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!ok) return jsonError("Invalid email or password", 401);

    const token = await signToken({
      sub: String(user._id),
      email: user.email,
      name: user.name,
    });
    await setAuthCookie(token);

    return NextResponse.json({
      user: { id: String(user._id), email: user.email, name: user.name },
    });
  } catch (err) {
    console.error("login failed", err);
    const message = err instanceof Error ? err.message : "";
    if (message.includes("MONGODB_URI")) {
      return jsonError("MONGODB_URI is missing from .env", 500);
    }
    return jsonError("Login failed. Check server logs.", 500);
  }
}
