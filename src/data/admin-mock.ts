import { PRIMARY_CATEGORIES } from "@/data/categories";
import { SAMPLE_EPAPER_EDITIONS } from "@/data/epaper-editions";
import { SAMPLE_ARTICLES, SAMPLE_BREAKING_NEWS } from "@/data/mock-news";
import type {
  AdminActivityEvent,
  AdminUser,
  MediaItem,
  SiteSettingsDraft,
} from "@/types/admin";
import type {
  ArticleWorkflowStatus,
  BreakingNewsItem,
  CategoryConfig,
  EPaperEdition,
  NewsArticle,
} from "@/types/news";

const DEMO_WORKFLOW_STATUSES: ArticleWorkflowStatus[] = [
  "published",
  "published",
  "published",
  "submitted",
  "in_review",
  "approved",
  "draft",
  "scheduled",
  "published",
  "revision_requested",
  "published",
  "published",
  "rejected",
  "published",
  "draft",
  "archived",
];

export const INITIAL_ADMIN_ARTICLES: NewsArticle[] = SAMPLE_ARTICLES.map(
  (article, idx) => {
    const status = DEMO_WORKFLOW_STATUSES[idx] ?? "published";
    return {
      ...article,
      status,
      seoTitle: article.seoTitle ?? article.title,
      seoDescription: article.seoDescription ?? (article.subheadline || article.summary),
      sourceAttribution: article.sourceAttribution ?? "अनमोल संदेश डेमो सैंपल",
      editorialFeedback:
        status === "rejected" || status === "revision_requested"
          ? "कृपया शीर्षक को संक्षिप्त करें और संदर्भ विवरण जोड़ें (डेमो समीक्षा नोट)।"
          : undefined,
      scheduledFor: status === "scheduled" ? "2026-12-04T07:00" : undefined,
    };
  },
);

export const INITIAL_ADMIN_CATEGORIES: CategoryConfig[] = PRIMARY_CATEGORIES.filter(
  (c) => c.slug !== "home",
).map((cat) => ({
  ...cat,
  isEnabled: true,
}));

export const INITIAL_ADMIN_EPAPERS: EPaperEdition[] = SAMPLE_EPAPER_EDITIONS;

export const INITIAL_ADMIN_BREAKING: BreakingNewsItem[] = SAMPLE_BREAKING_NEWS.map(
  (item, idx) => ({
    ...item,
    priority: idx < 2 ? "high" : "normal",
    isActive: true,
    startsAt: "2026-12-03T06:00",
    endsAt: "2026-12-03T23:59",
  }),
);

export const INITIAL_ADMIN_USERS: AdminUser[] = [
  {
    id: "usr-1",
    name: "डेमो सुपर एडमिन",
    email: "superadmin-demo@anmolsandesh.org",
    role: "super_admin",
    status: "active",
    department: "सिस्टम प्रशासन",
    lastActiveLabel: "अभी सक्रिय (डेमो)",
    isDemo: true,
  },
  {
    id: "usr-2",
    name: "डेमो प्रशासक",
    email: "admin-demo@anmolsandesh.org",
    role: "administrator",
    status: "active",
    department: "न्यूज़रूम संचालन",
    lastActiveLabel: "20 मिनट पहले (डेमो)",
    isDemo: true,
  },
  {
    id: "usr-3",
    name: "डेमो मुख्य संपादक",
    email: "editor-demo@anmolsandesh.org",
    role: "editor",
    status: "active",
    department: "संपादकीय डेस्क",
    lastActiveLabel: "10 मिनट पहले (डेमो)",
    isDemo: true,
  },
  {
    id: "usr-4",
    name: "डेमो उप-संपादक",
    email: "subeditor-demo@anmolsandesh.org",
    role: "sub_editor",
    status: "active",
    department: "मध्य प्रदेश डेस्क",
    lastActiveLabel: "35 मिनट पहले (डेमो)",
    isDemo: true,
  },
  {
    id: "usr-5",
    name: "डेमो संवाददाता",
    email: "reporter-demo@anmolsandesh.org",
    role: "reporter",
    status: "active",
    department: "भोपाल ब्यूरो",
    lastActiveLabel: "1 घंटे पहले (डेमो)",
    isDemo: true,
  },
  {
    id: "usr-6",
    name: "डेमो कंटेंट राइटर",
    email: "writer-demo@anmolsandesh.org",
    role: "content_writer",
    status: "active",
    department: "फीचर व शिक्षा",
    lastActiveLabel: "2 घंटे पहले (डेमो)",
    isDemo: true,
  },
  {
    id: "usr-7",
    name: "डेमो ई-पेपर प्रबंधक",
    email: "epaper-demo@anmolsandesh.org",
    role: "epaper_manager",
    status: "active",
    department: "डिजिटल ई-पेपर डेस्क",
    lastActiveLabel: "45 मिनट पहले (डेमो)",
    isDemo: true,
  },
];

