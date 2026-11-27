/**
 * Demo-only auth helpers for sign-in / sign-up UI.
 * TODO: Replace with real auth (or keep wallet-only identity) when ready.
 */

export const CP_AUTH_KEY = "cp-auth";

export type DummyAuthSession = {
  email: string;
  name?: string;
  signedInAt: string;
};

export function setDummyAuthSession(session: DummyAuthSession): void {
  try {
    localStorage.setItem(CP_AUTH_KEY, JSON.stringify(session));
  } catch {
    /* ignore */
  }
}

export function clearDummyAuthSession(): void {
  try {
    localStorage.removeItem(CP_AUTH_KEY);
  } catch {
    /* ignore */
  }
}

export function getDummyAuthSession(): DummyAuthSession | null {
  try {
    const raw = localStorage.getItem(CP_AUTH_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DummyAuthSession;
  } catch {
    return null;
  }
}
