export type NewsSourceType = "sample" | "editorial" | "rss" | "ai";

export type SocialEmbedPlatform =
  | "youtube"
  | "x"
  | "instagram"
  | "facebook"
  | "whatsapp"
  | "telegram"
  | "other";

export interface SocialEmbedItem {
  platform: SocialEmbedPlatform;
  url: string;
  caption?: string;
}

export type ArticleWorkflowStatus =
  | "draft"
  | "submitted"
  | "in_review"
  | "approved"
  | "scheduled"
  | "published"
  | "rejected"
  | "revision_requested"
  | "archived";

export interface NewsArticle {
  id: string;
  slug: string;
  title: string;
  subheadline?: string;
  summary: string;
  content: string[];
  categorySlug: string;
  categoryName: string;
  subcategory?: string;
  district?: string;
  imageUrl: string;
  imageAlt: string;
  imageCaption?: string;
  imageAttribution?: string;
  additionalImages?: string[];
  socialEmbeds?: SocialEmbedItem[];
  publishedAt: string;
  createdAt?: string;
  updatedAt?: string;
  scheduledFor?: string;
  publishedTimeLabel: string;
  author: string;
  authorEmail?: string;
  createdBy?: string;
  location?: string;
  sourceAttribution?: string;
  sourceUrl?: string;
  supportingNotes?: string;
  assignedReviewerId?: string;
  assignedReviewerName?: string;
  seoTitle?: string;
  seoDescription?: string;
  status?: ArticleWorkflowStatus;
  editorialFeedback?: string;
  readTimeMinutes: number;
  isLead?: boolean;
  isTopStory?: boolean;
  isBreaking?: boolean;
  isTrending?: boolean;
  isSample: boolean;
  sourceType: NewsSourceType;
  tags: string[];
}

export interface SubcategoryLink {
  slug: string;
  name: string;
  href: string;
}

export interface CategoryConfig {
  id?: string;
  slug: string;
  name: string;
  href: string;
  description: string;
  imageUrl?: string;
  displayOrder?: number;
  isEnabled?: boolean;
  subcategories?: SubcategoryLink[];
}

export interface BreakingNewsItem {
  id: string;
  headline: string;
  href: string;
  categoryLabel: string;
  priority?: "high" | "normal";
  isActive?: boolean;
  startsAt?: string;
  endsAt?: string;
  isSample: boolean;
}

export interface TrendingTopic {
  id: string;
  label: string;
  href: string;
}

export interface VideoNewsItem {
  id: string;
  slug: string;
  title: string;
  duration: string;
  categoryName: string;
  thumbnailUrl: string;
  publishedTimeLabel: string;
  isSample: boolean;
}

export interface PhotoGalleryItem {
  id: string;
  slug: string;
  title: string;
  photoCount: number;
  categoryName: string;
  coverUrl: string;
  publishedTimeLabel: string;
  isSample: boolean;
}

export type EPaperStatus = "published" | "draft" | "archived";

export interface EPaperPage {
  id: string;
  pageNumber: number;
  title: string;
  sectionLabel: string;
  imageUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
}

export interface EPaperEdition {
  id: string;
  publicationDate: string; // YYYY-MM-DD
  editionName: string;
  editionNumber?: string;
  cityEdition?: string;
  dateLabel: string;
  pageCount: number;
  coverUrl: string;
  pdfUrl?: string;
  allowDownload?: boolean;
  status: EPaperStatus;
  pages: EPaperPage[];
  highlights: string[];
  editionsAvailable: string[];
  isSample: boolean;
  createdAt: string;
  updatedAt?: string;
}

/**
 * Admin-ready data contracts for Phase 4+ CMS / Upload & Edition Management.
 * Kept strictly separated from the public Reader UI.
 */
export interface EPaperPageInput {
  pageNumber: number;
  title: string;
  sectionLabel: string;
  imageUrl: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
}

export interface EPaperEditionCreateInput {
  publicationDate: string;
  editionName: string;
  editionNumber?: string;
  cityEdition?: string;
  coverUrl: string;
  pdfUrl?: string;
  allowDownload?: boolean;
  status: EPaperStatus;
  pages: EPaperPageInput[];
  highlights?: string[];
  editionsAvailable?: string[];
}

export interface EPaperPageReorderInput {
  editionId: string;
  orderedPageIds: string[];
}

export interface EPaperAdminRepository {
  createEdition(input: EPaperEditionCreateInput): Promise<EPaperEdition>;
  updateEditionStatus(editionId: string, status: EPaperStatus): Promise<EPaperEdition>;
  attachPdf(editionId: string, pdfUrl: string, allowDownload: boolean): Promise<EPaperEdition>;
  reorderPages(input: EPaperPageReorderInput): Promise<EPaperPage[]>;
}
