// "use client";
// // Super Admin > Admins: one admin account per client (company). A new admin gets Admin Dashboard + Approval Workflows;
// // every other tab is turned on in Permissions after the client pays.
// import Link from "next/link";
// import { useState } from "react";
// import { KeyRound, Plus, Search } from "lucide-react";
// import {
//   Avatar, Badge, Empty, ErrorNote, Field, Loading, Modal, Panel, Tabs, dateText, send, useApi, useFlash,
// } from "@/components/admin/kit";
// import { timeAgo } from "@/lib/format";
// import { useQueryParam } from "@/lib/useQueryParam";
 
// type Admin = {
//   id: number; name: string; email: string; company: string | null; phone: string | null; role: "superadmin" | "admin";
//   is_active: boolean; created_at: string; last_login_at: string | null; tabs: number; has_user: boolean;
// };
 
// const EMPTY = { name: "", email: "", password: "", company: "", phone: "" };
 
// export default function SuperAdmins() {
//   const [q, setQ] = useState("");
//   const [status, setStatus] = useState("all");
//   const path = `/super/admins?q=${encodeURIComponent(q.trim())}&status=${status === "all" ? "" : status}`;
//   const { data, error, loading, reload } = useApi<Admin[]>(path, 30000);
//   const flash = useFlash();
//   const askedNew = useQueryParam("new");          // the Dashboard's "+ Create Admin" opens the form
//   const [createState, setCreating] = useState<boolean | null>(null);
//   const creating = createState ?? !!askedNew;
//   const [form, setForm] = useState(EMPTY);
//   const [formError, setFormError] = useState("");
//   const [saving, setSaving] = useState(false);
//   const [pwFor, setPwFor] = useState<Admin | null>(null);
//   const [newPw, setNewPw] = useState("");
 
//   async function create() {
//     setFormError("");
//     if (form.name.trim().length < 2) return setFormError("Enter the admin's name.");
//     if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setFormError("Enter a valid email address.");
//     if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))
//       return setFormError("Password must be at least 8 characters with a letter and a number.");
//     setSaving(true);
//     try {
//       await send("/super/admins", "POST", { ...form, email: form.email.trim().toLowerCase() });
//       flash.ok(`Admin created for ${form.company || form.name}. Now turn on their paid tabs in Permissions.`);
//       setCreating(false);
//       setForm(EMPTY);
//       reload();
//     } catch (e) {
//       setFormError((e as Error).message);
//     } finally {
//       setSaving(false);
//     }
//   }
 
//   async function setActive(a: Admin, on: boolean) {
//     try {
//       await send(`/super/admins/${a.id}`, "PATCH", { is_active: on });
//       flash.ok(`${a.name} is now ${on ? "active" : "switched off"}.`);
//       reload();
//     } catch (e) { flash.fail(e); }
//   }
 
//   async function savePassword() {
//     if (!pwFor) return;
//     try {
//       await send(`/super/admins/${pwFor.id}`, "PATCH", { password: newPw });
//       flash.ok(`Password changed for ${pwFor.name}. Share it with them privately.`);
//       setPwFor(null); setNewPw("");
//     } catch (e) { flash.fail(e); }
//   }
 
//   const rows = data ?? [];
//   const count = (s: string) => rows.filter((a) => (s === "active" ? a.is_active : !a.is_active)).length;
 
//   return (
//     <div className="space-y-3 pb-4">
//       <div className="sf-panel flex flex-wrap items-center justify-between gap-3 px-5 py-3">
//         <div>
//           <h1 className="text-2xl font-bold leading-tight">Admins (Clients)</h1>
//           <p className="text-sm text-violet-200/70">Create one admin per client. They sign in from the same login page and see only the tabs you turn on.</p>
//         </div>
//         <button type="button" onClick={() => { setCreating(true); setFormError(""); }} className="sf-btn flex items-center gap-2 px-4 py-2.5 text-sm">
//           <Plus className="h-4 w-4" /> Create Admin
//         </button>
//       </div>
 
