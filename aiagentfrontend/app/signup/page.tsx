// // "use client";
// // import { useEffect, useMemo, useState } from "react";
// // import Link from "next/link";
// // import { useRouter } from "next/navigation";
// // import { ArrowRight, Check, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
// // import { api } from "@/lib/api";
// // import { AuthShell, Brand, homeFor } from "@/components/AuthShell";
 
// // // Rules shown while typing. The server checks them again (and adds capital letter + symbol when
// // // System Settings > Security > "Strong passwords" is on).
// // const RULES: [string, (p: string) => boolean][] = [
// //   ["At least 8 characters", (p) => p.length >= 8],
// //   ["A letter", (p) => /[A-Za-z]/.test(p)],
// //   ["A number", (p) => /\d/.test(p)],
// // ];
 
// // export default function SignupPage() {
// //   const router = useRouter();
// //   const [name, setName] = useState("");
// //   const [email, setEmail] = useState("");
// //   const [password, setPassword] = useState("");
// //   const [confirm, setConfirm] = useState("");
// //   const [show, setShow] = useState(false);
// //   const [agree, setAgree] = useState(false);
// //   const [error, setError] = useState("");
// //   const [done, setDone] = useState("");
// //   const [loading, setLoading] = useState(false);
 
// //   useEffect(() => {
// //     api<{ role?: string }>("/auth/me").then((u) => router.replace(homeFor(u.role))).catch(() => {});
// //   }, [router]);
 
// //   const strength = useMemo(() => {
// //     let s = RULES.filter(([, ok]) => ok(password)).length;
// //     if (/[A-Z]/.test(password) && /[^A-Za-z0-9]/.test(password)) s += 1;
// //     return s; // 0..4
// //   }, [password]);
 
// //   async function onSubmit(e: React.FormEvent) {
// //     e.preventDefault();
// //     setError("");
// //     if (name.trim().length < 2) return setError("Enter your full name.");
// //     if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter a valid email address.");
// //     if (!RULES.every(([, ok]) => ok(password))) return setError("Password must be at least 8 characters with a letter and a number.");
// //     if (password !== confirm) return setError("The two passwords are different.");
// //     if (!agree) return setError("Please accept the Terms and Privacy Policy.");
// //     setLoading(true);
// //     try {
// //       const r = await api<{ user?: { role?: string }; pending?: boolean; message?: string }>("/auth/signup", {
// //         method: "POST", body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
// //       });
// //       if (r.pending) setDone(r.message || "Your account was created and is waiting for approval.");
// //       else router.replace(homeFor(r.user?.role));
// //     } catch (err) {
// //       setError((err as Error).message);
// //     } finally {
// //       setLoading(false);
// //     }
// //   }
 
// //   if (done) {
// //     return (
// //       <AuthShell>
// //         <div className="mb-6"><Brand size={58} center big /></div>
// //         <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-purple-500/20 text-purple-300"><Check className="h-8 w-8" /></div>
// //         <h2 className="text-center text-2xl font-bold">Account created</h2>
// //         <p className="mt-2 text-center text-slate-300/90">{done}</p>
// //         <Link href="/login?pending=1" className="sf-signin mt-8 flex items-center justify-center gap-2">Back to Sign In</Link>
// //       </AuthShell>
// //     );
// //   }
 
// //   const bar = ["bg-red-400", "bg-red-400", "bg-amber-400", "bg-purple-400", "bg-emerald-400"][strength];
// //   return (
// //     <AuthShell>
// //       <div className="mb-5"><Brand size={54} center /></div>
// //       <h2 className="text-center text-[1.9rem] font-bold">Create your account</h2>
// //       <p className="mb-6 mt-1 text-center text-slate-300/90">Start creating and publishing with AI agents</p>
 
// //       <form onSubmit={onSubmit} noValidate className="space-y-3.5">
// //         <div className="relative">
// //           <User className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300/70" />
// //           <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" autoComplete="name" aria-label="Full name" className="sf-field" maxLength={100} />
// //         </div>
// //         <div className="relative">
// //           <Mail className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300/70" />
// //           <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" autoComplete="email" aria-label="Email" className="sf-field" />
// //         </div>
// //         <div className="relative">
// //           <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300/70" />
// //           <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a password"
// //             autoComplete="new-password" aria-label="Password" className="sf-field" />
// //           <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}
// //             className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300/70 hover:text-white">
// //             {show ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
// //           </button>
// //         </div>
// //         {password && (
// //           <div>
// //             <div className="flex gap-1">{[0, 1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < strength ? bar : "bg-white/15"}`} />)}</div>
// //             <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
// //               {RULES.map(([label, ok]) => (
// //                 <li key={label} className={ok(password) ? "text-emerald-300" : "text-slate-300/70"}>{ok(password) ? "✓" : "•"} {label}</li>
// //               ))}
// //             </ul>
// //           </div>
// //         )}
// //         <div className="relative">
// //           <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300/70" />
// //           <input type={show ? "text" : "password"} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm password"
// //             autoComplete="new-password" aria-label="Confirm password" className="sf-field" />
// //         </div>
 
