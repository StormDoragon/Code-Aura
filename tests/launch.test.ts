import assert from "node:assert/strict";
import { test } from "node:test";
import type { Metadata } from "next";
import { POST } from "../app/api/analyze/route";
import { GET as shareCard } from "../app/share/card/route";
import { clearVisitorQuota, reserveReview } from "../lib/ai-quota";
import { claudeCharge, claudeEnabled, claudeRequest } from "../lib/claude";
import { nextDailyCount } from "../lib/daily-quota";
import { networkAddress } from "../lib/network";
import { shareMetadata, siteMetadata } from "../lib/preview";
import { encodeSnapshot, snapshotOf } from "../lib/report";
import { makeReport, reviewLocally } from "../lib/review";
import { sharedAccountsEnabled } from "../lib/account";

const files = [{ path: "sort.ts", code: "export const sorted = (names: string[]) => names.toSorted();" }];

function analyze(payload: object, headers: Record<string, string> = {}) {
  return POST(new Request("http://localhost:3000/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(payload),
  }));
}

function claudeReply() {
  return Response.json({
    content: [{ type: "tool_use", id: "toolu_test", name: "submit_review", input: reviewLocally(files) }],
  });
}

test("Claude reservations use the higher price once the prompt bound passes 100,000 tokens", () => {
  const short = "x".repeat(1000);
  assert.equal(claudeCharge(short), (1000 + 8192) * 100 + 1800 * 500);
  const long = "x".repeat(100_000);
  assert.equal(claudeCharge(long), (100_000 + 8192) * 500 + 1800 * 2500);
  const escaped = claudeRequest([{ path: "a.ts", code: "\\".repeat(110_000) }]);
  assert.ok(new TextEncoder().encode(escaped.body).length + 8192 > 100_000);
  assert.equal(escaped.charge, claudeCharge(escaped.body));
  assert.ok(escaped.charge < 10_000_000_000);
});

test("the daily counter resets on the next UTC day and stops at the limit", () => {
  const first = nextDailyCount(undefined, "2026-12-14", 1);
  assert.equal(first.result, "allowed");
  assert.equal(first.stored.count, 1);
  const blocked = nextDailyCount(first.stored, "2026-12-14", 1);
  assert.equal(blocked.result, "daily");
  assert.equal(blocked.stored.count, 1);
  const nextDay = nextDailyCount(blocked.stored, "2026-12-15", 1);
  assert.equal(nextDay.result, "allowed");
  assert.deepEqual(nextDay.stored, { day: "2026-12-15", count: 1 });
  assert.equal(networkAddress("192.0.2.10"), "192.0.2.10");
  assert.equal(networkAddress("192.0.2.10, 198.51.100.4"), null);
  assert.equal(networkAddress("2001:db8::1")?.includes(":"), true);
  assert.equal(networkAddress("not-an-ip"), null);
});

function previewImage(metadata: Metadata) {
  const twitter = metadata.twitter;
  const card = twitter && "card" in twitter ? twitter.card : undefined;
  const images = twitter && "images" in twitter ? twitter.images : undefined;
  const first = Array.isArray(images) ? images[0] : images;
  const image = typeof first === "string" ? first : first && typeof first === "object" && "url" in first ? String(first.url) : undefined;
  const index = metadata.robots && typeof metadata.robots === "object" && "index" in metadata.robots ? metadata.robots.index : undefined;
  return { card, image, index, title: typeof metadata.title === "string" ? metadata.title : undefined };
}

test("preview cards use an absolute https image and omit localhost", () => {
  const site = previewImage(siteMetadata("https://codeaura.example.com"));
  assert.equal(site.card, "summary_large_image");
  assert.equal(site.image, "https://codeaura.example.com/og.png");
  const local = previewImage(siteMetadata("http://localhost:3000"));
  assert.equal(local.image, undefined);
  assert.equal(local.card, "summary");
  assert.equal(previewImage(siteMetadata("https://evil.example.com/codeaura")).image, undefined);

  const report = makeReport(files, reviewLocally(files), "built-in");
  const snapshot = { ...snapshotOf(report), id: encodeSnapshot(snapshotOf(report)) };
  const share = previewImage(shareMetadata(snapshot, "https://codeaura.example.com"));
  assert.equal(share.card, "summary_large_image");
  assert.match(share.image ?? "", /^https:\/\/codeaura\.example\.com\/share\/card\?s=/);
  assert.match(share.title ?? "", /\/100/);
  assert.equal(share.index, false);
});

