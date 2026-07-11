"use client";

type Props = {
  status: "online" | "offline" | "syncing" | "error";
  message?: string;
  pending?: number;
};

const LABELS = {
  online: "Synced",
  offline: "Offline — edits queued",
  syncing: "Syncing…",
  error: "Sync error",
} as const;

export default function SyncStatus({ status, message, pending = 0 }: Props) {
  const color =
    status === "online"
      ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
      : status === "syncing"
        ? "border-sky-500/40 text-sky-700 dark:text-sky-300"
        : status === "offline"
          ? "border-amber-500/40 text-amber-700 dark:text-amber-300"
          : "border-red-500/40 text-red-700 dark:text-red-300";

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs ${color}`}
      role="status"
      aria-live="polite"
      title={message}
    >
      <span>{LABELS[status]}</span>
      {pending > 0 && <span className="opacity-80">· {pending} pending</span>}
    </div>
  );
}
