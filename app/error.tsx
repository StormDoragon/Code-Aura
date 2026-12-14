"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="shell empty-main" id="main">
      <h1>This page couldn’t load</h1>
      <p>Try again, or return to the workspace to start a review.</p>
      <button className="button primary" type="button" onClick={reset}>Try again</button>
      <Link href="/#workspace">Go to workspace</Link>
    </main>
  );
}