// //         <label className="flex cursor-pointer items-start gap-3 pt-1 text-sm text-slate-200">
// //           <input type="checkbox" className="sf-check mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
// //           <span>I agree to the <span className="text-fuchsia-300">Terms of Service</span> and <span className="text-fuchsia-300">Privacy Policy</span></span>
// //         </label>
 
// //         {error && <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-2.5 text-sm text-red-300">{error}</p>}
 
// //         <button type="submit" disabled={loading} className="sf-signin flex items-center justify-center gap-2">
// //           {loading ? "Creating account…" : <>Create Account <ArrowRight className="h-5 w-5" /></>}
// //         </button>
// //       </form>
 
// //       <p className="mt-6 text-center text-slate-300/90">
// //         Already have an account? <Link href="/login" className="font-semibold text-fuchsia-300 hover:text-fuchsia-200">Sign In</Link>
// //       </p>
// //     </AuthShell>
// //   );
// // }
 


// "use client";
// import { useEffect, useMemo, useState } from "react";
// import Link from "next/link";
// import { useRouter } from "next/navigation";
// import { ArrowRight, Check, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
// import { api } from "@/lib/api";
// import { AuthShell, Brand, GoogleG, homeFor } from "@/components/AuthShell";
 
// // Rules shown while typing. The server checks them again (and adds capital letter + symbol when
// // System Settings > Security > "Strong passwords" is on).
// const RULES: [string, (p: string) => boolean][] = [
//   ["At least 8 characters", (p) => p.length >= 8],
//   ["A letter", (p) => /[A-Za-z]/.test(p)],
//   ["A number", (p) => /\d/.test(p)],
// ];
 
// export default function SignupPage() {
//   const router = useRouter();
//   const [name, setName] = useState("");
//   const [email, setEmail] = useState("");
//   const [password, setPassword] = useState("");
//   const [confirm, setConfirm] = useState("");
//   const [show, setShow] = useState(false);
//   const [agree, setAgree] = useState(false);
//   const [error, setError] = useState("");
//   const [done, setDone] = useState("");
//   const [loading, setLoading] = useState(false);
 
//   useEffect(() => {
//     api<{ role?: string; admin_role?: string }>("/auth/me").then((u) => router.replace(homeFor(u.role, u.admin_role))).catch(() => {});
//   }, [router]);
 
//   const strength = useMemo(() => {
//     let s = RULES.filter(([, ok]) => ok(password)).length;
//     if (/[A-Z]/.test(password) && /[^A-Za-z0-9]/.test(password)) s += 1;
//     return s; // 0..4
//   }, [password]);
 
//   async function onSubmit(e: React.FormEvent) {
//     e.preventDefault();
//     setError("");
//     if (name.trim().length < 2) return setError("Enter your full name.");
//     if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter a valid email address.");
//     if (!RULES.every(([, ok]) => ok(password))) return setError("Password must be at least 8 characters with a letter and a number.");
//     if (password !== confirm) return setError("The two passwords are different.");
//     if (!agree) return setError("Please accept the Terms and Privacy Policy.");
//     setLoading(true);
//     try {
//       const r = await api<{ user?: { role?: string; admin_role?: string }; pending?: boolean; message?: string }>("/auth/signup", {
//         method: "POST", body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
//       });
//       if (r.pending) setDone(r.message || "Your account was created and is waiting for approval.");
//       else router.replace(homeFor(r.user?.role, r.user?.admin_role));
//     } catch (err) {
//       setError((err as Error).message);
//     } finally {
//       setLoading(false);
//     }
//   }
 
