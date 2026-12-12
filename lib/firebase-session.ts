export type FirebaseSessionUser = { uid: string; email: string; displayName: string };
export type FirebaseSession = { idToken: string; refreshToken: string; expiresAt: number; user: FirebaseSessionUser };
const KEY = "cc-firebase-session-v1";
export function readFirebaseSession(): FirebaseSession | null {
  if (typeof window === "undefined") return null;
  try {
    const value = JSON.parse(window.sessionStorage.getItem(KEY) || "null");
    if (!value || typeof value.idToken !== "string" || typeof value.expiresAt !== "number" || value.expiresAt <= Date.now() + 30_000 || !value.user?.uid) {
      window.sessionStorage.removeItem(KEY); return null;
    }
    return value as FirebaseSession;
  } catch { return null; }
}
export function storeFirebaseSession(value: { idToken: string; refreshToken: string; expiresIn: string; user: FirebaseSessionUser }) {
  const seconds = Number(value.expiresIn);
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("Tempo de sessão inválido.");
  const session: FirebaseSession = { idToken: value.idToken, refreshToken: value.refreshToken, expiresAt: Date.now() + seconds * 1000, user: value.user };
  window.sessionStorage.setItem(KEY, JSON.stringify(session));
  return session;
}
export function clearFirebaseSession() {
  if (typeof window !== "undefined") window.sessionStorage.removeItem(KEY);
}
export async function firebaseFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const session = readFirebaseSession();
  if (!session) throw new Error("Sua sessão expirou. Entre novamente.");
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + session.idToken);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  return fetch(input, { ...init, headers, credentials: "same-origin" });
}
