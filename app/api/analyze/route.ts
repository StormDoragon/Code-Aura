import { z } from "zod";
import { callAccountService, currentAccount, sharedAccountsEnabled } from "@/lib/account";
import { reserveReview } from "@/lib/ai-quota";
import { openAIEnabled, openAIRequest, reviewWithOpenAI } from "@/lib/openai";
import { readRepositoryFiles } from "@/lib/github";
import { githubToken } from "@/lib/github-session";
import { problemResponse, readJson, RequestProblem } from "@/lib/request";
import { makeReport, reviewLocally } from "@/lib/review";
import { encodeSnapshot, snapshotOf, type ReviewReport } from "@/lib/report";
import { isSafePath, isSupportedFile, parseRepository, reviewLimits, sourceProblem } from "@/lib/source";

export const maxDuration = 60;
const responseOptions = { headers: { "cache-control": "private, no-store" } };

const options = {
  reviewer: z.enum(["built-in", "ai"]).optional(),
  save: z.boolean().optional(),
};
const inputShape = z.discriminatedUnion("mode", [
  z.object({
    ...options,
    mode: z.literal("files"),
    files: z.array(z.object({ path: z.string().max(260), code: z.string() })).min(1).max(reviewLimits.pro.files),
  }),
  z.object({
    ...options,
    mode: z.literal("github"),
    repository: z.string().max(170),
    files: z.array(z.object({
      path: z.string().refine((path) => isSafePath(path) && isSupportedFile(path)),
      sha: z.string().regex(/^[a-f0-9]{40}$/),
    })).min(1).max(reviewLimits.pro.files),
  }),
]);

export async function POST(request: Request) {
  try {
    const account = await currentAccount();
    const limits = account?.pro ? reviewLimits.pro : reviewLimits.free;
    const parsed = inputShape.safeParse(await readJson(request, limits.requestBytes));
    if (!parsed.success || parsed.data.files.length > limits.files) {
      throw new RequestProblem("Choose between 1 and " + limits.files + " valid source files.");
    }
    const input = parsed.data;
    let files;
    if (input.mode === "github") {
      const repository = parseRepository(input.repository);
      if (!repository) throw new RequestProblem("Enter a GitHub URL or an owner/repository name.");
      const token = !sharedAccountsEnabled() || account?.pro ? await githubToken(account?.id) : null;
      files = await readRepositoryFiles(repository, input.files, token, limits);
    } else {
      files = input.files;
    }

    const issue = sourceProblem(files, limits);
    if (issue) throw new RequestProblem(issue);

    let notice: string | undefined;
    let report: ReviewReport | undefined;
    if (input.reviewer === "ai") {
      if (openAIEnabled()) {
        const { body, charge } = openAIRequest(files);
        const reservation = await reserveReview(request.headers, account, charge);
        if (reservation === "allowed") {
          try {
            report = makeReport(files, await reviewWithOpenAI(files, body), "openai");
          } catch {
            notice = "OpenAI couldn’t finish this review. Your built-in report is ready.";
          }
        } else if (reservation === "daily") {
          notice = "You’ve used today’s AI reviews. They reset at midnight UTC. Your built-in report is ready.";
        } else if (reservation === "monthly") {
          notice = "AI reviews have reached this month’s budget. Your built-in report is ready.";
        }
      }
      if (!report && !notice) notice = "AI reviews are temporarily unavailable. Your built-in report is ready.";
    }

    report ??= makeReport(files, reviewLocally(files), "built-in", notice);
    if (input.save && account?.pro) {
      const saved = {
        ...report,
        suggestions: report.suggestions.map((suggestion) => ({ ...suggestion, before: null, after: null })),
      };
      try {
        await callAccountService({
          action: "save", token: account.token, id: report.id,
          snapshot: encodeSnapshot(snapshotOf(report)), report: JSON.stringify(saved),
        });
      } catch {
        report.notice = [report.notice, "Your report is ready in this tab. We couldn’t save it to your account."].filter(Boolean).join(" ");
      }
    }
    return Response.json(report, responseOptions);
  } catch (error) {
    return problemResponse(error);
  }
}
