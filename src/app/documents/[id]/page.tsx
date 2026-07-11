import { notFound, redirect } from "next/navigation";
import DocumentWorkspace from "@/components/DocumentWorkspace";
import { getSessionUserId } from "@/lib/auth";
import { requireMembership } from "@/lib/access";
import { connectDB } from "@/lib/db";
import { asLeanDoc, asLeanList, type LeanUser } from "@/lib/mongo";
import { Document, User, type DocumentLean, type MemberLean, type RoleName } from "@/models";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function DocumentPage({ params }: Props) {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");

  const { id } = await params;
  const membership = await requireMembership(id, userId);
  if (!membership) notFound();

  await connectDB();

  const doc = asLeanDoc<DocumentLean>(await Document.findById(id).lean());
  if (!doc) notFound();

  const users = asLeanList<LeanUser>(
    await User.find({
      _id: { $in: doc.members.map((m) => m.userId) },
    })
      .select("name email")
      .lean()
  );
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return (
    <DocumentWorkspace
      documentId={String(doc._id)}
      initial={{
        title: doc.title,
        content: doc.content,
        revision: doc.revision,
        lamport: doc.lamportClock,
        role: membership.role as RoleName,
        updatedAt: doc.updatedAt.toISOString(),
        members: doc.members.map((m: MemberLean) => {
          const u = userMap.get(String(m.userId));
          return {
            id: String(m._id),
            role: m.role,
            user: {
              id: String(m.userId),
              name: u?.name ?? "Unknown",
              email: u?.email ?? "",
            },
          };
        }),
      }}
    />
  );
}
