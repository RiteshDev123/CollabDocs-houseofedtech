"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import SyncStatus from "@/components/SyncStatus";
import {
  applyLocalEdit,
  syncDocument,
  type ConnectionStatus,
} from "@/lib/sync/engine";
import {
  getLocalDocument,
  getOrCreateClientId,
  listPendingOps,
  upsertLocalDocument,
  type LocalDocument,
} from "@/lib/sync/local-db";

type Member = {
  id: string;
  role: string;
  user: { id: string; name: string; email: string };
};

type Version = {
  id: string;
  label: string | null;
  title: string;
  content: string;
  revision: number;
  createdAt: string;
  createdBy: { id: string; name: string; email: string };
};

type Props = {
  documentId: string;
  initial: {
    title: string;
    content: string;
    revision: number;
    lamport: number;
    role: LocalDocument["role"];
    updatedAt: string;
    members: Member[];
  };
};

export default function DocumentWorkspace({ documentId, initial }: Props) {
  const [doc, setDoc] = useState<LocalDocument>({
    id: documentId,
    title: initial.title,
    content: initial.content,
    revision: initial.revision,
    lamport: initial.lamport,
    role: initial.role,
    updatedAt: initial.updatedAt,
    dirty: false,
  });
  const [status, setStatus] = useState<ConnectionStatus>("online");
  const [pending, setPending] = useState(0);
  const [members, setMembers] = useState(initial.members);
  const [versions, setVersions] = useState<Version[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"EDITOR" | "VIEWER">("EDITOR");
  const [versionLabel, setVersionLabel] = useState("");
  const [aiResult, setAiResult] = useState("");
  const [error, setError] = useState("");
  const [previewVersion, setPreviewVersion] = useState<Version | null>(null);
  const [, startTransition] = useTransition();
  const titleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readOnly = doc.role === "VIEWER";

  const refreshPending = useCallback(async () => {
    const ops = await listPendingOps(documentId);
    setPending(ops.length);
  }, [documentId]);

  const runSync = useCallback(async () => {
    setStatus("syncing");
    const result = await syncDocument(documentId);
    setStatus(result.status === "online" ? "online" : result.status);
    if (result.document) {
      startTransition(() => setDoc(result.document!));
    }
    if (result.error) setError(result.error);
    else if (result.status === "online") setError("");
    await refreshPending();
  }, [documentId, refreshPending]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const existing = await getLocalDocument(documentId);
      if (!existing) {
        await upsertLocalDocument({
          id: documentId,
          title: initial.title,
          content: initial.content,
          revision: initial.revision,
          lamport: initial.lamport,
          role: initial.role,
          updatedAt: initial.updatedAt,
          dirty: false,
        });
      } else if (!cancelled) {
        setDoc(existing);
      }
      await refreshPending();
      await runSync();
    })();
    return () => {
      cancelled = true;
    };
  }, [documentId, initial, refreshPending, runSync]);

  useEffect(() => {
    const onOnline = () => {
      void runSync();
    };
    window.addEventListener("online", onOnline);
    const interval = setInterval(() => {
      if (navigator.onLine) void runSync();
    }, 8000);
    return () => {
      window.removeEventListener("online", onOnline);
      clearInterval(interval);
    };
  }, [runSync]);

  useEffect(() => {
    const es = new EventSource(`/api/documents/${documentId}/events`);
    es.addEventListener("revision", () => {
      if (navigator.onLine) void runSync();
    });
    es.onerror = () => {
      /* browser will reconnect */
    };
    return () => es.close();
  }, [documentId, runSync]);

  useEffect(() => {
    fetch(`/api/documents/${documentId}/versions`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.versions) setVersions(data.versions);
      })
      .catch(() => undefined);
  }, [documentId]);

  function scheduleTitle(value: string) {
    setDoc((d) => ({ ...d, title: value }));
    if (readOnly) return;
    if (titleTimer.current) clearTimeout(titleTimer.current);
    titleTimer.current = setTimeout(async () => {
      const next = await applyLocalEdit({
        documentId,
        opType: "SET_TITLE",
        title: value,
        role: doc.role,
      });
      setDoc(next);
      await refreshPending();
      if (navigator.onLine) void runSync();
    }, 280);
  }

  function scheduleContent(value: string) {
    setDoc((d) => ({ ...d, content: value }));
    if (readOnly) return;
    if (contentTimer.current) clearTimeout(contentTimer.current);
    contentTimer.current = setTimeout(async () => {
      const next = await applyLocalEdit({
        documentId,
        opType: "SET_CONTENT",
        content: value,
        role: doc.role,
      });
      setDoc(next);
      await refreshPending();
      if (navigator.onLine) void runSync();
    }, 320);
  }

  async function invite() {
    setError("");
    const res = await fetch(`/api/documents/${documentId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Invite failed");
      return;
    }
    setMembers((m) => {
      const rest = m.filter((x) => x.user.id !== data.member.user.id);
      return [...rest, data.member];
    });
    setInviteEmail("");
  }

  async function snapshot() {
    setError("");
    const res = await fetch(`/api/documents/${documentId}/versions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: versionLabel || undefined }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Snapshot failed");
      return;
    }
    setVersions((v) => [data.version, ...v]);
    setVersionLabel("");
  }

  async function restore(versionId: string) {
    setError("");
    const clientId = await getOrCreateClientId();
    const res = await fetch(`/api/documents/${documentId}/versions`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ versionId, clientId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Restore failed");
      return;
    }
    await upsertLocalDocument({
      ...doc,
      title: data.document.title,
      content: data.document.content,
      revision: data.document.revision,
      lamport: data.document.lamport,
      dirty: false,
      updatedAt: data.document.updatedAt,
    });
    setDoc((d) => ({
      ...d,
      title: data.document.title,
      content: data.document.content,
      revision: data.document.revision,
      lamport: data.document.lamport,
      dirty: false,
    }));
    setPreviewVersion(null);
    await runSync();
  }

  async function runAi(action: "summarize" | "improve" | "title") {
    setError("");
    setAiResult("Working…");
    const res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, content: doc.content }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAiResult("");
      setError(data.error ?? "AI failed");
      return;
    }
    setAiResult(data.result);
    if (action === "title" && !readOnly) {
      scheduleTitle(data.result);
    }
    if (action === "improve" && !readOnly) {
      scheduleContent(data.result);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SyncStatus status={status} pending={pending} message={error} />
          <div className="flex flex-wrap gap-2">
            <span className="rounded-md border border-[var(--border)] px-2 py-1 text-xs text-[var(--muted)]">
              Role: {doc.role}
            </span>
            <span className="rounded-md border border-[var(--border)] px-2 py-1 text-xs text-[var(--muted)]">
              Rev {doc.revision}
            </span>
            <button
              type="button"
              onClick={() => void runSync()}
              className="rounded-md border border-[var(--border)] px-2.5 py-1 text-xs hover:bg-[var(--hover)]"
            >
              Sync now
            </button>
          </div>
        </div>

        {error && (
          <p className="rounded-md border border-red-500/30 bg-red-500/5 px-3 py-2 text-sm text-red-700 dark:text-red-300" role="alert">
            {error}
          </p>
        )}

        <label className="block">
          <span className="sr-only">Document title</span>
          <input
            value={doc.title}
            onChange={(e) => scheduleTitle(e.target.value)}
            readOnly={readOnly}
            className="w-full border-0 bg-transparent text-2xl font-semibold outline-none placeholder:text-[var(--muted)]"
            placeholder="Untitled document"
            aria-label="Document title"
          />
        </label>

        <label className="block">
          <span className="sr-only">Document content</span>
          <textarea
            value={previewVersion ? previewVersion.content : doc.content}
            onChange={(e) => scheduleContent(e.target.value)}
            readOnly={readOnly || Boolean(previewVersion)}
            rows={22}
            className="w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 font-mono text-sm leading-relaxed outline-none focus:ring-2 focus:ring-[var(--accent)]"
            placeholder="Start writing… works offline."
            aria-label="Document content"
          />
        </label>

        {previewVersion && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm">
            <span>Previewing version: {previewVersion.label ?? previewVersion.id}</span>
            <button
              type="button"
              className="underline"
              onClick={() => setPreviewVersion(null)}
            >
              Exit preview
            </button>
            {!readOnly && (
              <button
                type="button"
                className="rounded-md bg-[var(--foreground)] px-2 py-1 text-[var(--background)]"
                onClick={() => void restore(previewVersion.id)}
              >
                Restore this version
              </button>
            )}
          </div>
        )}
      </section>

      <aside className="space-y-6 text-sm">
        <div className="space-y-2 rounded-lg border border-[var(--border)] p-3">
          <h2 className="font-semibold">AI assist</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => void runAi("summarize")}>
              Summarize
            </button>
            <button
              type="button"
              className="btn"
              disabled={readOnly}
              onClick={() => void runAi("improve")}
            >
              Improve
            </button>
            <button
              type="button"
              className="btn"
              disabled={readOnly}
              onClick={() => void runAi("title")}
            >
              Suggest title
            </button>
          </div>
          {aiResult && (
            <pre className="whitespace-pre-wrap rounded-md bg-[var(--hover)] p-2 text-xs">
              {aiResult}
            </pre>
          )}
        </div>

        <div className="space-y-2 rounded-lg border border-[var(--border)] p-3">
          <h2 className="font-semibold">Version history</h2>
          {!readOnly && (
            <div className="flex gap-2">
              <input
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="Snapshot label"
                aria-label="Snapshot label"
                className="input flex-1"
              />
              <button type="button" className="btn" onClick={() => void snapshot()}>
                Save
              </button>
            </div>
          )}
          <ul className="max-h-56 space-y-2 overflow-auto">
            {versions.length === 0 && (
              <li className="text-[var(--muted)]">No snapshots yet</li>
            )}
            {versions.map((v) => (
              <li key={v.id} className="rounded-md border border-[var(--border)] p-2">
                <div className="font-medium">{v.label ?? `Rev ${v.revision}`}</div>
                <div className="text-xs text-[var(--muted)]">
                  {new Date(v.createdAt).toLocaleString()} · {v.createdBy.name}
                </div>
                <button
                  type="button"
                  className="mt-1 text-xs underline"
                  onClick={() => setPreviewVersion(v)}
                >
                  View
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2 rounded-lg border border-[var(--border)] p-3">
          <h2 className="font-semibold">Collaborators</h2>
          <ul className="space-y-1">
            {members.map((m) => (
              <li key={m.id} className="flex justify-between gap-2">
                <span>{m.user.name}</span>
                <span className="text-[var(--muted)]">{m.role}</span>
              </li>
            ))}
          </ul>
          {doc.role === "OWNER" && (
            <div className="space-y-2 border-t border-[var(--border)] pt-2">
              <label className="block">
                <span className="sr-only">Invite email</span>
                <input
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="colleague@email.com"
                  className="input w-full"
                  aria-label="Invite email"
                />
              </label>
              <select
                value={inviteRole}
                onChange={(e) =>
                  setInviteRole(e.target.value as "EDITOR" | "VIEWER")
                }
                className="input w-full"
                aria-label="Invite role"
              >
                <option value="EDITOR">Editor</option>
                <option value="VIEWER">Viewer</option>
              </select>
              <button type="button" className="btn w-full" onClick={() => void invite()}>
                Invite
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
