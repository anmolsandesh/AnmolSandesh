import type { NewsSortKey } from "@/lib/validation/cms";
import type {
  AdminActivityEvent,
  AdminRole,
  MediaItem,
  SiteSettingsDraft,
} from "@/types/admin";
import type {
  ArticleWorkflowStatus,
  BreakingNewsItem,
  CategoryConfig,
  EPaperEdition,
  EPaperPage,
  EPaperStatus,
  NewsArticle,
  NewsSourceType,
  SocialEmbedItem,
} from "@/types/news";

export interface ActorContext {
  userId: string;
  name: string;
  role: AdminRole;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AuditEntryInput {
  actor: ActorContext;
  action: string;
  entityType:
    | "news"
    | "category"
    | "media"
    | "epaper"
    | "breaking"
    | "user"
    | "settings"
    | "auth";
  entityId?: string | null;
  entityLabel: string;
  status: "success" | "warning" | "info";
  details?: string;
}

export interface NewsQueryOptions {
  page: number;
  limit: number;
  q?: string;
  categorySlug?: string;
  subcategory?: string;
  status?: ArticleWorkflowStatus;
  author?: string;
  createdBy?: string;
  dateFrom?: string;
  dateTo?: string;
  sort: NewsSortKey;
  publicOnly: boolean;
  includeSample: boolean;
  restrictToCreatorId?: string;
  includePublishedForReporter?: boolean;
}

export interface NewsCreateParams {
  slug: string;
  title: string;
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
  author: string;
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
  readTimeMinutes: number;
  sourceType: NewsSourceType;
}

export interface SubcategoryDTO {
  id: string;
  categoryId: string;
  slug: string;
  name: string;
  href: string;
  kind: "topic" | "district" | "beat";
  sortOrder: number;
  isEnabled: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  totalItems: number;
}

export interface ExtendedMediaItem extends MediaItem {
  storageKey?: string;
  checksumSha256?: string;
  assetKind?: "image" | "graphic" | "pdf";
}

export interface MediaQueryOptions {
  page: number;
  limit: number;
  q?: string;
  kind?: "image" | "graphic" | "pdf";
}

export interface MediaCreateParams {
  filename: string;
  publicUrl: string;
  storageKey: string;
  assetKind: "image" | "graphic" | "pdf";
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  checksumSha256: string;
  altText: string;
  caption: string;
  attribution: string;
  isSample: boolean;
}

export interface EpaperQueryOptions {
  page: number;
  limit: number;
  city?: string;
  date?: string;
  status?: EPaperStatus;
  publicOnly: boolean;
  includeSample: boolean;
}

export interface EpaperPageCreateParams {
  pageNumber?: number;
  title: string;
  sectionLabel: string;
  imageUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
}

export interface BreakingQueryOptions {
  publicOnly: boolean;
  includeSample: boolean;
  now?: Date;
}

export interface CmsBackend {
  // News
  queryNews(options: NewsQueryOptions): Promise<PaginatedResult<NewsArticle>>;
  getNewsByIdOrSlug(idOrSlug: string): Promise<NewsArticle | null>;
  createNews(input: NewsCreateParams, actor: ActorContext): Promise<NewsArticle>;
  updateNews(
    id: string,
    patch: Partial<NewsCreateParams>,
    actor: ActorContext,
  ): Promise<NewsArticle>;
  transitionNewsStatus(
    id: string,
    nextStatus: ArticleWorkflowStatus,
    options: { reason?: string; scheduledFor?: string; unpublishToStatus?: "draft" | "approved" },
    actor: ActorContext,
  ): Promise<NewsArticle>;
  assignNewsReviewer?(
    id: string,
    reviewerId: string | null,
    note: string | undefined,
    actor: ActorContext,
  ): Promise<NewsArticle>;
  softDeleteNews(id: string, actor: ActorContext): Promise<void>;

