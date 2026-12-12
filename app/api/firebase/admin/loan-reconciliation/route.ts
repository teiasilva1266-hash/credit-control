import { getFirebaseUser } from "../../../../firebase-auth";
import { createFirestoreAccessTokenProvider } from "../../../../firebase-service-account";
import { FirestoreRestAccountRepository } from "../../../../../lib/persistence/firestore-rest";
import { requireExpectedVersion } from "../../../../../lib/persistence/validation";
import { isConfiguredAdmin } from "../../../../../lib/admin-authorization";
import { planFinancialReconciliation } from "../../../../../lib/admin-financial-reconciliation";

const json = (value: unknown, status = 200) => Response.json(value, {
  status, headers: { "Cache-Control": "no-store", Vary: "Authorization" },
});

/** Read-only financial reconciliation preview. It never writes or backs up data. */
export async function POST(request: Request): Promise<Response> {
  const user = await getFirebaseUser(request);
  if (!user) return json({ error: "Acesso Firebase não autorizado." }, 401);
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "Origem inválida." }, 403);
  if (!isConfiguredAdmin(user)) return json({ error: "Administração não autorizada para esta conta." }, 403);
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) return json({ error: "Projeto Firebase não configurado." }, 503);

  let body: any;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 32_000) return json({ error: "Solicitação muito grande." }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: "Solicitação inválida." }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Solicitação inválida." }, 400);

  try {
    const version = requireExpectedVersion(body.version);
    const getAccessToken = createFirestoreAccessTokenProvider(projectId);
    const repository = new FirestoreRestAccountRepository({ projectId, getAccessToken });
    const snapshot = await repository.get(user.userId);
    if (!snapshot) return json({ error: "Carteira Firebase não encontrada." }, 404);
    if (snapshot.version !== version) return json({ error: "Dados alterados em outro dispositivo. Atualize antes da conciliação." }, 409);
    const preview = planFinancialReconciliation(snapshot.data, body.correction, body.reason);
    return json({ preview, version: snapshot.version, storage: "firebase-firestore", writesData: false });
  } catch (error: any) {
    const message = typeof error?.message === "string" ? error.message : "";
    if (/inválid|informe|não encontrado|nenhuma alteração|não permitido|capital|taxa|quantidade|periodicidade|modalidade|parcela|acordo|pagamento|histórico|conversão/i.test(message)) {
      return json({ error: message }, 400);
    }
    return json({ error: "Não foi possível preparar a conciliação financeira." }, 503);
  }
}
