import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo";

const INFO_PAGES: Record<
  string,
  { title: string; subtitle: string; paragraphs: string[] }
> = {
  about: {
    title: "अनमोल संदेश के बारे में (About Anmol Sandesh)",
    subtitle: "निष्पक्ष, सटीक और जनसरोकार से जुड़ी हिंदी डिजिटल पत्रकारिता",
    paragraphs: [
      "अनमोल संदेश (anmolsandesh.org) एक आधुनिक भारतीय डिजिटल समाचार पत्र और मल्टी-प्लेटफॉर्म न्यूज़ नेटवर्क है।",
      "हमारा उद्देश्य देश, मध्य प्रदेश के हर जिले, राजनीति, अर्थव्यवस्था, शिक्षा, खेल, संस्कृति और तकनीक से जुड़ी विश्वसनीय खबरें पाठकों तक सरल, स्पष्ट और तेज़ भाषा में पहुँचाना है।",
    ],
  },
  contact: {
    title: "संपर्क करें (Contact Us)",
    subtitle: "संपादकीय, विज्ञापन और पाठक सुझाव के लिए संपर्क विवरण",
    paragraphs: [
      "समाचार, प्रेस विज्ञप्ति, पाठक प्रतिक्रिया या विज्ञापन संबंधी जानकारी के लिए आप हमारी संपादकीय टीम से संपर्क कर सकते हैं।",
      "ईमेल: digital.anmolsandesh@gmail.com | वेबसाइट: https://anmolsandesh.org",
    ],
  },
  "editorial-policy": {
    title: "संपादकीय नीति (Editorial Policy)",
    subtitle: "तथ्य-जांच, निष्पक्षता और पत्रकारिता मानकों के प्रति हमारी प्रतिबद्धता",
    paragraphs: [
      "अनमोल संदेश पर प्रकाशित प्रत्येक समाचार को तथ्य-जांच, विश्वसनीय स्रोतों और संतुलित प्रस्तुति के मानकों पर परखा जाता है।",
      "यदि किसी समाचार में तथ्यात्मक सुधार की आवश्यकता होती है, तो उसे पारदर्शिता के साथ अद्यतन किया जाता है।",
    ],
  },
  "privacy-policy": {
    title: "गोपनीयता नीति (Privacy Policy)",
    subtitle: "पाठकों की जानकारी और डेटा सुरक्षा से संबंधित नीति",
    paragraphs: [
      "अनमोल संदेश पाठकों की गोपनीयता का सम्मान करता है और अनावश्यक व्यक्तिगत डेटा एकत्र नहीं करता।",
      "आगामी चरणों में न्यूज़लेटर या कमेंट सुविधाओं के जुड़ने पर स्पष्ट सहमति आधारित डेटा उपयोग लागू रहेगा।",
    ],
  },
  terms: {
    title: "नियम और शर्तें (Terms & Conditions)",
    subtitle: "anmolsandesh.org के उपयोग की सामान्य शर्तें",
    paragraphs: [
      "अनमोल संदेश वेबसाइट और ई-पेपर पर उपलब्ध सामग्री सूचना एवं समाचार उद्देश्यों के लिए है।",
      "बिना पूर्व लिखित अनुमति के मूल संपादकीय सामग्री का व्यावसायिक पुनःप्रकाशन वर्जित है।",
    ],
  },
  disclaimer: {
    title: "अस्वीकरण (Disclaimer)",
    subtitle: "समाचार, सैंपल सामग्री और बाहरी लिंक से संबंधित सूचना",
    paragraphs: [
      "पोर्टल पर प्रदर्शित नमूना (Sample) लेख केवल डिज़ाइन और लेआउट पूर्वावलोकन के लिए हैं।",
      "प्रकाशित विचारों, विश्लेषणात्मक स्तंभों और बाहरी स्रोतों से जुड़े संदर्भों में संबंधित लेखक या स्रोत के मत निहित हो सकते हैं।",
    ],
  },
};

export function generateStaticParams() {
  return Object.keys(INFO_PAGES).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = INFO_PAGES[slug];
  if (!page) {
    return {
      title: "पृष्ठ उपलब्ध नहीं",
      robots: { index: false, follow: false },
    };
  }
  return buildPageMetadata({
    title: page.title,
    description: page.subtitle,
    path: `/info/${slug}`,
  });
}

export default async function InfoPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = INFO_PAGES[slug];

  if (!page) {
    notFound();
  }

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "होम", path: "/" },
    { name: page.title, path: `/info/${slug}` },
  ]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8 space-y-4">
        <nav aria-label="Breadcrumb" className="text-xs text-muted">
          <Link href="/" className="hover:text-accent">
            होम
          </Link>{" "}
          / <span className="text-foreground font-medium">{page.title}</span>
        </nav>

        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-foreground">
          {page.title}
        </h1>
        <p className="text-sm sm:text-base text-accent font-medium">{page.subtitle}</p>

        <div className="pt-2 space-y-3 text-sm sm:text-base text-foreground leading-relaxed">
          {page.paragraphs.map((text, idx) => (
            <p key={idx}>{text}</p>
          ))}
        </div>

        <div className="pt-4 border-t border-border">
          <Link href="/" className="text-sm font-semibold text-accent hover:underline">
            ← मुख्य पृष्ठ पर वापस जाएं
          </Link>
        </div>
      </div>
    </div>
  );
}
