import Link from "next/link";
import { redirect } from "next/navigation";
import mongoose from "mongoose";
import { getSessionUserId } from "@/lib/auth";
import { listAccessibleDocuments } from "@/lib/access";
import { connectDB } from "@/lib/db";
import { DocumentVersion } from "@/models";
import CreateDocumentButton from "@/components/CreateDocumentButton";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");

  const docs = await listAccessibleDocuments(userId);
  await connectDB();
  const objectIds = docs
    .map((d) => d.id)
    .filter((id) => mongoose.isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  const versionCounts =
    objectIds.length === 0
      ? []
      : await DocumentVersion.aggregate([
          { $match: { documentId: { $in: objectIds } } },
          { $group: { _id: "$documentId", count: { $sum: 1 } } },
        ]);
  const countMap = new Map(
    versionCounts.map((v) => [String(v._id), v.count as number])
  );

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-fraunces)] text-4xl">Your documents</h1>
          <p className="mt-1 text-[var(--muted)]">
            Open any doc offline — changes queue locally and sync when you reconnect.
          </p>
        </div>
        <CreateDocumentButton />
      </div>

      {docs.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--border)] p-8 text-center text-[var(--muted)]">
          No documents yet. Create one to start collaborating.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {docs.map((d) => (
            <li key={d.id}>
              <Link
                href={`/documents/${d.id}`}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-[var(--hover)]"
              >
                <div>
                  <div className="font-medium">{d.title || "Untitled"}</div>
                  <div className="text-xs text-[var(--muted)]">
                    Updated {d.updatedAt.toLocaleString()} · {d.memberCount} members ·{" "}
                    {countMap.get(d.id) ?? 0} versions
                  </div>
                </div>
                <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-xs">
                  {d.role}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
