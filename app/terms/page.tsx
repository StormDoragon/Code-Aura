import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms of use" };

export default function TermsPage() {
  return (
    <main className="information" id="main">
      <h1>Terms of use</h1>
      <h2>Submitting code</h2>
      <p>Submit only code you have permission to share for review. You retain ownership of your code and allow CodeAura to process what you submit to generate the report and provide the features you choose.</p>
      <h2>Using a report</h2>
      <p>Scores and suggestions are informational. Review and test any changes before relying on them. Use the service within the posted limits and respect other users’ access.</p>
      <h2>Subscriptions</h2>
      <p>When Pro is available, Stripe Checkout shows the price and renewal interval before payment. Manage or cancel a subscription through VibeBoard’s billing settings.</p>
      <p><Link href="/privacy">Read the privacy notice</Link></p>
    </main>
  );
}
