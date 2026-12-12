import { getFirebaseUser } from "../../../firebase-auth";
import { createFirestoreAccessTokenProvider } from "../../../firebase-service-account";
import { FirestoreRestAccountRepository } from "../../../../lib/persistence/firestore-rest";

const EMPTY_ACCOUNT = { clients: [], loans: [], payments: [] };

const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store", Vary: "Authorization" },
  });

/**
 * Read-only Firebase migration probe.
 *
 * This route is intentionally separate from /api/data. It never reads D1,
 * never imports Cloudflare bindings, never creates an account and never
 * changes financial records. It is safe to deploy before the write-path cutover.
 */
export async function GET(request: Request): Promise<Response> {
  const user = await getFirebaseUser(request);
  if (!user) return json({ error: "Acesso Firebase não autorizado." }, 401);

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) return json({ error: "Projeto Firebase não configurado." }, 503);

  try {
    const getAccessToken = createFirestoreAccessTokenProvider(projectId);
    const repository = new FirestoreRestAccountRepository({ projectId, getAccessToken });
    const snapshot = await repository.get(user.userId);

    return json({
      data: snapshot?.data ?? EMPTY_ACCOUNT,
      version: snapshot?.version ?? 0,
      accountExists: Boolean(snapshot),
      storage: "firebase-firestore",
    });
  } catch {
    return json({ error: "Não foi possível consultar a conta Firebase." }, 503);
  }
}
