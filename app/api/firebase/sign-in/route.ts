import { getFirebaseUser } from "../../../firebase-auth";

const json = (value: unknown, status = 200) => Response.json(value, {
  status,
  headers: { "Cache-Control": "no-store", "Pragma": "no-cache" },
});

export async function POST(request: Request): Promise<Response> {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return json({ error: "Origem inválida." }, 403);
  }
  const apiKey = process.env.FIREBASE_WEB_API_KEY?.trim();
  if (!apiKey) return json({ error: "Login Firebase não configurado no servidor." }, 503);
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > 4096) return json({ error: "Solicitação muito grande." }, 413);
  let body: any;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 4096) return json({ error: "Solicitação muito grande." }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: "Informe e-mail e senha válidos." }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      typeof body.email !== "string" || body.email.length > 254 ||
      typeof body.password !== "string" || body.password.length < 1 || body.password.length > 1024) {
    return json({ error: "Informe e-mail e senha válidos." }, 400);
  }
  try {
    const response = await fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + encodeURIComponent(apiKey),
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ email: body.email.trim(), password: body.password, returnSecureToken: true }),
        cache: "no-store",
      },
    );
    const result: any = await response.json().catch(() => ({}));
    if (!response.ok || typeof result.idToken !== "string" ||
        typeof result.refreshToken !== "string" || typeof result.localId !== "string" ||
        typeof result.expiresIn !== "string") {
      return json({ error: "E-mail ou senha incorretos, ou conta não autorizada." }, 401);
    }
    const identity = await getFirebaseUser(new Request(request.url, {
      headers: { authorization: "Bearer " + result.idToken },
    }));
    if (!identity || identity.userId !== result.localId) return json({ error: "Não foi possível validar a conta Firebase." }, 401);
    return json({
      idToken: result.idToken,
      refreshToken: result.refreshToken,
      expiresIn: result.expiresIn,
      user: { uid: identity.userId, email: identity.email, displayName: identity.displayName },
    });
  } catch {
    return json({ error: "Serviço de autenticação indisponível. Tente novamente." }, 503);
  }
}
