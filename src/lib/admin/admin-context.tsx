"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  INITIAL_ADMIN_CATEGORIES,
  INITIAL_SITE_SETTINGS,
} from "@/data/admin-mock";
import { cmsFetchJson, CmsApiError } from "@/lib/admin/cms-api";
import type {
  AssignableAdminOption,
  UserDirectorySummary,
} from "@/lib/auth/users-repository";
import type { AuthenticatedUserDTO } from "@/lib/auth/types";
import type {
  AdminActivityEvent,
  AdminRole,
  AdminUser,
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
} from "@/types/news";

interface AdminContextValue {
  sessionUser: AuthenticatedUserDTO | null;
  activeRole: AdminRole;
  activeUser: AdminUser;
  isLoadingCms: boolean;
  cmsError: string | null;
  refreshCmsData: () => Promise<void>;
  logout: () => Promise<void>;
  articles: NewsArticle[];
  categories: CategoryConfig[];
  mediaItems: MediaItem[];
  epapers: EPaperEdition[];
  breakingItems: BreakingNewsItem[];
  users: AdminUser[];
  assignableAdmins: AssignableAdminOption[];
  userSummary: UserDirectorySummary | null;
  activityEvents: AdminActivityEvent[];
  settings: SiteSettingsDraft;
  saveArticle: (article: NewsArticle, isNew?: boolean) => Promise<NewsArticle>;
  transitionArticleStatus: (
    id: string,
    status: ArticleWorkflowStatus,
    feedback?: string,
    scheduledFor?: string,
  ) => Promise<NewsArticle>;
  deleteArticle: (id: string) => Promise<void>;
  upsertCategory: (category: CategoryConfig, isNew?: boolean) => Promise<CategoryConfig>;
  toggleCategoryEnabled: (slug: string) => Promise<CategoryConfig>;
  deleteCategory: (slug: string) => Promise<void>;
  addMediaItem: (item: MediaItem) => void;
  uploadMediaFile: (
    file: File,
    meta?: { altText?: string; caption?: string; attribution?: string },
  ) => Promise<MediaItem>;
  updateMediaItem: (item: MediaItem) => Promise<MediaItem>;
  deleteMediaItem: (id: string) => Promise<void>;
  saveEpaperEdition: (edition: EPaperEdition, isNew?: boolean) => Promise<EPaperEdition>;
  updateEpaperStatus: (id: string, status: EPaperStatus) => Promise<EPaperEdition>;
  reorderEpaperPages: (editionId: string, pages: EPaperPage[]) => Promise<EPaperPage[]>;
  upsertBreakingItem: (item: BreakingNewsItem, isNew?: boolean) => Promise<BreakingNewsItem>;
  toggleBreakingActive: (id: string) => Promise<BreakingNewsItem>;
  deleteBreakingItem: (id: string) => Promise<void>;
  upsertUser: (
    user: {
      id?: string;
      name: string;
      email: string;
      role: AdminRole;
      assignedAdminId?: string | null;
      designation?: string;
      isActive?: boolean;
    },
    isNew?: boolean,
  ) => Promise<AdminUser>;
  toggleUserStatus: (id: string) => Promise<AdminUser>;
  saveSettings: (next: SiteSettingsDraft) => Promise<SiteSettingsDraft>;
}

const AdminContext = createContext<AdminContextValue | null>(null);

function mapStatusToEndpointAction(status: ArticleWorkflowStatus): string {
  switch (status) {
    case "submitted":
      return "submit";
    case "in_review":
    case "revision_requested":
      return "review";
    case "approved":
      return "approve";
    case "scheduled":
    case "published":
      return "publish";
    case "rejected":
      return "reject";
    case "archived":
      return "archive";
    case "draft":
    default:
      return "unpublish";
  }
}