test("shared accounts and Claude stay off until their switches are set", () => {
  const names = [
    "VIBEBOARD_ORIGIN", "CODEAURA_SERVICE_SECRET", "CODEAURA_ORIGIN", "CODEAURA_SHARED_ACCOUNTS",
    "ANTHROPIC_API_KEY", "CODEAURA_AI_ENABLED",
  ];
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    process.env.VIBEBOARD_ORIGIN = "https://account.example.com";
    process.env.CODEAURA_SERVICE_SECRET = "test-verification-secret-never-used-in-production";
    process.env.CODEAURA_ORIGIN = "https://codeaura.example.com";
    process.env.CODEAURA_SHARED_ACCOUNTS = "0";
    process.env.ANTHROPIC_API_KEY = "synthetic-test-credential";
    process.env.CODEAURA_AI_ENABLED = "0";
    assert.equal(sharedAccountsEnabled(), false);
    assert.equal(claudeEnabled(), false);
    process.env.CODEAURA_AI_ENABLED = "1";
    assert.equal(claudeEnabled(), true);
    delete process.env.ANTHROPIC_API_KEY;
    assert.equal(claudeEnabled(), false);
    process.env.CODEAURA_SHARED_ACCOUNTS = "1";
    assert.equal(sharedAccountsEnabled(), true);
    process.env.CODEAURA_SHARED_ACCOUNTS = "true";
    assert.equal(sharedAccountsEnabled(), false);
  } finally {
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("a local Pro counter allows twenty reviews and a free counter allows three", async () => {
  const names = ["ANTHROPIC_API_KEY", "CODEAURA_RUNTIME", "VIBEBOARD_ORIGIN", "CODEAURA_SERVICE_SECRET", "CODEAURA_TRUSTED_IP_HEADER"];
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  clearVisitorQuota();
  process.env.ANTHROPIC_API_KEY = "synthetic-test-credential";
  delete process.env.CODEAURA_RUNTIME;
  delete process.env.VIBEBOARD_ORIGIN;
  delete process.env.CODEAURA_SERVICE_SECRET;
  delete process.env.CODEAURA_TRUSTED_IP_HEADER;
  try {
    const headers = new Headers();
    for (let review = 0; review < 20; review += 1) {
      assert.equal(await reserveReview(headers, { id: "pro-user", pro: true }, 100), "allowed");
    }
    assert.equal(await reserveReview(headers, { id: "pro-user", pro: true }, 100), "daily");
    for (let review = 0; review < 3; review += 1) {
      assert.equal(await reserveReview(headers, { id: "free-user", pro: false }, 100), "allowed");
    }
    assert.equal(await reserveReview(headers, { id: "free-user", pro: false }, 100), "daily");
    assert.equal(await reserveReview(headers, null, 100), "unavailable");
  } finally {
    clearVisitorQuota();
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("Claude is limited per visitor when the shared account service is off", async (context) => {
  const names = ["ANTHROPIC_API_KEY", "CODEAURA_AI_ENABLED", "CODEAURA_TRUSTED_IP_HEADER", "CODEAURA_RUNTIME", "VIBEBOARD_ORIGIN", "CODEAURA_SERVICE_SECRET", "CODEAURA_SHARED_ACCOUNTS"];
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  clearVisitorQuota();
  for (const name of names) delete process.env[name];
  process.env.ANTHROPIC_API_KEY = "synthetic-test-credential";
  process.env.CODEAURA_AI_ENABLED = "0";
  process.env.CODEAURA_TRUSTED_IP_HEADER = "cf-connecting-ip";
  const calls: string[] = [];
  context.mock.method(globalThis, "fetch", async (url: URL | string) => {
    calls.push(String(url));
    if (String(url) === "https://api.anthropic.com/v1/messages") return claudeReply();
    return new Response(null, { status: 500 });
  });
  const input = { mode: "files", files, reviewer: "ai" as const };
  const headers = { "cf-connecting-ip": "192.0.2.20" };
  try {
    assert.equal((await (await analyze(input, headers)).json()).mode, "built-in");
    process.env.CODEAURA_AI_ENABLED = "1";
    delete process.env.ANTHROPIC_API_KEY;
    assert.match((await (await analyze(input, headers)).json()).notice, /unavailable/);
    process.env.ANTHROPIC_API_KEY = "synthetic-test-credential";
    delete process.env.CODEAURA_TRUSTED_IP_HEADER;
    assert.match((await (await analyze(input, headers)).json()).notice, /unavailable/);
    process.env.CODEAURA_TRUSTED_IP_HEADER = "cf-connecting-ip";
    assert.match((await (await analyze(input, { "cf-connecting-ip": "192.0.2.20, 198.51.100.8" })).json()).notice, /unavailable/);
    assert.equal(calls.length, 0);

    for (let review = 0; review < 3; review += 1) {
      assert.equal((await (await analyze(input, headers)).json()).mode, "claude");
    }
    const blocked = await (await analyze(input, headers)).json();
    assert.equal(blocked.mode, "built-in");
    assert.match(blocked.notice, /today/);
    assert.equal(calls.length, 3);
    assert.equal((await (await analyze(input, { "cf-connecting-ip": "192.0.2.21" })).json()).mode, "claude");

    process.env.CODEAURA_RUNTIME = "cloudflare";
    const closed = await (await analyze(input, { "cf-connecting-ip": "192.0.2.22" })).json();
    assert.equal(closed.mode, "built-in");
    assert.match(closed.notice, /unavailable/);
    assert.equal(calls.filter((url) => url.includes("anthropic.com")).length, 4);

    const unreadable = await analyze({ mode: "files" });
    assert.equal(unreadable.status, 400);
    assert.equal(typeof (await unreadable.json()).error, "string");
    const wrongType = await POST(new Request("http://localhost:3000/api/analyze", { method: "POST", body: "{}" }));
    assert.equal(wrongType.status, 415);
    assert.equal(typeof (await wrongType.json()).error, "string");
  } finally {
    clearVisitorQuota();
    for (const [name, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("a shared score card is a PNG and a broken link is not", async () => {
  const report = makeReport(files, reviewLocally(files), "built-in");
  const encoded = encodeSnapshot(snapshotOf(report));
  const image = await shareCard(new Request("https://codeaura.example.com/share/card?s=" + encoded));
  assert.equal(image.status, 200);
  assert.match(image.headers.get("content-type") ?? "", /image\/png/);
  assert.ok((await image.arrayBuffer()).byteLength > 1000);
  const missing = await shareCard(new Request("https://codeaura.example.com/share/card?s=nope"));
  assert.equal(missing.status, 404);
});
