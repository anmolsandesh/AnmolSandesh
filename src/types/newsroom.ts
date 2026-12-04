export type RssFeedFormat = "rss2" | "atom";

export type ExtractionStatus = "pending" | "extracted" | "failed" | "skipped";

export type ImportedArticleStatus =
  | "new"
  | "duplicate"
  | "queued"
  | "generated"
  | "excluded"
  | "archived";

export type DuplicateMatchReason =
  | "canonical_url"
  | "guid"
  | "headline_similarity"
  | "content_similarity";

export type DuplicateReviewStatus =
  | "pending"
  | "confirmed_duplicate"
  | "marked_distinct";

export type AiProviderType = "gemini" | "openai" | "anthropic" | "custom_openai";

export type AiJobStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type AiEditorialStatus =
  | "pending_review"
  | "saved_to_draft"
  | "approved"
  | "rejected";

export interface WebConvertedArticlePreview {
  title: string;
  link: string;
  summary: string | null;
  publishedAt: string | null;
  imageUrl: string | null;
  author: string | null;
}

export interface DiscoveredFeedCandidate {
  feedUrl: string;
  title: string;
  format: RssFeedFormat;
  itemCount: number;
  sampleTitle?: string;
  sourceMethod: "html_link" | "common_path" | "direct_feed" | "html_converter";
  isCategorySpecific?: boolean;
  sourceWebsiteUrl?: string;
  previewItems?: WebConvertedArticlePreview[];
  rssXml?: string;
}

export interface RssSourceDTO {
  id: string;
  name: string;
  websiteUrl: string;
  feedUrl: string;
  description: string | null;
  language: string;
  geographicCoverage: string | null;
  categorySlugs: string[];
  priority: number;
  fetchIntervalMinutes: number;
  isActive: boolean;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  lastError: string | null;
  totalFetched: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RssFetchRunDTO {
  id: string;
  sourceId: string;
  sourceName?: string;
  triggerType: "manual" | "scheduled";
  status: "running" | "completed" | "failed";
  httpStatus: number | null;
  itemsDiscovered: number;
  itemsNew: number;
  itemsDuplicate: number;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface ImportedArticleDTO {
  id: string;
  sourceId: string;
  sourceName?: string;
  fetchRunId: string;
  guid: string | null;
  canonicalUrl: string;
  originalUrl: string;
  originalTitle: string;
  originalDescription: string | null;
  originalAuthor: string | null;
  publishedAt: string | null;
  extractionStatus: ExtractionStatus;
  extractedText: string | null;
  extractionError: string | null;
  status: ImportedArticleStatus;
  isExcluded: boolean;
  createdAt: string;
}

export interface DuplicateMatchDTO {
  id: string;
  importedArticleId: string;
  importedTitle?: string;
  importedUrl?: string;
  matchedImportedArticleId: string | null;
  matchedCmsArticleId: string | null;
  matchedTitle?: string;
  matchedUrl?: string;
  matchReason: DuplicateMatchReason;
  confidenceScore: number;
  reviewStatus: DuplicateReviewStatus;
  reviewedAt: string | null;
  createdAt: string;
}

export interface AiProviderConfigDTO {
  id: string;
  provider: AiProviderType;
  modelName: string;
  baseUrl: string | null;
  temperature: number;
  maxTokens: number;
  editorialInstructions: string | null;
  isActive: boolean;
  hasConfiguredEnvKey: boolean;
  updatedAt: string;
}

export interface AiGenerationJobDTO {
  id: string;
  importedArticleId: string;
  importedTitle?: string;
  sourceName?: string;
  idempotencyKey: string;
  targetCategoryId: string;
  targetCategoryName?: string;
  editorialInstructions: string | null;
  provider: AiProviderType;
  modelName: string;
  status: AiJobStatus;
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface AiGenerationResultDTO {
  id: string;
  jobId: string;
  importedArticleId: string;
  revisionNumber: number;
  hindiHeadline: string;
  hindiSubheadline: string;
  shortSummary: string;
  fullArticleBlocks: string[];
  seoTitle: string;
  seoDescription: string;
  suggestedCategorySlug: string;
  suggestedTags: string[];
  suggestedLocation: string | null;
  suggestedImageDescription: string;
  imageCaption: string;
  sourceAttribution: string;
  originalSourceUrl: string;
  editorialStatus: AiEditorialStatus;
  cmsArticleId: string | null;
  reviewNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface NewsroomDashboardMetrics {
  activeRssSources: number;
  totalFetchedArticles: number;
  newArticlesToday: number;
  duplicateArticles: number;
  extractionFailures: number;
  aiJobsPending: number;
  aiJobsCompleted: number;
  awaitingEditorialApproval: number;
  publishedAiArticles: number;
}
