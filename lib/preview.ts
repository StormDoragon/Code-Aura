import type { Metadata } from "next";
import { configuredOrigin } from "./account";
import { auraScore, type Snapshot } from "./report";

export function absoluteUrl(origin: string | undefined, path: string) {
  const base = configuredOrigin(origin);
  if (!base || base.protocol !== "https:") return null;
  return new URL(path, base).href;
}

export function socialMetadata(input: {
  title: string;
  description: string;
  origin: string | undefined;
  imagePath: string;
  pagePath: string;
  index?: boolean;
}): Metadata {
  const image = absoluteUrl(input.origin, input.imagePath);
  const page = absoluteUrl(input.origin, input.pagePath);
  return {
    title: input.title,
    description: input.description,
    metadataBase: configuredOrigin(input.origin) ?? undefined,
    ...(input.index === false ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      title: input.title,
      description: input.description,
      type: "website",
      url: page ?? undefined,
      siteName: "CodeAura",
      images: image ? [{ url: image, width: 1200, height: 630, alt: input.title }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: input.title,
      description: input.description,
      images: image ? [image] : undefined,
    },
  };
}

export const siteDescription = "Get a thoughtful code review for clarity, naming, comments, and flow.";

export function siteMetadata(origin: string | undefined): Metadata {
  return socialMetadata({
    title: "CodeAura · Aesthetic code review",
    description: siteDescription,
    origin,
    imagePath: "/og.png",
    pagePath: "/",
  });
}

export function shareMetadata(snapshot: Snapshot, origin: string | undefined): Metadata {
  const score = auraScore(snapshot.scores);
  const title = score + "/100 · Shared Aura report";
  const description = "See the scores for cleanliness, naming, comments, and readability flow.";
  return socialMetadata({
    title,
    description,
    origin,
    imagePath: "/share/card?s=" + snapshot.id,
    pagePath: "/share?s=" + snapshot.id,
    index: false,
  });
}
