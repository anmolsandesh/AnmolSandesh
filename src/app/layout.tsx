import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Devanagari, Noto_Serif_Devanagari } from "next/font/google";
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

export const metadata: Metadata = {
  metadataBase: new URL("https://anmolsandesh.org"),
  title: {
    default: "Anmol Sandesh | अनमोल संदेश — भारतीय डिजिटल समाचार पत्र",
    template: "%s | Anmol Sandesh",
  },
  description:
    "Anmol Sandesh (अनमोल संदेश) — विश्वसनीय, निष्पक्ष और तेज़ भारतीय डिजिटल समाचार एवं ई-पेपर प्लेटफॉर्म।",
  applicationName: "Anmol Sandesh",
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    locale: "hi_IN",
    url: "https://anmolsandesh.org",
    siteName: "Anmol Sandesh",
    title: "Anmol Sandesh | अनमोल संदेश",
    description:
      "विश्वसनीय, निष्पक्ष और तेज़ भारतीय डिजिटल समाचार पत्र।",
  },
  twitter: {
    card: "summary_large_image",
    title: "Anmol Sandesh | अनमोल संदेश",
    description:
      "विश्वसनीय, निष्पक्ष और तेज़ भारतीय डिजिटल समाचार पत्र।",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#8b1e1e" },
    { media: "(prefers-color-scheme: dark)", color: "#141210" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="hi"
      className={`${inter.variable} ${notoSansDevanagari.variable} ${notoSerifDevanagari.variable} h-full antialiased`}
    >
      <body className="min-h-dvh flex flex-col bg-background text-foreground selection:bg-[#8b1e1e] selection:text-white">
        {children}
      </body>
    </html>
  );
}
