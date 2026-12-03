"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CircleCheck, CircleX, ClipboardList, Clock } from "lucide-react";
import { BrandTile } from "@/components/BrandTile";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/format";

type Brand = "instagram" | "facebook" | "youtube" | "linkedin" | "x" | "tiktok";
type Post = { platform: string; status: string; error: string | null };
type Item = {
  id: number; post_code: string; title: string; status: string; submitted_at: string; approved_at: string | null;
  rejection_reason: string | null; platforms: Post[];
};
type Res = { mode: string; connected: number; items: Item[] };

const ALL: Brand[] = ["instagram", "facebook", "youtube", "linkedin", "x", "tiktok"];
const NAME: Record<Brand, string> = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", linkedin: "LinkedIn", x: "X (Twitter)", tiktok: "TikTok" };
const APPROVED = ["approved", "publishing", "published", "partly_failed"];

function Step({ tone, title, time, children }: { tone: "done" | "wait" | "bad" | "warn"; title: React.ReactNode; time?: string | null; children?: React.ReactNode }) {
  const icon = tone === "done" ? <CircleCheck className="h-5 w-5 text-emerald-400" />
    : tone === "bad" ? <CircleX className="h-5 w-5 text-red-400" />
    : tone === "warn" ? <span className="text-base leading-none">⚠️</span>
    : <Clock className="h-5 w-5 animate-pulse text-amber-300" />;
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{title}</div>
        {time && <div className="text-xs text-violet-200/60">{timeAgo(time)}</div>}
        {children}
      </div>
    </li>
  );
}

export default function PendingActions() {
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(() => {
    api<Res>("/pending-actions").then((r) => { setRes(r); setErr(""); }).catch((e) => setErr(e.message));
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);

  async function postNow(id: number) {
    setBusy(id);
    try { await api(`/jobs/${id}/publish`, { method: "POST" }); setTimeout(load, 1500); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(null); }
  }

  if (!res) return <p className="p-6 text-sm text-violet-200/70">{err || "Loading…"}</p>;

  return (
    <div className="space-y-3 pb-4">
      <div className="sf-panel flex items-center gap-3 px-5 py-3">
        <ClipboardList className="h-9 w-9 text-purple-300" />
        <div>
          <h1 className="text-2xl font-bold leading-tight">Pending Actions</h1>
          <p className="text-sm text-violet-200/70">Follow each Posting ID: sent for approval, the admin&apos;s decision, and posting by the AI agent.</p>
        </div>
      </div>

      {res.mode === "dry_run" && (
        <p className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 text-sm text-cyan-100">
          <b>Test mode:</b> the agent records the posts but nothing goes to your real accounts yet.
        </p>
      )}
      {err && <p className="rounded-xl bg-red-500/15 px-4 py-2 text-sm text-red-300">{err}</p>}

      {res.items.length === 0 && (
        <div className="sf-panel p-10 text-center text-sm text-violet-200/70">
          Nothing here yet. When you send content for approval, you can follow it here.
        </div>
      )}

      {res.items.map((it) => {
        const approved = APPROVED.includes(it.status);
        const by = Object.fromEntries(it.platforms.map((p) => [p.platform, p]));
        const okCount = it.platforms.filter((p) => p.status === "posted" || p.status === "simulated").length;
        return (
          <section key={it.id} className="sf-panel p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-cyan-300">POST ID: {it.post_code}</div>
                <div className="text-base font-semibold">{it.title}</div>
              </div>
            </div>
            <ol className="space-y-3">
              <Step tone="done" title="Sent to Admin for approval" time={it.submitted_at} />

              {it.status === "pending_approval" && <Step tone="wait" title="Waiting for Admin approval" />}
              {it.status === "rejected" && (
                <Step tone="bad" title={<>POST ID: {it.post_code} was revoked by Admin</>}>
                  {it.rejection_reason && <p className="mt-1 text-sm text-red-300">Reason: {it.rejection_reason}</p>}
                  <p className="mt-1 text-xs text-violet-200/70">Fix it in Content (⋯ menu, then Edit), then choose Send for approval.</p>
                </Step>
              )}
              {approved && <Step tone="done" title={<>POST ID: {it.post_code} is approved by Admin</>} time={it.approved_at} />}

              {it.status === "publishing" && <Step tone="wait" title="The AI agent is posting it to your social media platforms…" />}
              {it.status === "published" && (
                <Step tone="done" title={<>POST ID: {it.post_code} was posted to all your connected social media platforms ({okCount})</>}>
                  <p className="mt-0.5 text-xs text-violet-200/60">Update from the AI agent{res.mode === "dry_run" ? " · test mode, simulated" : ""}</p>
                </Step>
              )}
              {it.status === "partly_failed" && (
                <Step tone="bad" title="Posting had problems">
                  <p className="mt-0.5 text-xs text-violet-200/60">Update from the AI agent</p>
                </Step>
              )}
              {it.status === "approved" && (
                <Step tone="warn" title="Approved, but nothing was posted yet">
                  <p className="mt-1 text-sm text-violet-200/80">
                    {res.connected === 0
                      ? <>No social media account is connected. <Link href="/app/integrations" className="text-cyan-300 underline">Go to Integrations</Link>, connect, then press Post now.</>
                      : "Press Post now to let the agent post it."}
                  </p>
                </Step>
              )}
            </ol>

            {(it.status === "published" || it.status === "partly_failed" || it.status === "approved") && it.platforms.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {ALL.map((p) => {
                  const r = by[p];
                  const state = !r || r.status === "skipped" ? "off" : r.status === "failed" ? "bad" : "ok";
                  return (
                    <span key={p} title={r?.error ?? undefined}
                      className={`flex items-center gap-2 rounded-lg border px-2 py-1 text-xs ${
                        state === "ok" ? "border-emerald-400/40 bg-emerald-500/10" : state === "bad" ? "border-red-400/40 bg-red-500/10" : "border-violet-400/20 bg-white/5 opacity-60"}`}>
                      <BrandTile brand={p} size={20} />
                      {NAME[p]} · {state === "ok" ? (r.status === "simulated" ? "posted (test)" : "posted") : state === "bad" ? "failed" : "not connected"}
                    </span>
                  );
                })}
              </div>
            )}

            {(it.status === "approved" || it.status === "partly_failed") && res.connected > 0 && (
              <button type="button" onClick={() => postNow(it.id)} disabled={busy === it.id} className="sf-btn mt-3 px-5 py-2 text-sm">
                {busy === it.id ? "Posting…" : "Post now"}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}