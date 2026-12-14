import React from "react";
import { ImageResponse } from "next/og";
import { auraColor, auraScore, categories, decodeSnapshot } from "@/lib/report";

export async function GET(request: Request) {
  const snapshot = decodeSnapshot(new URL(request.url).searchParams.get("s") ?? "");
  if (!snapshot) return new Response("This score link is incomplete.", { status: 404 });

  const score = auraScore(snapshot.scores);
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: "54px 72px", background: "linear-gradient(120deg,#15101d,#23153a 68%,#31214d)", color: "#f2edf8", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", fontSize: 38, fontWeight: 700 }}>Code<span style={{ color: "#d7bdff" }}>Aura</span></div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 29, color: "#d3c6e0" }}>Code readability score</div>
        <div style={{ display: "flex", alignItems: "baseline", fontSize: 165, lineHeight: 1, color: auraColor(score) }}>
          {score}<span style={{ fontSize: 61, marginLeft: 24, color: "#d3c6e0" }}>/ 100</span>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #705886", paddingTop: 28 }}>
        {categories.map(({ key, color }, index) => (
          <div key={key} style={{ display: "flex", flexDirection: "column", minWidth: 170, gap: 4 }}>
            <span style={{ fontSize: 22, color: "#d3c6e0" }}>{["Cleanliness", "Naming", "Comments", "Flow"][index]}</span>
            <span style={{ color, fontSize: 35 }}>{snapshot.scores[key]}</span>
          </div>
        ))}
      </div>
    </div>,
    { width: 1200, height: 630, headers: { "cache-control": "public, max-age=86400" } },
  );
}
