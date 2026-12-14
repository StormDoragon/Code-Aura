import type { Metadata } from "next";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import { Footer, Header } from "@/components/site-chrome";
import { siteDescription, siteMetadata } from "@/lib/preview";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    ...siteMetadata(process.env.CODEAURA_ORIGIN),
    title: { default: "CodeAura · Aesthetic code review", template: "%s · CodeAura" },
    description: siteDescription,
    applicationName: "CodeAura",
    icons: { icon: "/icon.png" },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        <Header />
        {children}
        <Footer />
      </body>
    </html>
  );
}
