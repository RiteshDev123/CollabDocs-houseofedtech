import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { User } from "@/models";
import { jsonError } from "@/lib/http";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return jsonError("Unauthorized", 401);

  await connectDB();
  const user = await User.findById(userId).select("email name");
  if (!user) return jsonError("Unauthorized", 401);

  return NextResponse.json({
    user: { id: String(user._id), email: user.email, name: user.name },
  });
}
