import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import { z } from "zod";
import { readJson, RequestProblem } from "./request";
import { isSafePath, isSupportedFile, MAX_UPLOAD_CANDIDATES, type RepositoryFile, type RepositoryTree, type ReviewLimits, type SourceFile } from "./source";

const repositoryShape = z.object({ full_name: z.string(), default_branch: z.string() });
const treeShape = z.object({
  truncated: z.boolean(),
  tree: z.array(z.object({
    type: z.string(),
    mode: z.string().optional(),
    path: z.string(),
    sha: z.string(),
    size: z.number().optional(),
  })),
});
const blobShape = z.object({ size: z.number(), encoding: z.literal("base64"), content: z.string() });
const generatedFolders = new Set(["node_modules", "dist", "build", "vendor", "target", ".next", ".venv", "coverage"]);
const maxListedFiles = 1_500;

async function githubRequest(path: string, token: string | null, limit: number) {
  const headers = {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "CodeAura",
  };

  const get = (auth: string | null) =>
    fetch("https://api.github.com" + path, {
      headers: auth ? { ...headers, authorization: "Bearer " + auth } : headers,
      next: { revalidate: 0 },
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });

  let response: Response;
  try {
    response = await get(token);
    if (token && [401, 403, 404].includes(response.status)) response = await get(null);
  } catch (error) {
    console.warn("GitHub request failed", error instanceof Error ? error.name : "UnknownError");
    throw new RequestProblem("GitHub did not respond. Try again in a moment.", 502);
  }

  if (response.status === 404) {
    throw new RequestProblem("This repository or file could not be found. Check the URL or connect a GitHub account with access.", 404);
  }
  if (response.status === 429 || response.headers.get("x-ratelimit-remaining") === "0" && !response.ok) {
    throw new RequestProblem("GitHub’s request limit was reached. Try again later or connect GitHub.", 429);
  }
  if (!response.ok) {
    throw new RequestProblem("GitHub could not return these files. Check your repository access and try again.", 502);
  }

  try {
    return await readJson(response, limit);
  } catch (error) {
    if (error instanceof RequestProblem && error.status === 413) {
      throw new RequestProblem("The GitHub response exceeds the size limit for this review.", 413);
    }
    throw new RequestProblem("GitHub returned an unreadable response.", 502);
  }
}

async function browseGitHubApi(repository: string, token: string | null, limits: ReviewLimits): Promise<RepositoryTree> {
  const base = "/repos/" + repository;
  const repo = repositoryShape.parse(await githubRequest(base, token, 64 * 1024));
  const revision = encodeURIComponent(repo.default_branch);
  const { tree, truncated } = treeShape.parse(await githubRequest(base + "/git/trees/" + revision + "?recursive=1", token, 10 * 1024 * 1024));

  const files: RepositoryFile[] = [];
  for (const file of tree) {
    if (
      file.type !== "blob" ||
      file.mode === "120000" ||
      !file.size ||
      file.size > limits.fileBytes ||
      !isSafePath(file.path) ||
      !isSupportedFile(file.path) ||
      file.path.split("/").some((part) => generatedFolders.has(part))
    ) continue;

    files.push({ path: file.path, sha: file.sha, size: file.size });
  }

  files.sort((a, b) => a.path.localeCompare(b.path));
  return {
    repository: repo.full_name,
    branch: repo.default_branch,
    files: files.slice(0, maxListedFiles),
    truncated: truncated || files.length > maxListedFiles,
  };
}

function changedSelection() {
  return new RequestProblem("The GitHub file selection changed. Browse the repository again and choose the files to review.", 409);
}