export const INITIAL_MEDIA_ITEMS: MediaItem[] = [
  {
    id: "med-1",
    filename: "lead-digital-india.svg",
    url: "/images/news/lead-digital-india.svg",
    mediaType: "graphic",
    dimensions: "800×450",
    sizeLabel: "2.1 KB (SVG)",
    altText: "राष्ट्रीय बुनियादी ढांचा और डिजिटल भारत विकास प्रतीक चित्र",
    caption: "राष्ट्रीय बुनियादी ढांचा व डिजिटल भारत",
    attribution: "अनमोल संदेश डेस्क (डेमो)",
    uploadedAtLabel: "03 दिसंबर 2026",
    isLocalPreviewOnly: false,
  },
  {
    id: "med-2",
    filename: "mp-bhopal.svg",
    url: "/images/news/mp-bhopal.svg",
    mediaType: "graphic",
    dimensions: "800×450",
    sizeLabel: "1.9 KB (SVG)",
    altText: "भोपाल मध्य प्रदेश स्मार्ट शिक्षा व शहर विकास चित्र",
    caption: "भोपाल स्मार्ट सिटी व शिक्षा",
    attribution: "भोपाल ब्यूरो (डेमो)",
    uploadedAtLabel: "03 दिसंबर 2026",
    isLocalPreviewOnly: false,
  },
  {
    id: "med-3",
    filename: "mp-indore.svg",
    url: "/images/news/mp-indore.svg",
    mediaType: "graphic",
    dimensions: "800×450",
    sizeLabel: "1.8 KB (SVG)",
    altText: "इंदौर आईटी हब और स्वच्छ शहर चित्र",
    caption: "इंदौर स्वच्छता व आईटी हब",
    attribution: "इंदौर संवाददाता (डेमो)",
    uploadedAtLabel: "03 दिसंबर 2026",
    isLocalPreviewOnly: false,
  },
  {
    id: "med-4",
    filename: "politics-assembly.svg",
    url: "/images/news/politics-assembly.svg",
    mediaType: "graphic",
    dimensions: "800×450",
    sizeLabel: "1.9 KB (SVG)",
    altText: "विधानसभा और लोकतांत्रिक संवाद चित्र",
    caption: "विधानसभा व राजनीति",
    attribution: "पॉलिटिकल डेस्क (डेमो)",
    uploadedAtLabel: "03 दिसंबर 2026",
    isLocalPreviewOnly: false,
  },
  {
    id: "med-5",
    filename: "epaper-2026-12-03-p1.svg",
    url: "/images/epaper/2026-12-03/page-1.svg",
    mediaType: "image",
    dimensions: "600×800",
    sizeLabel: "4.2 KB (SVG)",
    altText: "अनमोल संदेश ई-पेपर 03 दिसंबर 2026 प्रथम पृष्ठ",
    caption: "ई-पेपर पृष्ठ 1 (डेमो)",
    attribution: "ई-पेपर डेस्क (डेमो)",
    uploadedAtLabel: "03 दिसंबर 2026",
    isLocalPreviewOnly: false,
  },
  {
    id: "med-6",
    filename: "anmol-sandesh-demo-2026-12-03.pdf",
    url: "/epaper/anmol-sandesh-demo-2026-12-03.pdf",
    mediaType: "pdf",
    dimensions: "A4 • 8 पृष्ठ",
    sizeLabel: "3.1 KB (PDF)",
    altText: "अनमोल संदेश डेमो ई-पेपर PDF (03 दिसंबर 2026)",
    caption: "दैनिक ई-पेपर PDF (डेमो)",
    attribution: "ई-पेपर डेस्क (डेमो)",
    uploadedAtLabel: "03 दिसंबर 2026",
    isLocalPreviewOnly: false,
  },
];

