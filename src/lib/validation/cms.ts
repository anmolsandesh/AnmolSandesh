import type {
  ArticleWorkflowStatus,
  EPaperStatus,
  NewsSourceType,
  SocialEmbedItem,
  SocialEmbedPlatform,
} from "@/types/news";

export interface ValidationIssue {
  field: string;
  issue: string;
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string; details: ValidationIssue[] };

export const ARTICLE_WORKFLOW_STATUS_SET = new Set<ArticleWorkflowStatus>([
  "draft",
  "submitted",
  "in_review",
  "approved",
  "scheduled",
  "published",
  "rejected",
  "revision_requested",
  "archived",
]);

export const NEWS_SORT_ALLOWLIST = [
  "published_at_desc",
  "published_at_asc",
  "updated_at_desc",
  "views_desc",
] as const;
export type NewsSortKey = (typeof NEWS_SORT_ALLOWLIST)[number];

const SOURCE_TYPES = new Set<NewsSourceType>(["sample", "editorial", "rss", "ai"]);
const EPAPER_STATUSES = new Set<EPaperStatus>(["draft", "published", "archived"]);

export function isNonEmptyString(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

export function isValidUuid(val: unknown): val is string {
  return (
    typeof val === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim())
  );
}

export function isValidSlug(val: unknown): val is string {
  return (
    typeof val === "string" &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(val.trim()) &&
    val.trim().length <= 180
  );
}

