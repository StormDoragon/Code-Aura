import { DurableObject } from "cloudflare:workers";
import { nextDailyCount, type QuotaBucket } from "../lib/daily-quota";

export class AiQuota extends DurableObject {
  async take(day: string, limit: number): Promise<"allowed" | "daily"> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(limit) || limit < 1 || limit > 20) return "daily";
    const stored = await this.ctx.storage.get<QuotaBucket>("bucket");
    const decision = nextDailyCount(stored, day, limit);
    if (decision.result === "allowed") await this.ctx.storage.put("bucket", decision.stored);
    return decision.result;
  }
}
