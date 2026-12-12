'use client';
import { useState } from "react";
import { useRouter } from "next/navigation";
import { storeFirebaseSession } from "../lib/firebase-session";
export default function FirebaseLogin() {
  const router = useRouter();
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/firebase/sign-in", { method:"POST", headers:{"Content-Type":"application/json",Accept:"application/json"}, credentials:"same-origin", body:JSON.stringify({email,password}) });
      const result: any = await response.json().catch(()=>({}));
      if (!response.ok) throw new Error(result.error || "Não foi possível entrar.");
      storeFirebaseSession(result);
      router.replace("/");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Falha no login."); }
    finally { setBusy(false); }
  }
  return <main className="public-credit"><nav><a href="/conhecer">Credit Control</a><a href="/conhecer">Conheça o sistema</a></nav><section className="access-card"><span className="public-eyebrow">Sua conta · Seus registros</span><h1>Entre no seu controle financeiro.</h1><p>Cada conta tem seus próprios clientes, empréstimos, acordos e backups. A autenticação é feita pelo Firebase.</p><form className="public-actions" onSubmit={submit}><label>E-mail<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required maxLength={254}/></label><label>Senha<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required maxLength={1024}/></label>{error&&<p className="error" role="alert">{error}</p>}<button className="public-primary" type="submit" disabled={busy}>{busy?"Entrando…":"Entrar"}</button></form><p className="public-note">Use a mesma conta no computador e no celular. A sessão permanece ativa nesta aba até expirar.</p></section></main>;
}
