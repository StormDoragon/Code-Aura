import { createHmac } from "node:crypto";
import { accountService, callAccountService } from "./account";
import { nextDailyCount, utcDay, type QuotaBucket } from "./daily-quota";
import { networkAddress } from "./network";
import { FREE_DAILY_AI_REVIEWS, PRO_DAILY_AI_REVIEWS } from "./source";

const memory = new Map<string, QuotaBucket>();

export function clearVisitorQuota() {
  memory.clear();
}

type QuotaNamespace = {
  idFromName(name: string): unknown;
  get(id: unknown): { take(day: string, limit: number): Promise<"allowed" | "daily"> };
};

function visitorSecret() {
  return process.env.ANTHROPIC_API_KEY?.trim() || process.env.CODEAURA_SERVICE_SECRET?.trim() || "";
}

function visitorKey(identity: string) {
  const secret = visitorSecret();
  if (!secret) return null;
  return createHmac("sha256", secret).update(identity).digest("base64url");
}

function takeMemory(visitor: string, limit: number, day: string) {
  const decision = nextDailyCount(memory.get(visitor), day, limit);
  if (decision.result === "allowed") memory.set(visitor, decision.stored);
  return decision.result;
}

async function takeDurable(visitor: string, limit: number, day: string) {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    const namespace = (env as { AI_QUOTA?: QuotaNamespace }).AI_QUOTA;
    if (!namespace) return "unavailable";
    const result = await namespace.get(namespace.idFromName(visitor)).take(day, limit);
    return result === "allowed" || result === "daily" ? result : "unavailable";
  } catch {
    return "unavailable";
  }
}

export async function reserveReview(
  headers: Headers,
  account: { id: string; pro: boolean } | null,
  charge: number,
) {
  const proxyHeader = process.env.CODEAURA_TRUSTED_IP_HEADER?.trim();
  const ip = proxyHeader ? networkAddress(headers.get(proxyHeader) ?? "") : null;
  const identity = account ? "account:" + account.id : ip ? "network:" + ip : null;
  if (!identity) return "unavailable";

  const service = accountService();
  const dailyLimit = account?.pro ? PRO_DAILY_AI_REVIEWS : FREE_DAILY_AI_REVIEWS;
  if (service) {
    const visitor = createHmac("sha256", service.secret).update(identity).digest("base64url");
    try {
      const { result } = await callAccountService<{ result: "allowed" | "daily" | "monthly" }>({
        action: "reserve", visitor, dailyLimit, charge,
      });
      return result;
    } catch {
      return "unavailable";
    }
  }

  const visitor = visitorKey(identity);
  if (!visitor) return "unavailable";
  const day = utcDay();
  if (process.env.CODEAURA_RUNTIME === "cloudflare") return takeDurable(visitor, dailyLimit, day);
  return takeMemory(visitor, dailyLimit, day);
}
