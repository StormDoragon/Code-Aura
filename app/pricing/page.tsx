import type { Metadata } from "next";
import Link from "next/link";
import { FREE_DAILY_AI_REVIEWS, PRO_DAILY_AI_REVIEWS, reviewLimits } from "@/lib/source";
import { accountService, currentAccount, sharedAccountsEnabled } from "@/lib/account";

export const metadata: Metadata = { title: "Pricing" };

export default async function PricingPage() {
  const account = await currentAccount();
  const service = accountService();
  return (
    <main className="information" id="main">
      <h1>CodeAura plans</h1>
      <div className="pricing-plans">
        <section className="pricing-plan">
          <h2>Free</h2>
          <p>Built-in reviews are available now.</p>
          <ul>
            <li>Paste code, upload files, or review public GitHub repositories</li>
            <li>{FREE_DAILY_AI_REVIEWS} AI reviews daily when AI is enabled</li>
            <li>Up to {reviewLimits.free.files} files and {reviewLimits.free.sourceBytes / 1024} KB per review</li>
          </ul>
          <Link className="button primary" href="/#workspace">Start a review</Link>
        </section>
        <section className="pricing-plan">
          <h2>Pro</h2>
          <p>Shared with your VibeBoard subscription once billing is available.</p>
          <ul>
            <li>{PRO_DAILY_AI_REVIEWS} AI reviews daily when AI is enabled</li>
            <li>Review private GitHub repositories and save account history</li>
            <li>Up to {reviewLimits.pro.files} files and {reviewLimits.pro.sourceBytes / 1024} KB per review</li>
          </ul>
          {service && sharedAccountsEnabled() && (account
            ? account.billing && <a className="button primary" href={new URL("/?view=settings", service.origin).href}>{account.pro ? "Manage subscription" : "See pricing on VibeBoard"}</a>
            : <Link className="button secondary" href="/account">Sign in to see Pro</Link>)}
        </section>
      </div>
    </main>
  );
}
