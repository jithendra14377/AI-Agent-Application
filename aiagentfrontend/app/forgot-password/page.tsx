"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, Mail, MailCheck } from "lucide-react";
import { api } from "@/lib/api";
import { AuthShell, Brand } from "@/components/AuthShell";
 
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
 
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter a valid email address.");
    setLoading(true);
    try {
      await api("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: email.trim() }) });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }
 
  return (
    <AuthShell>
      <div className="mb-6"><Brand size={54} center /></div>
      <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-purple-500/20 text-purple-300">
        {sent ? <MailCheck className="h-8 w-8" /> : <KeyRound className="h-8 w-8" />}
      </div>
      {sent ? (
        <>
          <h2 className="text-center text-2xl font-bold">Check your email</h2>
          <p className="mt-2 text-center text-slate-300/90">
            If an account exists for <b className="text-white">{email.trim()}</b>, we sent a link to reset the password.
            The link works for 30 minutes.
          </p>
          <button type="button" onClick={() => setSent(false)} className="mt-6 text-center text-sm text-fuchsia-300 hover:text-fuchsia-200">
            Didn&apos;t get it? Send again
          </button>
        </>
      ) : (
        <>
          <h2 className="text-center text-[1.9rem] font-bold">Forgot password?</h2>
          <p className="mb-6 mt-1 text-center text-slate-300/90">Enter the email you use for SocialFlow AI and we&apos;ll send you a reset link.</p>
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300/70" />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email"
                autoComplete="email" aria-label="Email" className="sf-field" />
            </div>
            {error && <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-2.5 text-sm text-red-300">{error}</p>}
            <button type="submit" disabled={loading} className="sf-signin">{loading ? "Sending…" : "Send Reset Link"}</button>
          </form>
        </>
      )}
      <Link href="/login" className="mt-8 flex items-center justify-center gap-2 text-slate-300 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Back to Sign In
      </Link>
    </AuthShell>
  );
}
 