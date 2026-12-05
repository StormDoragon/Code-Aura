import { cookies } from "next/headers";
import { z } from "zod";
import { RequestProblem } from "./request";

export const accountTokenPattern = /^[A-Za-z0-9_-]{43}$/;
const secureCookies = () => configuredOrigin(process.env.CODEAURA_ORIGIN)?.protocol === "https:";
export const sessionCookie = () => (secureCookies() ? "__Host-" : "") + "codeaura-vibeboard";
export const stateCookie = () => (secureCookies() ? "__Host-" : "") + "codeaura-vibe-state";

export function configuredOrigin(value: string | undefined) {
  const url = URL.parse(value ?? "");
  if (!url || url.href !== url.origin + "/") return null;
  return url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost") ? url : null;
}

export function accountService() {
  const origin = configuredOrigin(process.env.VIBEBOARD_ORIGIN);
  const secret = process.env.CODEAURA_SERVICE_SECRET?.trim();
  return origin && secret && secret.length >= 32 ? { origin, secret } : null;
}

export function sharedAccountsEnabled() {
  return Boolean(accountService() && configuredOrigin(process.env.CODEAURA_ORIGIN) && process.env.CODEAURA_SHARED_ACCOUNTS === "1");
}

export async function callAccountService<T>(body: Record<string, string | number>): Promise<T> {
  const service = accountService();
  if (!service) throw new RequestProblem("The account service is unavailable.", 503);
  const response = await fetch(new URL("/api/codeaura", service.origin), {
    method: "POST",
    headers: { authorization: "Bearer " + service.secret, "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(5000),
  });
  const messages: Record<number, string> = {
    401: "Sign in to CodeAura to continue.",
    403: "This action requires CodeAura Pro.",
    404: "This saved review isn’t available.",
  };
  if (!response.ok) throw new RequestProblem(messages[response.status] ?? "The account service is unavailable. Try again shortly.", response.status);
  return await response.json() as T;
}

const accountShape = z.object({ id: z.string().min(1), pro: z.boolean(), billing: z.boolean() });

export async function currentAccount() {
  if (!sharedAccountsEnabled()) return null;
  const token = (await cookies()).get(sessionCookie())?.value;
  if (!token || !accountTokenPattern.test(token)) return null;
  try {
    const account = accountShape.parse(await callAccountService({ action: "session", token }));
    return { ...account, token };
  } catch {
    return null;
  }
}
