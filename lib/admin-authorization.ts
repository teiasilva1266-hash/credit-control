import type { FirebaseUser } from "../app/firebase-auth";

/**
 * Administrative access is granted only to the Firebase UID configured on the
 * server. Never accept an administrator flag or UID supplied by the browser.
 */
export function isConfiguredAdmin(user: FirebaseUser | null, configuredUid = process.env.CREDIT_CONTROL_ADMIN_UID): boolean {
  const expected = String(configuredUid ?? "").trim();
  return Boolean(user && expected && user.userId === expected);
}