//   if (done) {
//     return (
//       <AuthShell>
//         <div className="mb-6"><Brand size={58} center big /></div>
//         <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-purple-500/20 text-purple-300"><Check className="h-8 w-8" /></div>
//         <h2 className="text-center text-2xl font-bold">Account created</h2>
//         <p className="mt-2 text-center text-slate-300/90">{done}</p>
//         <Link href="/login?pending=1" className="sf-signin mt-8 flex items-center justify-center gap-2">Back to Sign In</Link>
//       </AuthShell>
//     );
//   }
 
//   const bar = ["bg-red-400", "bg-red-400", "bg-amber-400", "bg-purple-400", "bg-emerald-400"][strength];
//   return (
//     <AuthShell>
//       <div className="mb-5"><Brand size={54} center /></div>
//       <h2 className="text-center text-[1.9rem] font-bold">Create your account</h2>
//       <p className="mb-6 mt-1 text-center text-slate-300/90">Start creating and publishing with AI agents</p>
 
//       <a href="/api/auth/google/start" className="sf-social w-full">
//         <GoogleG /> Continue with Google
//       </a>
//       <p className="mt-2 text-center text-xs text-slate-300/80">We get only your name and email from Google. Your Google password stays with Google.</p>
//       <div className="my-5 flex items-center gap-4 text-sm text-slate-200">
//         <span className="h-px flex-1 bg-slate-400/30" />or sign up with email<span className="h-px flex-1 bg-slate-400/30" />
//       </div>
 
//       <form onSubmit={onSubmit} noValidate className="space-y-3.5">
//         <div className="relative">
//           <User className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300/70" />
//           <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" autoComplete="name" aria-label="Full name" className="sf-field" maxLength={100} />
//         </div>
//         <div className="relative">
//           <Mail className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300/70" />
//           <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" autoComplete="email" aria-label="Email" className="sf-field" />
//         </div>
//         <div className="relative">
//           <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300/70" />
//           <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a password"
//             autoComplete="new-password" aria-label="Password" className="sf-field" />
//           <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}
//             className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300/70 hover:text-white">
//             {show ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
//           </button>
//         </div>
//         {password && (
//           <div>
//             <div className="flex gap-1">{[0, 1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < strength ? bar : "bg-white/15"}`} />)}</div>
//             <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
//               {RULES.map(([label, ok]) => (
//                 <li key={label} className={ok(password) ? "text-emerald-300" : "text-slate-300/70"}>{ok(password) ? "✓" : "•"} {label}</li>
//               ))}
//             </ul>
//           </div>
//         )}
//         <div className="relative">
//           <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300/70" />
//           <input type={show ? "text" : "password"} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm password"
//             autoComplete="new-password" aria-label="Confirm password" className="sf-field" />
//         </div>
 
//         <label className="flex cursor-pointer items-start gap-3 pt-1 text-sm text-slate-200">
//           <input type="checkbox" className="sf-check mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
//           <span>I agree to the <span className="text-fuchsia-300">Terms of Service</span> and <span className="text-fuchsia-300">Privacy Policy</span></span>
//         </label>
 
//         {error && <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-2.5 text-sm text-red-300">{error}</p>}
 
//         <button type="submit" disabled={loading} className="sf-signin flex items-center justify-center gap-2">
//           {loading ? "Creating account…" : <>Create Account <ArrowRight className="h-5 w-5" /></>}
//         </button>
//       </form>
 
//       <p className="mt-6 text-center text-slate-300/90">
//         Already have an account? <Link href="/login" className="font-semibold text-fuchsia-300 hover:text-fuchsia-200">Sign In</Link>
//       </p>
//     </AuthShell>
//   );
// }
 





"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Lock, Mail, User } from "lucide-react";
import { api } from "@/lib/api";
import {
  AuthField, AuthShell, Brand, GoogleG, NAME_MAX, PasswordMeter, checkConfirm, checkEmail, checkName, checkNewPassword, homeFor,
} from "@/components/AuthShell";
 
