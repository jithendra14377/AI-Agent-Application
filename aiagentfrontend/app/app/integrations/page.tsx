
// "use client";
// import { useCallback, useEffect, useMemo, useState } from "react";
// import { createPortal } from "react-dom";
// import {
//   Box, Brain, CircleCheck, CircleX, Clock, Cloud, Cpu, Database, Film, HardDrive, KeyRound, Layers, Link2,
//   Lock, Search, Send, Settings, Share2, ShieldCheck, Sparkles, X, Zap, type LucideIcon,
// } from "lucide-react";
// import { BrandLogo } from "@/components/BrandLogo";
// import { api } from "@/lib/api";

// type Item = {
//   key: string; name: string; category: string; status: "connected" | "not_connected" | "planned";
//   description: string; env: string[]; key_label?: string | null;
// };
// type Conn = { platform: string; account_name: string; connected_at: string };
// type Act = { tool_name: string; status: string; created_at: string; title: string };

// const CATS: { key: string; label: string; Icon: LucideIcon }[] = [
//   { key: "all", label: "All Integrations", Icon: Link2 },
//   { key: "social", label: "Social Media", Icon: Share2 },
//   { key: "ai", label: "AI Models", Icon: Brain },
//   { key: "storage", label: "Storage", Icon: Cloud },
//   { key: "automation", label: "Automation", Icon: Zap },
// ];
// const BRAND = new Set(["instagram", "facebook", "youtube", "linkedin", "x", "tiktok"]);
// const TILES: Record<string, { Icon: LucideIcon; cls: string }> = {
//   brain: { Icon: Sparkles, cls: "from-blue-500 to-purple-600" },
//   cloudflare: { Icon: Cloud, cls: "from-orange-400 to-orange-600" },
//   magichour: { Icon: Film, cls: "from-pink-500 to-fuchsia-600" },
//   postgres: { Icon: Database, cls: "from-sky-500 to-blue-700" },
//   files: { Icon: HardDrive, cls: "from-slate-500 to-slate-700" },
//   ffmpeg: { Icon: Zap, cls: "from-emerald-500 to-teal-600" },
//   pinterest: { Icon: Share2, cls: "from-red-500 to-red-700" },
//   telegram: { Icon: Send, cls: "from-sky-400 to-blue-500" },
// };
// const ACT_TEXT: Record<string, string> = {
//   plan_content: "Request understood", write_copy: "Copy and hashtags written", generate_image: "Image generated",
//   generate_video: "AI video generated", submit_for_approval: "Draft ready", agent_error: "Agent error",
// };

// function Tile({ item, size = 48 }: { item: Item; size?: number }) {
//   if (BRAND.has(item.key)) return <BrandLogo brand={item.key} size={size} />;
//   const t = TILES[item.key.startsWith("brain") ? "brain" : item.key] ?? { Icon: Box, cls: "from-slate-500 to-slate-700" };
//   const I = t.Icon;
//   return (
//     <span className={`grid shrink-0 place-items-center rounded-xl bg-gradient-to-br ${t.cls}`} style={{ width: size, height: size }}>
//       <I className="h-1/2 w-1/2 text-white" />
//     </span>
//   );
// }

// function Chip({ status }: { status: Item["status"] }) {
//   if (status === "connected") return <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[11px] text-emerald-300">↑ Connected</span>;
//   if (status === "planned") return <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[11px] text-amber-300">Planned</span>;
//   return <span className="rounded-md bg-slate-400/15 px-1.5 py-0.5 text-[11px] text-slate-300">Not connected</span>;
// }

// export default function IntegrationsPage() {
//   const [base, setBase] = useState<Item[]>([]);
//   const [conns, setConns] = useState<Conn[]>([]);
//   const [mode, setMode] = useState("dry_run");
//   const [acts, setActs] = useState<Act[]>([]);
//   const [cat, setCat] = useState("all");
//   const [q, setQ] = useState("");
//   const [selected, setSelected] = useState<Item | null>(null);
//   const [target, setTarget] = useState<Item | null>(null);
//   const [account, setAccount] = useState("");
//   const [err, setErr] = useState("");
//   const [busy, setBusy] = useState(false);
//   const [note, setNote] = useState("");

