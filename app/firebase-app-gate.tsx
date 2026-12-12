'use client';
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import CreditApp from "./ui";
import { readFirebaseSession } from "../lib/firebase-session";
export default function FirebaseAppGate() {
  const router = useRouter();
  const [session, setSession] = useState<ReturnType<typeof readFirebaseSession>>(null);
  useEffect(() => {
    const current = readFirebaseSession();
    if (!current) router.replace("/entrar"); else setSession(current);
  }, [router]);
  if (!session) return <main className="public-credit"><section className="access-card"><p>Verificando sua sessão segura…</p></section></main>;
  return <CreditApp name={session.user.displayName || session.user.email} />;
}
