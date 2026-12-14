# CodeAura

CodeAura reviews how code reads. It scores cleanliness, naming, comments, and flow, then points out where a small change could make the intent clearer.

The public site uses the built-in reviewer. Claude reviews and shared VibeBoard accounts stay off until you turn them on. Nothing here calls a paid API unless both `ANTHROPIC_API_KEY` and `CODEAURA_AI_ENABLED=1` are set.

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) and analyze the preloaded sample, paste your own code, upload files or a ZIP, or browse a public GitHub repository. The workspace accepts up to eight files, 24 KB per file, and 64 KB of source per review. ZIP uploads can be up to 8 MB.

Copy `.env.example` to `.env.local` when you want to try optional features. Restart after changing it.

## Put it on the internet

CodeAura is a Next.js app with a small review service, so it deploys as a [Cloudflare Worker](https://developers.cloudflare.com/workers/). Cloudflare Pages is aimed at sites made of static files. A Worker serves the pages and runs the review in one place.

The free Workers plan stops a request after about 10 milliseconds of computing. Drawing a page and reading code takes longer than that, so the live site needs the [Workers Paid plan](https://developers.cloudflare.com/workers/platform/pricing/) (the $5 plan). Time spent waiting on Claude does not count toward that limit.

Images are served as files. The site does not use Cloudflare’s paid image optimizer.

1. Create a Cloudflare account and choose the Workers Paid plan.
2. Install Node.js 22 or newer.
3. In this folder, run `npx wrangler login` and approve the browser prompt.
4. Open `wrangler.jsonc`. Inside `vars`, add your public address, including `https://` and with no slash at the end:

   ```jsonc
   "CODEAURA_ORIGIN": "https://codeaura.example.com"
   ```

5. Run `npm run deploy`.
6. In the Cloudflare dashboard, open **Workers & Pages**, choose **codeaura**, then **Settings**, then **Domains & Routes**, and add your domain. Until that domain is attached, the site is also on a `workers.dev` address shown at the end of the deploy. `CODEAURA_ORIGIN` must be the address people actually open.
7. Leave Claude and shared accounts off. The built-in reviewer is the whole product until you opt in below.

Deploy creates a small counter named `AiQuota`. Leave it in place. Deleting it would reset the daily AI limits.

`npm run deploy` publishes whatever is in `wrangler.jsonc`. A value you change only in the dashboard for `CODEAURA_AI_ENABLED`, `CODEAURA_SHARED_ACCOUNTS`, `CODEAURA_ORIGIN`, `CODEAURA_RUNTIME`, or `CODEAURA_TRUSTED_IP_HEADER` is replaced on the next deploy. Change those in `wrangler.jsonc`. Secrets, set with `npx wrangler secret put`, stay put across deploys.

To preview the Worker on your computer before a deploy:

```sh
cp .env.example .dev.vars
npm run preview
```

`.dev.vars` and `.env.local` stay on your machine. Do not commit them.

## What the report includes

- Four category scores and a weighted Overall Aura. Cleanliness and flow each contribute 30%, naming contributes 25%, and comments contribute 15%.
- Specific feedback with file and line references where available. Short before-and-after examples appear when the reviewer can suggest a small rewrite.
- A public score link with sharing for X and LinkedIn. The link contains scores, the review date, file count, and languages. Source code, file names, and feedback stay in the detailed report. The X card needs `CODEAURA_ORIGIN` to be the live `https://` address, or the preview image has nowhere public to load from.
- Recent score history in the current browser. The current tab can reopen its detailed report after a refresh. Pro can also save reviews to its shared account once that service is on.

TypeScript, JavaScript, Python, Go, and Rust have syntax highlighting, along with JSON, CSS, HTML, and Markdown. GitHub browsing uses the default branch and lets you filter the file list by folder before choosing what to review.

## Environment variables

Every variable the app reads is listed here and in `.env.example`. Empty means off.

| Variable | What it does | Safe value |
| --- | --- | --- |
| `CODEAURA_ORIGIN` | Public address of this site. Used for sign-in redirects, GitHub’s callback, and the X preview card. | `http://localhost:3000` locally. Your `https://` address when live. |
| `CODEAURA_RUNTIME` | Where the daily AI counter lives. | Unset locally (this one process). `cloudflare` in `wrangler.jsonc`, which uses the `AiQuota` counter. |
| `VIBEBOARD_ORIGIN` | Address of the shared VibeBoard service. | Empty until that service is live. |
| `CODEAURA_SERVICE_SECRET` | Shared password between CodeAura and VibeBoard, at least 32 characters. | Empty until VibeBoard is live. Generate with `openssl rand -hex 32`. |
| `CODEAURA_SHARED_ACCOUNTS` | Turns on shared sign-in, saved account history, and Pro. | `0` |
| `ANTHROPIC_API_KEY` | Server-side Claude key. Never put this in the browser or in git. | Empty |
| `CODEAURA_AI_ENABLED` | Turns on the optional Claude review. Does nothing without the key. | `0` |
| `CODEAURA_TRUSTED_IP_HEADER` | Header the host overwrites with the visitor’s address. Used to count anonymous AI reviews. | Empty locally. `cf-connecting-ip` on Cloudflare. |
| `GITHUB_CLIENT_ID` | GitHub App client id for private repositories. | Empty |
| `GITHUB_CLIENT_SECRET` | GitHub App secret. | Empty |
| `GITHUB_SESSION_SECRET` | Encrypts the GitHub login cookie. At least 32 characters. | Empty. Generate with `openssl rand -hex 32`. |

On Cloudflare, set `ANTHROPIC_API_KEY`, `CODEAURA_SERVICE_SECRET`, `GITHUB_CLIENT_SECRET`, and `GITHUB_SESSION_SECRET` with `npx wrangler secret put NAME`. Put the other variables in `wrangler.jsonc` under `vars`.

## Optional Claude reviews

The built-in reviewer is the default, and it is the only reviewer visitors see until this is on. Claude is opt-in on each review.

1. In the [Claude console](https://platform.claude.com/settings/keys), create a key and set a monthly spend cap. The cap is the hard stop on the bill. The app also stops each anonymous visitor after 3 Claude reviews per UTC day, and each signed-in Pro account after 20, once shared accounts exist.
2. Run `npx wrangler secret put ANTHROPIC_API_KEY` and paste the key.
3. In `wrangler.jsonc`, change `CODEAURA_AI_ENABLED` from `"0"` to `"1"`. `CODEAURA_TRUSTED_IP_HEADER` is already `cf-connecting-ip`. Leave it that way. Cloudflare overwrites that header, so a visitor cannot invent extra addresses to dodge the daily limit.
4. Run `npm run deploy`.
5. Run one review with Claude checked, one without it, and a fourth Claude review the same day. The fourth should come back as a built-in report and say the day’s AI reviews are used up.

If the counter cannot be reached, CodeAura does not call Claude. It returns the built-in report instead. On your own computer the counter lives in that one process, so it is only a local check. The live site uses the Cloudflare counter.

While VibeBoard is configured, CodeAura asks it to reserve the review before calling Claude. That reservation also enforces a separate $10 monthly budget in nanodollars (`10_000_000_000` is $10). A failed reservation keeps its hold, because Claude may already have done the work. Leave the VibeBoard variables empty until that service is actually up. If they are set and VibeBoard cannot be reached, Claude stays off for that request.

## Private GitHub repositories

1. Create a [GitHub App](https://github.com/settings/apps/new) with **Contents** set to **Read-only** and a callback URL of `http://localhost:3000/api/github/callback` for local development. Enable expiring user authorization tokens. A webhook is optional.
2. Install the app on the repositories you want to review.
3. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` to the app's credentials. Set `GITHUB_SESSION_SECRET` to a randomly generated secret of at least 32 characters, for example the output of `openssl rand -hex 32`.
4. Set `CODEAURA_ORIGIN` to the app's origin. Use the same origin for the callback URL in the GitHub App. Connect GitHub from the workspace before browsing a private repository.

## Shared sign-in, history, and subscriptions

Leave `CODEAURA_SHARED_ACCOUNTS` at `0` until [VibeBoard](https://github.com/StormDoragon/vibeboard) is live. The shared-account work is in VibeBoard draft pull request 2.

When that service is up, set `VIBEBOARD_ORIGIN`, `CODEAURA_ORIGIN`, and the same `CODEAURA_SERVICE_SECRET` on both apps, then set `CODEAURA_SHARED_ACCOUNTS` to `1` and deploy again. CodeAura sends sign-in through VibeBoard and checks the same Stripe entitlement. Private GitHub access, larger uploads, and saving reports require Pro once shared accounts are enabled. Existing saved account reviews remain accessible if a subscription ends.

Use VibeBoard’s existing Checkout, Customer Portal, and subscription webhook. Set its live Stripe key, monthly and yearly live prices, and live webhook signing secret when billing is ready. VibeBoard handles the charge, renewal, and cancellation for both apps.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Run `npm start` to serve the production build on your computer. `npm run cf:check` builds the Cloudflare bundle without publishing it. Publishing is `npm run deploy`.