//       <Panel>
//         <div className="mb-3 flex flex-wrap items-center gap-3">
//           <Tabs value={status} onChange={setStatus} tabs={[
//             { key: "all", label: "All" }, { key: "active", label: "Active", count: status === "all" ? count("active") : undefined },
//             { key: "inactive", label: "Switched off", count: status === "all" ? count("inactive") : undefined },
//           ]} />
//           <div className="relative ml-auto min-w-[220px]">
//             <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-200/60" />
//             <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or company…" className="sf-input h-10 w-full pl-9" />
//           </div>
//         </div>
//         <ErrorNote text={error} />
//         {loading && !data ? <Loading /> : rows.length === 0 ? <Empty text="No admins match." /> : (
//           <div className="overflow-x-auto">
//             <table className="sf-table w-full text-sm">
//               <thead>
//                 <tr className="text-left">
//                   <th className="px-3 py-2">Admin</th><th className="px-3 py-2">Company</th><th className="px-3 py-2">Role</th>
//                   <th className="px-3 py-2">Tabs</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Created</th>
//                   <th className="px-3 py-2">Last sign-in</th><th className="px-3 py-2 text-right">Actions</th>
//                 </tr>
//               </thead>
//               <tbody>
//                 {rows.map((a) => (
//                   <tr key={a.id}>
//                     <td className="px-3 py-2.5">
//                       <div className="flex items-center gap-3">
//                         <Avatar name={a.name} size={34} />
//                         <div className="min-w-0">
//                           <div className="font-semibold">{a.name}</div>
//                           <div className="truncate text-xs text-violet-200/65">{a.email}{a.has_user ? " · also a user" : ""}</div>
//                         </div>
//                       </div>
//                     </td>
//                     <td className="px-3 py-2.5">{a.company || <span className="text-violet-200/50">—</span>}{a.phone && <div className="text-xs text-violet-200/60">{a.phone}</div>}</td>
//                     <td className="px-3 py-2.5">{a.role === "superadmin" ? <Badge tone="gold">Super Admin</Badge> : <Badge tone="blue">Admin</Badge>}</td>
//                     <td className="px-3 py-2.5">{a.role === "superadmin" ? "All" : `${a.tabs} of 14`}</td>
//                     <td className="px-3 py-2.5">{a.is_active ? <Badge tone="green">Active</Badge> : <Badge tone="slate">Switched off</Badge>}</td>
//                     <td className="px-3 py-2.5 whitespace-nowrap">{dateText(a.created_at)}</td>
//                     <td className="px-3 py-2.5 whitespace-nowrap">{a.last_login_at ? timeAgo(a.last_login_at) : "Never"}</td>
//                     <td className="px-3 py-2.5">
//                       <div className="flex justify-end gap-1.5">
//                         {a.role === "admin" && (
//                           <Link href={`/super/permissions?admin=${a.id}`} className="sf-btn-ghost flex items-center gap-1 px-2.5 py-1.5 text-xs"><KeyRound className="h-3.5 w-3.5" /> Tabs</Link>
//                         )}
//                         <button type="button" onClick={() => { setPwFor(a); setNewPw(""); }} className="sf-btn-ghost px-2.5 py-1.5 text-xs">Reset password</button>
//                         {a.role === "admin" && (
//                           <button type="button" onClick={() => setActive(a, !a.is_active)} className="sf-btn-ghost px-2.5 py-1.5 text-xs">
//                             {a.is_active ? "Switch off" : "Activate"}
//                           </button>
//                         )}
//                       </div>
//                     </td>
//                   </tr>
//                 ))}
//               </tbody>
//             </table>
//           </div>
//         )}
//       </Panel>
 
//       <Modal open={creating} onClose={() => setCreating(false)} title="Create admin for a client"
//         footer={<>
//           <button type="button" onClick={() => setCreating(false)} className="sf-btn-ghost px-4 py-2 text-sm">Cancel</button>
//           <button type="button" onClick={create} disabled={saving} className="sf-btn px-4 py-2 text-sm">{saving ? "Creating…" : "Create Admin"}</button>
//         </>}>
//         <div className="grid gap-3 sm:grid-cols-2">
//           <Field label="Full name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="sf-input h-10 w-full" placeholder="Suresh Kumar" /></Field>
//           <Field label="Company"><input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="sf-input h-10 w-full" placeholder="Suresh Foods Pvt" /></Field>
//           <Field label="Email (they sign in with this)"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="sf-input h-10 w-full" placeholder="suresh@company.com" /></Field>
//           <Field label="Phone"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="sf-input h-10 w-full" placeholder="+91 …" /></Field>
//           <div className="sm:col-span-2">
//             <Field label="Password" hint="At least 8 characters with a letter and a number. If the client already has a user account with this email, they can use a different password here.">
//               <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="sf-input h-10 w-full" autoComplete="new-password" />
//             </Field>
//           </div>
//         </div>
//         <p className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-xs text-violet-200/75">
//           The new admin gets <b>Admin Dashboard</b> and <b>Approval Workflows</b>. Turn on other tabs in Permissions after the client pays.
//         </p>
//         {formError && <p role="alert" className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-300">{formError}</p>}
//       </Modal>
 
