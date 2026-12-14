"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", background: "#0d0b12", color: "#f2edf8", fontFamily: "Georgia, serif" }}>
        <main style={{ maxWidth: 520, margin: "0 auto", padding: "18vh 24px" }}>
          <h1 style={{ fontWeight: 500, fontSize: 40, margin: "0 0 12px" }}>CodeAura hit a snag</h1>
          <p style={{ color: "#d3c6e0", lineHeight: 1.5 }}>The page didn’t finish loading. Try again, or come back to the workspace in a moment.</p>
          <button type="button" onClick={reset} style={{ marginTop: 8, background: "#e0caff", color: "#1b1224", border: 0, borderRadius: 999, padding: "10px 16px", font: "inherit", cursor: "pointer" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
