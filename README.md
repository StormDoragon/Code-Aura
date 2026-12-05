# CodeAura

CodeAura reviews how code reads. It scores cleanliness, naming, comments, and flow, then points out where a small change could make the intent clearer.

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) and analyze the preloaded sample, paste your own code, upload files or a ZIP, or browse a public GitHub repository. The workspace accepts up to eight files, 24 KB per file, and 64 KB of source per review. ZIP uploads can be up to 8 MB.

## What the report includes

- Four category scores and a weighted Overall Aura. Cleanliness and flow each contribute 30%, naming contributes 25%, and comments contribute 15%.
- Specific feedback with file and line references where available. Short before-and-after examples appear when the reviewer can suggest a small rewrite.
- A public score link with sharing for X and LinkedIn. The link contains scores, the review date, file count, and languages. Source code, file names, and feedback stay in the detailed report.
- Recent score history in the current browser. The current tab can reopen its detailed report after a refresh. Pro can also save reviews to its shared account.

TypeScript, JavaScript, Python, Go, and Rust have syntax highlighting, along with JSON, CSS, HTML, and Markdown. GitHub browsing uses the default branch and lets you filter the file list by folder before choosing what to review.

## Optional services

Copy `.env.example` to `.env.local` and restart CodeAura when adding credentials.

### OpenAI reviews

The built-in reviewer is the default. When enabled, users can choose to send their selected files to OpenAI for a structured review.

1. Deploy VibeBoard with its CodeAura service using persistent PostgreSQL. Set the same random `CODEAURA_SERVICE_SECRET` in both apps and set `VIBEBOARD_ORIGIN` in CodeAura.
2. Use a dedicated OpenAI key with a $10 monthly hard limit set in the [OpenAI API key settings](https://platform.openai.com/settings/organization/api-keys). Store the key as the server-side `OPENAI_API_KEY`.
3. Set `CODEAURA_TRUSTED_IP_HEADER` to a client IP header overwritten by the hosting ingress, such as `x-vercel-forwarded-for` for direct Vercel deployments. Leave the header unset if the ingress cannot guarantee that property. Signed-in users are limited by account.
4. Set `CODEAURA_AI_ENABLED=1`. Verify one opted-in review, the built-in default, and the exhausted-quota response before announcing AI availability.

Free allows 3 AI reviews per day and Pro allows 20, resetting at midnight UTC. Before sending a request, the service reserves its estimated upper-bound cost against CodeAura’s separate $10 monthly budget. Failed requests keep their reservation because the provider may have processed them. CodeAura returns a built-in report when the meter is unavailable or a limit is reached.

### Private GitHub repositories

1. Create a [GitHub App](https://github.com/settings/apps/new) with **Contents** set to **Read-only** and a callback URL of `http://localhost:3000/api/github/callback` for local development. Enable expiring user authorization tokens. A webhook is optional.
2. Install the app on the repositories you want to review.
3. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` to the app's credentials. Set `GITHUB_SESSION_SECRET` to a randomly generated secret of at least 32 characters, for example the output of `openssl rand -hex 32`.
4. Set `CODEAURA_ORIGIN` to the app's origin. Use the same origin for the callback URL in the GitHub App. Connect GitHub from the workspace before browsing a private repository.

### Shared sign-in, history, and subscriptions

Enable `CODEAURA_SHARED_ACCOUNTS=1` after configuring both apps with each other’s HTTPS origins and the shared service secret. CodeAura sends sign-in through VibeBoard and checks the same Stripe entitlement. Private GitHub access, larger uploads, and saving reports require Pro once shared accounts are enabled. Existing saved account reviews remain accessible if a subscription ends.

Use VibeBoard’s existing Checkout, Customer Portal, and subscription webhook. Set its live Stripe key, monthly and yearly live prices, and live webhook signing secret when billing is ready. VibeBoard handles the charge, renewal, and cancellation for both apps.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Run `npm start` to serve the production build.