//   const loadConns = useCallback(() => {
//     api<{ connections: Conn[]; mode: string }>("/connections").then((r) => { setConns(r.connections); setMode(r.mode); }).catch(() => {});
//   }, []);
//   useEffect(() => {
//     api<Item[]>("/integrations").then(setBase).catch((e) => setNote(e.message));
//     api<Act[]>("/activity").then(setActs).catch(() => {});
//     loadConns();
//   }, [loadConns]);

//   // Social platforms are connected per user. Everything else is a server setting.
//   const items = useMemo(() => base.map((i) => {
//     if (i.category !== "social" || i.status === "planned") return i;
//     const c = conns.find((x) => x.platform === i.key);
//     return c ? { ...i, status: "connected" as const, description: `Connected as ${c.account_name}` } : { ...i, status: "not_connected" as const };
//   }), [base, conns]);

//   const shown = useMemo(() => items.filter((i) => (cat === "all" || i.category === cat) &&
//     `${i.name} ${i.description}`.toLowerCase().includes(q.toLowerCase())), [items, cat, q]);
//   const count = (c: string) => items.filter((i) => c === "all" || i.category === c).length;
//   const on = (c: string) => items.filter((i) => i.category === c && i.status === "connected").length;
//   const keys = items.filter((i) => i.key_label);

//   async function connect() {
//     if (!target) return;
//     setBusy(true); setErr("");
//     try {
//       await api(`/connections/${target.key}`, { method: "PUT", body: JSON.stringify({ account_name: account }) });
//       setTarget(null); setAccount(""); loadConns();
//     } catch (e) { setErr((e as Error).message); }
//     finally { setBusy(false); }
//   }
//   async function disconnect(i: Item) {
//     try { await api(`/connections/${i.key}`, { method: "DELETE" }); setSelected(null); loadConns(); }
//     catch (e) { setNote((e as Error).message); }
//   }

//   const stats: [LucideIcon, string, string][] = [
//     [Link2, String(items.filter((i) => i.status === "connected").length), "Connected Integrations"],
//     [Layers, String(on("social")), "Social Media Accounts"],
//     [Cpu, String(on("ai")), "AI Models"],
//     [Box, String(on("storage")), "Storage Services"],
//   ];

//   return (
//     <div className="space-y-3 pb-4">
//       <div className="sf-panel flex items-center gap-3 px-5 py-3">
//         <Link2 className="h-9 w-9 text-purple-300" />
//         <div>
//           <h1 className="text-2xl font-bold leading-tight">Integrations</h1>
//           <p className="text-sm text-violet-200/70">Connect your social media accounts so the AI agent can post your approved content.</p>
//         </div>
//       </div>

//       {mode === "dry_run" && (
//         <p className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 text-sm text-cyan-100">
//           <b>Test mode:</b> connecting saves your account name only. You never type a password here. Real sign-in on each platform&apos;s own page comes next.
//         </p>
//       )}
//       {note && (
//         <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-2 text-sm text-amber-200">
//           <span>{note}</span><button type="button" aria-label="Dismiss" onClick={() => setNote("")}><X className="h-4 w-4" /></button>
//         </div>
//       )}

//       <div className="sf-panel flex flex-wrap gap-1 p-1.5">
//         {CATS.map(({ key, label, Icon }) => (
//           <button key={key} type="button" onClick={() => setCat(key)}
//             className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm transition ${cat === key ? "sf-nav-active text-white" : "text-violet-200/80 hover:bg-white/5"}`}>
//             <Icon className="h-4 w-4" /> {label}{key !== "all" && ` (${count(key)})`}
//           </button>
//         ))}
//       </div>

//       <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
//         {stats.map(([Icon, n, label]) => (
//           <div key={label} className="sf-panel flex items-center gap-3 px-4 py-3">
//             <Icon className="h-9 w-9 shrink-0 text-purple-300" />
//             <div><div className="text-2xl font-bold leading-tight">{n}</div><div className="text-xs text-violet-200/70">{label}</div></div>
//           </div>
//         ))}
//       </div>

