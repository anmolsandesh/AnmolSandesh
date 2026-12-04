import type {
  ArticleWorkflowStatus,
  BreakingNewsItem,
  CategoryConfig,
  EPaperEdition,
  EPaperStatus,
  NewsArticle,
} from "@/types/news";

export type AdminRole =
  | "super_admin"
  | "administrator"
  | "editor"
  | "sub_editor"
  | "reporter"
  | "content_writer"
  | "epaper_manager"
  | "end_user";

export type AdminPermission =
  | "dashboard:view"
  | "news:view"
  | "news:create"
  | "news:edit_own"
  | "news:edit_any"
  | "news:submit"
  | "news:review"
  | "news:approve"
  | "news:reject"
  | "news:publish"
  | "news:archive"
  | "categories:manage"
  | "media:view"
  | "media:manage"
  | "epaper:view"
  | "epaper:manage"
  | "breaking:manage"
  | "users:manage"
  | "activity:view"
  | "settings:manage"
  | "newsroom:view"
  | "newsroom:sources"
  | "newsroom:fetch"
  | "newsroom:generate"
  | "newsroom:ai_settings"
  | "api_pool:manage";

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  status: "active" | "inactive";
  department: string;
  assignedAdminId?: string | null;
  assignedAdminName?: string | null;
  avatarUrl?: string | null;
  googleLinked?: boolean;
  emailVerifiedAt?: string | null;
  createdAt?: string;
  lastLoginAt?: string | null;
  lastActiveLabel: string;
  isDemo: boolean;
}

export interface MediaItem {
  id: string;
  filename: string;
  url: string;
  mediaType: "image" | "graphic" | "pdf";
  dimensions: string;
  sizeLabel: string;
  altText: string;
  caption: string;
  attribution: string;
  uploadedBy?: string;
  uploadedAtLabel: string;
  sizeBytes?: number;
  mimeType?: string;
  width?: number;
  height?: number;
  isLocalPreviewOnly: boolean;
}

export interface AdminActivityEvent {
  id: string;
  userName: string;
  userRole: AdminRole;
  action: string;
  module: string;
  timestampLabel: string;
  status: "success" | "warning" | "info";
  details?: string;
  isDemo: boolean;
}

export interface SiteSettingsDraft {
  siteName: string;
  englishName: string;
  tagline: string;
  logoLabel: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  officeAddress: string;
  socialLinks: {
    youtube: string;
    twitter: string;
    facebook: string;
    instagram: string;
    whatsapp: string;
  };
  defaultSeoTitle: string;
  defaultSeoDescription: string;
  editorialDeskName: string;
  editorialEmail: string;
}

/**
 * Future Backend Repository Contracts
 * Replace the in-memory admin context adapters with MySQL / REST / API implementations in Phase 5+
 * without rewriting UI components.
 */
export interface NewsCmsRepository {
  listArticles(): Promise<NewsArticle[]>;
  saveArticle(article: NewsArticle): Promise<NewsArticle>;
  transitionStatus(
    id: string,
    status: ArticleWorkflowStatus,
    feedback?: string,
  ): Promise<NewsArticle>;
}

export interface CategoryAdminRepository {
  listCategories(): Promise<CategoryConfig[]>;
  upsertCategory(category: CategoryConfig): Promise<CategoryConfig>;
  toggleCategory(slug: string, enabled: boolean): Promise<CategoryConfig>;
}

export interface MediaRepository {
  listMedia(): Promise<MediaItem[]>;
  saveMediaMetadata(item: MediaItem): Promise<MediaItem>;
}

export interface BreakingNewsRepository {
  listItems(): Promise<BreakingNewsItem[]>;
  upsertItem(item: BreakingNewsItem): Promise<BreakingNewsItem>;
}

export interface UserAdminRepository {
  listUsers(): Promise<AdminUser[]>;
  upsertUser(user: AdminUser): Promise<AdminUser>;
}

export interface ActivityRepository {
  listEvents(): Promise<AdminActivityEvent[]>;
  logEvent(event: Omit<AdminActivityEvent, "id">): Promise<AdminActivityEvent>;
}

export interface SettingsRepository {
  getSettings(): Promise<SiteSettingsDraft>;
  saveSettings(settings: SiteSettingsDraft): Promise<SiteSettingsDraft>;
}

export interface EpaperCmsRepository {
  listEditions(): Promise<EPaperEdition[]>;
  saveEdition(edition: EPaperEdition): Promise<EPaperEdition>;
  updateStatus(id: string, status: EPaperStatus): Promise<EPaperEdition>;
}
