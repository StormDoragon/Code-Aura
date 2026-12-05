import type { Metadata } from "next";
import Link from "next/link";
import { accountService, currentAccount, sharedAccountsEnabled } from "@/lib/account";

export const metadata: Metadata = { title: "Account", robots: { index: false } };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const account = await currentAccount();
  const service = accountService();
  return (
    <main className="information" id="main">
      <h1>Your account</h1>
      {error && <p className="form-error" role="alert">Sign-in expired or was interrupted. Try connecting to VibeBoard again.</p>}
      {!sharedAccountsEnabled() ? <p>Shared accounts are coming with VibeBoard.</p> : account ? (
        <>
          <p>You’re signed in with VibeBoard on the {account.pro ? "Pro" : "Free"} plan.</p>
          <div className="hero-actions">
            <Link className="button primary" href="/history">Review history</Link>
            {service && account.billing && <a className="button secondary" href={new URL("/?view=settings", service.origin).href}>{account.pro ? "Manage subscription" : "Upgrade on VibeBoard"}</a>}
            <form action="/api/account/sign-out" method="post"><button className="button quiet" type="submit">Sign out of CodeAura</button></form>
          </div>
        </>
      ) : (
        <>
          <p>Use your VibeBoard account to access Pro and saved reviews.</p>
          <div className="hero-actions"><a className="button primary" href="/api/account/connect">Continue with VibeBoard</a></div>
        </>
      )}
    </main>
  );
}