//       <section className="sf-panel p-4">
//         <div className="mb-3 flex flex-wrap items-center gap-2">
//           <h2 className="mr-auto text-lg font-bold">Integrations <span className="font-normal text-violet-200/70">({count("all")})</span></h2>
//           <div className="relative min-w-[200px]">
//             <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-200/60" />
//             <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search integrations…"
//               className="h-9 w-full rounded-lg border border-violet-400/40 bg-white/5 pl-9 pr-3 text-sm outline-none focus:border-cyan-300" />
//           </div>
//         </div>
//         <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
//           {shown.map((i) => (
//             <div key={i.key} className="flex items-center gap-3 rounded-xl border border-violet-400/30 bg-white/5 p-3">
//               <Tile item={i} />
//               <div className="min-w-0 flex-1">
//                 <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{i.name}</span><Chip status={i.status} /></div>
//                 <p className="truncate text-xs text-violet-200/70">{i.description}</p>
//               </div>
//               {i.category === "social" && i.status !== "planned" && (
//                 i.status === "connected"
//                   ? <button type="button" onClick={() => setSelected(i)} className="rounded-lg border border-violet-400/40 px-2.5 py-1 text-xs hover:bg-white/10">Manage</button>
//                   : <button type="button" onClick={() => { setTarget(i); setAccount(""); setErr(""); }} className="sf-btn px-3 py-1 text-xs">Connect</button>
//               )}
//               {i.category !== "social" && (
//                 <button type="button" aria-label={`Settings for ${i.name}`} onClick={() => setSelected(i)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-white/10"><Settings className="h-4 w-4" /></button>
//               )}
//             </div>
//           ))}
//         </div>

//         {selected && (
//           <div className="mt-3 rounded-xl border border-violet-400/30 bg-white/5 p-4 text-sm">
//             <div className="mb-2 flex items-center justify-between">
//               <div className="flex items-center gap-2 font-semibold"><Tile item={selected} size={28} /> {selected.name}</div>
//               <button type="button" aria-label="Close" onClick={() => setSelected(null)}><X className="h-4 w-4" /></button>
//             </div>
//             {selected.category === "social" ? (
//               <>
//                 <p className="mb-3 text-violet-200/80">{selected.description}</p>
//                 <button type="button" onClick={() => disconnect(selected)}
//                   className="rounded-xl border border-red-400/60 bg-red-500/15 px-4 py-2 text-sm text-red-200 hover:bg-red-500/25">Disconnect</button>
//               </>
//             ) : selected.env.length > 0 ? (
//               <>
//                 <p className="mb-2 text-violet-200/80">This is set by these lines in the server&apos;s <code className="text-cyan-300">.env</code> file. The values never leave the server.</p>
//                 <div className="flex flex-wrap gap-2">{selected.env.map((n) => <code key={n} className="rounded bg-black/40 px-2 py-1 text-xs text-cyan-200">{n}</code>)}</div>
//               </>
//             ) : <p className="text-violet-200/80">Nothing to configure here.</p>}
//           </div>
//         )}
//       </section>

//       <div className="grid gap-3 lg:grid-cols-2">
//         <section className="sf-panel p-4">
//           <h2 className="flex items-center gap-2 text-lg font-bold"><KeyRound className="h-5 w-5 text-purple-300" /> API Keys &amp; Credentials</h2>
//           <p className="mb-3 text-xs text-violet-200/70">Server keys for the AI services. Values stay on the server.</p>
//           {keys.map((i) => (
//             <div key={i.key} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5">
//               <Tile item={i} size={24} /><span className="flex-1 truncate text-sm">{i.key_label}</span>
//               <span className={`rounded-md px-1.5 py-0.5 text-[11px] ${i.status === "connected" ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"}`}>
//                 {i.status === "connected" ? "Active" : "Missing"}
//               </span>
//             </div>
//           ))}
//           <p className="mt-2 flex items-center gap-1.5 text-[11px] text-violet-200/60"><Lock className="h-3 w-3" /> Never shown, never sent to your browser.</p>
//         </section>

