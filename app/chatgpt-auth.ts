import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { isExpectedBasicAuthorization } from '../lib/basic-auth';

export type ChatGPTUser = {
  userId: string;
  displayName: string;
  email: string;
  fullName: string | null;
};

/** Compatibility name retained so the V48 UI keeps calling the same helper. */
export async function getChatGPTUser(): Promise<ChatGPTUser | null> {
  const requestHeaders = await headers();
  if (!isExpectedBasicAuthorization(requestHeaders.get('authorization'))) return null;
  const email = process.env.CC_OWNER_EMAIL?.trim() || process.env.CC_BASIC_AUTH_USER || 'proprietario@credit-control.local';
  const displayName = process.env.CC_OWNER_DISPLAY_NAME?.trim() || email;
  return {
    userId: process.env.CC_OWNER_ID?.trim() || 'credit-control-owner-v48',
    displayName,
    email,
    fullName: displayName,
  };
}

export async function requireChatGPTUser(returnTo: string): Promise<ChatGPTUser> {
  const user = await getChatGPTUser();
  if (user) return user;
  redirect('/entrar?return_to=' + encodeURIComponent(returnTo.startsWith('/') ? returnTo : '/'));
}

export function chatGPTSignInPath(returnTo: string): string {
  return '/entrar?return_to=' + encodeURIComponent(returnTo.startsWith('/') ? returnTo : '/');
}

export function chatGPTSignOutPath(returnTo = '/'): string {
  // HTTP Basic credentials are controlled by the browser, not by an app logout route.
  return '/entrar?return_to=' + encodeURIComponent(returnTo.startsWith('/') ? returnTo : '/');
}
