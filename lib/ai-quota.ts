import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { accountService, callAccountService } from "./account";
import { FREE_DAILY_AI_REVIEWS, PRO_DAILY_AI_REVIEWS } from "./source";

export async function reserveReview(
  headers: Headers,
  account: { id: string; pro: boolean } | null,
  charge: number,
) {
  const service = accountService();
  const proxyHeader = process.env.CODEAURA_TRUSTED_IP_HEADER;
  const ip = proxyHeader ? headers.get(proxyHeader)?.trim() ?? "" : "";
  const version = isIP(ip);
  const network = version === 6 ? new URL("http://[" + ip + "]").hostname : version === 4 ? ip : null;
  const identity = account ? "account:" + account.id : network ? "network:" + network : null;
  if (!service || !identity) return "unavailable";

  const visitor = createHmac("sha256", service.secret).update(identity).digest("base64url");
  const dailyLimit = account?.pro ? PRO_DAILY_AI_REVIEWS : FREE_DAILY_AI_REVIEWS;
  try {
    const { result } = await callAccountService<{ result: "allowed" | "daily" | "monthly" }>({
      action: "reserve", visitor, dailyLimit, charge,
    });
    return result;
  } catch {
    return "unavailable";
  }
}
