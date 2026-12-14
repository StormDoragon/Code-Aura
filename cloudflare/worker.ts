// The generated file exists after `opennextjs-cloudflare build`.
import generated from "../.open-next/worker.js";
import { AiQuota } from "./ai-quota";

export { AiQuota };

type FetchHandler = (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;

const entry = generated as { fetch?: FetchHandler } | FetchHandler;
const fetch = typeof entry === "function" ? entry : entry.fetch;

if (!fetch) throw new Error("The OpenNext worker did not export a fetch handler.");

export default { fetch };
