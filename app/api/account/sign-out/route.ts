import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { accountTokenPattern, callAccountService, configuredOrigin, sessionCookie } from "@/lib/account";
import { githubSessionCookie } from "@/lib/github-session";

export async function POST(request: Request) {
  const origin = configuredOrigin(process.env.CODEAURA_ORIGIN);
  if (!origin || request.headers.get("origin") !== origin.origin) return new Response("Open CodeAura to sign out.", { status: 403 });
  const token = (await cookies()).get(sessionCookie())?.value ?? "";
  const response = NextResponse.redirect(new URL("/account", origin), 303);
  response.headers.set("cache-control", "no-store");
  response.cookies.set(sessionCookie(), "", { path: "/", secure: origin.protocol === "https:", maxAge: 0 });
  response.cookies.delete(githubSessionCookie);
  if (accountTokenPattern.test(token)) {
    await callAccountService({ action: "signOut", token }).catch(() => null);
  }
  return response;
}
