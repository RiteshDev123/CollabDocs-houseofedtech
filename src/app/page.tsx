import Link from "next/link";

export default function HomePage() {
  return (
    <section className="space-y-10">
      <div className="max-w-2xl space-y-5 pt-8">
        <p className="font-[family-name:var(--font-fraunces)] text-5xl leading-tight tracking-tight sm:text-6xl">
          CollabDocs
        </p>
        <h1 className="text-xl text-[var(--muted)] sm:text-2xl">
          Local-first collaborative documents that keep working offline, then sync without
          destroying your work.
        </h1>
        <p className="text-[var(--muted)]">
          Deterministic Lamport-ordered conflict resolution, version time-travel, Owner / Editor /
          Viewer roles, and AI writing assist — built on Next.js 16 + MongoDB.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/signup"
            className="rounded-md bg-[var(--foreground)] px-4 py-2.5 text-[var(--background)]"
          >
            Get started
          </Link>
          <Link
            href="/login"
            className="rounded-md border border-[var(--border)] px-4 py-2.5 hover:bg-[var(--hover)]"
          >
            Log in
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            title: "Local-first",
            body: "IndexedDB is the UI source of truth. Edits never wait on the network.",
          },
          {
            title: "Safe sync",
            body: "Queued ops push on reconnect. Merge is deterministic — no silent overwrites.",
          },
          {
            title: "Time travel",
            body: "Snapshots restore via new ops so shared history stays intact for everyone.",
          },
        ].map((item) => (
          <article key={item.title} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="font-semibold">{item.title}</h2>
            <p className="mt-2 text-sm text-[var(--muted)]">{item.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
