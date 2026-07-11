"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Login failed");
      return;
    }
    router.push(params.get("next") || "/dashboard");
    router.refresh();
  }

  return (
    <div className="auth-shell">
      <form onSubmit={onSubmit} className="auth-card space-y-4">
        <div>
          <h1>Welcome back</h1>
          <p className="auth-subtitle">Log in to open your local-first documents.</p>
        </div>
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <label className="block">
          <span>Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input w-full"
            autoComplete="email"
            placeholder="you@example.com"
          />
        </label>
        <label className="block">
          <span>Password</span>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input w-full"
            autoComplete="current-password"
            placeholder="••••••••"
          />
        </label>
        <button type="submit" disabled={loading} className="auth-submit">
          {loading ? "Signing in…" : "Log in"}
        </button>
        <p className="auth-footer">
          No account? <Link href="/signup">Sign up</Link>
        </p>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="auth-shell text-[var(--muted)]">Loading…</div>}>
      <LoginForm />
    </Suspense>
  );
}
