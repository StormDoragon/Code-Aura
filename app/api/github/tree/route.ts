import { browseRepository } from "@/lib/github";
import { currentAccount, sharedAccountsEnabled } from "@/lib/account";
import { githubToken } from "@/lib/github-session";
import { problemResponse, RequestProblem } from "@/lib/request";
import { parseRepository, reviewLimits } from "@/lib/source";

export async function GET(request: Request) {
  try {
    const input = new URL(request.url).searchParams.get("repository") ?? "";
    const repository = parseRepository(input);
    if (!repository) throw new RequestProblem("Enter a GitHub URL or an owner/repository name.");

    const account = await currentAccount();
    const token = !sharedAccountsEnabled() || account?.pro ? await githubToken(account?.id) : null;
    return Response.json(await browseRepository(repository, token, account?.pro ? reviewLimits.pro : reviewLimits.free), {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) {
    return problemResponse(error);
  }
}
