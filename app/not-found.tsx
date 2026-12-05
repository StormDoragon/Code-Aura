import Link from "next/link";

export default function NotFound() {
  return (
    <main className="shell empty-main" id="main">
      <h1>Page missing</h1>
      <p>Check the link or start a review from the workspace.</p>
      <Link className="button primary" href="/#workspace">Go to workspace</Link>
    </main>
  );
}
