/**
 * Firebase Authentication adapter for Node.js server routes.
 *
 * Verifies an ID token through Firebase Identity Toolkit's accounts:lookup
 * endpoint. The web API key is an identifier, not a service-account secret.
 * Fail closed when configuration, token, network, or response is invalid.
 */
export type FirebaseUser = {
  userId: string;
  email: string;
  displayName: string;
};

type LookupResponse = {
  users?: Array<{
    localId?: string;
    email?: string;
    displayName?: string;
    emailVerified?: boolean;
    disabled?: boolean;
  }>;
};

export async function getFirebaseUser(request: Request): Promise<FirebaseUser | null> {
  const apiKey = process.env.FIREBASE_WEB_API_KEY?.trim();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (!apiKey || !projectId) return null;

  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer\s+([A-Za-z0-9._~-]+)$/i);
  const idToken = match?.[1];
  if (!idToken || idToken.length > 8192) return null;

  try {
    const response = await fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(apiKey),
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
      },
    );
    if (!response.ok) return null;

    const body = await response.json() as LookupResponse;
    const user = body.users?.[0];
    if (
      !user ||
      typeof user.localId !== "string" ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(user.localId) ||
      typeof user.email !== "string" ||
      !user.email.trim() ||
      user.disabled === true
    ) return null;

    return {
      userId: user.localId,
      email: user.email,
      displayName: user.displayName?.trim() || user.email,
    };
  } catch {
    return null;
  }
}
