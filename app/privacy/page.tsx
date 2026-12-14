import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <main className="information" id="main">
      <h1>Privacy</h1>
      <h2>Code you submit</h2>
      <p>CodeAura processes the files you select to produce a report. For GitHub reviews, it reads those files through GitHub. If you choose a Claude review when that option is available, CodeAura sends the selected file names and contents to Anthropic. Use the built-in reviewer to keep your source out of that request.</p>
      <h2>Reports and public links</h2>
      <p>Recent scores stay in this browser. The current detailed report is kept for this browser tab. A shared link includes the date, file count, languages, and scores. Anyone who gets that link can open it.</p>
      <h2>Accounts and history</h2>
      <p>When account history is available, saved reviews include the report and file names. You can remove saved reports from your history. VibeBoard handles the shared account and Stripe handles payment details when subscriptions are available.</p>
      <h2>Access and usage limits</h2>
      <p>GitHub authorization uses an expiring cookie. AI usage limits use an account identifier or a protected identifier derived from a visitor’s network address. Remove passwords, keys, and personal information from code before submitting it.</p>
      <p><Link href="/terms">Read the terms of use</Link></p>
    </main>
  );
}
