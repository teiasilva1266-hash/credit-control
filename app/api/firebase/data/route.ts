import { getFirebaseUser } from "../../../firebase-auth";
import { createFirestoreAccessTokenProvider } from "../../../firebase-service-account";
import { FirestoreRestAccountRepository, FirestoreConflictError } from "../../../../lib/persistence/firestore-rest";
import { requireAccountData, requireExpectedVersion, requireFirestoreDocumentSize } from "../../../../lib/persistence/validation";
import { apply } from "../../../../lib/credit";
import { actionWasSaved } from "../../../../lib/api-client";
import { enrichActivity } from "../../../../lib/activity";

const EMPTY_ACCOUNT = { clients: [], loans: [], payments: [], agreements: [], audit: [] };
const json = (value: unknown, status = 200) => Response.json(value, {
  status, headers: { "Cache-Control": "no-store", Vary: "Authorization" },
});

function firestoreRoot(projectId: string) {
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
}

async function createPreWriteBackup(input: {
  projectId: string; getAccessToken: () => Promise<string>; ownerId: string;
  data: unknown; version: number;
}) {
  const raw = requireFirestoreDocumentSize(JSON.stringify(requireAccountData(input.data)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const checksum = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  const id = crypto.randomUUID();
  const token = await input.getAccessToken();
  const url = `${firestoreRoot(input.projectId)}/accounts/${encodeURIComponent(input.ownerId)}/backups/${id}?currentDocument.exists=false`;
  const response = await fetch(url, {
    method: "PATCH", cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ fields: {
      ownerId: { stringValue: input.ownerId },
      raw: { stringValue: raw },
      version: { integerValue: String(input.version) },
      created: { timestampValue: new Date().toISOString() },
      reason: { stringValue: "antes de alteração" },
      checksum: { stringValue: checksum },
    } }),
  });
  if (!response.ok) throw new Error("Não foi possível confirmar o backup anterior.");
  return { id, checksum, size: new TextEncoder().encode(raw).byteLength, created: new Date().toISOString(), version: input.version };
}

/**
 * Firebase-only account endpoint. It never imports or accesses Cloudflare D1.
 * Every write is owner-scoped and requires a verified pre-write Firestore backup.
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

export async function POST(request: Request): Promise<Response> {
  const user = await getFirebaseUser(request);
  if (!user) return json({ error: "Acesso Firebase não autorizado." }, 401);
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "Origem inválida." }, 403);
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) return json({ error: "Projeto Firebase não configurado." }, 503);
  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > 1_000_000) return json({ error: "Solicitação muito grande." }, 413);
  let action: any;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 1_000_000) return json({ error: "Solicitação muito grande." }, 413);
    action = JSON.parse(raw);
  } catch { return json({ error: "Solicitação inválida." }, 400); }
  if (!action || typeof action !== "object" || Array.isArray(action)) return json({ error: "Solicitação inválida." }, 400);

  try {
    const getAccessToken = createFirestoreAccessTokenProvider(projectId);
    const repository = new FirestoreRestAccountRepository({ projectId, getAccessToken });
    let snapshot = await repository.get(user.userId);
    if (!snapshot) snapshot = await repository.createIfAbsent(user.userId, EMPTY_ACCOUNT);
    const expectedVersion = requireExpectedVersion(action.version);
    if (snapshot.version !== expectedVersion) return json({ error: "Dados alterados em outro dispositivo. Atualize e tente novamente." }, 409);
    if (actionWasSaved(snapshot.data, action)) {
      return json({ data: snapshot.data, version: snapshot.version, backupStatus: { state: "verified" }, recoveredWrite: true });
    }

    const before = snapshot.data;
    const backup = await createPreWriteBackup({
      projectId, getAccessToken, ownerId: user.userId, data: before, version: snapshot.version,
    });
    const changed = enrichActivity(before, apply(structuredClone(before), action), action, user.userId);
    const data = requireAccountData(changed);
    const saved = await repository.save({ ownerId: user.userId, expectedVersion, data });
    return json({
      data: saved.data, version: saved.version,
      backupStatus: { state: "verified", ...backup },
      backupWarning: "",
      storage: "firebase-firestore",
    });
  } catch (error: any) {
    if (error instanceof FirestoreConflictError) return json({ error: error.message }, 409);
    const message = typeof error?.message === "string" ? error.message : "";
    if (/inválid|informe|selecione|limite|não pode|não há|ultrapassa|excede/i.test(message)) {
      return json({ error: message }, 400);
    }
    return json({ error: "Não foi possível salvar com segurança. Nenhuma alteração foi confirmada." }, 503);
  }
}
