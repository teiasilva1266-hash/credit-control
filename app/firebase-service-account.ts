import { createSign } from "node:crypto";

type ServiceAccount = {
  project_id?: string;
  client_email?: string;
  private_key?: string;
  token_uri?: string;
};

type TokenResponse = {
  access_token?: string;
  expires_in?: number;
  token_type?: string;
};

const SCOPE = "https://www.googleapis.com/auth/datastore";
const TOKEN_AUDIENCE = "https://oauth2.googleapis.com/token";

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

function loadServiceAccount(expectedProjectId: string): ServiceAccount {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("Credencial administrativa Firebase não configurada.");
  let account: ServiceAccount;
  try {
    account = JSON.parse(raw) as ServiceAccount;
  } catch {
    throw new Error("Credencial administrativa Firebase inválida.");
  }
  if (
    account.project_id !== expectedProjectId ||
    typeof account.client_email !== "string" ||
    !account.client_email.includes("@") ||
    typeof account.private_key !== "string" ||
    !account.private_key.includes("BEGIN PRIVATE KEY")
  ) {
    throw new Error("Credencial administrativa não corresponde ao projeto Firebase.");
  }
  if (account.token_uri && account.token_uri !== TOKEN_AUDIENCE) {
    throw new Error("Endpoint OAuth da credencial não permitido.");
  }
  return account;
}

/**
 * Creates a short-lived Google OAuth access token for Firestore REST.
 * The service-account JSON must be stored only as a server-side secret
 * (for example, a Render environment variable), never in source control.
 */
export function createFirestoreAccessTokenProvider(
  projectId: string,
  fetchImpl: typeof fetch = fetch,
): () => Promise<string> {
  let cachedToken = "";
  let refreshAt = 0;
  let pending: Promise<string> | null = null;

  return async () => {
    if (cachedToken && Date.now() < refreshAt) return cachedToken;
    if (pending) return pending;

    pending = (async () => {
      const account = loadServiceAccount(projectId);
      const now = Math.floor(Date.now() / 1000);
      const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
      const claims = base64url(JSON.stringify({
        iss: account.client_email,
        scope: SCOPE,
        aud: TOKEN_AUDIENCE,
        iat: now,
        exp: now + 3600,
      }));
      const unsigned = header + "." + claims;
      const signer = createSign("RSA-SHA256");
      signer.update(unsigned);
      signer.end();
      const assertion = unsigned + "." + signer.sign(account.private_key as string, "base64url");

      const response = await fetchImpl(TOKEN_AUDIENCE, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
          assertion,
        }).toString(),
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error("Não foi possível obter credencial temporária do Google.");
      }
      const body = await response.json() as TokenResponse;
      if (
        typeof body.access_token !== "string" ||
        !body.access_token ||
        !Number.isFinite(body.expires_in) ||
        (body.expires_in as number) < 60
      ) {
        throw new Error("Resposta OAuth do Google inválida.");
      }
      cachedToken = body.access_token;
      refreshAt = Date.now() + ((body.expires_in as number) - 60) * 1000;
      return cachedToken;
    })();

    try {
      return await pending;
    } finally {
      pending = null;
    }
  };
}