export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [agree, setAgree] = useState(false);
  const [touched, setTouched] = useState({ name: false, email: false, password: false, confirm: false, agree: false });
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [loading, setLoading] = useState(false);
 
  useEffect(() => {
    api<{ role?: string; admin_role?: string }>("/auth/me").then((u) => router.replace(homeFor(u.role, u.admin_role))).catch(() => {});
  }, [router]);
 
  const c = { name: checkName(name), email: checkEmail(email), password: checkNewPassword(password), confirm: checkConfirm(password, confirm) };
  const allOk = c.name.ok && c.email.ok && c.password.ok && c.confirm.ok && agree;
  const touch = (k: keyof typeof touched) => setTouched((t) => ({ ...t, [k]: true }));
 
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setTouched({ name: true, email: true, password: true, confirm: true, agree: true });
    if (!allOk) return; // the red messages under the fields say what to fix
    setLoading(true);
    try {
      const r = await api<{ user?: { role?: string; admin_role?: string }; pending?: boolean; message?: string }>("/auth/signup", {
        method: "POST", body: JSON.stringify({ name: name.trim().replace(/\s+/g, " "), email: email.trim().toLowerCase(), password }),
      });
      if (r.pending) setDone(r.message || "Your account was created and is waiting for approval.");
      else router.replace(homeFor(r.user?.role, r.user?.admin_role));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }
 
  if (done) {
    return (
      <AuthShell>
        <div className="mb-6"><Brand size={58} center big /></div>
        <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-purple-500/20 text-purple-300"><Check className="h-8 w-8" /></div>
        <h2 className="text-center text-2xl font-bold">Account created</h2>
        <p className="mt-2 text-center text-slate-300/90">{done}</p>
        <Link href="/login?pending=1" className="sf-signin mt-8 flex items-center justify-center gap-2">Back to Sign In</Link>
      </AuthShell>
    );
  }
 
  return (
    <AuthShell>
      <div className="mb-5"><Brand size={54} center /></div>
      <h2 className="text-center text-[1.9rem] font-bold">Create your account</h2>
      <p className="mb-6 mt-1 text-center text-slate-300/90">Start creating and publishing with AI agents</p>
 
      <a href="/api/auth/google/start" className="sf-social w-full">
        <GoogleG /> Continue with Google
      </a>
      <p className="mt-2 text-center text-xs text-slate-300/80">We get only your name and email from Google. Your Google password stays with Google.</p>
      <div className="my-5 flex items-center gap-4 text-sm text-slate-200">
        <span className="h-px flex-1 bg-slate-400/30" />or sign up with email<span className="h-px flex-1 bg-slate-400/30" />
      </div>
 
      <form onSubmit={onSubmit} noValidate className="space-y-3.5">
        {error && <p role="alert" className="sf-alert rounded-xl px-4 py-3 text-[0.95rem]">{error}</p>}
        <AuthField icon={User} id="name" value={name} placeholder="Full name" autoComplete="name" aria-label="Full name" maxLength={NAME_MAX}
          counter={`${name.length}/${NAME_MAX}`} onChange={(e) => { setName(e.target.value); touch("name"); }}
          check={c.name} show={touched.name} />
        <AuthField icon={Mail} id="email" type="email" value={email} placeholder="Email address" autoComplete="email" aria-label="Email"
          onChange={(e) => { setEmail(e.target.value); touch("email"); setError(""); }} onSuggest={setEmail}
          check={c.email} show={touched.email} />
        <div>
          <AuthField icon={Lock} id="password" password value={password} placeholder="Create a password" autoComplete="new-password" aria-label="Password"
            onChange={(e) => { setPassword(e.target.value); touch("password"); }}
            check={c.password} show={touched.password}
          />
          <PasswordMeter password={password} />
        </div>
        <AuthField icon={Lock} id="confirm" password value={confirm} placeholder="Confirm password" autoComplete="new-password" aria-label="Confirm password"
          onChange={(e) => { setConfirm(e.target.value); touch("confirm"); }}
          check={c.confirm} show={touched.confirm} />
 
        <div>
          <label className="flex cursor-pointer items-start gap-3 pt-1 text-sm text-slate-200">
            <input type="checkbox" className="sf-check mt-0.5" checked={agree} onChange={(e) => { setAgree(e.target.checked); touch("agree"); }} />
            <span>I agree to the <span className="text-fuchsia-300">Terms of Service</span> and <span className="text-fuchsia-300">Privacy Policy</span></span>
          </label>
          {touched.agree && !agree && <p role="alert" className="sf-msg-bad mt-1.5 text-sm font-medium">Please accept the Terms and Privacy Policy.</p>}
        </div>
 
        <button type="submit" disabled={loading || !allOk} className="sf-signin flex items-center justify-center gap-2">
          {loading ? "Creating account…" : <>Create Account <ArrowRight className="h-5 w-5" /></>}
        </button>
      </form>
 
      <p className="mt-6 text-center text-slate-300/90">
        Already have an account? <Link href="/login" className="font-semibold text-fuchsia-300 hover:text-fuchsia-200">Sign In</Link>
      </p>
    </AuthShell>
  );
}
 