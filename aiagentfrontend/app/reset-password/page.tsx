"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { AuthShell, Brand } from "@/components/AuthShell";
 
export default function ResetPasswordPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [valid, setValid] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
 
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("token") ?? "";
    setToken(t);
    if (!t) { setValid(false); return; }
    api<{ valid: boolean }>(`/auth/reset-password/check?token=${encodeURIComponent(t)}`)
      .then((r) => setValid(r.valid)).catch(() => setValid(false));
  }, []);
 
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
      return setError("Password must be at least 8 characters with a letter and a number.");
    if (password !== confirm) return setError("The two passwords are different.");
    setLoading(true);
    try {
      await api("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) });
      router.replace("/login?reset=1");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }
 
  return (
    <AuthShell>
      <div className="mb-6"><Brand size={54} center /></div>
      <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-purple-500/20 text-purple-300"><ShieldCheck className="h-8 w-8" /></div>
      {valid === null && <p className="text-center text-slate-300">Checking your link…</p>}
      {valid === false && (
        <>
          <h2 className="text-center text-2xl font-bold">This link has expired</h2>
          <p className="mt-2 text-center text-slate-300/90">Reset links work once and only for a short time. Ask for a new one.</p>
          <Link href="/forgot-password" className="sf-signin mt-6 flex items-center justify-center">Get a new link</Link>
        </>
      )}
      {valid && (
        <>
          <h2 className="text-center text-[1.9rem] font-bold">Set a new password</h2>
          <p className="mb-6 mt-1 text-center text-slate-300/90">Choose a password you haven&apos;t used here before.</p>
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div className="relative">
              <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300/70" />
              <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder="New password" autoComplete="new-password" aria-label="New password" className="sf-field" />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300/70 hover:text-white">
                {show ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
              </button>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300/70" />
              <input type={show ? "text" : "password"} value={confirm} onChange={(e) => setConfirm(e.target.value)}
                placeholder="Confirm new password" autoComplete="new-password" aria-label="Confirm new password" className="sf-field" />
            </div>
            {error && <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-2.5 text-sm text-red-300">{error}</p>}
            <button type="submit" disabled={loading} className="sf-signin">{loading ? "Saving…" : "Reset Password"}</button>
          </form>
        </>
      )}
      <Link href="/login" className="mt-8 flex items-center justify-center gap-2 text-slate-300 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to Sign In
      </Link>
    </AuthShell>
  );
}
 