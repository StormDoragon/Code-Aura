import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { ReportView } from "@/components/report-view";
import { callAccountService, currentAccount } from "@/lib/account";
import type { ReviewReport } from "@/lib/report";

export const metadata: Metadata = { title: "Saved review", robots: { index: false } };

export default async function SavedReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const account = await currentAccount();
  const { id } = await params;
  if (account && z.uuid().safeParse(id).success) {
    const result = await callAccountService<{ report: ReviewReport }>({ action: "read", token: account.token, id }).catch(() => null);
    if (result) return <ReportView report={result.report} savedId={id} />;
  }

  return (
    <main className="shell empty-main" id="main">
      <h1>This saved review is unavailable</h1>
      <p>Open the review from the account where you saved it.</p>
      <Link className="button primary" href="/history">Back to history</Link>
    </main>
  );
}
