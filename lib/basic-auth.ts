/** Shared HTTP Basic authentication helper. Keep credentials in Render env vars. */
function base64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function expectedBasicAuthorization(): string | null {
  const username = process.env.CC_BASIC_AUTH_USER;
  const password = process.env.CC_BASIC_AUTH_PASSWORD;
  if (!username || !password) return null;
  return `Basic ${base64Utf8(`${username}:${password}`)}`;
}

export function isExpectedBasicAuthorization(value: string | null): boolean {
  const expected = expectedBasicAuthorization();
  return !!expected && !!value && value.length === expected.length && value === expected;
}
