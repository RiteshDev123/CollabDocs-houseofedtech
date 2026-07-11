import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models";
import { hashPassword } from "@/lib/password";
import { setAuthCookie, signToken } from "@/lib/auth";
import { readJsonLimited, jsonError } from "@/lib/http";
import { signupSchema } from "@/lib/validation";

function dbErrorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("MONGODB_URI")) {
    return "MONGODB_URI is missing from .env";
  }
  if (
    message.includes("ECONNREFUSED") ||
    message.includes("querySrv") ||
    message.includes("MongoNetworkError")
  ) {
    return "Cannot connect to MongoDB. Check MONGODB_URI.";
  }
  if ((err as { code?: number })?.code === 11000) {
    return "Email already registered";
  }
  console.error("signup failed", err);
  return "Signup failed. Check server logs.";
}

export async function POST(req: Request) {
  try {
    const body = await readJsonLimited(req as never);
    if (!body.ok) return body.response;

    const parsed = signupSchema.safeParse(body.data);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
    }

    await connectDB();

    const { name, email, password } = parsed.data;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return jsonError("Email already registered", 409);

    const passwordHash = await hashPassword(password);
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
    });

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
    const msg = dbErrorMessage(err);
    return jsonError(msg, msg === "Email already registered" ? 409 : 500);
  }
}
