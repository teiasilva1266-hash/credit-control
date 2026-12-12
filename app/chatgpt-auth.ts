import { env } from "cloudflare:workers";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export type ChatGPTUser = {
  userId: string;
  displayName: string;
  email: string;
  fullName: string | null;
};

type AccessJwk = JsonWebKey & { kid?: string };
type AccessClaims = {
  iss?: string;
  aud?: string | string[];
  sub?: string;
  email?: string;
  name?: string;
  type?: string;
  exp?: number;
  nbf?: number;
};
type AuthRuntimeEnv = {
  CREDIT_CONTROL_AUTH_MODE?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
};

const USER_ID_HEADER = "oai-authenticated-user-id";
const USER_EMAIL_HEADER = "oai-authenticated-user-email";
const USER_FULL_NAME_HEADER = "oai-authenticated-user-full-name";
const USER_FULL_NAME_ENCODING_HEADER = "oai-authenticated-user-full-name-encoding";
const ACCESS_ASSERTION_HEADER = "cf-access-jwt-assertion";
const PERCENT_ENCODED_UTF8 = "percent-encoded-utf-8";
const SIGN_IN_PATH = "/signin-with-chatgpt";
const SIGN_OUT_PATH = "/signout-with-chatgpt";
const CALLBACK_PATH = "/callback";
const JWKS_CACHE_MS = 5 * 60 * 1000;

let accessKeyCache: { issuer: string; expiresAt: number; keys: AccessJwk[] } | undefined;

export async function getChatGPTUser(): Promise<ChatGPTUser | null> {
  const requestHeaders = await headers();
  const mode = (env as unknown as AuthRuntimeEnv).CREDIT_CONTROL_AUTH_MODE ?? "chatgpt-legacy";

  // Keep authentication modes explicit: Access mode must validate its JWT,
  // while the legacy mode keeps the original ChatGPT account ID for its wallet.
  if (mode === "cloudflare-access") {
    const accessAssertion = requestHeaders.get(ACCESS_ASSERTION_HEADER);
    if (!accessAssertion?.trim()) return null;
    return getCloudflareAccessUser(accessAssertion);
  }

  if (mode === "chatgpt-legacy") {
    return getLegacyChatGPTUser(requestHeaders);
  }

  return null;
}

function getLegacyChatGPTUser(requestHeaders: Headers): ChatGPTUser | null {
  const userId = requestHeaders.get(USER_ID_HEADER);
  const email = requestHeaders.get(USER_EMAIL_HEADER);
  if (!userId || !email) return null;

  const encodedFullName = requestHeaders.get(USER_FULL_NAME_HEADER);
  const fullName =
    encodedFullName &&
    requestHeaders.get(USER_FULL_NAME_ENCODING_HEADER) === PERCENT_ENCODED_UTF8
      ? safeDecodeURIComponent(encodedFullName)
      : null;

  return { userId, displayName: fullName ?? email, email, fullName };
}

async function getCloudflareAccessUser(token: string): Promise<ChatGPTUser | null> {
  const runtimeEnv = env as unknown as AuthRuntimeEnv;
  const issuer = normalizeTeamDomain(runtimeEnv.CF_ACCESS_TEAM_DOMAIN);
  const audience = runtimeEnv.CF_ACCESS_AUD?.trim();
  if (!issuer || !audience) return null;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const protectedHeader = decodeJson<{ alg?: string; kid?: string }>(parts[0]);
    const claims = decodeJson<AccessClaims>(parts[1]);
    if (protectedHeader.alg !== "RS256" || !protectedHeader.kid) return null;
    if (claims.iss !== issuer || !claimHasAudience(claims.aud, audience)) return null;

    const now = Math.floor(Date.now() / 1000);
    if (
      claims.type !== "app" ||
      typeof claims.exp !== "number" ||
      !Number.isFinite(claims.exp) ||
      claims.exp <= now ||
      (claims.nbf !== undefined &&
        (typeof claims.nbf !== "number" ||
          !Number.isFinite(claims.nbf) ||
          claims.nbf > now)) ||
      typeof claims.sub !== "string" ||
      !claims.sub.trim() ||
      typeof claims.email !== "string" ||
      !claims.email.trim()
    ) return null;

    const jwk = (await getAccessKeys(issuer)).find(key => key.kid === protectedHeader.kid);
    if (!jwk || jwk.kty !== "RSA") return null;
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(parts[0] + "." + parts[1]),
    );
    if (!valid) return null;

    const fullName = claims.name?.trim() || null;
    return {
      userId: "cloudflare-access:" + claims.sub,
      displayName: fullName ?? claims.email,
      email: claims.email,
      fullName,
    };
  } catch {
    return null;
  }
}

async function getAccessKeys(issuer: string): Promise<AccessJwk[]> {
  if (accessKeyCache?.issuer === issuer && accessKeyCache.expiresAt > Date.now()) {
    return accessKeyCache.keys;
  }
  const response = await fetch(issuer + "/cdn-cgi/access/certs", {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("Could not load Cloudflare Access keys");
  const body = await response.json() as { keys?: AccessJwk[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error("Cloudflare Access did not return signing keys");
  }
  accessKeyCache = { issuer, expiresAt: Date.now() + JWKS_CACHE_MS, keys: body.keys };
  return body.keys;
}

function normalizeTeamDomain(value?: string): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.includes("://") ? value : "https://" + value.trim());
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !url.hostname.endsWith(".cloudflareaccess.com") ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function claimHasAudience(claim: string | string[] | undefined, expected: string): boolean {
  return Array.isArray(claim) ? claim.includes(expected) : claim === expected;
}

function decodeJson<T>(value: string): T {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value))) as T;
}

function decodeBase64Url(value: string): ArrayBuffer {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
}

export async function requireChatGPTUser(returnTo: string): Promise<ChatGPTUser> {
  const user = await getChatGPTUser();
  if (user) return user;
  redirect(chatGPTSignInPath(returnTo));
}

export function chatGPTSignInPath(returnTo: string): string {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  return "/entrar?return_to=" + encodeURIComponent(safeReturnTo);
}

export function isCloudflareAccessMode(): boolean {
  return (env as unknown as AuthRuntimeEnv).CREDIT_CONTROL_AUTH_MODE === "cloudflare-access";
}

export async function chatGPTSignOutPath(returnTo = "/"): Promise<string> {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  if (!isCloudflareAccessMode()) return safeReturnTo;

  // Cloudflare Access requires an absolute returnTo URL, not a relative path.
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (!host || !/^[a-z0-9.-]+(?::\d{1,5})?$/i.test(host)) return "/entrar";
  const origin = "https://" + host;
  const absoluteReturnTo = new URL(safeReturnTo, origin).toString();
  const teamDomain = normalizeTeamDomain((env as unknown as AuthRuntimeEnv).CF_ACCESS_TEAM_DOMAIN);
  if (!teamDomain) return "/entrar";
  // Use the team-domain endpoint to clear the global SSO session,
  // otherwise Access can silently issue a new app token for the same user.
  return teamDomain + "/cdn-cgi/access/logout?returnTo=" + encodeURIComponent(absoluteReturnTo);
}

function safeRelativeReturnPath(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  let url: URL;
  try {
    url = new URL(value, "https://app.local");
  } catch {
    return "/";
  }
  if (url.origin !== "https://app.local" || isReservedAuthPath(url.pathname)) return "/";
  return url.pathname + url.search + url.hash;
}

function isReservedAuthPath(pathname: string): boolean {
  return pathname === SIGN_IN_PATH || pathname === SIGN_OUT_PATH || pathname === CALLBACK_PATH;
}

function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}
