"use client";

import { useState } from "react";
import { getSupabase } from "@/lib/supabase";

/**
 * Email + password sign-in only. There is deliberately no sign-up form:
 * create your account in the Supabase dashboard and disable new sign-ups,
 * so nobody else can register on your deployment.
 */
export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          const { error } = await getSupabase().auth.signInWithPassword({ email, password });
          if (error) setError(error.message);
          setBusy(false);
        }}
        className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
      >
        <div className="mb-5 flex items-center gap-2">
          <Logo />
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">TaskTree</h1>
        </div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm outline-none focus:border-indigo-400"
          />
        </label>
        <label className="mt-3 block text-sm font-medium text-slate-700 dark:text-slate-300">
          Password
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm outline-none focus:border-indigo-400"
          />
        </label>
        {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button
          disabled={busy}
          className="mt-5 w-full rounded-lg bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="9" y="2" width="6" height="5" rx="1.5" fill="#6366f1" />
      <rect x="2" y="16" width="6" height="5" rx="1.5" fill="#a5b4fc" />
      <rect x="16" y="16" width="6" height="5" rx="1.5" fill="#a5b4fc" />
      <path d="M12 7v4.5M5 16v-4.5h14V16" stroke="#6366f1" strokeWidth="1.6" fill="none" />
    </svg>
  );
}
