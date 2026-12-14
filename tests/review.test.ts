import assert from "node:assert/strict";
import { test } from "node:test";
import { zipSync, strToU8 } from "fflate";
import { POST } from "../app/api/analyze/route";
import { browseRepository, readRepositoryFiles } from "../lib/github";
import { auraScore, decodeSnapshot, encodeSnapshot, snapshotOf } from "../lib/report";
import { makeReport, reviewLocally } from "../lib/review";
import { parseRepository, reviewLimits, sourceProblem } from "../lib/source";

const files = [{ path: "sort.ts", code: "export const sorted = (names: string[]) => names.toSorted();" }];

function analyze(payload: object, headers: Record<string, string> = {}) {
  return POST(new Request("http://localhost:3000/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(payload),
  }));
}

test("built-in reviews return a stable, shareable score without exposing the file", async () => {
  const response = await analyze({ mode: "files", files });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const report = await response.json();
  assert.equal(report.mode, "built-in");
  assert.deepEqual(report.scores, reviewLocally(files).scores);
  const snapshot = snapshotOf(report);
  const share = encodeSnapshot(snapshot);
  const decoded = decodeSnapshot(share);
  assert.ok(decoded);
  assert.equal(auraScore(decoded.scores), auraScore(snapshot.scores));
  assert.equal(decoded.fileCount, 1);
  assert.deepEqual(decoded.languages, ["ts"]);
  assert.doesNotMatch(atob(share.replaceAll("-", "+").replaceAll("_", "/")), /sort\.ts|names\.toSorted/);
  assert.equal(decodeSnapshot("malformed"), null);
});

test("review limits apply to UTF-8 bytes and older snapshots keep working", async () => {
  const picks = Array.from({ length: reviewLimits.pro.files }, (_, index) => ({ path: index + ".ts", code: "export {};" }));
  assert.equal((await analyze({ mode: "files", files: picks })).status, 400);
  assert.equal(sourceProblem(picks, reviewLimits.pro), undefined);
  assert.match(sourceProblem([{ path: "text.txt", code: "é".repeat(24 * 1024) }]) ?? "", /per-file limit/);
  const report = makeReport(picks, reviewLocally(picks), "built-in");
  assert.equal(decodeSnapshot(encodeSnapshot(snapshotOf(report)))?.fileCount, reviewLimits.pro.files);
  assert.equal(parseRepository("https://github.com/StormDoragon/Code-Aura.git"), "StormDoragon/Code-Aura");
  assert.equal(parseRepository("https://github.com.example.com/StormDoragon/Code-Aura"), null);
  assert.equal(parseRepository("https://other@github.com/StormDoragon/Code-Aura"), null);
});

test("GitHub rate limits fall back to a bounded public archive", async (context) => {
  const archive = zipSync({
    "demo-HEAD/src/demo.ts": strToU8("export const example = true;"),
    "demo-HEAD/node_modules/generated.ts": strToU8("export {};"),
    "demo-HEAD/src/binary.ts": new Uint8Array([0, 1, 0]),
  });
  context.mock.method(globalThis, "fetch", (url: string) => {
    if (url.startsWith("https://api.github.com/")) return new Response(null, { status: 429 });
    assert.equal(url, "https://codeload.github.com/example/demo/zip/HEAD");
    return new Response(Buffer.from(archive), { status: 200 });
  });
  const listed = await browseRepository("example/demo", null, reviewLimits.free);
  assert.deepEqual(listed.files.map(({ path }) => path), ["src/demo.ts"]);
  assert.deepEqual(await readRepositoryFiles("example/demo", listed.files, null, reviewLimits.free), [
    { path: "src/demo.ts", code: "export const example = true;" },
  ]);
  await assert.rejects(
    readRepositoryFiles("example/demo", [{ ...listed.files[0], sha: "0".repeat(40) }], null, reviewLimits.free),
    /file selection changed/,
  );
});

test("AI reviews require explicit selection and a successful quota reservation", async (context) => {
  const env = {
    VIBEBOARD_ORIGIN: "https://account.example.com",
    CODEAURA_SERVICE_SECRET: "test-verification-secret-never-used-in-production",
    ANTHROPIC_API_KEY: "synthetic-test-credential",
    CODEAURA_TRUSTED_IP_HEADER: "cf-connecting-ip",
    CODEAURA_AI_ENABLED: "1",
  };
  const original = Object.fromEntries(Object.keys(env).map((name) => [name, process.env[name]]));
  Object.assign(process.env, env);
  context.after(() => {
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  const requests: string[] = [];
  let outcome: "daily" | "monthly" | "allowed" | "failed" = "daily";
  context.mock.method(globalThis, "fetch", async (url: URL | string, options: RequestInit) => {
    requests.push(String(url));
    if (String(url).startsWith(env.VIBEBOARD_ORIGIN)) {
      const reservation = JSON.parse(String(options.body));
      assert.equal(reservation.dailyLimit, 3);
      assert.match(reservation.visitor, /^[A-Za-z0-9_-]{43}$/);
      assert.ok(reservation.charge > 0 && reservation.charge < 10_000_000_000);
      assert.equal(Number.isInteger(reservation.charge), true);
      return outcome === "failed" ? new Response(null, { status: 503 }) : Response.json({ result: outcome });
    }
    assert.equal(String(url), "https://api.anthropic.com/v1/messages");
    const headers = new Headers(options.headers);
    assert.equal(headers.get("x-api-key"), env.ANTHROPIC_API_KEY);
    assert.equal(headers.get("anthropic-version"), "2023-06-01");
    const body = JSON.parse(String(options.body));
    assert.equal(body.model, "claude-haiku-5-5");
    assert.equal(body.tool_choice.name, "submit_review");
    assert.doesNotMatch(String(options.body), /synthetic-test-credential/);
    return Response.json({
      content: [{ type: "tool_use", id: "toolu_test", name: "submit_review", input: reviewLocally(files) }],
    });
  });
  const headers = { "cf-connecting-ip": "192.0.2.1" };
  const input = { mode: "files", files };

  assert.equal((await (await analyze(input, headers)).json()).mode, "built-in");
  assert.equal((await (await analyze({ ...input, reviewer: "ai" })).json()).mode, "built-in");
  assert.equal(requests.length, 0);

  for (const [status, notice] of [["daily", /today/], ["monthly", /budget/], ["failed", /unavailable/]] as const) {
    outcome = status;
    const report = await (await analyze({ ...input, reviewer: "ai" }, headers)).json();
    assert.equal(report.mode, "built-in");
    assert.match(report.notice, notice);
  }
  assert.equal(requests.filter((url) => url.includes("anthropic.com")).length, 0);

  outcome = "allowed";
  const report = await (await analyze({ ...input, reviewer: "ai" }, headers)).json();
  assert.equal(report.mode, "claude");
  assert.equal(requests.at(-1), "https://api.anthropic.com/v1/messages");
});