//       <Modal open={!!pwFor} onClose={() => setPwFor(null)} title={`Reset password · ${pwFor?.name ?? ""}`}
//         footer={<>
//           <button type="button" onClick={() => setPwFor(null)} className="sf-btn-ghost px-4 py-2 text-sm">Cancel</button>
//           <button type="button" onClick={savePassword} className="sf-btn px-4 py-2 text-sm">Save password</button>
//         </>}>
//         <Field label="New password" hint="At least 8 characters with a letter and a number.">
//           <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} className="sf-input h-10 w-full" autoComplete="new-password" />
//         </Field>
//       </Modal>
//       {flash.node}
//     </div>
//   );
// }
 


"use client";
// Super Admin > Admins: one admin account per client (company). A new admin gets Admin Dashboard + Approval Workflows;
// every other tab is turned on in Permissions after the client pays.
// An admin can (optionally) be linked to the user account of the same person, so the Super Admin can see
// "this admin belongs to that user" even when the admin uses a different name, email or password.
import Link from "next/link";
import { useState } from "react";
import { KeyRound, Link2, Plus, Search, Unlink, UserRound, X } from "lucide-react";
import {
  Avatar, Badge, Empty, ErrorNote, Field, Loading, Modal, Panel, Tabs, dateText, send, useApi, useFlash,
} from "@/components/admin/kit";
import { timeAgo } from "@/lib/format";
import { useQueryParam } from "@/lib/useQueryParam";
 
type LinkedUser = { id: number; name: string; email: string };
type Admin = {
  id: number; name: string; email: string; company: string | null; phone: string | null; role: "superadmin" | "admin";
  is_active: boolean; created_at: string; last_login_at: string | null; tabs: number; has_user: boolean;
  linked_user: LinkedUser | null; linked_user_deleted: boolean;
};
type UserRow = LinkedUser & { state: string; google: boolean; admin: { id: number; name: string; email: string } | null };
 
const EMPTY = { name: "", email: "", password: "", company: "", phone: "" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
 
/** Search the users table and pick one. Users that already belong to another admin can't be picked. */
function UserPicker({ value, onPick, exceptAdmin }: { value: LinkedUser | null; onPick: (u: LinkedUser | null) => void; exceptAdmin?: number }) {
  const [q, setQ] = useState("");
  const { data, loading } = useApi<{ items: UserRow[] }>(value ? null : `/super/users?q=${encodeURIComponent(q.trim())}`, 0);
  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-3 py-2">
        <UserRound className="h-5 w-5 shrink-0 text-emerald-300" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{value.name} <span className="text-xs font-normal text-violet-200/60">#{value.id}</span></div>
          <div className="truncate text-xs text-violet-200/70">{value.email}</div>
        </div>
        <button type="button" onClick={() => onPick(null)} className="sf-btn-ghost flex items-center gap-1 px-2 py-1 text-xs"><X className="h-3.5 w-3.5" /> Change</button>
      </div>
    );
  }
  const items = (data?.items ?? []).slice(0, 6);
  return (
    <div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-200/60" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search users by name or email…" className="sf-input h-10 w-full pl-9" />
      </div>
      <div className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border border-violet-400/20">
        {loading && !data ? <p className="px-3 py-2 text-xs text-violet-200/60">Loading users…</p>
          : items.length === 0 ? <p className="px-3 py-2 text-xs text-violet-200/60">No user matches.</p>
          : items.map((u) => {
            const taken = u.admin && u.admin.id !== exceptAdmin;
            return (
              <button key={u.id} type="button" disabled={!!taken} onClick={() => onPick({ id: u.id, name: u.name, email: u.email })}
                className="flex w-full items-center gap-3 border-b border-violet-400/10 px-3 py-2 text-left last:border-0 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50">
                <Avatar name={u.name} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">{u.name} <span className="text-xs text-violet-200/50">#{u.id}</span></span>
                  <span className="block truncate text-xs text-violet-200/65">{u.email}</span>
                </span>
                {taken ? <span className="text-[11px] text-amber-300">already admin: {u.admin!.name}</span>
                  : u.state !== "active" ? <Badge tone="amber">{u.state}</Badge> : null}
              </button>
            );
          })}
      </div>
    </div>
  );
}
 