export const INITIAL_ACTIVITY_EVENTS: AdminActivityEvent[] = [
  {
    id: "act-1",
    userName: "डेमो मुख्य संपादक",
    userRole: "editor",
    action: "मुख्य समाचार को प्रकाशित (Published) किया",
    module: "समाचार प्रबंधन",
    timestampLabel: "03 दिसंबर 2026, 10:30 AM",
    status: "success",
    details: "राष्ट्रीय बुनियादी ढांचा और डिजिटल कनेक्टिविटी लेख",
    isDemo: true,
  },
  {
    id: "act-2",
    userName: "डेमो ई-पेपर प्रबंधक",
    userRole: "epaper_manager",
    action: "03 दिसंबर 2026 का 8-पृष्ठ ई-पेपर अंक जोड़ा",
    module: "ई-पेपर प्रबंधन",
    timestampLabel: "03 दिसंबर 2026, 06:30 AM",
    status: "success",
    details: "भोपाल एवं राष्ट्रीय मुख्य संस्करण",
    isDemo: true,
  },
  {
    id: "act-3",
    userName: "डेमो संवाददाता",
    userRole: "reporter",
    action: "भोपाल स्मार्ट क्लासरूम लेख अनुमोदन हेतु प्रस्तुत किया",
    module: "संपादकीय कार्यप्रवाह",
    timestampLabel: "03 दिसंबर 2026, 08:50 AM",
    status: "info",
    details: "स्थिति: Submitted → समीक्षा प्रतीक्षारत",
    isDemo: true,
  },
  {
    id: "act-4",
    userName: "डेमो उप-संपादक",
    userRole: "sub_editor",
    action: "ब्रेकिंग न्यूज़ टिकर प्राथमिकता अपडेट की",
    module: "ब्रेकिंग न्यूज़",
    timestampLabel: "03 दिसंबर 2026, 09:15 AM",
    status: "info",
    details: "5 सक्रिय हेडलाइन क्रमबद्ध",
    isDemo: true,
  },
  {
    id: "act-5",
    userName: "डेमो मुख्य संपादक",
    userRole: "editor",
    action: "एक ड्राफ्ट को संशोधन (Revision) हेतु लौटाया",
    module: "संपादकीय कार्यप्रवाह",
    timestampLabel: "02 दिसंबर 2026, 05:40 PM",
    status: "warning",
    details: "शीर्षक संक्षिप्त करने की टिप्पणी जोड़ी गई",
    isDemo: true,
  },
];

export const INITIAL_SITE_SETTINGS: SiteSettingsDraft = {
  siteName: "अनमोल संदेश",
  englishName: "Anmol Sandesh",
  tagline: "सत्य, संवेदना और संवाद",
  logoLabel: "अस",
  description:
    "अनमोल संदेश — देश, मध्य प्रदेश, राजनीति, व्यापार, खेल, धर्म, मनोरंजन, शिक्षा और टेक्नोलॉजी की विश्वसनीय हिंदी खबरें एवं ई-पेपर।",
  contactEmail: "digital.anmolsandesh@gmail.com",
  contactPhone: "+91 00000 00000 (डेमो प्लेसहोल्डर)",
  officeAddress: "भोपाल, मध्य प्रदेश (डेमो संपादकीय पता)",
  socialLinks: {
    youtube: "https://youtube.com",
    twitter: "https://x.com",
    facebook: "https://facebook.com",
    instagram: "https://instagram.com",
    whatsapp: "https://whatsapp.com",
  },
  defaultSeoTitle: "अनमोल संदेश (Anmol Sandesh) — हिंदी डिजिटल समाचार पत्र",
  defaultSeoDescription:
    "देश, मध्य प्रदेश और दुनिया की ताज़ा, निष्पक्ष और विश्वसनीय हिंदी खबरें।",
  editorialDeskName: "अनमोल संदेश संपादकीय डेस्क",
  editorialEmail: "digital.anmolsandesh@gmail.com",
};
