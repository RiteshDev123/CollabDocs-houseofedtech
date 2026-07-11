import Link from "next/link";
import { AUTHOR } from "@/lib/constants";

export default function Footer() {
  return (
    <footer className="w-full border-t border-[var(--border)] bg-[var(--surface)] mt-auto">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-5 sm:flex-row">
        <p className="text-sm text-[var(--muted)]">
          Built by <span className="font-semibold text-[var(--foreground)]">{AUTHOR.name}</span>
        </p>
        <div className="flex items-center gap-3">
          <Link
            href={AUTHOR.github}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub Profile"
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm transition hover:bg-[var(--hover)]"
          >
            GitHub
          </Link>
          <Link
            href={AUTHOR.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="LinkedIn Profile"
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm transition hover:bg-[var(--hover)]"
          >
            LinkedIn
          </Link>
        </div>
      </div>
    </footer>
  );
}