export default function SuperAdmins() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const path = `/super/admins?q=${encodeURIComponent(q.trim())}&status=${status === "all" ? "" : status}`;
  const { data, error, loading, reload } = useApi<Admin[]>(path, 30000);
  const flash = useFlash();
  const askedNew = useQueryParam("new");          // the Dashboard's "+ Create Admin" opens the form
  const askedUser = Number(useQueryParam("user") || 0); // Users > "Create admin" picks that user
  const [createState, setCreating] = useState<boolean | null>(null);
  const creating = createState ?? !!askedNew;
  const asked = useApi<{ items: UserRow[] }>(askedUser && createState === null ? `/super/users?q=` : null, 0);
  const askedRow = asked.data?.items.find((u) => u.id === askedUser) ?? null;
  const askedLink = askedRow && !askedRow.admin ? { id: askedRow.id, name: askedRow.name, email: askedRow.email } : null;
 
  const [pickState, setPick] = useState<LinkedUser | null | undefined>(undefined);
  const picked = pickState === undefined ? askedLink : pickState;
  const [formState, setForm] = useState<typeof EMPTY | null>(null);
  const form = formState ?? (askedLink ? { ...EMPTY, name: askedLink.name, email: askedLink.email } : EMPTY);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [pwFor, setPwFor] = useState<Admin | null>(null);
  const [newPw, setNewPw] = useState("");
  const [linkFor, setLinkFor] = useState<Admin | null>(null);
  const [linkPick, setLinkPick] = useState<LinkedUser | null>(null);
 
  const sameEmail = !!picked && form.email.trim().toLowerCase() === picked.email.toLowerCase();
 
  function openCreate() {
    setCreating(true); setFormError(""); setPick(null); setForm(EMPTY);
  }
  function pickUser(u: LinkedUser | null) {
    setPick(u);
    // Fill the form from the user, but only empty fields or fields that still hold the previous user's details.
    if (u) setForm({ ...form, name: !form.name || form.name === picked?.name ? u.name : form.name,
                     email: !form.email || form.email === picked?.email ? u.email : form.email });
  }
 
  async function create() {
    setFormError("");
    if (form.name.trim().length < 2) return setFormError("Enter the admin's name.");
    if (!EMAIL_RE.test(form.email.trim())) return setFormError("Enter a valid email address.");
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))
      return setFormError("Password must be at least 8 characters with a letter and a number.");
    setSaving(true);
    try {
      await send("/super/admins", "POST", { ...form, email: form.email.trim().toLowerCase(), user_id: picked?.id ?? null });
      flash.ok(`Admin created for ${form.company || form.name}${picked ? ` (user ${picked.name})` : ""}. Now turn on their paid tabs in Permissions.`);
      setCreating(false);
      setForm(EMPTY); setPick(null);
      reload();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
 
  async function setActive(a: Admin, on: boolean) {
    try {
      await send(`/super/admins/${a.id}`, "PATCH", { is_active: on });
      flash.ok(`${a.name} is now ${on ? "active" : "switched off"}.`);
      reload();
    } catch (e) { flash.fail(e); }
  }
 
  async function savePassword() {
    if (!pwFor) return;
    try {
      await send(`/super/admins/${pwFor.id}`, "PATCH", { password: newPw });
      flash.ok(`Password changed for ${pwFor.name}. Share it with them privately.`);
      setPwFor(null); setNewPw("");
    } catch (e) { flash.fail(e); }
  }
 
  async function saveLink(userId: number) {
    if (!linkFor) return;
    try {
      await send(`/super/admins/${linkFor.id}`, "PATCH", { user_id: userId });
      flash.ok(userId ? `${linkFor.name} is now linked to the user ${linkPick?.name}.` : `Link removed from ${linkFor.name}.`);
      setLinkFor(null); setLinkPick(null);
      reload();
    } catch (e) { flash.fail(e); }
  }
 
  const rows = data ?? [];
  const count = (s: string) => rows.filter((a) => (s === "active" ? a.is_active : !a.is_active)).length;
 
  return (
    <div className="space-y-3 pb-4">
      <div className="sf-panel flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div>
          <h1 className="text-2xl font-bold leading-tight">Admins (Clients)</h1>
          <p className="text-sm text-violet-200/70">Create one admin per client. They sign in from the same login page and see only the tabs you turn on.</p>
        </div>
        <button type="button" onClick={openCreate} className="sf-btn flex items-center gap-2 px-4 py-2.5 text-sm">
          <Plus className="h-4 w-4" /> Create Admin
        </button>
      </div>
 
      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <Tabs value={status} onChange={setStatus} tabs={[
            { key: "all", label: "All" }, { key: "active", label: "Active", count: status === "all" ? count("active") : undefined },
            { key: "inactive", label: "Switched off", count: status === "all" ? count("inactive") : undefined },
          ]} />
          <div className="relative ml-auto min-w-[220px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-200/60" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search admin, company or user…" className="sf-input h-10 w-full pl-9" />
          </div>
        </div>
        <ErrorNote text={error} />
        {loading && !data ? <Loading /> : rows.length === 0 ? <Empty text="No admins match." /> : (
          <div className="overflow-x-auto">
            <table className="sf-table w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th className="px-3 py-2">Admin</th><th className="px-3 py-2">For user</th><th className="px-3 py-2">Company</th>
                  <th className="px-3 py-2">Role</th><th className="px-3 py-2">Tabs</th><th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Created</th><th className="px-3 py-2">Last sign-in</th><th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={a.name} size={34} />
                        <div className="min-w-0">
                          <div className="font-semibold">{a.name}</div>
                          <div className="truncate text-xs text-violet-200/65">{a.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      {a.role === "superadmin" ? <span className="text-violet-200/50">—</span>
                        : a.linked_user ? (
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-medium"><Link2 className="h-3.5 w-3.5 text-emerald-300" /> {a.linked_user.name}</div>
                            <div className="truncate text-xs text-violet-200/65">{a.linked_user.email}</div>
                          </div>
                        ) : a.linked_user_deleted ? <Badge tone="red">Linked user was deleted</Badge>
                        : <span className="text-xs text-violet-200/50">Not linked{a.has_user ? " (a user has this email)" : ""}</span>}
                    </td>
                    <td className="px-3 py-2.5">{a.company || <span className="text-violet-200/50">—</span>}{a.phone && <div className="text-xs text-violet-200/60">{a.phone}</div>}</td>
                    <td className="px-3 py-2.5">{a.role === "superadmin" ? <Badge tone="gold">Super Admin</Badge> : <Badge tone="blue">Admin</Badge>}</td>
                    <td className="px-3 py-2.5">{a.role === "superadmin" ? "All" : `${a.tabs} of 14`}</td>
                    <td className="px-3 py-2.5">{a.is_active ? <Badge tone="green">Active</Badge> : <Badge tone="slate">Switched off</Badge>}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{dateText(a.created_at)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{a.last_login_at ? timeAgo(a.last_login_at) : "Never"}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1.5 whitespace-nowrap">
                        {a.role === "admin" && (
                          <button type="button" onClick={() => { setLinkFor(a); setLinkPick(a.linked_user); }} className="sf-btn-ghost flex items-center gap-1 px-2.5 py-1.5 text-xs">
                            <Link2 className="h-3.5 w-3.5" /> {a.linked_user ? "Change user" : "Link user"}
                          </button>
                        )}
                        {a.role === "admin" && (
                          <Link href={`/super/permissions?admin=${a.id}`} className="sf-btn-ghost flex items-center gap-1 px-2.5 py-1.5 text-xs"><KeyRound className="h-3.5 w-3.5" /> Tabs</Link>
                        )}
                        <button type="button" onClick={() => { setPwFor(a); setNewPw(""); }} className="sf-btn-ghost px-2.5 py-1.5 text-xs">Reset password</button>
                        {a.role === "admin" && (
                          <button type="button" onClick={() => setActive(a, !a.is_active)} className="sf-btn-ghost px-2.5 py-1.5 text-xs">
                            {a.is_active ? "Switch off" : "Activate"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
 
      <Modal open={creating} onClose={() => setCreating(false)} title="Create admin for a client" wide
        footer={<>
          <button type="button" onClick={() => setCreating(false)} className="sf-btn-ghost px-4 py-2 text-sm">Cancel</button>
          <button type="button" onClick={create} disabled={saving} className="sf-btn px-4 py-2 text-sm">{saving ? "Creating…" : "Create Admin"}</button>
        </>}>
        <div className="mb-4">
          <div className="mb-1 text-sm text-violet-200/85">Which user is this admin for? <span className="text-violet-200/55">(optional)</span></div>
          <UserPicker value={picked} onPick={pickUser} />
          <p className="mt-1 text-xs text-violet-200/60">
            Picking a user fills in their name and email, and links the admin to that user so you can always see who it belongs to.
            You can still change the name and email below. Skip this for a client who has no user account.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="sf-input h-10 w-full" placeholder="Suresh Kumar" /></Field>
          <Field label="Company"><input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="sf-input h-10 w-full" placeholder="Suresh Foods Pvt" /></Field>
          <Field label="Email (they sign in with this)"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="sf-input h-10 w-full" placeholder="suresh@company.com" /></Field>
          <Field label="Phone"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="sf-input h-10 w-full" placeholder="+91 …" /></Field>
          <div className="sm:col-span-2">
            <Field label="Password for the Admin Portal" hint={sameEmail
              ? "Same email as their user account: use a DIFFERENT password. The password decides which portal opens when they sign in."
              : "At least 8 characters with a letter and a number."}>
              <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="sf-input h-10 w-full" autoComplete="new-password" />
            </Field>
          </div>
        </div>
        <p className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-xs text-violet-200/75">
          The new admin gets <b>Admin Dashboard</b> and <b>Approval Workflows</b>. Turn on other tabs in Permissions after the client pays.
        </p>
        {formError && <p role="alert" className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-300">{formError}</p>}
      </Modal>
 
      <Modal open={!!linkFor} onClose={() => setLinkFor(null)} title={`Which user is ${linkFor?.name ?? ""} for?`}
        footer={<>
          {linkFor?.linked_user && (
            <button type="button" onClick={() => saveLink(0)} className="sf-btn-ghost mr-auto flex items-center gap-1 px-4 py-2 text-sm"><Unlink className="h-4 w-4" /> Remove link</button>
          )}
          <button type="button" onClick={() => setLinkFor(null)} className="sf-btn-ghost px-4 py-2 text-sm">Cancel</button>
          <button type="button" disabled={!linkPick || linkPick.id === linkFor?.linked_user?.id} onClick={() => linkPick && saveLink(linkPick.id)} className="sf-btn px-4 py-2 text-sm disabled:opacity-50">Save link</button>
        </>}>
        <p className="mb-3 text-sm text-violet-200/75">
          Link this admin to the user account of the same person. Their names, emails and passwords can be different. Nothing else changes.
        </p>
        <UserPicker value={linkPick} onPick={setLinkPick} exceptAdmin={linkFor?.id} />
      </Modal>
 
      <Modal open={!!pwFor} onClose={() => setPwFor(null)} title={`Reset password · ${pwFor?.name ?? ""}`}
        footer={<>
          <button type="button" onClick={() => setPwFor(null)} className="sf-btn-ghost px-4 py-2 text-sm">Cancel</button>
          <button type="button" onClick={savePassword} className="sf-btn px-4 py-2 text-sm">Save password</button>
        </>}>
        <Field label="New password" hint="At least 8 characters with a letter and a number. If a user account has the same email, use a different password from that one.">
          <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} className="sf-input h-10 w-full" autoComplete="new-password" />
        </Field>
      </Modal>
      {flash.node}
    </div>
  );
}
 