export function isValidIsoDateYmd(val: unknown): val is string {
  if (typeof val !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return false;
  const parsed = new Date(`${val.trim()}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(val.trim());
}

export function isValidSafeUrlOrPath(val: unknown): val is string {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function parsePaginationParams(searchParams: URLSearchParams): {
  page: number;
  limit: number;
} {
  const rawPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const rawLimit = Number.parseInt(searchParams.get("limit") ?? "20", 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(rawPage, 5000) : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 50) : 20;
  return { page, limit };
}

export function parseNewsListQuery(searchParams: URLSearchParams) {
  const { page, limit } = parsePaginationParams(searchParams);
  const q = searchParams.get("q")?.trim().slice(0, 100) ?? "";
  const category = searchParams.get("category")?.trim() ?? "";
  const subcategory = searchParams.get("subcategory")?.trim() ?? "";
  const statusRaw = searchParams.get("status")?.trim() as ArticleWorkflowStatus | undefined;
  const status =
    statusRaw && ARTICLE_WORKFLOW_STATUS_SET.has(statusRaw) ? statusRaw : undefined;
  const author = searchParams.get("author")?.trim().slice(0, 120) ?? "";
  const createdBy = searchParams.get("createdBy")?.trim() ?? "";
  const dateFrom = searchParams.get("dateFrom")?.trim() ?? "";
  const dateTo = searchParams.get("dateTo")?.trim() ?? "";
  const sortRaw = searchParams.get("sort")?.trim() as NewsSortKey | undefined;
  const sort: NewsSortKey =
    sortRaw && (NEWS_SORT_ALLOWLIST as readonly string[]).includes(sortRaw)
      ? sortRaw
      : "published_at_desc";
  const scope = searchParams.get("scope")?.trim() === "cms" ? "cms" : "public";

  return {
    page,
    limit,
    q,
    category,
    subcategory,
    status,
    author,
    createdBy,
    dateFrom: isValidIsoDateYmd(dateFrom) ? dateFrom : undefined,
    dateTo: isValidIsoDateYmd(dateTo) ? dateTo : undefined,
    sort,
    scope,
  };
}

const SOCIAL_EMBED_PLATFORMS = new Set<SocialEmbedPlatform>([
  "youtube",
  "x",
  "instagram",
  "facebook",
  "whatsapp",
  "telegram",
  "other",
]);

function inferSocialPlatform(urlStr: string): SocialEmbedPlatform {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    if (host.includes("youtube.com") || host.includes("youtu.be")) return "youtube";
    if (host.includes("twitter.com") || host === "x.com" || host.endsWith(".x.com")) return "x";
    if (host.includes("instagram.com")) return "instagram";
    if (host.includes("facebook.com") || host.includes("fb.watch")) return "facebook";
    if (host.includes("whatsapp.com") || host.includes("wa.me")) return "whatsapp";
    if (host.includes("t.me") || host.includes("telegram.me")) return "telegram";
    return "other";
  } catch {
    return "other";
  }
}

export function sanitizeSocialEmbeds(raw: unknown): SocialEmbedItem[] {
  if (!Array.isArray(raw)) return [];
  const out: SocialEmbedItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const rawUrl = typeof obj.url === "string" ? obj.url.trim() : "";
    if (!rawUrl || rawUrl.length > 500) continue;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
    } catch {
      continue;
    }
    const rawPlatform =
      typeof obj.platform === "string" ? (obj.platform.trim() as SocialEmbedPlatform) : undefined;
    const platform =
      rawPlatform && SOCIAL_EMBED_PLATFORMS.has(rawPlatform)
        ? rawPlatform
        : inferSocialPlatform(rawUrl);
    const caption =
      typeof obj.caption === "string" && obj.caption.trim()
        ? obj.caption.trim().slice(0, 220)
        : undefined;
    out.push({ platform, url: rawUrl, caption });
    if (out.length >= 6) break;
  }
  return out;
}

export interface ValidatedNewsCreateInput {
  title: string;
  slug?: string;
  subheadline?: string;
  summary: string;
  content: string[];
  categorySlug: string;
  subcategory?: string;
  district?: string;
  location?: string;
  imageUrl: string;
  imageAlt: string;
  imageCaption?: string;
  imageAttribution?: string;
  additionalImages?: string[];
  socialEmbeds?: SocialEmbedItem[];
  author?: string;
  sourceAttribution?: string;
  sourceUrl?: string;
  supportingNotes?: string;
  seoTitle?: string;
  seoDescription?: string;
  tags: string[];
  isLead?: boolean;
  isTopStory?: boolean;
  isBreaking?: boolean;
  isTrending?: boolean;
  readTimeMinutes?: number;
  sourceType: NewsSourceType;
}

export function validateNewsCreatePayload(
  body: unknown,
): ValidationResult<ValidatedNewsCreateInput> {
  if (typeof body !== "object" || body === null) {
    return { ok: false, message: "अमान्य अनुरोध डेटा।", details: [] };
  }
  const b = body as Record<string, unknown>;
  const details: ValidationIssue[] = [];

  const title = typeof b.title === "string" ? b.title.trim() : "";
  if (title.length < 8 || title.length > 255) {
    details.push({ field: "title", issue: "शीर्षक 8 से 255 अक्षरों के बीच होना चाहिए।" });
  }

  const slug = typeof b.slug === "string" && b.slug.trim() ? b.slug.trim() : undefined;
  if (slug && !isValidSlug(slug)) {
    details.push({ field: "slug", issue: "स्लग केवल छोटे अक्षरों, अंकों व डैश (-) में हो।" });
  }

  const summary = typeof b.summary === "string" ? b.summary.trim() : "";
  if (summary.length < 15 || summary.length > 1000) {
    details.push({ field: "summary", issue: "सारांश कम से कम 15 अक्षरों का होना चाहिए।" });
  }

  let content: string[] = [];
  if (Array.isArray(b.content)) {
    content = b.content
      .filter((p): p is string => typeof p === "string")
      .map((p) => p.trim())
      .filter(Boolean);
  } else if (typeof b.content === "string") {
    content = b.content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }
  if (content.length === 0) {
    details.push({ field: "content", issue: "लेख में कम से कम एक अनुच्छेद आवश्यक है।" });
  }

  const categorySlug = typeof b.categorySlug === "string" ? b.categorySlug.trim() : "";
  if (!isValidSlug(categorySlug)) {
    details.push({ field: "categorySlug", issue: "मान्य श्रेणी स्लग आवश्यक है।" });
  }

  const imageUrl =
    typeof b.imageUrl === "string" && b.imageUrl.trim()
      ? b.imageUrl.trim()
      : "/images/news/lead-digital-india.svg";
  if (!isValidSafeUrlOrPath(imageUrl)) {
    details.push({ field: "imageUrl", issue: "अमान्य चित्र URL या पथ।" });
  }

  const imageAlt =
    typeof b.imageAlt === "string" && b.imageAlt.trim() ? b.imageAlt.trim() : title;

  const tags = Array.isArray(b.tags)
    ? b.tags
        .filter((t): t is string => typeof t === "string")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 15)
    : [];

  const sourceTypeRaw = typeof b.sourceType === "string" ? b.sourceType : "editorial";
  const sourceType: NewsSourceType = SOURCE_TYPES.has(sourceTypeRaw as NewsSourceType)
    ? (sourceTypeRaw as NewsSourceType)
    : "editorial";

  if (b.sourceUrl && !isValidSafeUrlOrPath(b.sourceUrl)) {
    details.push({ field: "sourceUrl", issue: "अमान्य स्रोत URL।" });
  }

  if (details.length > 0) {
    return { ok: false, message: details[0].issue, details };
  }

  return {
    ok: true,
    data: {
      title,
      slug,
      subheadline: typeof b.subheadline === "string" ? b.subheadline.trim() || undefined : undefined,
      summary,
      content,
      categorySlug,
      subcategory: typeof b.subcategory === "string" ? b.subcategory.trim() || undefined : undefined,
      district: typeof b.district === "string" ? b.district.trim() || undefined : undefined,
      location:
        typeof b.location === "string" ? b.location.trim().slice(0, 120) || undefined : undefined,
      imageUrl,
      imageAlt: imageAlt.slice(0, 255),
      imageCaption: typeof b.imageCaption === "string" ? b.imageCaption.trim() || undefined : undefined,
      imageAttribution:
        typeof b.imageAttribution === "string" ? b.imageAttribution.trim() || undefined : undefined,
      additionalImages: Array.isArray(b.additionalImages)
        ? b.additionalImages.filter((u): u is string => isValidSafeUrlOrPath(u))
        : undefined,
      socialEmbeds: Array.isArray(b.socialEmbeds)
        ? sanitizeSocialEmbeds(b.socialEmbeds)
        : undefined,
      author: typeof b.author === "string" ? b.author.trim() || undefined : undefined,
      sourceAttribution:
        typeof b.sourceAttribution === "string" ? b.sourceAttribution.trim() || undefined : undefined,
      sourceUrl: typeof b.sourceUrl === "string" ? b.sourceUrl.trim() || undefined : undefined,
      supportingNotes:
        typeof b.supportingNotes === "string"
          ? b.supportingNotes.trim().slice(0, 2000) || undefined
          : undefined,
      seoTitle: typeof b.seoTitle === "string" ? b.seoTitle.trim() || undefined : undefined,
      seoDescription:
        typeof b.seoDescription === "string" ? b.seoDescription.trim() || undefined : undefined,
      tags,
      isLead: typeof b.isLead === "boolean" ? b.isLead : undefined,
      isTopStory: typeof b.isTopStory === "boolean" ? b.isTopStory : undefined,
      isBreaking: typeof b.isBreaking === "boolean" ? b.isBreaking : undefined,
      isTrending: typeof b.isTrending === "boolean" ? b.isTrending : undefined,
      readTimeMinutes:
        typeof b.readTimeMinutes === "number" && b.readTimeMinutes >= 1 && b.readTimeMinutes <= 60
          ? Math.round(b.readTimeMinutes)
          : undefined,
      sourceType,
    },
  };
}

export function validateNewsPatchPayload(
  body: unknown,
): ValidationResult<Partial<ValidatedNewsCreateInput>> {
  if (typeof body !== "object" || body === null) {
    return { ok: false, message: "अमान्य अनुरोध डेटा।", details: [] };
  }
  const b = body as Record<string, unknown>;
  // Block status spoofing on general PATCH
  if ("status" in b || "workflowStatus" in b) {
    return {
      ok: false,
      message: "लेख स्थिति बदलने के लिए समर्पित कार्यप्रवाह API का उपयोग करें।",
      details: [{ field: "status", issue: "direct_status_mutation_disallowed" }],
    };
  }

  const out: Partial<ValidatedNewsCreateInput> = {};
  const details: ValidationIssue[] = [];

  if (b.title !== undefined) {
    if (typeof b.title !== "string" || b.title.trim().length < 8 || b.title.trim().length > 255) {
      details.push({ field: "title", issue: "शीर्षक 8 से 255 अक्षरों का होना चाहिए।" });
    } else {
      out.title = b.title.trim();
    }
  }
  if (b.slug !== undefined) {
    if (!isValidSlug(b.slug)) {
      details.push({ field: "slug", issue: "अमान्य स्लग।" });
    } else {
      out.slug = b.slug.trim();
    }
  }
  if (b.summary !== undefined) {
    if (typeof b.summary !== "string" || b.summary.trim().length < 15) {
      details.push({ field: "summary", issue: "सारांश कम से कम 15 अक्षरों का होना चाहिए।" });
    } else {
      out.summary = b.summary.trim();
    }
  }
  if (b.content !== undefined) {
    const arr = Array.isArray(b.content)
      ? b.content.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean)
      : typeof b.content === "string"
        ? b.content.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean)
        : [];
    if (arr.length === 0) {
      details.push({ field: "content", issue: "कम से कम एक अनुच्छेद आवश्यक है।" });
    } else {
      out.content = arr;
    }
  }
  if (b.categorySlug !== undefined) {
    if (!isValidSlug(b.categorySlug)) {
      details.push({ field: "categorySlug", issue: "अमान्य श्रेणी स्लग।" });
    } else {
      out.categorySlug = b.categorySlug.trim();
    }
  }
  if (b.imageUrl !== undefined) {
    if (!isValidSafeUrlOrPath(b.imageUrl)) {
      details.push({ field: "imageUrl", issue: "अमान्य चित्र URL।" });
    } else {
      out.imageUrl = b.imageUrl.trim();
    }
  }
  if (typeof b.subheadline === "string") out.subheadline = b.subheadline.trim();
  if (typeof b.subcategory === "string") out.subcategory = b.subcategory.trim();
  if (typeof b.district === "string") out.district = b.district.trim();
  if (typeof b.location === "string") out.location = b.location.trim().slice(0, 120);
  if (typeof b.supportingNotes === "string") {
    out.supportingNotes = b.supportingNotes.trim().slice(0, 2000);
  }
  if (b.sourceUrl !== undefined) {
    if (b.sourceUrl === "" || b.sourceUrl === null) {
      out.sourceUrl = undefined;
    } else if (!isValidSafeUrlOrPath(b.sourceUrl)) {
      details.push({ field: "sourceUrl", issue: "अमान्य स्रोत URL।" });
    } else {
      out.sourceUrl = b.sourceUrl.trim();
    }
  }
  if (typeof b.imageAlt === "string") out.imageAlt = b.imageAlt.trim().slice(0, 255);
  if (typeof b.imageCaption === "string") out.imageCaption = b.imageCaption.trim();
  if (typeof b.imageAttribution === "string") out.imageAttribution = b.imageAttribution.trim();
  if (typeof b.author === "string") out.author = b.author.trim();
  if (typeof b.seoTitle === "string") out.seoTitle = b.seoTitle.trim();
  if (typeof b.seoDescription === "string") out.seoDescription = b.seoDescription.trim();
  if (typeof b.isLead === "boolean") out.isLead = b.isLead;
  if (typeof b.isTopStory === "boolean") out.isTopStory = b.isTopStory;
  if (typeof b.isBreaking === "boolean") out.isBreaking = b.isBreaking;
  if (typeof b.isTrending === "boolean") out.isTrending = b.isTrending;
  if (typeof b.sourceAttribution === "string") {
    out.sourceAttribution = b.sourceAttribution.trim().slice(0, 255);
  }
  if (Array.isArray(b.additionalImages)) {
    out.additionalImages = b.additionalImages
      .filter((u): u is string => isValidSafeUrlOrPath(u))
      .map((u) => u.trim())
      .slice(0, 12);
  }
  if (Array.isArray(b.socialEmbeds)) {
    out.socialEmbeds = sanitizeSocialEmbeds(b.socialEmbeds);
  }
  if (Array.isArray(b.tags)) {
    out.tags = b.tags
      .filter((t): t is string => typeof t === "string")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 15);
  }

  if (details.length > 0) {
    return { ok: false, message: details[0].issue, details };
  }
  return { ok: true, data: out };
}

export function validateCategoryPayload(
  body: unknown,
  isPatch = false,
): ValidationResult<{
  slug?: string;
  name?: string;
  description?: string;
  imageUrl?: string;
  displayOrder?: number;
  isEnabled?: boolean;
}> {
  if (typeof body !== "object" || body === null) {
    return { ok: false, message: "अमान्य श्रेणी डेटा।", details: [] };
  }
  const b = body as Record<string, unknown>;
  const details: ValidationIssue[] = [];

  const name = typeof b.name === "string" ? b.name.trim() : undefined;
  if (!isPatch && (!name || name.length < 2 || name.length > 80)) {
    details.push({ field: "name", issue: "श्रेणी नाम 2 से 80 अक्षरों का होना चाहिए।" });
  }
  const slug = typeof b.slug === "string" ? b.slug.trim() : undefined;
  if ((!isPatch && !isValidSlug(slug)) || (slug !== undefined && !isValidSlug(slug))) {
    details.push({ field: "slug", issue: "श्रेणी स्लग अमान्य है।" });
  }
  const description = typeof b.description === "string" ? b.description.trim() : undefined;
  const imageUrl = typeof b.imageUrl === "string" && b.imageUrl.trim() ? b.imageUrl.trim() : undefined;
  if (imageUrl && !isValidSafeUrlOrPath(imageUrl)) {
    details.push({ field: "imageUrl", issue: "अमान्य श्रेणी चित्र URL।" });
  }

  if (details.length > 0) return { ok: false, message: details[0].issue, details };

  return {
    ok: true,
    data: {
      slug,
      name,
      description,
      imageUrl,
      displayOrder:
        typeof b.displayOrder === "number" && b.displayOrder >= 0
          ? Math.round(b.displayOrder)
          : undefined,
      isEnabled: typeof b.isEnabled === "boolean" ? b.isEnabled : undefined,
    },
  };
}

export function validateSubcategoryPayload(
  body: unknown,
  isPatch = false,
): ValidationResult<{
  slug?: string;
  name?: string;
  kind?: "topic" | "district" | "beat";
  sortOrder?: number;
  isEnabled?: boolean;
}> {
  if (typeof body !== "object" || body === null) {
    return { ok: false, message: "अमान्य उप-श्रेणी डेटा।", details: [] };
  }
  const b = body as Record<string, unknown>;
  const details: ValidationIssue[] = [];
  const name = typeof b.name === "string" ? b.name.trim() : undefined;
  const slug = typeof b.slug === "string" ? b.slug.trim() : undefined;

  if (!isPatch && (!name || name.length < 2 || name.length > 80)) {
    details.push({ field: "name", issue: "उप-श्रेणी नाम आवश्यक है।" });
  }
  if ((!isPatch && !isValidSlug(slug)) || (slug !== undefined && !isValidSlug(slug))) {
    details.push({ field: "slug", issue: "उप-श्रेणी स्लग अमान्य है।" });
  }
  const kind =
    b.kind === "topic" || b.kind === "district" || b.kind === "beat"
      ? b.kind
      : undefined;

  if (details.length > 0) return { ok: false, message: details[0].issue, details };
  return {
    ok: true,
    data: {
      slug,
      name,
      kind,
      sortOrder:
        typeof b.sortOrder === "number" && b.sortOrder >= 0
          ? Math.round(b.sortOrder)
          : undefined,
      isEnabled: typeof b.isEnabled === "boolean" ? b.isEnabled : undefined,
    },
  };
}

export function validateEpaperPayload(
  body: unknown,
  isPatch = false,
): ValidationResult<{
  publicationDate?: string;
  editionName?: string;
  editionNumber?: string;
  cityEdition?: string;
  coverUrl?: string;
  pdfUrl?: string;
  allowDownload?: boolean;
  status?: EPaperStatus;
  highlights?: string[];
  editionsAvailable?: string[];
}> {
  if (typeof body !== "object" || body === null) {
    return { ok: false, message: "अमान्य ई-पेपर डेटा।", details: [] };
  }
  const b = body as Record<string, unknown>;
  const details: ValidationIssue[] = [];

  if (!isPatch && !isValidIsoDateYmd(b.publicationDate)) {
    details.push({ field: "publicationDate", issue: "प्रकाशन तिथि YYYY-MM-DD प्रारूप में आवश्यक है।" });
  }
  if (isPatch && b.publicationDate !== undefined && !isValidIsoDateYmd(b.publicationDate)) {
    details.push({ field: "publicationDate", issue: "अमान्य प्रकाशन तिथि।" });
  }
  const editionName = typeof b.editionName === "string" ? b.editionName.trim() : undefined;
  if (!isPatch && (!editionName || editionName.length < 3)) {
    details.push({ field: "editionName", issue: "संस्करण का नाम आवश्यक है।" });
  }
  const coverUrl = typeof b.coverUrl === "string" ? b.coverUrl.trim() : undefined;
  if (!isPatch && !isValidSafeUrlOrPath(coverUrl)) {
    details.push({ field: "coverUrl", issue: "कवर चित्र URL आवश्यक है।" });
  } else if (coverUrl !== undefined && !isValidSafeUrlOrPath(coverUrl)) {
    details.push({ field: "coverUrl", issue: "अमान्य कवर URL।" });
  }
  if (b.pdfUrl && !isValidSafeUrlOrPath(b.pdfUrl)) {
    details.push({ field: "pdfUrl", issue: "अमान्य PDF URL।" });
  }
  const status =
    typeof b.status === "string" && EPAPER_STATUSES.has(b.status as EPaperStatus)
      ? (b.status as EPaperStatus)
      : undefined;

  if (details.length > 0) return { ok: false, message: details[0].issue, details };
  return {
    ok: true,
    data: {
      publicationDate: typeof b.publicationDate === "string" ? b.publicationDate.trim() : undefined,
      editionName,
      editionNumber: typeof b.editionNumber === "string" ? b.editionNumber.trim() : undefined,
      cityEdition: typeof b.cityEdition === "string" ? b.cityEdition.trim() : undefined,
      coverUrl,
      pdfUrl: typeof b.pdfUrl === "string" ? b.pdfUrl.trim() || undefined : undefined,
      allowDownload: typeof b.allowDownload === "boolean" ? b.allowDownload : undefined,
      status,
      highlights: Array.isArray(b.highlights)
        ? b.highlights.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean)
        : undefined,
      editionsAvailable: Array.isArray(b.editionsAvailable)
        ? b.editionsAvailable.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean)
        : undefined,
    },
  };
}

export function validateBreakingNewsPayload(
  body: unknown,
  isPatch = false,
): ValidationResult<{
  headline?: string;
  href?: string;
  categoryLabel?: string;
  priority?: "high" | "normal";
  sortOrder?: number;
  isActive?: boolean;
  startsAt?: string;
  endsAt?: string;
}> {
  if (typeof body !== "object" || body === null) {
    return { ok: false, message: "अमान्य ब्रेकिंग न्यूज़ डेटा।", details: [] };
  }
  const b = body as Record<string, unknown>;
  const details: ValidationIssue[] = [];

  const headline = typeof b.headline === "string" ? b.headline.trim() : undefined;
  if (!isPatch && (!headline || headline.length < 6 || headline.length > 280)) {
    details.push({ field: "headline", issue: "हेडलाइन 6 से 280 अक्षरों के बीच आवश्यक है।" });
  }

  const href = typeof b.href === "string" ? b.href.trim() : undefined;
  if (!isPatch && !isValidSafeUrlOrPath(href ?? "/news")) {
    details.push({ field: "href", issue: "अमान्य लिंक URL।" });
  } else if (href !== undefined && !isValidSafeUrlOrPath(href)) {
    details.push({ field: "href", issue: "अमान्य लिंक URL।" });
  }

  const startsAt = typeof b.startsAt === "string" && b.startsAt.trim() ? b.startsAt.trim() : undefined;
  const endsAt = typeof b.endsAt === "string" && b.endsAt.trim() ? b.endsAt.trim() : undefined;
  if (startsAt && endsAt) {
    const s = new Date(startsAt);
    const e = new Date(endsAt);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e.getTime() <= s.getTime()) {
      details.push({ field: "endsAt", issue: "समाप्ति समय प्रारंभ समय के बाद का होना चाहिए।" });
    }
  }

  if (details.length > 0) return { ok: false, message: details[0].issue, details };
  return {
    ok: true,
    data: {
      headline,
      href: href ?? (isPatch ? undefined : "/news"),
      categoryLabel: typeof b.categoryLabel === "string" ? b.categoryLabel.trim() : undefined,
      priority: b.priority === "high" || b.priority === "normal" ? b.priority : undefined,
      sortOrder:
        typeof b.sortOrder === "number" && b.sortOrder >= 0 ? Math.round(b.sortOrder) : undefined,
      isActive: typeof b.isActive === "boolean" ? b.isActive : undefined,
      startsAt,
      endsAt,
    },
  };
}