export function AdminProvider({
  children,
  initialSession = null,
}: {
  children: ReactNode;
  initialSession?: AuthenticatedUserDTO | null;
}) {
  const router = useRouter();
  const [sessionUser, setSessionUser] = useState<AuthenticatedUserDTO | null>(
    initialSession,
  );
  const [isLoadingCms, setIsLoadingCms] = useState(false);
  const [cmsError, setCmsError] = useState<string | null>(null);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [categories, setCategories] = useState<CategoryConfig[]>(
    INITIAL_ADMIN_CATEGORIES,
  );
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [epapers, setEpapers] = useState<EPaperEdition[]>([]);
  const [breakingItems, setBreakingItems] = useState<BreakingNewsItem[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [assignableAdmins, setAssignableAdmins] = useState<AssignableAdminOption[]>([]);
  const [userSummary, setUserSummary] = useState<UserDirectorySummary | null>(null);
  const [activityEvents, setActivityEvents] = useState<AdminActivityEvent[]>([]);
  const [settings, setSettings] = useState<SiteSettingsDraft>(INITIAL_SITE_SETTINGS);

  const activeRole: AdminRole = sessionUser?.role ?? "content_writer";

  const activeUser: AdminUser = sessionUser
    ? {
        id: sessionUser.id,
        name: sessionUser.name,
        email: sessionUser.email,
        role: sessionUser.role,
        status: "active",
        department: sessionUser.designation ?? "संपादकीय डेस्क",
        lastActiveLabel: sessionUser.lastLoginAt ? "सत्यापित सर्वर सत्र" : "सक्रिय सत्र",
        isDemo: false,
      }
    : {
        id: "unauthenticated",
        name: "अतिथि",
        email: "",
        role: "content_writer",
        status: "inactive",
        department: "प्रमाणीकरण प्रतीक्षारत",
        lastActiveLabel: "असत्यापित",
        isDemo: true,
      };

  const loadCmsCollections = useCallback(async (user: AuthenticatedUserDTO) => {
    const perms = new Set(user.permissions);
    const results: Array<Promise<void>> = [];

    if (perms.has("news:view")) {
      results.push(
        cmsFetchJson<NewsArticle[]>("/api/news?scope=cms&limit=50").then((data) => {
          setArticles(data);
        }),
        cmsFetchJson<CategoryConfig[]>(
          "/api/categories?scope=cms&includeDisabled=true",
        ).then((data) => {
          setCategories(data);
        }),
      );
    }

    if (perms.has("media:view")) {
      results.push(
        cmsFetchJson<MediaItem[]>("/api/media?limit=50").then((data) => {
          setMediaItems(data);
        }),
      );
    }

    if (perms.has("epaper:view")) {
      results.push(
        cmsFetchJson<EPaperEdition[]>("/api/epaper?scope=cms&limit=30").then((data) => {
          setEpapers(data);
        }),
      );
    }

    if (perms.has("breaking:manage") || perms.has("news:view")) {
      results.push(
        cmsFetchJson<BreakingNewsItem[]>("/api/breaking-news?scope=cms").then((data) => {
          setBreakingItems(data);
        }),
      );
    }

    if (perms.has("settings:manage")) {
      results.push(
        cmsFetchJson<SiteSettingsDraft>("/api/settings?scope=cms").then((data) => {
          setSettings(data);
        }),
      );
    }

    if (perms.has("activity:view")) {
      results.push(
        cmsFetchJson<AdminActivityEvent[]>("/api/activity?limit=100").then((data) => {
          setActivityEvents(data);
        }),
      );
    }

    if (perms.has("users:manage")) {
      results.push(
        cmsFetchJson<{
          users: AdminUser[];
          summary: UserDirectorySummary;
          assignableAdmins: AssignableAdminOption[];
        }>("/api/users").then((data) => {
          setUsers(data.users);
          setUserSummary(data.summary);
          setAssignableAdmins(data.assignableAdmins);
        }),
      );
    }

    await Promise.all(results);
  }, []);

  const refreshCmsData = useCallback(async () => {
    if (!sessionUser) return;
    setIsLoadingCms(true);
    setCmsError(null);
    try {
      await loadCmsCollections(sessionUser);
    } catch (err: unknown) {
      setCmsError(
        err instanceof CmsApiError ? err.message : "CMS डेटा लोड करने में समस्या आई।",
      );
    } finally {
      setIsLoadingCms(false);
    }
  }, [loadCmsCollections, sessionUser]);

  useEffect(() => {
    if (!sessionUser) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return;
        setIsLoadingCms(true);
        setCmsError(null);
        return loadCmsCollections(sessionUser);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setCmsError(
          err instanceof CmsApiError ? err.message : "CMS डेटा लोड करने में समस्या आई।",
        );
      })
      .finally(() => {
        if (active) setIsLoadingCms(false);
      });
    return () => {
      active = false;
    };
  }, [loadCmsCollections, sessionUser]);

  async function logout() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } finally {
      setSessionUser(null);
      router.push("/admin/login");
      router.refresh();
    }
  }

  async function saveArticle(article: NewsArticle, isNew = false): Promise<NewsArticle> {
    const saved = isNew
      ? await cmsFetchJson<NewsArticle>("/api/news", {
          method: "POST",
          body: JSON.stringify(article),
        })
      : await cmsFetchJson<NewsArticle>(`/api/news/${encodeURIComponent(article.id)}`, {
          method: "PATCH",
          body: JSON.stringify({
            title: article.title,
            slug: article.slug,
            subheadline: article.subheadline,
            summary: article.summary,
            content: article.content,
            categorySlug: article.categorySlug,
            subcategory: article.subcategory,
            district: article.district,
            location: article.location,
            imageUrl: article.imageUrl,
            imageAlt: article.imageAlt,
            imageCaption: article.imageCaption,
            imageAttribution: article.imageAttribution,
            additionalImages: article.additionalImages ?? [],
            socialEmbeds: article.socialEmbeds ?? [],
            author: article.author,
            sourceAttribution: article.sourceAttribution,
            sourceUrl: article.sourceUrl,
            supportingNotes: article.supportingNotes,
            seoTitle: article.seoTitle,
            seoDescription: article.seoDescription,
            tags: article.tags,
            isLead: article.isLead,
            isTopStory: article.isTopStory,
            isBreaking: article.isBreaking,
            isTrending: article.isTrending,
          }),
        });

    setArticles((prev) => {
      const exists = prev.some((a) => a.id === saved.id);
      return exists ? prev.map((a) => (a.id === saved.id ? saved : a)) : [saved, ...prev];
    });
    return saved;
  }

  async function transitionArticleStatus(
    id: string,
    status: ArticleWorkflowStatus,
    feedback?: string,
    scheduledFor?: string,
  ): Promise<NewsArticle> {
    const action = mapStatusToEndpointAction(status);
    const bodyPayload: Record<string, unknown> = {
      reason: feedback,
    };
    if (status === "revision_requested") {
      bodyPayload.decision = "revision_requested";
    } else if (status === "in_review") {
      bodyPayload.decision = "in_review";
    } else if (status === "scheduled" && scheduledFor) {
      bodyPayload.mode = "schedule";
      bodyPayload.scheduledFor = scheduledFor;
    } else if (status === "draft") {
      bodyPayload.targetStatus = "draft";
    }

    const updated = await cmsFetchJson<NewsArticle>(
      `/api/news/${encodeURIComponent(id)}/${action}`,
      {
        method: "POST",
        body: JSON.stringify(bodyPayload),
      },
    );

    setArticles((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    return updated;
  }

  async function deleteArticle(id: string): Promise<void> {
    await cmsFetchJson(`/api/news/${encodeURIComponent(id)}`, {
      method: "DELETE",
      body: "{}",
    });
    setArticles((prev) => prev.filter((a) => a.id !== id));
  }

  async function upsertCategory(
    category: CategoryConfig,
    isNew = false,
  ): Promise<CategoryConfig> {
    const saved = isNew
      ? await cmsFetchJson<CategoryConfig>("/api/categories", {
          method: "POST",
          body: JSON.stringify(category),
        })
      : await cmsFetchJson<CategoryConfig>(
          `/api/categories/${encodeURIComponent(category.slug)}`,
          {
            method: "PATCH",
            body: JSON.stringify(category),
          },
        );

    setCategories((prev) => {
      const exists = prev.some((c) => c.slug === saved.slug);
      return exists
        ? prev.map((c) => (c.slug === saved.slug ? saved : c))
        : [...prev, saved];
    });
    return saved;
  }

  async function toggleCategoryEnabled(slug: string): Promise<CategoryConfig> {
    const target = categories.find((c) => c.slug === slug);
    const nextEnabled = !(target?.isEnabled ?? true);
    const updated = await cmsFetchJson<CategoryConfig>(
      `/api/categories/${encodeURIComponent(slug)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ isEnabled: nextEnabled }),
      },
    );
    setCategories((prev) => prev.map((c) => (c.slug === slug ? updated : c)));
    return updated;
  }

  async function deleteCategory(slug: string): Promise<void> {
    await cmsFetchJson(`/api/categories/${encodeURIComponent(slug)}`, {
      method: "DELETE",
      body: "{}",
    });
    setCategories((prev) => prev.filter((c) => c.slug !== slug));
  }

  function addMediaItem(item: MediaItem) {
    setMediaItems((prev) => [item, ...prev]);
  }

  async function uploadMediaFile(
    file: File,
    meta?: { altText?: string; caption?: string; attribution?: string },
  ): Promise<MediaItem> {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("kind", file.type === "application/pdf" ? "pdf" : "image");
    if (meta?.altText) fd.append("altText", meta.altText);
    if (meta?.caption) fd.append("caption", meta.caption);
    if (meta?.attribution) fd.append("attribution", meta.attribution);

    const saved = await cmsFetchJson<MediaItem>("/api/media", {
      method: "POST",
      body: fd,
    });
    setMediaItems((prev) => [saved, ...prev]);
    return saved;
  }

  async function updateMediaItem(item: MediaItem): Promise<MediaItem> {
    const updated = await cmsFetchJson<MediaItem>(
      `/api/media/${encodeURIComponent(item.id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          altText: item.altText,
          caption: item.caption,
          attribution: item.attribution,
        }),
      },
    );
    setMediaItems((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    return updated;
  }

  async function deleteMediaItem(id: string): Promise<void> {
    await cmsFetchJson(`/api/media/${encodeURIComponent(id)}`, {
      method: "DELETE",
      body: "{}",
    });
    setMediaItems((prev) => prev.filter((m) => m.id !== id));
  }

  async function saveEpaperEdition(
    edition: EPaperEdition,
    isNew = false,
  ): Promise<EPaperEdition> {
    const saved = isNew
      ? await cmsFetchJson<EPaperEdition>("/api/epaper", {
          method: "POST",
          body: JSON.stringify(edition),
        })
      : await cmsFetchJson<EPaperEdition>(
          `/api/epaper/${encodeURIComponent(edition.id)}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              publicationDate: edition.publicationDate,
              editionName: edition.editionName,
              editionNumber: edition.editionNumber,
              cityEdition: edition.cityEdition,
              coverUrl: edition.coverUrl,
              pdfUrl: edition.pdfUrl,
              allowDownload: edition.allowDownload,
              highlights: edition.highlights,
              editionsAvailable: edition.editionsAvailable,
            }),
          },
        );
    setEpapers((prev) => {
      const exists = prev.some((e) => e.id === saved.id);
      return exists ? prev.map((e) => (e.id === saved.id ? saved : e)) : [saved, ...prev];
    });
    return saved;
  }

  async function updateEpaperStatus(
    id: string,
    status: EPaperStatus,
  ): Promise<EPaperEdition> {
    const updated = await cmsFetchJson<EPaperEdition>(
      `/api/epaper/${encodeURIComponent(id)}/publish`,
      {
        method: "POST",
        body: JSON.stringify({ status }),
      },
    );
    setEpapers((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
    return updated;
  }

  async function reorderEpaperPages(
    editionId: string,
    pages: EPaperPage[],
  ): Promise<EPaperPage[]> {
    const res = await cmsFetchJson<{ editionId: string; pages: EPaperPage[] }>(
      `/api/epaper/${encodeURIComponent(editionId)}/pages/reorder`,
      {
        method: "POST",
        body: JSON.stringify({ orderedPageIds: pages.map((p) => p.id) }),
      },
    );
    setEpapers((prev) =>
      prev.map((e) =>
        e.id === editionId
          ? { ...e, pages: res.pages, pageCount: res.pages.length }
          : e,
      ),
    );
    return res.pages;
  }

  async function upsertBreakingItem(
    item: BreakingNewsItem,
    isNew = false,
  ): Promise<BreakingNewsItem> {
    const saved = isNew
      ? await cmsFetchJson<BreakingNewsItem>("/api/breaking-news", {
          method: "POST",
          body: JSON.stringify(item),
        })
      : await cmsFetchJson<BreakingNewsItem>(
          `/api/breaking-news/${encodeURIComponent(item.id)}`,
          {
            method: "PATCH",
            body: JSON.stringify(item),
          },
        );
    setBreakingItems((prev) => {
      const exists = prev.some((b) => b.id === saved.id);
      return exists ? prev.map((b) => (b.id === saved.id ? saved : b)) : [saved, ...prev];
    });
    return saved;
  }

  async function toggleBreakingActive(id: string): Promise<BreakingNewsItem> {
    const cur = breakingItems.find((b) => b.id === id);
    const nextActive = !(cur?.isActive ?? true);
    const updated = await cmsFetchJson<BreakingNewsItem>(
      `/api/breaking-news/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive: nextActive }),
      },
    );
    setBreakingItems((prev) => prev.map((b) => (b.id === id ? updated : b)));
    return updated;
  }

  async function deleteBreakingItem(id: string): Promise<void> {
    await cmsFetchJson(`/api/breaking-news/${encodeURIComponent(id)}`, {
      method: "DELETE",
      body: "{}",
    });
    setBreakingItems((prev) => prev.filter((b) => b.id !== id));
  }

  async function upsertUser(
    input: {
      id?: string;
      name: string;
      email: string;
      role: AdminRole;
      assignedAdminId?: string | null;
      designation?: string;
      isActive?: boolean;
    },
    isNew = false,
  ): Promise<AdminUser> {
    const saved =
      isNew || !input.id
        ? await cmsFetchJson<AdminUser>("/api/users", {
            method: "POST",
            body: JSON.stringify({
              name: input.name,
              email: input.email,
              role: input.role,
              assignedAdminId: input.assignedAdminId ?? null,
              designation: input.designation ?? "",
            }),
          })
        : await cmsFetchJson<AdminUser>(
            `/api/users/${encodeURIComponent(input.id)}`,
            {
              method: "PATCH",
              body: JSON.stringify({
                name: input.name,
                role: input.role,
                assignedAdminId: input.assignedAdminId ?? null,
                designation: input.designation ?? "",
                isActive: input.isActive,
              }),
            },
          );

    await refreshCmsData();
    return saved;
  }

  async function toggleUserStatus(id: string): Promise<AdminUser> {
    const target = users.find((u) => u.id === id);
    const nextActive = target ? target.status !== "active" : false;
    const updated = await cmsFetchJson<AdminUser>(
      `/api/users/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive: nextActive }),
      },
    );
    await refreshCmsData();
    return updated;
  }

  async function saveSettings(next: SiteSettingsDraft): Promise<SiteSettingsDraft> {
    const saved = await cmsFetchJson<SiteSettingsDraft>("/api/settings", {
      method: "PATCH",
      body: JSON.stringify(next),
    });
    setSettings(saved);
    return saved;
  }

  return (
    <AdminContext.Provider
      value={{
        sessionUser,
        activeRole,
        activeUser,
        isLoadingCms,
        cmsError,
        refreshCmsData,
        logout,
        articles,
        categories,
        mediaItems,
        epapers,
        breakingItems,
        users,
        assignableAdmins,
        userSummary,
        activityEvents,
        settings,
        saveArticle,
        transitionArticleStatus,
        deleteArticle,
        upsertCategory,
        toggleCategoryEnabled,
        deleteCategory,
        addMediaItem,
        uploadMediaFile,
        updateMediaItem,
        deleteMediaItem,
        saveEpaperEdition,
        updateEpaperStatus,
        reorderEpaperPages,
        upsertBreakingItem,
        toggleBreakingActive,
        deleteBreakingItem,
        upsertUser,
        toggleUserStatus,
        saveSettings,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error("useAdmin must be used within AdminProvider");
  }
  return ctx;
}
