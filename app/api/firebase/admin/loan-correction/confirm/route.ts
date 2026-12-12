import { getFirebaseUser } from "../../../../../firebase-auth";
import { createFirestoreAccessTokenProvider } from "../../../../../firebase-service-account";
import { FirestoreRestAccountRepository, FirestoreConflictError } from "../../../../../../lib/persistence/firestore-rest";
import { requireExpectedVersion, requireAccountData, requireFirestoreDocumentSize } from "../../../../../../lib/persistence/validation";
import { isConfiguredAdmin } from "../../../../../../lib/admin-authorization";
import { planLoanCorrection } from "../../../../../../lib/admin-correction";
import { applyLoanCorrection } from "../../../../../../lib/admin-correction-apply";

const json = (value: unknown, status = 200) => Response.json(value, {
  status, headers: { "Cache-Control": "no-store", Vary: "Authorization" },
});
const root = (projectId: string) => `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

async function backupBeforeWrite(projectId: string, ownerId: string, data: unknown, version: number, getAccessToken: () => Promise<string>) {
  const raw = requireFirestoreDocumentSize(JSON.stringify(requireAccountData(data)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const checksum = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const id = crypto.randomUUID();
  const token = await getAccessToken();
  const response = await fetch(`${root(projectId)}/accounts/${encodeURIComponent(ownerId)}/backups/${id}?currentDocument.exists=false`, {
    method: "PATCH", cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ fields: {
      ownerId: { stringValue: ownerId },
      raw: { stringValue: raw },
      version: { integerValue: String(version) },
      created: { timestampValue: new Date().toISOString() },
      reason: { stringValue: "antes de correção administrativa" },
      checksum: { stringValue: checksum },
    } }),
  });
  if (!response.ok) throw new Error("Não foi possível confirmar o backup anterior.");
  return { id, checksum };
}

/** Confirms only descriptive loan metadata; financial history remains untouched. */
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
  if (!body || typeof body !== "object" || Array.isArray(body) || body.confirm !== true) {
    return json({ error: "Confirmação explícita necessária." }, 400);
  }

  try {
    const version = requireExpectedVersion(body.version);
    const getAccessToken = createFirestoreAccessTokenProvider(projectId);
    const repository = new FirestoreRestAccountRepository({ projectId, getAccessToken });
    const snapshot = await repository.get(user.userId);
    if (!snapshot) return json({ error: "Carteira Firebase não encontrada." }, 404);
    if (snapshot.version !== version) return json({ error: "Dados alterados em outro dispositivo. Atualize antes de confirmar." }, 409);

    const requestId = String(body.requestId ?? "");
    if (snapshot.data.audit?.some((event: any) => event.requestId === requestId)) {
      return json({ data: snapshot.data, version, recoveredWrite: true, backupStatus: { state: "previously-verified" } });
    }

    const preview = planLoanCorrection(snapshot.data, body.correction, body.reason);
    if (preview.changes.some((change: any) => !["notes", "referredBy"].includes(change.field))) {
      return json({ error: "Correções financeiras ainda exigem conciliação específica; esta confirmação aceita somente observações e indicação." }, 409);
    }

    const backup = await backupBeforeWrite(projectId, user.userId, snapshot.data, version, getAccessToken);
    const next = structuredClone(snapshot.data);
    const applied = applyLoanCorrection({
      data: next,
      correction: body.correction,
      reason: body.reason,
      requestId,
      actorUid: user.userId,
      backupId: backup.id,
      version,
    });
    const saved = await repository.save({ ownerId: user.userId, expectedVersion: version, data: requireAccountData(applied.data) });
    return json({
      data: saved.data,
      version: saved.version,
      backupStatus: { state: "verified", id: backup.id, checksum: backup.checksum },
      auditEvent: applied.event ?? null,
    });
  } catch (error: any) {
    if (error instanceof FirestoreConflictError) return json({ error: error.message }, 409);
    const message = typeof error?.message === "string" ? error.message : "";
    if (/inválid|informe|não encontrado|nenhuma alteração|não permitido|não pode|exige conciliação/i.test(message)) return json({ error: message }, 400);
    return json({ error: "Não foi possível confirmar a correção com segurança." }, 503);
  }
}
