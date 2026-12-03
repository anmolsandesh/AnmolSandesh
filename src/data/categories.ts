import type { CategoryConfig } from "@/types/news";

export const PRIMARY_CATEGORIES: CategoryConfig[] = [
  {
    slug: "home",
    name: "होम",
    href: "/",
    description: "अनमोल संदेश मुख्य पृष्ठ — देश, मध्य प्रदेश और दुनिया की प्रमुख खबरें।",
  },
  {
    slug: "desh",
    name: "देश",
    href: "/category/desh",
    description: "भारत के प्रमुख राष्ट्रीय समाचार, नीतियां, बुनियादी ढांचा और जनहित की खबरें।",
    subcategories: [
      { slug: "rashtriya", name: "राष्ट्रीय मुद्दे", href: "/category/desh?sub=rashtriya" },
      { slug: "neeti-shasan", name: "नीति और शासन", href: "/category/desh?sub=neeti-shasan" },
      { slug: "rail-parivahan", name: "परिवहन व इंफ्रास्ट्रक्चर", href: "/category/desh?sub=rail-parivahan" },
      { slug: "suraksha", name: "रक्षा और सुरक्षा", href: "/category/desh?sub=suraksha" },
    ],
  },
  {
    slug: "madhya-pradesh",
    name: "मध्य प्रदेश",
    href: "/category/madhya-pradesh",
    description: "भोपाल, इंदौर, जबलपुर, ग्वालियर, उज्जैन सहित मध्य प्रदेश के सभी जिलों की खबरें।",
    subcategories: [
      { slug: "bhopal", name: "भोपाल", href: "/category/madhya-pradesh?district=भोपाल" },
      { slug: "indore", name: "इंदौर", href: "/category/madhya-pradesh?district=इंदौर" },
      { slug: "jabalpur", name: "जबलपुर", href: "/category/madhya-pradesh?district=जबलपुर" },
      { slug: "gwalior", name: "ग्वालियर", href: "/category/madhya-pradesh?district=ग्वालियर" },
      { slug: "ujjain", name: "उज्जैन", href: "/category/madhya-pradesh?district=उज्जैन" },
      { slug: "rewa", name: "रीवा-सतना", href: "/category/madhya-pradesh?district=रीवा" },
    ],
  },
  {
    slug: "rajneeti",
    name: "राजनीति",
    href: "/category/rajneeti",
    description: "संसद, विधानसभा, राजनीतिक दल और नीतिगत विश्लेषण।",
    subcategories: [
      { slug: "sansad", name: "संसद व विधानसभा", href: "/category/rajneeti?sub=sansad" },
      { slug: "chunav", name: "चुनाव और रणनीति", href: "/category/rajneeti?sub=chunav" },
      { slug: "vishleshan", name: "राजनीतिक विश्लेषण", href: "/category/rajneeti?sub=vishleshan" },
    ],
  },
  {
    slug: "duniya",
    name: "दुनिया",
    href: "/category/duniya",
    description: "अंतरराष्ट्रीय घटनाक्रम, भारत-विश्व संबंध और वैश्विक समाचार।",
    subcategories: [
      { slug: "kootneeti", name: "भारत और विश्व", href: "/category/duniya?sub=kootneeti" },
      { slug: "padosi", name: "एशिया व पड़ोसी देश", href: "/category/duniya?sub=padosi" },
    ],
  },
  {
    slug: "manoranjan",
    name: "मनोरंजन",
    href: "/category/manoranjan",
    description: "सिनेमा, ओटीटी, टीवी, संगीत और सांस्कृतिक कार्यक्रम।",
    subcategories: [
      { slug: "cinema", name: "बॉलीवुड व सिनेमा", href: "/category/manoranjan?sub=cinema" },
      { slug: "ott", name: "ओटीटी और वेब सीरीज", href: "/category/manoranjan?sub=ott" },
    ],
  },
  {
    slug: "dharma",
    name: "धर्म और अध्यात्म",
    href: "/category/dharma",
    description: "भारतीय संस्कृति, तीर्थ स्थल, पंचांग, पर्व और आध्यात्मिक विचार।",
    subcategories: [
      { slug: "tirth", name: "तीर्थ और मंदिर", href: "/category/dharma?sub=tirth" },
      { slug: "panchang", name: "पंचांग और पर्व", href: "/category/dharma?sub=panchang" },
    ],
  },
  {
    slug: "khel",
    name: "खेल",
    href: "/category/khel",
    description: "क्रिकेट, हॉकी, एथलेटिक्स, अंतरराष्ट्रीय टूर्नामेंट और खेल विश्लेषण।",
    subcategories: [
      { slug: "cricket", name: "क्रिकेट", href: "/category/khel?sub=cricket" },
      { slug: "olympics", name: "एथलेटिक्स व अन्य खेल", href: "/category/khel?sub=olympics" },
    ],
  },
  {
    slug: "business",
    name: "बिजनेस",
    href: "/category/business",
    description: "शेयर बाज़ार, उद्योग, स्टार्टअप, कृषि व्यापार और व्यक्तिगत वित्त।",
    subcategories: [
      { slug: "market", name: "बाज़ार और निवेश", href: "/category/business?sub=market" },
      { slug: "startup", name: "स्टार्टअप व एमएसएमई", href: "/category/business?sub=startup" },
    ],
  },
  {
    slug: "shiksha",
    name: "शिक्षा",
    href: "/category/shiksha",
    description: "बोर्ड परीक्षा, प्रतियोगी परीक्षाएं, छात्रवृत्ति और करियर मार्गदर्शन।",
    subcategories: [
      { slug: "exams", name: "परीक्षा व परिणाम", href: "/category/shiksha?sub=exams" },
      { slug: "career", name: "करियर व भर्ती", href: "/category/shiksha?sub=career" },
    ],
  },
  {
    slug: "technology",
    name: "टेक्नोलॉजी",
    href: "/category/technology",
    description: "एआई, डिजिटल इंडिया, स्मार्टफोन, साइबर सुरक्षा और नवाचार।",
    subcategories: [
      { slug: "ai", name: "AI और नवाचार", href: "/category/technology?sub=ai" },
      { slug: "gadgets", name: "मोबाइल और गैजेट्स", href: "/category/technology?sub=gadgets" },
    ],
  },
  {
    slug: "videos",
    name: "वीडियो",
    href: "/videos",
    description: "अनमोल संदेश वीडियो बुलेटिन, ग्राउंड रिपोर्ट और विशेष साक्षात्कार।",
  },
  {
    slug: "photos",
    name: "फोटो गैलरी",
    href: "/photos",
    description: "दिन की प्रमुख तस्वीरें, सांस्कृतिक झलकियां और विशेष फोटो फीचर।",
  },
  {
    slug: "epaper",
    name: "ई-पेपर",
    href: "/epaper",
    description: "अनमोल संदेश का दैनिक डिजिटल ई-पेपर संस्करण पढ़ें।",
  },
];

export const MP_DISTRICTS: string[] = [
  "सभी जिले",
  "भोपाल",
  "इंदौर",
  "जबलपुर",
  "ग्वालियर",
  "उज्जैन",
  "रीवा",
  "सागर",
];

export function getCategoryBySlug(slug: string): CategoryConfig | undefined {
  return PRIMARY_CATEGORIES.find((cat) => cat.slug === slug);
}
