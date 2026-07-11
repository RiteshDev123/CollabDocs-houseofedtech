"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { upsertLocalDocument } from "@/lib/sync/local-db";

export default function CreateDocumentButton() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  async function createDoc() {
    setCreating(true);
    setError("");
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Untitled document" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Create failed");
        return;
      }
      const d = data.document;
      await upsertLocalDocument({
        id: d.id,
        title: d.title,
        content: d.content,
        revision: d.revision,
        lamport: d.lamport,
        role: d.role,
        updatedAt: d.updatedAt,
        dirty: false,
      });
      router.push(`/documents/${d.id}`);
      router.refresh();
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void createDoc()}
        disabled={creating}
        className="rounded-md bg-[var(--foreground)] px-4 py-2 text-[var(--background)] disabled:opacity-60"
      >
        {creating ? "Creating…" : "New document"}
      </button>
      {error && (
        <p className="text-xs text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
