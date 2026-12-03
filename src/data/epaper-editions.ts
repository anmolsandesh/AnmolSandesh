import type { EPaperEdition, EPaperPage } from "@/types/news";

function buildPages(
  date: string,
  specs: Array<{ section: string; title: string }>,
): EPaperPage[] {
  return specs.map((spec, index) => {
    const pageNumber = index + 1;
    const url = `/images/epaper/${date}/page-${pageNumber}.svg`;
    return {
      id: `${date}-p${pageNumber}`,
      pageNumber,
      title: spec.title,
      sectionLabel: spec.section,
      imageUrl: url,
      thumbnailUrl: url,
      width: 600,
      height: 800,
    };
  });
}

export const SAMPLE_EPAPER_EDITIONS: EPaperEdition[] = [
  {
    id: "epaper-2026-12-03",
    publicationDate: "2026-12-03",
    editionName: "भोपाल एवं राष्ट्रीय मुख्य संस्करण",
    editionNumber: "अंक 104 (डेमो)",
    cityEdition: "भोपाल",
    dateLabel: "03 दिसंबर 2026 • 8 पृष्ठ (नमूना)",
    pageCount: 8,
    coverUrl: "/images/epaper/2026-12-03/page-1.svg",
    pdfUrl: "/epaper/anmol-sandesh-demo-2026-12-03.pdf",
    allowDownload: true,
    status: "published",
    pages: buildPages("2026-12-03", [
      { section: "प्रथम पृष्ठ", title: "राष्ट्रीय बुनियादी ढांचा व डिजिटल भारत विशेषांक" },
      { section: "देश विशेष", title: "संसद, रेलवे विस्तार और डिजिटल गवर्नेंस पहल" },
      { section: "मध्य प्रदेश", title: "भोपाल, इंदौर, उज्जैन व जबलपुर संभाग की प्रमुख खबरें" },
      { section: "राजनीति", title: "विधानसभा सत्र व जनकल्याणकारी योजनाओं की समीक्षा" },
      { section: "बिजनेस एवं टेक", title: "औद्योगिक लॉजिस्टिक्स कॉरिडोर, निवेश और AI नवाचार" },
      { section: "मनोरंजन व संस्कृति", title: "भारतीय सिनेमा, ओटीटी व आध्यात्मिक विरासत" },
      { section: "खेल एवं शिक्षा", title: "टीम इंडिया अभ्यास शिविर व बोर्ड परीक्षा गाइड" },
      { section: "संपादकीय पृष्ठ", title: "विचार, पाठक पत्र और विशेष विश्लेषण" },
    ]),
    highlights: [
      "प्रथम पृष्ठ: राष्ट्रीय बुनियादी ढांचा और डिजिटल कनेक्टिविटी विशेष रिपोर्ट",
      "मध्य प्रदेश पेज: भोपाल, इंदौर, उज्जैन व जबलपुर संभाग की प्रमुख खबरें",
      "बिजनेस व शिक्षा: करियर गाइड, बाज़ार विश्लेषण और संपादकीय पृष्ठ",
    ],
    editionsAvailable: ["भोपाल", "इंदौर", "जबलपुर", "ग्वालियर", "उज्जैन", "राष्ट्रीय"],
    isSample: true,
    createdAt: "2026-12-03T06:00:00+05:30",
    updatedAt: "2026-12-03T06:30:00+05:30",
  },
  {
    id: "epaper-2026-12-02",
    publicationDate: "2026-12-02",
    editionName: "भोपाल एवं राष्ट्रीय मुख्य संस्करण",
    editionNumber: "अंक 103 (डेमो)",
    cityEdition: "भोपाल",
    dateLabel: "02 दिसंबर 2026 • 6 पृष्ठ (नमूना)",
    pageCount: 6,
    coverUrl: "/images/epaper/2026-12-02/page-1.svg",
    pdfUrl: "/epaper/anmol-sandesh-demo-2026-12-02.pdf",
    allowDownload: true,
    status: "published",
    pages: buildPages("2026-12-02", [
      { section: "प्रथम पृष्ठ", title: "कृषि निर्यात और ग्रामीण सड़क विस्तार पर विशेष रिपोर्ट" },
      { section: "देश समाचार", title: "नई शिक्षा नीति व कौशल विकास केंद्रों का विस्तार" },
      { section: "मध्य प्रदेश", title: "इंदौर स्वच्छता मॉडल और उज्जैन पर्यटन तैयारी" },
      { section: "बिजनेस अपडेट", title: "बाज़ार सूचकांक व एमएसएमई ऋण सहायता योजना" },
      { section: "खेल जगत", title: "अंतरराष्ट्रीय हॉकी व एथलेटिक्स प्रतियोगिताएं" },
      { section: "संपादकीय", title: "डिजिटल पत्रकारिता और जनसरोकार" },
    ]),
    highlights: [
      "प्रथम पृष्ठ: कृषि निर्यात और ग्रामीण सड़क विस्तार विशेष रिपोर्ट",
      "मध्य प्रदेश: इंदौर स्वच्छता मॉडल व उज्जैन पर्यटन कार्ययोजना",
    ],
    editionsAvailable: ["भोपाल", "इंदौर", "जबलपुर", "ग्वालियर", "उज्जैन", "राष्ट्रीय"],
    isSample: true,
    createdAt: "2026-12-02T06:00:00+05:30",
  },
  {
    id: "epaper-2026-12-01",
    publicationDate: "2026-12-01",
    editionName: "भोपाल एवं राष्ट्रीय मुख्य संस्करण",
    editionNumber: "अंक 102 (डेमो)",
    cityEdition: "भोपाल",
    dateLabel: "01 दिसंबर 2026 • 6 पृष्ठ (नमूना)",
    pageCount: 6,
    coverUrl: "/images/epaper/2026-12-01/page-1.svg",
    allowDownload: false,
    status: "published",
    pages: buildPages("2026-12-01", [
      { section: "प्रथम पृष्ठ", title: "हरित ऊर्जा और सौर परियोजनाओं में भारत की नई उपलब्धि" },
      { section: "देश व विश्व", title: "वैश्विक जलवायु संवाद और भारत की भूमिका" },
      { section: "मध्य प्रदेश", title: "ग्वालियर, रीवा और सागर में औद्योगिक निवेश सम्मेलन" },
      { section: "टेक्नोलॉजी", title: "साइबर सुरक्षा और डिजिटल भुगतान जागरूकता" },
      { section: "धर्म व संस्कृति", title: "दैनिक पंचांग, पर्व परंपरा और तीर्थ विकास" },
      { section: "खेल व युवा", title: "राज्य स्तरीय युवा खेल महोत्सव की शुरुआत" },
    ]),
    highlights: [
      "प्रथम पृष्ठ: हरित ऊर्जा और सौर परियोजनाओं की उपलब्धियां",
      "मध्य प्रदेश: ग्वालियर, रीवा व सागर निवेश सम्मेलन",
    ],
    editionsAvailable: ["भोपाल", "इंदौर", "जबलपुर", "ग्वालियर", "उज्जैन", "राष्ट्रीय"],
    isSample: true,
    createdAt: "2026-12-01T06:00:00+05:30",
  },
];