//         <section className="sf-panel p-4">
//           <h2 className="flex items-center gap-2 text-lg font-bold"><Clock className="h-5 w-5 text-purple-300" /> Integration Activity</h2>
//           <p className="mb-3 text-xs text-violet-200/70">Recent agent activity.</p>
//           <div className="space-y-2">
//             {acts.length === 0 && <p className="text-sm text-violet-200/70">No activity yet.</p>}
//             {acts.slice(0, 6).map((a, n) => (
//               <div key={n} className="flex items-center gap-2 border-b border-violet-400/10 pb-2 text-sm last:border-0">
//                 {a.status === "done" ? <CircleCheck className="h-5 w-5 shrink-0 text-emerald-400" /> : <CircleX className="h-5 w-5 shrink-0 text-red-400" />}
//                 <div className="min-w-0 flex-1"><div className="truncate">{ACT_TEXT[a.tool_name] ?? a.tool_name}</div><div className="truncate text-xs text-violet-200/60">{a.title}</div></div>
//                 <span className="shrink-0 text-[11px] text-violet-200/60">{new Date(a.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
//               </div>
//             ))}
//           </div>
//         </section>
//       </div>

//       {target && createPortal(
//         <div className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setTarget(null); }}>
//           <div role="dialog" aria-modal="true" className="sf-panel w-full max-w-md p-6 text-white">
//             <div className="mb-3 flex items-center gap-3"><Tile item={target} size={40} /><h2 className="text-lg font-bold">Connect {target.name}</h2></div>
//             <p className="mb-3 flex items-start gap-2 text-sm text-violet-200/80"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
//               We never ask for your password. When real sign-in is added, this button opens {target.name}&apos;s own sign-in page.</p>
//             <label className="mb-1 block text-xs text-violet-200/80">Your {target.name} account or page name</label>
//             <input value={account} onChange={(e) => setAccount(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") connect(); }} autoFocus
//               placeholder="@yourbrand" className="h-11 w-full rounded-lg border border-violet-400/40 bg-white/5 px-3 text-sm outline-none focus:border-cyan-300" />
//             {err && <p role="alert" className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-300">{err}</p>}
//             <div className="mt-4 flex justify-end gap-2">
//               <button type="button" onClick={() => setTarget(null)} className="rounded-xl border border-violet-400/40 px-4 py-2 text-sm hover:bg-white/10">Cancel</button>
//               <button type="button" onClick={connect} disabled={busy || account.trim().length < 2} className="sf-btn px-6 py-2 text-sm">{busy ? "Connecting…" : "Connect"}</button>
//             </div>
//           </div>
//         </div>, document.body)}
//     </div>
//   );
// }

"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Box, Brain, CircleCheck, CircleX, Clock, Cloud, Cpu, Database, Film, HardDrive, KeyRound, Layers, Link2,
  Lock, Search, Send, Settings, Share2, ShieldCheck, Sparkles, X, Zap, type LucideIcon,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { api } from "@/lib/api";

type Item = {
  key: string; name: string; category: string; status: "connected" | "not_connected" | "planned";
  description: string; env: string[]; key_label?: string | null;
};
type Conn = { platform: string; account_name: string; mode: "test" | "live"; connected_at: string };
type Act = { tool_name: string; status: string; created_at: string; title: string };

const CATS: { key: string; label: string; Icon: LucideIcon }[] = [
  { key: "all", label: "All Integrations", Icon: Link2 },
  { key: "social", label: "Social Media", Icon: Share2 },
  { key: "ai", label: "AI Models", Icon: Brain },
  { key: "storage", label: "Storage", Icon: Cloud },
  { key: "automation", label: "Automation", Icon: Zap },
];
const BRAND = new Set(["instagram", "facebook", "youtube", "linkedin", "x", "tiktok"]);
const TILES: Record<string, { Icon: LucideIcon; cls: string }> = {
  brain: { Icon: Sparkles, cls: "from-blue-500 to-purple-600" },
  cloudflare: { Icon: Cloud, cls: "from-orange-400 to-orange-600" },
  magichour: { Icon: Film, cls: "from-pink-500 to-fuchsia-600" },
  postgres: { Icon: Database, cls: "from-sky-500 to-blue-700" },
  files: { Icon: HardDrive, cls: "from-slate-500 to-slate-700" },
  ffmpeg: { Icon: Zap, cls: "from-emerald-500 to-teal-600" },
  pinterest: { Icon: Share2, cls: "from-red-500 to-red-700" },
  telegram: { Icon: Send, cls: "from-sky-400 to-blue-500" },
};
const ACT_TEXT: Record<string, string> = {
  plan_content: "Request understood", write_copy: "Copy and hashtags written", generate_image: "Image generated",
  generate_video: "AI video generated", submit_for_approval: "Draft ready", agent_error: "Agent error",
};

