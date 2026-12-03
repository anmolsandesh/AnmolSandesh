import Image from "next/image";
import Link from "next/link";
import { PRIMARY_CATEGORIES } from "@/data/categories";

const FOOTER_POLICY_LINKS = [
  { label: "अनमोल संदेश के बारे में (About Us)", href: "/info/about" },
  { label: "संपर्क करें (Contact Us)", href: "/info/contact" },
  { label: "संपादकीय नीति (Editorial Policy)", href: "/info/editorial-policy" },
  { label: "गोपनीयता नीति (Privacy Policy)", href: "/info/privacy-policy" },
  { label: "नियम और शर्तें (Terms & Conditions)", href: "/info/terms" },
  { label: "अस्वीकरण (Disclaimer)", href: "/info/disclaimer" },
];

const SOCIAL_LINKS = [
  { label: "YouTube", href: "https://youtube.com", short: "YT" },
  { label: "X (Twitter)", href: "https://x.com", short: "X" },
  { label: "Facebook", href: "https://facebook.com", short: "FB" },
  { label: "Instagram", href: "https://instagram.com", short: "IG" },
  { label: "WhatsApp", href: "https://whatsapp.com", short: "WA" },
];

export function SiteFooter() {
  return (
    <footer className="no-print bg-[#081c3d] text-[#e2e8f0] border-t-4 border-[#e30900] pb-20 md:pb-8">
      <div className="mx-auto max-w-7xl px-4 py-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
        {/* Brand Column */}
        <div>
          <Link href="/" className="inline-flex items-center gap-3 rounded-xl bg-white px-3 py-2 shadow-xs">
            <Image
              src="/images/brand/anmol-sandesh-logo.png"
              alt="अनमोल संदेश डिजिटल"
              width={160}
              height={130}
              className="h-11 w-auto object-contain"
            />
          </Link>
          <p className="mt-4 text-sm text-[#cbd5e1] leading-relaxed">
            अनमोल संदेश डिजिटल एक स्वतंत्र भारतीय हिंदी समाचार पत्र और पत्रकारिता मंच है — देश,
            मध्य प्रदेश, राजनीति, व्यापार, खेल और समाज से जुड़ी विश्वसनीय खबरें हर स्क्रीन पर।
          </p>

          <div className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#cddefc] mb-2">
              सोशल मीडिया से जुड़ें
            </p>
            <div className="flex flex-wrap gap-2">
              {SOCIAL_LINKS.map((soc) => (
                <a
                  key={soc.label}
                  href={soc.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Anmol Sandesh on ${soc.label}`}
                  className="inline-flex items-center justify-center rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#e30900] hover:border-[#e30900] transition-colors"
                >
                  {soc.label}
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* Categories */}
        <div>
          <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2 mb-3">
            प्रमुख श्रेणियां
          </h3>
          <ul className="grid grid-cols-2 gap-y-2 gap-x-3 text-sm text-[#cbd5e1]">
            {PRIMARY_CATEGORIES.slice(0, 10).map((cat) => (
              <li key={cat.slug}>
                <Link href={cat.href} className="hover:text-[#cddefc] transition-colors">
                  {cat.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Multimedia & Archives */}
        <div>
          <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2 mb-3">
            मल्टीमीडिया और सेवाएं
          </h3>
          <ul className="space-y-2 text-sm text-[#cbd5e1]">
            <li>
              <Link href="/news" className="hover:text-[#cddefc] transition-colors">
                ताज़ा समाचार संग्रह (All News)
              </Link>
            </li>
            <li>
              <Link href="/epaper" className="hover:text-[#cddefc] transition-colors">
                दैनिक ई-पेपर संस्करण
              </Link>
            </li>
            <li>
              <Link href="/videos" className="hover:text-[#cddefc] transition-colors">
                वीडियो समाचार व बुलेटिन
              </Link>
            </li>
            <li>
              <Link href="/photos" className="hover:text-[#cddefc] transition-colors">
                फोटो गैलरी
              </Link>
            </li>
            <li>
              <Link href="/search" className="hover:text-[#cddefc] transition-colors">
                समाचार खोजें (Search)
              </Link>
            </li>
          </ul>
        </div>

        {/* Editorial & Legal Links */}
        <div>
          <h3 className="text-sm font-bold text-white border-b border-white/10 pb-2 mb-3">
            संपादकीय और नीतियां
          </h3>
          <ul className="space-y-2 text-sm text-[#cbd5e1]">
            {FOOTER_POLICY_LINKS.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="hover:text-[#cddefc] transition-colors">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#94a3b8]">
          <p>© 2026 अनमोल संदेश डिजिटल (anmolsandesh.org). सर्व अधिकार सुरक्षित।</p>
          <p>स्वतंत्र हिंदी डिजिटल समाचार मंच</p>
        </div>
      </div>
    </footer>
  );
}
