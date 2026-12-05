import { NextResponse } from "next/server";
import { z } from "zod";
import { callAccountService, configuredOrigin, currentAccount } from "@/lib/account";

export async function POST(request: Request) {
  const origin = configuredOrigin(process.env.CODEAURA_ORIGIN);
  if (!origin || request.headers.get("origin") !== origin.origin) return new Response("Open CodeAura to remove a report.", { status: 403 });
  const account = await currentAccount();
  if (!account) return NextResponse.redirect(new URL("/account", origin), 303);
  const parsed = z.uuid().safeParse((await request.formData().catch(() => null))?.get("id"));
  if (!parsed.success) return NextResponse.redirect(new URL("/history?removed=failed", origin), 303);
  const removed = await callAccountService({ action: "delete", token: account.token, id: parsed.data }).catch(() => null);
  return NextResponse.redirect(new URL(removed ? "/history?removed=1" : "/history?removed=failed", origin), 303);
}