function Tile({ item, size = 48 }: { item: Item; size?: number }) {
  if (BRAND.has(item.key)) return <BrandLogo brand={item.key} size={size} />;
  const t = TILES[item.key.startsWith("brain") ? "brain" : item.key] ?? { Icon: Box, cls: "from-slate-500 to-slate-700" };
  const I = t.Icon;
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl bg-gradient-to-br ${t.cls}`} style={{ width: size, height: size }}>
      <I className="h-1/2 w-1/2 text-white" />
    </span>
  );
}

function Chip({ status }: { status: Item["status"] }) {
  if (status === "connected") return <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[11px] text-emerald-300">↑ Connected</span>;
  if (status === "planned") return <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[11px] text-amber-300">Planned</span>;
  return <span className="rounded-md bg-slate-400/15 px-1.5 py-0.5 text-[11px] text-slate-300">Not connected</span>;
}

export default function IntegrationsPage() {
  const [base, setBase] = useState<Item[]>([]);
  const [conns, setConns] = useState<Conn[]>([]);
  const [mode, setMode] = useState("dry_run");
  const [acts, setActs] = useState<Act[]>([]);
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Item | null>(null);
  const [target, setTarget] = useState<Item | null>(null);
  const [account, setAccount] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [oauth, setOauth] = useState<string[]>([]);
  const [okNote, setOkNote] = useState("");

  const loadConns = useCallback(() => {
    api<{ connections: Conn[]; mode: string; oauth?: string[] }>("/connections")
      .then((r) => { setConns(r.connections); setMode(r.mode); setOauth(r.oauth ?? []); }).catch(() => {});
  }, []);
  // Coming back from Facebook / Google / LinkedIn / X sign-in: show the result, then clean the address bar.
  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    const done = qs.get("connected"), bad = qs.get("error");
    if (done) setOkNote(`${done === "x" ? "X (Twitter)" : done[0].toUpperCase() + done.slice(1)} is connected. Approved posts will now go there for real.`);
    if (bad) setNote(`Could not connect ${qs.get("platform") ?? ""}: ${bad}`);
    if (done || bad) window.history.replaceState(null, "", window.location.pathname);
  }, []);
  useEffect(() => {
    api<Item[]>("/integrations").then(setBase).catch((e) => setNote(e.message));
    api<Act[]>("/activity").then(setActs).catch(() => {});
    loadConns();
  }, [loadConns]);

  // Social platforms are connected per user. Everything else is a server setting.
  const items = useMemo(() => base.map((i) => {
    if (i.category !== "social" || i.status === "planned") return i;
    const c = conns.find((x) => x.platform === i.key);
    return c
      ? { ...i, status: "connected" as const, description: `Connected as ${c.account_name}${c.mode === "test" ? " (test only)" : ""}` }
      : { ...i, status: "not_connected" as const };
  }), [base, conns]);

  const shown = useMemo(() => items.filter((i) => (cat === "all" || i.category === cat) &&
    `${i.name} ${i.description}`.toLowerCase().includes(q.toLowerCase())), [items, cat, q]);
  const count = (c: string) => items.filter((i) => c === "all" || i.category === c).length;
  const on = (c: string) => items.filter((i) => i.category === c && i.status === "connected").length;
  const keys = items.filter((i) => i.key_label);

  async function connect() {
    if (!target) return;
    setBusy(true); setErr("");
    try {
      await api(`/connections/${target.key}`, { method: "PUT", body: JSON.stringify({ account_name: account }) });
      setTarget(null); setAccount(""); loadConns();
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }
  async function signIn(i: Item) {
    if (i.key === "tiktok") { setNote("TikTok is not available in India, so it can't be connected."); return; }
    if (!oauth.includes(i.key)) {
      if (mode === "live") { setNote(`Real sign-in for ${i.name} is not set up on the server yet. Ask the admin to add its developer app keys to the backend .env file.`); return; }
      setTarget(i); setAccount(""); setErr(""); return;  // test mode: type a name
    }
    setBusy(true); setNote("");
    try {
      const r = await api<{ url: string }>(`/oauth/${i.key}/start`);
      window.location.href = r.url;  // opens the platform's own sign-in page
    } catch (e) { setNote((e as Error).message); setBusy(false); }
  }
  async function disconnect(i: Item) {
    try { await api(`/connections/${i.key}`, { method: "DELETE" }); setSelected(null); loadConns(); }
    catch (e) { setNote((e as Error).message); }
  }

  const stats: [LucideIcon, string, string][] = [
    [Link2, String(items.filter((i) => i.status === "connected").length), "Connected Integrations"],
    [Layers, String(on("social")), "Social Media Accounts"],
    [Cpu, String(on("ai")), "AI Models"],
    [Box, String(on("storage")), "Storage Services"],
  ];

  return (
    <div className="space-y-3 pb-4">
      <div className="sf-panel flex items-center gap-3 px-5 py-3">
        <Link2 className="h-9 w-9 text-purple-300" />
        <div>
          <h1 className="text-2xl font-bold leading-tight">Integrations</h1>
          <p className="text-sm text-violet-200/70">Connect your social media accounts so the AI agent can post your approved content.</p>
        </div>
      </div>

      {oauth.length > 0 ? (
        <p className="flex items-start gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-100">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Connect opens the platform&apos;s own sign-in page. You never type your password here, and you can disconnect at any time.</span>
        </p>
      ) : mode === "dry_run" && (
        <p className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 text-sm text-cyan-100">
          <b>Test mode:</b> connecting saves your account name only. You never type a password here. Real sign-in appears once the server has each platform&apos;s developer app keys.
        </p>
      )}
      {okNote && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-200">
          <span>{okNote}</span><button type="button" aria-label="Dismiss" onClick={() => setOkNote("")}><X className="h-4 w-4" /></button>
        </div>
      )}
      {note && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-2 text-sm text-amber-200">
          <span>{note}</span><button type="button" aria-label="Dismiss" onClick={() => setNote("")}><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="sf-panel flex flex-wrap gap-1 p-1.5">
        {CATS.map(({ key, label, Icon }) => (
          <button key={key} type="button" onClick={() => setCat(key)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm transition ${cat === key ? "sf-nav-active text-white" : "text-violet-200/80 hover:bg-white/5"}`}>
            <Icon className="h-4 w-4" /> {label}{key !== "all" && ` (${count(key)})`}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map(([Icon, n, label]) => (
          <div key={label} className="sf-panel flex items-center gap-3 px-4 py-3">
            <Icon className="h-9 w-9 shrink-0 text-purple-300" />
            <div><div className="text-2xl font-bold leading-tight">{n}</div><div className="text-xs text-violet-200/70">{label}</div></div>
          </div>
        ))}
      </div>

      <section className="sf-panel p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-bold">Integrations <span className="font-normal text-violet-200/70">({count("all")})</span></h2>
          <div className="relative min-w-[200px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-200/60" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search integrations…"
              className="h-9 w-full rounded-lg border border-violet-400/40 bg-white/5 pl-9 pr-3 text-sm outline-none focus:border-cyan-300" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {shown.map((i) => (
            <div key={i.key} className="flex items-center gap-3 rounded-xl border border-violet-400/30 bg-white/5 p-3">
              <Tile item={i} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{i.name}</span><Chip status={i.status} /></div>
                <p className="truncate text-xs text-violet-200/70">{i.description}</p>
              </div>
              {i.category === "social" && i.status !== "planned" && (
                i.status === "connected"
                  ? <button type="button" onClick={() => setSelected(i)} className="rounded-lg border border-violet-400/40 px-2.5 py-1 text-xs hover:bg-white/10">Manage</button>
                  : <button type="button" onClick={() => signIn(i)} disabled={busy} className="sf-btn px-3 py-1 text-xs">Connect</button>
              )}
              {i.category !== "social" && (
                <button type="button" aria-label={`Settings for ${i.name}`} onClick={() => setSelected(i)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-white/10"><Settings className="h-4 w-4" /></button>
              )}
            </div>
          ))}
        </div>

        {selected && (
          <div className="mt-3 rounded-xl border border-violet-400/30 bg-white/5 p-4 text-sm">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold"><Tile item={selected} size={28} /> {selected.name}</div>
              <button type="button" aria-label="Close" onClick={() => setSelected(null)}><X className="h-4 w-4" /></button>
            </div>
            {selected.category === "social" ? (
              <>
                <p className="mb-3 text-violet-200/80">{selected.description}</p>
                <button type="button" onClick={() => disconnect(selected)}
                  className="rounded-xl border border-red-400/60 bg-red-500/15 px-4 py-2 text-sm text-red-200 hover:bg-red-500/25">Disconnect</button>
              </>
            ) : selected.env.length > 0 ? (
              <>
                <p className="mb-2 text-violet-200/80">This is set by these lines in the server&apos;s <code className="text-cyan-300">.env</code> file. The values never leave the server.</p>
                <div className="flex flex-wrap gap-2">{selected.env.map((n) => <code key={n} className="rounded bg-black/40 px-2 py-1 text-xs text-cyan-200">{n}</code>)}</div>
              </>
            ) : <p className="text-violet-200/80">Nothing to configure here.</p>}
          </div>
        )}
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="sf-panel p-4">
          <h2 className="flex items-center gap-2 text-lg font-bold"><KeyRound className="h-5 w-5 text-purple-300" /> API Keys &amp; Credentials</h2>
          <p className="mb-3 text-xs text-violet-200/70">Server keys for the AI services. Values stay on the server.</p>
          {keys.map((i) => (
            <div key={i.key} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5">
              <Tile item={i} size={24} /><span className="flex-1 truncate text-sm">{i.key_label}</span>
              <span className={`rounded-md px-1.5 py-0.5 text-[11px] ${i.status === "connected" ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"}`}>
                {i.status === "connected" ? "Active" : "Missing"}
              </span>
            </div>
          ))}
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-violet-200/60"><Lock className="h-3 w-3" /> Never shown, never sent to your browser.</p>
        </section>

        <section className="sf-panel p-4">
          <h2 className="flex items-center gap-2 text-lg font-bold"><Clock className="h-5 w-5 text-purple-300" /> Integration Activity</h2>
          <p className="mb-3 text-xs text-violet-200/70">Recent agent activity.</p>
          <div className="space-y-2">
            {acts.length === 0 && <p className="text-sm text-violet-200/70">No activity yet.</p>}
            {acts.slice(0, 6).map((a, n) => (
              <div key={n} className="flex items-center gap-2 border-b border-violet-400/10 pb-2 text-sm last:border-0">
                {a.status === "done" ? <CircleCheck className="h-5 w-5 shrink-0 text-emerald-400" /> : <CircleX className="h-5 w-5 shrink-0 text-red-400" />}
                <div className="min-w-0 flex-1"><div className="truncate">{ACT_TEXT[a.tool_name] ?? a.tool_name}</div><div className="truncate text-xs text-violet-200/60">{a.title}</div></div>
                <span className="shrink-0 text-[11px] text-violet-200/60">{new Date(a.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {target && createPortal(
        <div className="fixed inset-0 z-[100] grid place-items-center bg-black/70 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setTarget(null); }}>
          <div role="dialog" aria-modal="true" className="sf-panel w-full max-w-md p-6 text-white">
            <div className="mb-3 flex items-center gap-3"><Tile item={target} size={40} /><h2 className="text-lg font-bold">Connect {target.name}</h2></div>
            <p className="mb-3 flex items-start gap-2 text-sm text-violet-200/80"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              We never ask for your password. When real sign-in is added, this button opens {target.name}&apos;s own sign-in page.</p>
            <label className="mb-1 block text-xs text-violet-200/80">Your {target.name} account or page name</label>
            <input value={account} onChange={(e) => setAccount(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") connect(); }} autoFocus
              placeholder="@yourbrand" className="h-11 w-full rounded-lg border border-violet-400/40 bg-white/5 px-3 text-sm outline-none focus:border-cyan-300" />
            {err && <p role="alert" className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-300">{err}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setTarget(null)} className="rounded-xl border border-violet-400/40 px-4 py-2 text-sm hover:bg-white/10">Cancel</button>
              <button type="button" onClick={connect} disabled={busy || account.trim().length < 2} className="sf-btn px-6 py-2 text-sm">{busy ? "Connecting…" : "Connect"}</button>
            </div>
          </div>
        </div>, document.body)}
    </div>
  );
}