async function readGitHubApiFiles(
  repository: string,
  files: Pick<RepositoryFile, "path" | "sha">[],
  token: string | null,
  limits: ReviewLimits,
): Promise<SourceFile[]> {
  const tree = await browseGitHubApi(repository, token, limits);
  const visibleFiles = new Map(tree.files.map((file) => [file.path, file.sha]));
  if (files.some(({ path, sha }) => visibleFiles.get(path) !== sha)) {
    throw changedSelection();
  }

  return Promise.all(files.map(async ({ path, sha }) => {
    const response = await githubRequest("/repos/" + repository + "/git/blobs/" + sha, token, limits.fileBytes * 2);
    const blob = blobShape.parse(response);

    if (blob.size > limits.fileBytes) {
      throw new RequestProblem("“" + path + "” is over the per-file size limit.", 413);
    }

    try {
      const code = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.from(blob.content, "base64"));
      return { path, code };
    } catch {
      throw new RequestProblem("“" + path + "” must be UTF-8 text.");
    }
  }));
}

async function publicArchive(repository: string, limits: ReviewLimits) {
  const response = await fetch("https://codeload.github.com/" + repository + "/zip/HEAD", {
    headers: { "user-agent": "CodeAura" },
    redirect: "manual",
    signal: AbortSignal.timeout(12_000),
    next: { revalidate: 0 },
  });
  if (!response.ok || !response.body) throw new Error("Public archive unavailable.");
  if (Number(response.headers.get("content-length")) > limits.archiveBytes) {
    await response.body.cancel();
    throw new Error("Public archive exceeds the upload limit.");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limits.archiveBytes) {
        await reader.cancel();
        throw new Error("Public archive exceeds the upload limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const relative = (path: string) => path.slice(path.indexOf("/") + 1);
  let selected = 0;
  let truncated = false;
  const entries = unzipSync(Buffer.concat(chunks, bytes), {
    filter({ name, originalSize }) {
      const path = relative(name);
      if (!originalSize || originalSize > limits.fileBytes || !isSafePath(path) || !isSupportedFile(path) ||
        path.split("/").some((part) => generatedFolders.has(part))) return false;
      if (selected >= MAX_UPLOAD_CANDIDATES) {
        truncated = true;
        return false;
      }
      selected += 1;
      return true;
    },
  });
  const files = new Map<string, RepositoryFile & { code: string }>();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  for (const [name, data] of Object.entries(entries)) {
    if (data.byteLength > limits.fileBytes) continue;
    try {
      const path = relative(name);
      const code = decoder.decode(data);
      if (code.includes(String.fromCharCode(0))) continue;
      const sha = createHash("sha1").update("blob " + data.byteLength + String.fromCharCode(0)).update(data).digest("hex");
      files.set(path, { path, sha, size: data.byteLength, code });
    } catch {
      // Archive entries can have a source extension and still contain binary data.
    }
  }
  return { files, truncated };
}

async function withPublicArchive<T>(
  api: () => Promise<T>,
  repository: string,
  limits: ReviewLimits,
  fallback: (archive: Awaited<ReturnType<typeof publicArchive>>) => T,
): Promise<T> {
  try {
    return await api();
  } catch (error) {
    if (!(error instanceof RequestProblem) || error.status !== 429) throw error;
    const archive = await publicArchive(repository, limits).catch(() => null);
    if (!archive) throw error;
    return fallback(archive);
  }
}

export function browseRepository(repository: string, token: string | null, limits: ReviewLimits): Promise<RepositoryTree> {
  return withPublicArchive(() => browseGitHubApi(repository, token, limits), repository, limits, ({ files, truncated }) => ({
    repository,
    branch: "Default branch",
    truncated,
    files: Array.from(files.values(), ({ path, sha, size }) => ({ path, sha, size })).sort((a, b) => a.path.localeCompare(b.path)),
  }));
}

export function readRepositoryFiles(
  repository: string,
  files: Pick<RepositoryFile, "path" | "sha">[],
  token: string | null,
  limits: ReviewLimits,
): Promise<SourceFile[]> {
  return withPublicArchive(() => readGitHubApiFiles(repository, files, token, limits), repository, limits, (archive) =>
    files.map(({ path, sha }) => {
      const file = archive.files.get(path);
      if (!file || file.sha !== sha) throw changedSelection();
      return { path, code: file.code };
    }),
  );
}
