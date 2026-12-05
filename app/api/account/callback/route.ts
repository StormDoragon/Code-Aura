import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { accountTokenPattern, callAccountService, configuredOrigin, sessionCookie, sharedAccountsEnabled, stateCookie } from "@/lib/account";
import { githubSessionCookie } from "@/lib/github-session";

export async function GET(request: Request) {
  const origin = configuredOrigin(process.env.CODEAURA_ORIGIN);
  if (!origin || !sharedAccountsEnabled()) return new Response("Account sign-in is unavailable.", { status: 503 });
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code") ?? "";
  const [state, verifier] = ((await cookies()).get(stateCookie())?.value ?? ".").split(".");
  const secure = origin.protocol === "https:";

  const redirect = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin), { headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
    response.cookies.set(stateCookie(), "", { path: "/", secure, maxAge: 0 });
    return response;
  };

  if (!accountTokenPattern.test(code) || !accountTokenPattern.test(state) || !verifier || state !== searchParams.get("state")) {
    return redirect("/account?error=signin");
  }
  try {
    const { token } = await callAccountService<{ token: string }>({ action: "exchange", code, verifier });
    if (!accountTokenPattern.test(token)) return redirect("/account?error=signin");
    const response = redirect("/account");
    response.cookies.delete(githubSessionCookie);
    response.cookies.set(sessionCookie(), token, {
      httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 7 * 24 * 60 * 60,
    });
    return response;
  } catch {
    return redirect("/account?error=signin");
  }
}
