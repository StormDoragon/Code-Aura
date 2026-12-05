"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="shell empty-main" id="main">
      <h1>This page couldn’t load</h1>
      <p>Try again, or return to the workspace to start a review.</p>
      <button className="button primary" type="button" onClick={reset}>Try again</button>
      <Link href="/#workspace">Go to workspace</Link>
    </main>
  );
}
