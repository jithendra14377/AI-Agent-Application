"use client";
// Super Admin > Users: everyone using the app (read only), and which client admin each user belongs to.
// "Create admin" opens the Admins page with this user picked in the form.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Link2, Search, ShieldCheck, UserCheck, UserCog, Users } from "lucide-react";
import { Avatar, Badge, Empty, ErrorNote, Loading, Panel, StatusBadge, Tabs, dateText, num, useApi } from "@/components/admin/kit";
import { timeAgo } from "@/lib/format";
 
type Row = {
  id: number; name: string; email: string; plan: string; state: string; google: boolean;
  created_at: string; last_active_at: string | null; same_email_role: string | null;
  admin: { id: number; name: string; email: string; company: string; is_active: boolean } | null;
};
type Res = {
  items: Row[];
  kpi: { total: number; active: number; pending: number; off: number; google: number; with_admin: number; admins: number; active_admins: number };
};
 
// Plain HTML elements under other names (same result in the browser).
const Tbl = "table" as const;
const SearchBox = "input" as const;
 
export default function SuperUsers() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const { data, error, loading } = useApi<Res>(
    `/super/users?q=${encodeURIComponent(q.trim())}&status=${status === "all" ? "" : status}`, 30000);
  const k = data?.kpi;
  const rows = data?.items ?? [];
 
  const cards = k ? [
    { label: "Total Users", value: num(k.total), note: `${num(k.google)} signed up with Google`, Icon: Users, cls: "sf-kpi sf-kpi-blue from-sky-600/40 to-sky-950/40 border-sky-400/60" },
    { label: "Active Users", value: num(k.active), note: `${num(k.pending)} waiting · ${num(k.off)} switched off`, Icon: UserCheck, cls: "sf-kpi sf-kpi-teal from-purple-600/45 to-purple-950/40 border-purple-400/60" },
    { label: "Client Admins", value: num(k.admins), note: `${num(k.active_admins)} active`, Icon: UserCog, cls: "sf-kpi sf-kpi-navy from-blue-600/40 to-blue-950/40 border-blue-400/60" },
    { label: "Users with an Admin", value: num(k.with_admin), note: `${num(k.total - k.with_admin)} without an admin`, Icon: Link2, cls: "sf-kpi sf-kpi-green from-emerald-600/35 to-emerald-950/40 border-emerald-400/60" },
  ] : [];
 
  return (
    <div className="space-y-3 pb-4">
      <div className="sf-panel flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div>
          <h1 className="text-2xl font-bold leading-tight">Users</h1>
          <p className="text-sm text-violet-200/70">Everyone using SocialFlow AI, and the client admin each user belongs to. Pick a user to create their admin.</p>
        </div>
        <button type="button" onClick={() => router.push("/super/admins?new=1")} className="sf-btn-ghost px-4 py-2.5 text-sm">+ Create Admin (new person)</button>
      </div>
 
      {k && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {cards.map((c) => (
            <div key={c.label} className={`rounded-2xl border bg-gradient-to-br p-4 ${c.cls}`}>
              <div className="flex items-center gap-3">
                <c.Icon className="h-9 w-9 shrink-0" />
                <div>
                  <div className="text-sm text-white/85">{c.label}</div>
                  <div className="text-2xl font-bold leading-tight">{c.value}</div>
                </div>
              </div>
              <div className="mt-3 text-xs text-white/70">{c.note}</div>
            </div>
          ))}
        </div>
      )}
 
      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Tabs value={status} onChange={setStatus} tabs={[
            { key: "all", label: "All", count: k?.total }, { key: "active", label: "Active" },
            { key: "pending", label: "Waiting approval" }, { key: "suspended", label: "Suspended" },
          ]} />
          <div className="relative ml-auto min-w-[220px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-200/60" />
            <SearchBox value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email…" className="sf-input h-10 w-full pl-9" />
          </div>
        </div>
        <ErrorNote text={error} />
        {loading && !data ? <Loading /> : rows.length === 0 ? <Empty text="No users match." /> : (
          <div className="overflow-x-auto">
            <Tbl className="sf-table w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="px-3 py-2">User</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Plan</th>
                  <th className="px-3 py-2">Joined</th><th className="px-3 py-2">Last active</th>
                  <th className="px-3 py-2">Admin account</th><th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={u.name} size={34} />
                        <div className="min-w-0">
                          <div className="font-semibold">{u.name} <span className="text-xs font-normal text-violet-200/50">#{u.id}</span></div>
                          <div className="truncate text-xs text-violet-200/65">{u.email}{u.google ? " · Google" : ""}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><StatusBadge status={u.state} /></td>
                    <td className="px-3 py-2.5">{u.plan}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{dateText(u.created_at)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{u.last_active_at ? timeAgo(u.last_active_at) : "Never"}</td>
                    <td className="px-3 py-2.5">
                      {u.admin ? (
                        <div>
                          <div className="flex items-center gap-1.5 font-medium"><ShieldCheck className="h-4 w-4 text-emerald-300" /> {u.admin.name}
                            {!u.admin.is_active && <Badge tone="slate">Switched off</Badge>}</div>
                          <div className="text-xs text-violet-200/65">{u.admin.email}{u.admin.company ? ` · ${u.admin.company}` : ""}</div>
                        </div>
                      ) : u.same_email_role === "superadmin" ? (
                        <Badge tone="gold">Same email as the Super Admin</Badge>
                      ) : u.same_email_role ? (
                        <Badge tone="amber">An admin uses this email (not linked)</Badge>
                      ) : <span className="text-violet-200/50">No admin</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {u.admin ? (
                        <button type="button" onClick={() => router.push(`/super/permissions?admin=${u.admin!.id}`)} className="sf-btn-ghost px-2.5 py-1.5 text-xs">Admin tabs</button>
                      ) : (
                        <button type="button" onClick={() => router.push(`/super/admins?new=1&user=${u.id}`)} className="sf-btn px-2.5 py-1.5 text-xs">Create admin</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Tbl>
          </div>
        )}
      </Panel>
    </div>
  );
}
 