  // Categories & Subcategories
  listCategories(includeDisabled: boolean): Promise<CategoryConfig[]>;
  getCategoryByIdOrSlug(idOrSlug: string): Promise<CategoryConfig | null>;
  createCategory(
    input: {
      slug: string;
      name: string;
      description: string;
      imageUrl?: string;
      displayOrder: number;
      isEnabled: boolean;
    },
    actor: ActorContext,
  ): Promise<CategoryConfig>;
  updateCategory(
    idOrSlug: string,
    patch: {
      slug?: string;
      name?: string;
      description?: string;
      imageUrl?: string;
      displayOrder?: number;
      isEnabled?: boolean;
    },
    actor: ActorContext,
  ): Promise<CategoryConfig>;
  deleteCategory(idOrSlug: string, actor: ActorContext): Promise<void>;
  listSubcategories(categoryIdOrSlug: string): Promise<SubcategoryDTO[]>;
  createSubcategory(
    categoryIdOrSlug: string,
    input: {
      slug: string;
      name: string;
      kind: "topic" | "district" | "beat";
      sortOrder: number;
      isEnabled: boolean;
    },
    actor: ActorContext,
  ): Promise<SubcategoryDTO>;
  updateSubcategory(
    categoryIdOrSlug: string,
    subId: string,
    patch: {
      slug?: string;
      name?: string;
      kind?: "topic" | "district" | "beat";
      sortOrder?: number;
      isEnabled?: boolean;
    },
    actor: ActorContext,
  ): Promise<SubcategoryDTO>;
  deleteSubcategory(
    categoryIdOrSlug: string,
    subId: string,
    actor: ActorContext,
  ): Promise<void>;

  // Media
  queryMedia(options: MediaQueryOptions): Promise<PaginatedResult<ExtendedMediaItem>>;
  getMediaById(id: string): Promise<ExtendedMediaItem | null>;
  createMedia(input: MediaCreateParams, actor: ActorContext): Promise<ExtendedMediaItem>;
  updateMedia(
    id: string,
    patch: { altText?: string; caption?: string; attribution?: string; filename?: string },
    actor: ActorContext,
  ): Promise<ExtendedMediaItem>;
  deleteMedia(id: string, actor: ActorContext): Promise<void>;

  // E-Paper & Pages
  queryEpaperEditions(options: EpaperQueryOptions): Promise<PaginatedResult<EPaperEdition>>;
  getEpaperByIdOrDate(idOrDate: string): Promise<EPaperEdition | null>;
  createEpaperEdition(
    input: {
      publicationDate: string;
      editionName: string;
      editionNumber?: string;
      cityEdition: string;
      coverUrl: string;
      pdfUrl?: string;
      allowDownload: boolean;
      status: EPaperStatus;
      highlights: string[];
      editionsAvailable: string[];
      pages?: EpaperPageCreateParams[];
    },
    actor: ActorContext,
  ): Promise<EPaperEdition>;
  updateEpaperEdition(
    id: string,
    patch: {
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
    },
    actor: ActorContext,
  ): Promise<EPaperEdition>;
  deleteEpaperEdition(id: string, actor: ActorContext): Promise<void>;
  addEpaperPage(
    editionId: string,
    input: EpaperPageCreateParams,
    actor: ActorContext,
  ): Promise<EPaperEdition>;
  updateEpaperPage(
    editionId: string,
    pageId: string,
    patch: Partial<EpaperPageCreateParams>,
    actor: ActorContext,
  ): Promise<EPaperEdition>;
  deleteEpaperPage(
    editionId: string,
    pageId: string,
    actor: ActorContext,
  ): Promise<EPaperEdition>;
  reorderEpaperPages(
    editionId: string,
    orderedPageIds: string[],
    actor: ActorContext,
  ): Promise<EPaperPage[]>;
  attachEpaperPdf(
    editionId: string,
    pdfUrl: string,
    allowDownload: boolean,
    actor: ActorContext,
  ): Promise<EPaperEdition>;
  publishEpaperEdition(
    editionId: string,
    nextStatus: EPaperStatus,
    actor: ActorContext,
  ): Promise<EPaperEdition>;

  // Breaking News
  queryBreakingNews(options: BreakingQueryOptions): Promise<BreakingNewsItem[]>;
  createBreakingNews(
    input: {
      headline: string;
      href: string;
      categoryLabel: string;
      priority: "high" | "normal";
      sortOrder: number;
      isActive: boolean;
      startsAt?: string;
      endsAt?: string;
    },
    actor: ActorContext,
  ): Promise<BreakingNewsItem>;
  updateBreakingNews(
    id: string,
    patch: {
      headline?: string;
      href?: string;
      categoryLabel?: string;
      priority?: "high" | "normal";
      sortOrder?: number;
      isActive?: boolean;
      startsAt?: string;
      endsAt?: string;
    },
    actor: ActorContext,
  ): Promise<BreakingNewsItem>;
  deleteBreakingNews(id: string, actor: ActorContext): Promise<void>;

  // Settings & Audit
  getSettings(): Promise<SiteSettingsDraft>;
  updateSettings(
    patch: Partial<SiteSettingsDraft>,
    actor: ActorContext,
  ): Promise<SiteSettingsDraft>;
  listActivityLogs(limit?: number): Promise<AdminActivityEvent[]>;
  recordAudit(entry: AuditEntryInput): Promise<void>;
}
