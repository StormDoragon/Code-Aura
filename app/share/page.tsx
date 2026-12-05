import type { Metadata } from "next";
import Link from "next/link";
import { Link2 } from "lucide-react";
import { ReportView } from "@/components/report-view";
import { configuredOrigin } from "@/lib/account";
import { auraScore, decodeSnapshot } from "@/lib/report";

type Props = { searchParams: Promise<{ s?: string | string[] }> };

async function getSnapshot(searchParams: Props["searchParams"]) {
  const { s } = await searchParams;
  return typeof s === "string" ? decodeSnapshot(s) : null;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const snapshot = await getSnapshot(searchParams);
  const title = snapshot ? auraScore(snapshot.scores) + "/100 · Shared Aura report" : "Shared Aura report";
  const description = "See the scores for cleanliness, naming, comments, and readability flow.";
  const metadataBase = configuredOrigin(process.env.CODEAURA_ORIGIN) ?? new URL("http://localhost:3000");
  const image = snapshot ? new URL("/share/card?s=" + snapshot.id, metadataBase) : undefined;
  return {
    title, description, robots: { index: false },
    openGraph: { title, description, type: "website", images: image ? [{ url: image, width: 1200, height: 630, alt: title }] : undefined },
    twitter: { card: "summary_large_image", title, description, images: image ? [{ url: image, alt: title }] : undefined },
  };
}

export default async function SharedPage({ searchParams }: Props) {
  const snapshot = await getSnapshot(searchParams);
  if (snapshot) return <ReportView snapshot={snapshot} />;

  return (
    <main className="shell empty-main" id="main">
      <span className="drop-icon"><Link2 size={23} aria-hidden="true" /></span>
      <h1>This report link is incomplete</h1>
      <p>Check that you have the entire link, or start a new review.</p>
      <Link href="/#workspace" className="button primary">Go to workspace</Link>
    </main>
  );
}
