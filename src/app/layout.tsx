import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter, Noto_Sans_Devanagari, Noto_Serif_Devanagari } from "next/font/google";
import { getSiteUrl, isStagingNoindexEnabled } from "@/lib/seo";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const notoSansDevanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari-sans",
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const notoSerifDevanagari = Noto_Serif_Devanagari({
  variable: "--font-devanagari-serif",
  subsets: ["devanagari", "latin"],
  weight: ["600", "700"],
  display: "swap",
});

export function generateMetadata(): Metadata {
  const siteUrl = getSiteUrl();
  const noindex = isStagingNoindexEnabled();

  return {
    metadataBase: new URL(siteUrl),
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
    title: {
      default: "अनमोल संदेश (Anmol Sandesh) — हिंदी डिजिटल समाचार पत्र",
      template: "%s | अनमोल संदेश (Anmol Sandesh)",
    },
    description:
      "अनमोल संदेश (Anmol Sandesh) — देश, मध्य प्रदेश, राजनीति, व्यापार, खेल, धर्म, मनोरंजन, शिक्षा और टेक्नोलॉजी की विश्वसनीय हिंदी खबरें एवं ई-पेपर।",
    applicationName: "Anmol Sandesh",
    manifest: "/manifest.webmanifest",
    openGraph: {
      type: "website",
      locale: "hi_IN",
      url: siteUrl,
      siteName: "Anmol Sandesh",
      title: "अनमोल संदेश (Anmol Sandesh) — हिंदी डिजिटल समाचार पत्र",
      description:
        "देश, मध्य प्रदेश और दुनिया की ताज़ा, निष्पक्ष और विश्वसनीय हिंदी खबरें।",
    },
    twitter: {
      card: "summary_large_image",
      title: "अनमोल संदेश (Anmol Sandesh)",
      description:
        "देश, मध्य प्रदेश और दुनिया की ताज़ा, निष्पक्ष और विश्वसनीय हिंदी खबरें।",
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0c306a" },
    { media: "(prefers-color-scheme: dark)", color: "#0b111e" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="hi"
      className={`${inter.variable} ${notoSansDevanagari.variable} ${notoSerifDevanagari.variable} h-full antialiased`}
    >
      <body className="min-h-dvh flex flex-col bg-background text-foreground selection:bg-[#0c306a] selection:text-white">
        {children}
      </body>
    </html>
  );
}
