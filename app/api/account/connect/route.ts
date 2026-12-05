import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { accountService, configuredOrigin, sharedAccountsEnabled, stateCookie } from "@/lib/account";

export async function GET(request: Request) {
  const service = accountService();
  const origin = configuredOrigin(process.env.CODEAURA_ORIGIN);
  if (!service || !origin || !sharedAccountsEnabled()) return new Response("Account sign-in is unavailable.", { status: 503 });
  if (new URL(request.url).origin !== origin.origin) return NextResponse.redirect(new URL("/api/account/connect", origin));

  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const url = new URL("/api/codeaura/authorize", service.origin);
  url.search = new URLSearchParams({ state, challenge }).toString();
  const response = NextResponse.redirect(url, { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
  response.cookies.set(stateCookie(), state + "." + verifier, {
    httpOnly: true, sameSite: "lax", secure: origin.protocol === "https:", path: "/", maxAge: 10 * 60,
  });
  return response;
}
