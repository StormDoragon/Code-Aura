import type { Metadata } from "next";
import { HistoryView } from "@/components/history-view";
import { callAccountService, currentAccount } from "@/lib/account";
import { decodeSnapshot } from "@/lib/report";

export const metadata: Metadata = { title: "Aura history", robots: { index: false } };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ removed?: string }> }) {
  const account = await currentAccount();
  const { removed } = await searchParams;
  let message = removed === "1" ? "Review removed from your account." : removed === "failed" ? "We couldn’t remove that review. Try again." : undefined;
  if (!account) return <HistoryView message={message} />;
  try {
    const { reports } = await callAccountService<{ reports: { id: string; snapshot: string }[] }>({ action: "list", token: account.token });
    return <HistoryView saved={reports.flatMap(({ id, snapshot }) => {
      const score = decodeSnapshot(snapshot);
      return score ? [{ id, score }] : [];
    })} message={message} />;
  } catch {
    message = "Saved reviews are temporarily unavailable. Your browser history is still available.";
    return <HistoryView message={message} />;
  }
}
