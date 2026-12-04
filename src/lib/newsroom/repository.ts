import crypto from "node:crypto";
import { and, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { getDb, type AppDatabase } from "@/db/client";
import { getDatabaseRuntimeConfig } from "@/db/config";
import { activityLogs } from "@/db/schema/admin";
import {
  articleAuthors,
  articles,
  articleSources,
  articleTags,
  categories,
  tags,
} from "@/db/schema/news";
import { toSafeSlug, stableUuid } from "@/db/utils";
import {
  aiGenerationJobs,
  aiGenerationResults,
  aiProviderConfigs,
  importedArticleDuplicates,
  importedArticles,
  rssFetchRuns,
  rssSources,
} from "@/db/schema/newsroom";
import { AuthConfigurationError } from "@/lib/auth/repository";
import { ApiDomainError } from "@/lib/api/response";
import type {
  AiGenerationJobDTO,
  AiGenerationResultDTO,
  AiJobStatus,
  AiProviderConfigDTO,
  AiProviderType,
  DuplicateMatchDTO,
  DuplicateReviewStatus,
  ImportedArticleDTO,
  ImportedArticleStatus,
  NewsroomDashboardMetrics,
  RssFetchRunDTO,
  RssSourceDTO,
} from "@/types/newsroom";
import {
  DEFAULT_GEMINI_MODEL,
  generateHindiNewsWithApiPool,
  hasConfiguredAiEnvKey,
  normalizeGeminiModelName,
} from "./ai-generator";
import { resolveApiPoolService } from "./api-pool";
import {
  extractArticleContentFromUrl,
  extractMetaImageFromHtml,
} from "./content-extractor";
import { detectDuplicatesForArticle } from "./duplicate-detector";
import { parseRssOrAtomFeed } from "./rss-parser";
import { computeNextRetryDate, isSourceDueForFetch } from "./scheduler";
import { mirrorRemoteImageToLocalStorage } from "@/lib/storage/mirror-image";
import { assertSafeRemoteUrl, safeFetchText } from "./ssrf";
import { normalizeArticleUrl, normalizeHeadline, sha256Hex } from "./url-normalizer";
import {
  convertWebHtmlToRss,
  isConvertedWebFeedUrl,
  stripConverterMarker,
} from "./web-to-rss";

function toIso(d: Date | null | undefined): string | null {
  return d ? d.toISOString() : null;
}

function makeUniqueSlug(hindiHeadline: string): string {
  const ascii = hindiHeadline
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 48);
  const suffix = crypto.randomUUID().slice(0, 8);
  return `${ascii || "ai-news"}-${suffix}`;
}

export interface CreateRssSourceInput {
  name: string;
  websiteUrl: string;
  feedUrl: string;
  description?: string | null;
  language?: string;
  geographicCoverage?: string | null;
  categorySlugs?: string[];
  priority?: number;
  fetchIntervalMinutes?: number;
  isActive?: boolean;
}

export interface UpdateRssSourceInput {
  name?: string;
  websiteUrl?: string;
  feedUrl?: string;
  description?: string | null;
  language?: string;
  geographicCoverage?: string | null;
  categorySlugs?: string[];
  priority?: number;
  fetchIntervalMinutes?: number;
  isActive?: boolean;
}

export interface UpdateAiConfigInput {
  provider: AiProviderType;
  modelName: string;
  baseUrl?: string | null;
  temperature?: number;
  maxTokens?: number;
  editorialInstructions?: string | null;
}

export interface CreateAiJobInput {
  importedArticleId: string;
  targetCategoryId: string;
  editorialInstructions?: string | null;
  executeImmediately?: boolean;
}

export class DrizzleNewsroomRepository {
  constructor(private readonly db: AppDatabase) {}

  private async logNewsroomActivity(params: {
    actorUserId: string;
    action: string;
    entityType: "news" | "settings";
    entityId?: string | null;
    entityLabel: string;
    status?: "success" | "warning" | "info";
    details?: string | null;
  }): Promise<void> {
    await this.db.insert(activityLogs).values({
      id: crypto.randomUUID(),
      actorUserId: params.actorUserId,
      actorName: "AI Newsroom",
      actorRoleSlug: "admin",
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      entityLabel: params.entityLabel.slice(0, 255),
      status: params.status ?? "info",
      details: params.details ? params.details.slice(0, 500) : null,
    });
  }

  async getDashboardMetrics(): Promise<NewsroomDashboardMetrics> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [
      [activeSourcesRow],
      [totalFetchedRow],
      [newTodayRow],
      [dupRow],
      [extFailRow],
      [jobsPendingRow],
      [jobsDoneRow],
      [awaitingRow],
      [publishedAiRow],
    ] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)` })
        .from(rssSources)
        .where(eq(rssSources.isActive, true)),
      this.db.select({ count: sql<number>`count(*)` }).from(importedArticles),
      this.db
        .select({ count: sql<number>`count(*)` })
        .from(importedArticles)
        .where(gte(importedArticles.createdAt, startOfDay)),
      this.db
        .select({ count: sql<number>`count(*)` })
        .from(importedArticles)
        .where(eq(importedArticles.status, "duplicate")),
      this.db
        .select({ count: sql<number>`count(*)` })
        .from(importedArticles)
        .where(eq(importedArticles.extractionStatus, "failed")),
      this.db
        .select({ count: sql<number>`count(*)` })
        .from(aiGenerationJobs)
        .where(inArray(aiGenerationJobs.status, ["pending", "running"])),
      this.db
        .select({ count: sql<number>`count(*)` })
        .from(aiGenerationJobs)
        .where(eq(aiGenerationJobs.status, "completed")),
      this.db
        .select({ count: sql<number>`count(*)` })
        .from(aiGenerationResults)
        .where(
          inArray(aiGenerationResults.editorialStatus, [
            "pending_review",
            "saved_to_draft",
          ]),
        ),
      this.db
        .select({ count: sql<number>`count(*)` })
        .from(articles)
        .where(
          and(
            eq(articles.sourceType, "ai"),
            eq(articles.workflowStatus, "published"),
            isNull(articles.deletedAt),
          ),
        ),
    ]);

    return {
      activeRssSources: Number(activeSourcesRow?.count ?? 0),
      totalFetchedArticles: Number(totalFetchedRow?.count ?? 0),
      newArticlesToday: Number(newTodayRow?.count ?? 0),
      duplicateArticles: Number(dupRow?.count ?? 0),
      extractionFailures: Number(extFailRow?.count ?? 0),
      aiJobsPending: Number(jobsPendingRow?.count ?? 0),
      aiJobsCompleted: Number(jobsDoneRow?.count ?? 0),
      awaitingEditorialApproval: Number(awaitingRow?.count ?? 0),
      publishedAiArticles: Number(publishedAiRow?.count ?? 0),
    };
  }

  async listSources(): Promise<RssSourceDTO[]> {
    const rows = await this.db
      .select()
      .from(rssSources)
      .orderBy(desc(rssSources.priority), desc(rssSources.createdAt));

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      websiteUrl: r.websiteUrl,
      feedUrl: r.feedUrl,
      description: r.description,
      language: r.language,
      geographicCoverage: r.geographicCoverage,
      categorySlugs: r.categorySlugsJson ?? [],
      priority: r.priority,
      fetchIntervalMinutes: r.fetchIntervalMinutes,
      isActive: r.isActive,
      lastSuccessAt: toIso(r.lastSuccessAt),
      lastAttemptAt: toIso(r.lastAttemptAt),
      lastError: r.lastError,
      totalFetched: r.totalFetched,
      createdBy: r.createdBy,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async createSource(
    input: CreateRssSourceInput,
    actorUserId: string,
  ): Promise<RssSourceDTO> {
    await assertSafeRemoteUrl(input.websiteUrl);
    await assertSafeRemoteUrl(input.feedUrl);

    const existing = await this.db
      .select({ id: rssSources.id })
      .from(rssSources)
      .where(eq(rssSources.feedUrl, input.feedUrl.trim()))
      .limit(1);
    if (existing.length > 0) {
      throw new ApiDomainError(409, "DUPLICATE_FEED_URL", "यह RSS फ़ीड URL पहले से पंजीकृत है।");
    }

    const id = crypto.randomUUID();
    await this.db.insert(rssSources).values({
      id,
      name: input.name.trim(),
      websiteUrl: input.websiteUrl.trim(),
      feedUrl: input.feedUrl.trim(),
      description: input.description?.trim() || null,
      language: input.language?.trim() || "hi",
      geographicCoverage: input.geographicCoverage?.trim() || null,
      categorySlugsJson: input.categorySlugs ?? ["desh"],
      priority: Math.min(10, Math.max(1, input.priority ?? 5)),
      fetchIntervalMinutes: Math.min(1440, Math.max(5, input.fetchIntervalMinutes ?? 60)),
      isActive: input.isActive ?? true,
      createdBy: actorUserId,
    });

    await this.logNewsroomActivity({
      actorUserId,
      action: "rss_source_created",
      entityType: "settings",
      entityId: id,
      entityLabel: input.name.trim(),
      status: "success",
      details: `नया RSS स्रोत जोड़ा गया: ${input.feedUrl.trim()}`,
    });

    const list = await this.listSources();
    const created = list.find((s) => s.id === id);
    if (!created) {
      throw new ApiDomainError(500, "INTERNAL_ERROR", "RSS स्रोत सहेजा नहीं जा सका।");
    }
    return created;
  }

  async updateSource(
    id: string,
    input: UpdateRssSourceInput,
    actorUserId: string,
  ): Promise<RssSourceDTO> {
    const [existing] = await this.db
      .select()
      .from(rssSources)
      .where(eq(rssSources.id, id))
      .limit(1);
    if (!existing) {
      throw new ApiDomainError(404, "NOT_FOUND", "RSS स्रोत नहीं मिला।");
    }

    if (input.websiteUrl) await assertSafeRemoteUrl(input.websiteUrl);
    if (input.feedUrl) await assertSafeRemoteUrl(input.feedUrl);

    await this.db
      .update(rssSources)
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.websiteUrl !== undefined ? { websiteUrl: input.websiteUrl.trim() } : {}),
        ...(input.feedUrl !== undefined ? { feedUrl: input.feedUrl.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
        ...(input.language !== undefined ? { language: input.language.trim() } : {}),
        ...(input.geographicCoverage !== undefined
          ? { geographicCoverage: input.geographicCoverage?.trim() || null }
          : {}),
        ...(input.categorySlugs !== undefined ? { categorySlugsJson: input.categorySlugs } : {}),
        ...(input.priority !== undefined
          ? { priority: Math.min(10, Math.max(1, input.priority)) }
          : {}),
        ...(input.fetchIntervalMinutes !== undefined
          ? { fetchIntervalMinutes: Math.min(1440, Math.max(5, input.fetchIntervalMinutes)) }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      })
      .where(eq(rssSources.id, id));

    await this.logNewsroomActivity({
      actorUserId,
      action: "rss_source_updated",
      entityType: "settings",
      entityId: id,
      entityLabel: input.name ?? existing.name,
      status: "info",
      details: `RSS स्रोत अपडेट किया गया: ${input.name ?? existing.name}`,
    });

    const list = await this.listSources();
    const updated = list.find((s) => s.id === id);
    if (!updated) throw new ApiDomainError(404, "NOT_FOUND", "RSS स्रोत नहीं मिला।");
    return updated;
  }

  async deleteSource(id: string, actorUserId: string): Promise<void> {
    const [existing] = await this.db
      .select()
      .from(rssSources)
      .where(eq(rssSources.id, id))
      .limit(1);
    if (!existing) {
      throw new ApiDomainError(404, "NOT_FOUND", "RSS स्रोत नहीं मिला।");
    }

    // Protect if any AI results from this source are already linked to CMS articles
    const linked = await this.db
      .select({ id: aiGenerationResults.id })
      .from(aiGenerationResults)
      .innerJoin(
        importedArticles,
        eq(aiGenerationResults.importedArticleId, importedArticles.id),
      )
      .where(
        and(
          eq(importedArticles.sourceId, id),
          sql`${aiGenerationResults.cmsArticleId} IS NOT NULL`,
        ),
      )
      .limit(1);

    if (linked.length > 0) {
      throw new ApiDomainError(
        409,
        "SOURCE_IN_USE",
        "इस स्रोत से जुड़े लेख CMS में सहेजे जा चुके हैं। इसे हटाने के बजाय निष्क्रिय (Disable) करें।",
      );
    }

    await this.db.delete(rssSources).where(eq(rssSources.id, id));

    await this.logNewsroomActivity({
      actorUserId,
      action: "rss_source_deleted",
      entityType: "settings",
      entityId: id,
      entityLabel: existing.name,
      status: "warning",
      details: `RSS स्रोत हटाया गया: ${existing.name}`,
    });
  }

  async listFetchRuns(sourceId?: string): Promise<RssFetchRunDTO[]> {
    const rows = await this.db
      .select({
        run: rssFetchRuns,
        sourceName: rssSources.name,
      })
      .from(rssFetchRuns)
      .innerJoin(rssSources, eq(rssFetchRuns.sourceId, rssSources.id))
      .where(sourceId ? eq(rssFetchRuns.sourceId, sourceId) : undefined)
      .orderBy(desc(rssFetchRuns.startedAt))
      .limit(40);

    return rows.map(({ run, sourceName }) => ({
      id: run.id,
      sourceId: run.sourceId,
      sourceName,
      triggerType: run.triggerType,
      status: run.status,
      httpStatus: run.httpStatus,
      itemsDiscovered: run.itemsDiscovered,
      itemsNew: run.itemsNew,
      itemsDuplicate: run.itemsDuplicate,
      errorMessage: run.errorMessage,
      startedAt: run.startedAt.toISOString(),
      finishedAt: toIso(run.finishedAt),
    }));
  }

  async fetchSourceNow(
    sourceId: string,
    actorUserId: string | null,
    triggerType: "manual" | "scheduled" = "manual",
  ): Promise<RssFetchRunDTO> {
    const [source] = await this.db
      .select()
      .from(rssSources)
      .where(eq(rssSources.id, sourceId))
      .limit(1);
    if (!source) {
      throw new ApiDomainError(404, "NOT_FOUND", "RSS स्रोत नहीं मिला।");
    }

    // Recover stale running fetches (> 5 minutes) and prevent concurrent overlapping fetches
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
    await this.db
      .update(rssFetchRuns)
      .set({
        status: "failed",
        errorMessage: "समय-सीमा पार होने के कारण अवरुद्ध फेच रन समाप्त किया गया।",
        finishedAt: new Date(),
      })
      .where(
        and(
          eq(rssFetchRuns.sourceId, sourceId),
          eq(rssFetchRuns.status, "running"),
          lte(rssFetchRuns.startedAt, fiveMinAgo),
        ),
      );

    const [activeRun] = await this.db
      .select({ id: rssFetchRuns.id })
      .from(rssFetchRuns)
      .where(
        and(
          eq(rssFetchRuns.sourceId, sourceId),
          eq(rssFetchRuns.status, "running"),
        ),
      )
      .limit(1);

    if (activeRun) {
      throw new ApiDomainError(
        409,
        "FETCH_IN_PROGRESS",
        "इस RSS स्रोत का फेच पहले से चल रहा है।",
      );
    }

    const runId = crypto.randomUUID();
    const now = new Date();
    await this.db.insert(rssFetchRuns).values({
      id: runId,
      sourceId,
      triggerType,
      status: "running",
      startedAt: now,
      triggeredBy: actorUserId,
    });

    await this.db
      .update(rssSources)
      .set({ lastAttemptAt: now })
      .where(eq(rssSources.id, sourceId));

    try {
      const headers: Record<string, string> = {};
      if (source.etag) headers["If-None-Match"] = source.etag;
      if (source.lastModified) headers["If-Modified-Since"] = source.lastModified;

      const isConvertedWebSource = isConvertedWebFeedUrl(source.feedUrl);
      const targetFetchUrl = isConvertedWebSource
        ? stripConverterMarker(source.websiteUrl)
        : source.feedUrl;

      const res = await safeFetchText(targetFetchUrl, {
        headers: isConvertedWebSource
          ? {
              ...headers,
              "Accept-Language": "hi-IN,hi;q=0.9,en-US;q=0.8,en;q=0.7",
            }
          : headers,
        maxBytes: isConvertedWebSource ? 4 * 1024 * 1024 : undefined,
        timeoutMs: 12_000,
      });

      if (res.notModified) {
        const finishedAt = new Date();
        await this.db
          .update(rssFetchRuns)
          .set({ status: "completed", httpStatus: 304, finishedAt })
          .where(eq(rssFetchRuns.id, runId));
        await this.db
          .update(rssSources)
          .set({ lastSuccessAt: finishedAt, lastError: null })
          .where(eq(rssSources.id, sourceId));

        const [run] = await this.listFetchRuns(sourceId);
        return run;
      }

      if (res.status < 200 || res.status >= 400) {
        throw new Error(`फ़ीड सर्वर से त्रुटि प्रतिक्रिया मिली (HTTP ${res.status})।`);
      }

      const feedXml = isConvertedWebSource
        ? convertWebHtmlToRss(res.text, res.finalUrl, {
            titleOverride: source.name,
            maxItems: 30,
          }).rssXml
        : res.text;

      const parsed = parseRssOrAtomFeed(feedXml, res.finalUrl);
      if (isConvertedWebSource && parsed.items.length === 0) {
        throw new Error(
          "इस वेब लिंक पर श्रेणी की कोई समाचार सूची नहीं मिली। कृपया श्रेणी URL की जाँच करें।",
        );
      }
      const itemsToProcess = parsed.items.slice(0, 30);

      // Load recent imported articles & CMS articles for duplicate comparison
      const recentImported = await this.db
        .select()
        .from(importedArticles)
        .orderBy(desc(importedArticles.createdAt))
        .limit(200);
      const recentCms = await this.db
        .select({
          id: articles.id,
          title: articles.title,
          canonicalUrl: articles.canonicalUrl,
        })
        .from(articles)
        .where(isNull(articles.deletedAt))
        .orderBy(desc(articles.createdAt))
        .limit(100);

      const candidatePool = [
        ...recentImported.map((a) => ({
          id: a.id,
          kind: "imported" as const,
          sourceId: a.sourceId,
          guid: a.guid,
          canonicalUrlHash: a.canonicalUrlHash,
          title: a.originalTitle,
          normalizedTitle: a.normalizedTitle,
          contentHash: a.contentHash,
          text: a.extractedText,
        })),
        ...recentCms.map((c) => ({
          id: c.id,
          kind: "cms" as const,
          canonicalUrlHash: c.canonicalUrl ? sha256Hex(c.canonicalUrl) : undefined,
          title: c.title,
        })),
      ];

      let itemsNew = 0;
      let itemsDuplicate = 0;

      for (const item of itemsToProcess) {
        let canonicalUrl: string;
        try {
          canonicalUrl = normalizeArticleUrl(item.link);
        } catch {
          continue;
        }
        const canonicalUrlHash = sha256Hex(canonicalUrl);

        // Skip if already stored for this exact source
        const [alreadyInSource] = await this.db
          .select({ id: importedArticles.id })
          .from(importedArticles)
          .where(
            and(
              eq(importedArticles.sourceId, sourceId),
              eq(importedArticles.canonicalUrlHash, canonicalUrlHash),
            ),
          )
          .limit(1);
        if (alreadyInSource) {
          itemsDuplicate += 1;
          continue;
        }

        const extraction = await extractArticleContentFromUrl(
          item.link,
          item.contentHtml ?? item.description,
        );

        const matches = detectDuplicatesForArticle(
          {
            sourceId,
            guid: item.guid,
            canonicalUrlHash,
            title: item.title,
            contentHash: extraction.contentHash,
            text: extraction.text,
          },
          candidatePool,
        );

        const isDuplicate = matches.length > 0;
        const importedId = crypto.randomUUID();
        const normalizedTitle = normalizeHeadline(item.title).slice(0, 320);

        await this.db.insert(importedArticles).values({
          id: importedId,
          sourceId,
          fetchRunId: runId,
          guid: item.guid?.slice(0, 255) || null,
          canonicalUrlHash,
          canonicalUrl: canonicalUrl.slice(0, 500),
          originalUrl: item.link.slice(0, 500),
          originalTitle: item.title.slice(0, 320),
          normalizedTitle,
          originalDescription: item.description?.slice(0, 2000) || null,
          originalAuthor: item.author?.slice(0, 160) || null,
          publishedAt: item.publishedAt,
          extractionStatus: extraction.status,
          extractedText: extraction.text,
          extractionError: extraction.error,
          contentHash: extraction.contentHash,
          status: isDuplicate ? "duplicate" : "new",
        });

        if (isDuplicate) {
          itemsDuplicate += 1;
          const topMatch = matches[0];
          await this.db.insert(importedArticleDuplicates).values({
            id: crypto.randomUUID(),
            importedArticleId: importedId,
            matchedImportedArticleId:
              topMatch.matchedKind === "imported" ? topMatch.matchedId : null,
            matchedCmsArticleId:
              topMatch.matchedKind === "cms" ? topMatch.matchedId : null,
            matchReason: topMatch.reason,
            confidenceScore: topMatch.confidenceScore,
            reviewStatus: "pending",
          });
        } else {
          itemsNew += 1;
          candidatePool.unshift({
            id: importedId,
            kind: "imported",
            sourceId,
            guid: item.guid,
            canonicalUrlHash,
            title: item.title,
            normalizedTitle,
            contentHash: extraction.contentHash,
            text: extraction.text,
          });
        }
      }

      const finishedAt = new Date();
      await this.db
        .update(rssFetchRuns)
        .set({
          status: "completed",
          httpStatus: res.status,
          itemsDiscovered: itemsToProcess.length,
          itemsNew,
          itemsDuplicate,
          finishedAt,
        })
        .where(eq(rssFetchRuns.id, runId));

      await this.db
        .update(rssSources)
        .set({
          etag: res.etag ?? source.etag,
          lastModified: res.lastModified ?? source.lastModified,
          lastSuccessAt: finishedAt,
          lastError: null,
          totalFetched: source.totalFetched + itemsNew,
        })
        .where(eq(rssSources.id, sourceId));

      const runs = await this.listFetchRuns(sourceId);
      return runs[0];
    } catch (error) {
      const msg = error instanceof Error ? error.message : "RSS फेच विफल रहा।";
      const finishedAt = new Date();
      await this.db
        .update(rssFetchRuns)
        .set({
          status: "failed",
          errorMessage: msg.slice(0, 1000),
          finishedAt,
        })
        .where(eq(rssFetchRuns.id, runId));
      await this.db
        .update(rssSources)
        .set({ lastError: msg.slice(0, 1000) })
        .where(eq(rssSources.id, sourceId));

      const runs = await this.listFetchRuns(sourceId);
      return runs[0];
    }
  }

  async fetchAllActiveSources(
    actorUserId: string | null,
    triggerType: "manual" | "scheduled" = "manual",
    onlyDue = false,
  ): Promise<{ attempted: number; runs: RssFetchRunDTO[] }> {
    const active = await this.db
      .select()
      .from(rssSources)
      .where(eq(rssSources.isActive, true));

    const targets = onlyDue
      ? active.filter((s) =>
          isSourceDueForFetch({
            isActive: s.isActive,
            fetchIntervalMinutes: s.fetchIntervalMinutes,
            lastAttemptAt: s.lastAttemptAt,
          }),
        )
      : active;

    const runs: RssFetchRunDTO[] = [];
    for (const src of targets) {
      try {
        const run = await this.fetchSourceNow(src.id, actorUserId, triggerType);
        runs.push(run);
      } catch {
        // Continue remaining sources even if one is already running or fails
      }
    }
    return { attempted: targets.length, runs };
  }

  async listImportedArticles(status?: ImportedArticleStatus): Promise<ImportedArticleDTO[]> {
    const rows = await this.db
      .select({
        art: importedArticles,
        sourceName: rssSources.name,
      })
      .from(importedArticles)
      .innerJoin(rssSources, eq(importedArticles.sourceId, rssSources.id))
      .where(status ? eq(importedArticles.status, status) : undefined)
      .orderBy(desc(importedArticles.createdAt))
      .limit(80);

    return rows.map(({ art, sourceName }) => ({
      id: art.id,
      sourceId: art.sourceId,
      sourceName,
      fetchRunId: art.fetchRunId,
      guid: art.guid,
      canonicalUrl: art.canonicalUrl,
      originalUrl: art.originalUrl,
      originalTitle: art.originalTitle,
      originalDescription: art.originalDescription,
      originalAuthor: art.originalAuthor,
      publishedAt: toIso(art.publishedAt),
      extractionStatus: art.extractionStatus,
      extractedText: art.extractedText,
      extractionError: art.extractionError,
      status: art.status,
      isExcluded: art.isExcluded,
      createdAt: art.createdAt.toISOString(),
    }));
  }

  async updateImportedArticleAction(
    id: string,
    action: "exclude" | "restore" | "extract",
    actorUserId: string,
  ): Promise<ImportedArticleDTO> {
    const [existing] = await this.db
      .select()
      .from(importedArticles)
      .where(eq(importedArticles.id, id))
      .limit(1);
    if (!existing) {
      throw new ApiDomainError(404, "NOT_FOUND", "आयातित लेख नहीं मिला।");
    }

    if (action === "exclude") {
      await this.db
        .update(importedArticles)
        .set({ isExcluded: true, status: "excluded", excludedBy: actorUserId })
        .where(eq(importedArticles.id, id));
    } else if (action === "restore") {
      await this.db
        .update(importedArticles)
        .set({ isExcluded: false, status: "new", excludedBy: null })
        .where(eq(importedArticles.id, id));
    } else {
      const ext = await extractArticleContentFromUrl(
        existing.originalUrl,
        existing.originalDescription,
      );
      await this.db
        .update(importedArticles)
        .set({
          extractionStatus: ext.status,
          extractedText: ext.text,
          extractionError: ext.error,
          contentHash: ext.contentHash,
        })
        .where(eq(importedArticles.id, id));
    }

    const list = await this.listImportedArticles();
    const updated = list.find((a) => a.id === id);
    if (!updated) throw new ApiDomainError(404, "NOT_FOUND", "आयातित लेख नहीं मिला।");
    return updated;
  }

  async listDuplicates(reviewStatus?: DuplicateReviewStatus): Promise<DuplicateMatchDTO[]> {
    const rows = await this.db
      .select({
        dup: importedArticleDuplicates,
        impTitle: importedArticles.originalTitle,
        impUrl: importedArticles.originalUrl,
      })
      .from(importedArticleDuplicates)
      .innerJoin(
        importedArticles,
        eq(importedArticleDuplicates.importedArticleId, importedArticles.id),
      )
      .where(
        reviewStatus
          ? eq(importedArticleDuplicates.reviewStatus, reviewStatus)
          : undefined,
      )
      .orderBy(desc(importedArticleDuplicates.createdAt))
      .limit(60);

    return rows.map(({ dup, impTitle, impUrl }) => ({
      id: dup.id,
      importedArticleId: dup.importedArticleId,
      importedTitle: impTitle,
      importedUrl: impUrl,
      matchedImportedArticleId: dup.matchedImportedArticleId,
      matchedCmsArticleId: dup.matchedCmsArticleId,
      matchReason: dup.matchReason,
      confidenceScore: dup.confidenceScore,
      reviewStatus: dup.reviewStatus,
      reviewedAt: toIso(dup.reviewedAt),
      createdAt: dup.createdAt.toISOString(),
    }));
  }

  async reviewDuplicate(
    id: string,
    decision: "confirmed_duplicate" | "marked_distinct",
    actorUserId: string,
  ): Promise<void> {
    const [dup] = await this.db
      .select()
      .from(importedArticleDuplicates)
      .where(eq(importedArticleDuplicates.id, id))
      .limit(1);
    if (!dup) {
      throw new ApiDomainError(404, "NOT_FOUND", "डुप्लीकेट रिकॉर्ड नहीं मिला।");
    }

    await this.db
      .update(importedArticleDuplicates)
      .set({
        reviewStatus: decision,
        reviewedBy: actorUserId,
        reviewedAt: new Date(),
      })
      .where(eq(importedArticleDuplicates.id, id));

    if (decision === "marked_distinct") {
      await this.db
        .update(importedArticles)
        .set({ status: "new" })
        .where(eq(importedArticles.id, dup.importedArticleId));
    } else {
      await this.db
        .update(importedArticles)
        .set({ status: "duplicate" })
        .where(eq(importedArticles.id, dup.importedArticleId));
    }
  }

  async getAiProviderConfig(): Promise<AiProviderConfigDTO> {
    const pool = resolveApiPoolService();
    const [row] = await this.db
      .select()
      .from(aiProviderConfigs)
      .where(eq(aiProviderConfigs.isActive, true))
      .limit(1);

    if (!row) {
      const provider: AiProviderType =
        (process.env.AI_PROVIDER as AiProviderType) || "gemini";
      const rawModel = process.env.AI_MODEL || DEFAULT_GEMINI_MODEL;
      const hasPoolKey = await pool.hasAnyAvailableKey(provider).catch(() => false);
      return {
        id: "default",
        provider,
        modelName:
          provider === "gemini" ? normalizeGeminiModelName(rawModel) : rawModel,
        baseUrl: null,
        temperature: 0.3,
        maxTokens: 2200,
        editorialInstructions:
          "अनमोल संदेश पाठकों के लिए तथ्यात्मक, निष्पक्ष और सहज हिंदी पत्रकारिता शैली में मौलिक रूप से लिखें। किसी बाहरी चैनल का नाम न लिखें।",
        isActive: true,
        hasConfiguredEnvKey: hasConfiguredAiEnvKey(provider) || hasPoolKey,
        updatedAt: new Date().toISOString(),
      };
    }

    const hasPoolKey = await pool.hasAnyAvailableKey(row.provider).catch(() => false);
    return {
      id: row.id,
      provider: row.provider,
      modelName:
        row.provider === "gemini"
          ? normalizeGeminiModelName(row.modelName)
          : row.modelName,
      baseUrl: row.baseUrl,
      temperature: row.temperatureTenths / 10,
      maxTokens: row.maxTokens,
      editorialInstructions: row.editorialInstructions,
      isActive: row.isActive,
      hasConfiguredEnvKey: hasConfiguredAiEnvKey(row.provider) || hasPoolKey,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async updateAiProviderConfig(
    input: UpdateAiConfigInput,
    actorUserId: string,
  ): Promise<AiProviderConfigDTO> {
    const [existing] = await this.db
      .select()
      .from(aiProviderConfigs)
      .where(eq(aiProviderConfigs.isActive, true))
      .limit(1);

    const tempTenths = Math.min(10, Math.max(0, Math.round((input.temperature ?? 0.3) * 10)));
    const maxTokens = Math.min(8000, Math.max(400, input.maxTokens ?? 2200));

    if (existing) {
      await this.db
        .update(aiProviderConfigs)
        .set({
          provider: input.provider,
          modelName: input.modelName.trim(),
          baseUrl: input.baseUrl?.trim() || null,
          temperatureTenths: tempTenths,
          maxTokens,
          editorialInstructions: input.editorialInstructions?.trim() || null,
          updatedBy: actorUserId,
        })
        .where(eq(aiProviderConfigs.id, existing.id));
    } else {
      await this.db.insert(aiProviderConfigs).values({
        id: crypto.randomUUID(),
        provider: input.provider,
        modelName: input.modelName.trim(),
        baseUrl: input.baseUrl?.trim() || null,
        temperatureTenths: tempTenths,
        maxTokens,
        editorialInstructions: input.editorialInstructions?.trim() || null,
        isActive: true,
        updatedBy: actorUserId,
      });
    }

    await this.logNewsroomActivity({
      actorUserId,
      action: "ai_settings_updated",
      entityType: "settings",
      entityLabel: `${input.provider} (${input.modelName})`,
      status: "info",
      details: `AI प्रदाता सेटिंग्स अपडेट की गईं: ${input.provider} (${input.modelName})`,
    });

    return this.getAiProviderConfig();
  }

  async listJobs(status?: AiJobStatus): Promise<AiGenerationJobDTO[]> {
    const rows = await this.db
      .select({
        job: aiGenerationJobs,
        importedTitle: importedArticles.originalTitle,
        sourceName: rssSources.name,
        catName: categories.nameHi,
      })
      .from(aiGenerationJobs)
      .innerJoin(
        importedArticles,
        eq(aiGenerationJobs.importedArticleId, importedArticles.id),
      )
      .innerJoin(rssSources, eq(importedArticles.sourceId, rssSources.id))
      .innerJoin(categories, eq(aiGenerationJobs.targetCategoryId, categories.id))
      .where(status ? eq(aiGenerationJobs.status, status) : undefined)
      .orderBy(desc(aiGenerationJobs.createdAt))
      .limit(80);

    return rows.map(({ job, importedTitle, sourceName, catName }) => ({
      id: job.id,
      importedArticleId: job.importedArticleId,
      importedTitle,
      sourceName,
      idempotencyKey: job.idempotencyKey,
      targetCategoryId: job.targetCategoryId,
      targetCategoryName: catName,
      editorialInstructions: job.editorialInstructions,
      provider: job.provider,
      modelName: job.modelName,
      status: job.status,
      attemptCount: job.attemptCount,
      maxAttempts: job.maxAttempts,
      nextRetryAt: toIso(job.nextRetryAt),
      startedAt: toIso(job.startedAt),
      finishedAt: toIso(job.finishedAt),
      errorMessage: job.errorMessage,
      createdAt: job.createdAt.toISOString(),
    }));
  }

  async createAiJob(
    input: CreateAiJobInput,
    actorUserId: string,
  ): Promise<AiGenerationJobDTO> {
    const [imp] = await this.db
      .select()
      .from(importedArticles)
      .where(eq(importedArticles.id, input.importedArticleId))
      .limit(1);
    if (!imp) {
      throw new ApiDomainError(404, "NOT_FOUND", "आयातित लेख नहीं मिला।");
    }
    if (imp.isExcluded) {
      throw new ApiDomainError(422, "ARTICLE_EXCLUDED", "बहिष्कृत लेख से AI जनरेशन नहीं हो सकता।");
    }

    const [cat] = await this.db
      .select()
      .from(categories)
      .where(eq(categories.id, input.targetCategoryId))
      .limit(1);
    if (!cat) {
      throw new ApiDomainError(404, "NOT_FOUND", "लक्ष्य श्रेणी नहीं मिली।");
    }

    const config = await this.getAiProviderConfig();
    const idempotencyKey = sha256Hex(
      `${imp.id}:${cat.id}:${config.provider}:${config.modelName}`,
    );

    const [existingActive] = await this.db
      .select()
      .from(aiGenerationJobs)
      .where(
        and(
          eq(aiGenerationJobs.idempotencyKey, idempotencyKey),
          ne(aiGenerationJobs.status, "cancelled"),
        ),
      )
      .limit(1);

    if (existingActive) {
      const jobs = await this.listJobs();
      return jobs.find((j) => j.id === existingActive.id)!;
    }

    const jobId = crypto.randomUUID();
    await this.db.insert(aiGenerationJobs).values({
      id: jobId,
      importedArticleId: imp.id,
      idempotencyKey,
      targetCategoryId: cat.id,
      editorialInstructions:
        input.editorialInstructions?.trim() || config.editorialInstructions,
      provider: config.provider,
      modelName: config.modelName,
      status: "pending",
      requestedBy: actorUserId,
    });

    await this.db
      .update(importedArticles)
      .set({ status: "queued" })
      .where(eq(importedArticles.id, imp.id));

    if (input.executeImmediately !== false) {
      await this.executeAiJob(jobId);
    }

    const jobs = await this.listJobs();
    const job = jobs.find((j) => j.id === jobId);
    if (!job) throw new ApiDomainError(500, "INTERNAL_ERROR", "AI जॉब नहीं मिला।");
    return job;
  }

  async executeAiJob(jobId: string): Promise<void> {
    const [job] = await this.db
      .select()
      .from(aiGenerationJobs)
      .where(eq(aiGenerationJobs.id, jobId))
      .limit(1);
    if (!job || job.status === "cancelled" || job.status === "completed") {
      return;
    }

    const now = new Date();
    const attempt = job.attemptCount + 1;
    await this.db
      .update(aiGenerationJobs)
      .set({
        status: "running",
        attemptCount: attempt,
        lockedAt: now,
        startedAt: now,
        errorMessage: null,
      })
      .where(eq(aiGenerationJobs.id, jobId));

    try {
      const [[imp], [cat]] = await Promise.all([
        this.db
          .select()
          .from(importedArticles)
          .where(eq(importedArticles.id, job.importedArticleId))
          .limit(1),
        this.db
          .select()
          .from(categories)
          .where(eq(categories.id, job.targetCategoryId))
          .limit(1),
      ]);

      if (!imp || !cat) {
        throw new Error("स्रोत लेख या लक्ष्य श्रेणी उपलब्ध नहीं है।");
      }

      const [source] = await this.db
        .select()
        .from(rssSources)
        .where(eq(rssSources.id, imp.sourceId))
        .limit(1);

      const contentForAi =
        imp.extractedText || imp.originalDescription || imp.originalTitle;

      const config = await this.getAiProviderConfig();
      const pool = resolveApiPoolService();
      const poolKeys = await pool.selectRuntimeKeys(job.provider);
      const { output } = await generateHindiNewsWithApiPool({
        input: {
          originalTitle: imp.originalTitle,
          extractedContent: contentForAi,
          sourceUrl: imp.originalUrl,
          sourceName: source?.name ?? "बाहरी समाचार स्रोत",
          publishedAt: toIso(imp.publishedAt),
          author: imp.originalAuthor,
          targetCategorySlug: cat.slug,
          targetCategoryName: cat.nameHi,
          editorialInstructions: job.editorialInstructions,
        },
        config: {
          provider: job.provider,
          modelName: job.modelName,
          baseUrl: config.baseUrl,
          temperature: config.temperature,
          maxTokens: config.maxTokens,
        },
        keys: poolKeys,
        onSuccess: (keyId) => pool.recordKeySuccess(keyId),
        onFailure: (keyId, status, msg) => pool.recordKeyFailure(keyId, status, msg),
      });

      const [revRow] = await this.db
        .select({ maxRev: sql<number>`COALESCE(MAX(${aiGenerationResults.revisionNumber}), 0)` })
        .from(aiGenerationResults)
        .where(eq(aiGenerationResults.importedArticleId, imp.id));

      await this.db.insert(aiGenerationResults).values({
        id: crypto.randomUUID(),
        jobId: job.id,
        importedArticleId: imp.id,
        revisionNumber: Number(revRow?.maxRev ?? 0) + 1,
        hindiHeadline: output.hindiHeadline,
        hindiSubheadline: output.hindiSubheadline,
        shortSummary: output.shortSummary,
        fullArticleBlocksJson: output.fullArticleBlocks,
        seoTitle: output.seoTitle,
        seoDescription: output.seoDescription,
        suggestedCategorySlug: output.suggestedCategorySlug,
        suggestedTagsJson: output.suggestedTags,
        suggestedLocation: output.suggestedLocation,
        suggestedImageDescription: output.suggestedImageDescription,
        imageCaption: output.imageCaption,
        sourceAttribution: output.sourceAttribution,
        originalSourceUrl: output.originalSourceUrl,
        editorialStatus: "pending_review",
      });

      const finishedAt = new Date();
      await this.db
        .update(aiGenerationJobs)
        .set({
          status: "completed",
          lockedAt: null,
          finishedAt,
          nextRetryAt: null,
        })
        .where(eq(aiGenerationJobs.id, job.id));

      await this.db
        .update(importedArticles)
        .set({ status: "generated" })
        .where(eq(importedArticles.id, imp.id));
    } catch (error) {
      const msg = error instanceof Error ? error.message : "AI जनरेशन विफल रहा।";
      const hasMoreRetries = attempt < job.maxAttempts;
      await this.db
        .update(aiGenerationJobs)
        .set({
          status: hasMoreRetries ? "pending" : "failed",
          lockedAt: null,
          finishedAt: new Date(),
          nextRetryAt: hasMoreRetries ? computeNextRetryDate(attempt) : null,
          errorMessage: msg.slice(0, 1000),
        })
        .where(eq(aiGenerationJobs.id, job.id));
    }
  }

  async retryJob(jobId: string): Promise<AiGenerationJobDTO> {
    const [job] = await this.db
      .select()
      .from(aiGenerationJobs)
      .where(eq(aiGenerationJobs.id, jobId))
      .limit(1);
    if (!job) throw new ApiDomainError(404, "NOT_FOUND", "AI जॉब नहीं मिला।");
    if (job.status === "completed") {
      throw new ApiDomainError(409, "JOB_COMPLETED", "यह जॉब पहले ही पूर्ण हो चुका है।");
    }

    await this.db
      .update(aiGenerationJobs)
      .set({
        status: "pending",
        maxAttempts: Math.max(job.maxAttempts, job.attemptCount + 1),
        nextRetryAt: null,
        lockedAt: null,
        errorMessage: null,
      })
      .where(eq(aiGenerationJobs.id, jobId));

    await this.executeAiJob(jobId);
    const jobs = await this.listJobs();
    return jobs.find((j) => j.id === jobId)!;
  }

  async cancelJob(jobId: string): Promise<AiGenerationJobDTO> {
    const [job] = await this.db
      .select()
      .from(aiGenerationJobs)
      .where(eq(aiGenerationJobs.id, jobId))
      .limit(1);
    if (!job) throw new ApiDomainError(404, "NOT_FOUND", "AI जॉब नहीं मिला।");
    if (job.status === "completed") {
      throw new ApiDomainError(409, "JOB_COMPLETED", "पूर्ण हो चुके जॉब को रद्द नहीं किया जा सकता।");
    }

    await this.db
      .update(aiGenerationJobs)
      .set({ status: "cancelled", lockedAt: null, finishedAt: new Date() })
      .where(eq(aiGenerationJobs.id, jobId));

    const jobs = await this.listJobs();
    return jobs.find((j) => j.id === jobId)!;
  }

  async listResults(): Promise<AiGenerationResultDTO[]> {
    const rows = await this.db
      .select()
      .from(aiGenerationResults)
      .orderBy(desc(aiGenerationResults.createdAt))
      .limit(60);

    return rows.map((r) => ({
      id: r.id,
      jobId: r.jobId,
      importedArticleId: r.importedArticleId,
      revisionNumber: r.revisionNumber,
      hindiHeadline: r.hindiHeadline,
      hindiSubheadline: r.hindiSubheadline,
      shortSummary: r.shortSummary,
      fullArticleBlocks: r.fullArticleBlocksJson ?? [],
      seoTitle: r.seoTitle,
      seoDescription: r.seoDescription,
      suggestedCategorySlug: r.suggestedCategorySlug,
      suggestedTags: r.suggestedTagsJson ?? [],
      suggestedLocation: r.suggestedLocation,
      suggestedImageDescription: r.suggestedImageDescription,
      imageCaption: r.imageCaption,
      sourceAttribution: r.sourceAttribution,
      originalSourceUrl: r.originalSourceUrl,
      editorialStatus: r.editorialStatus,
      cmsArticleId: r.cmsArticleId,
      reviewNotes: r.reviewNotes,
      reviewedAt: toIso(r.reviewedAt),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async saveResultToCmsDraft(
    resultId: string,
    actorUserId: string,
    submitForReview: boolean,
  ): Promise<{ cmsArticleId: string; workflowStatus: "draft" | "submitted" }> {
    const [result] = await this.db
      .select()
      .from(aiGenerationResults)
      .where(eq(aiGenerationResults.id, resultId))
      .limit(1);
    if (!result) {
      throw new ApiDomainError(404, "NOT_FOUND", "AI जनरेटेड परिणाम नहीं मिला।");
    }
    if (result.cmsArticleId) {
      return {
        cmsArticleId: result.cmsArticleId,
        workflowStatus: submitForReview ? "submitted" : "draft",
      };
    }

    const [job] = await this.db
      .select()
      .from(aiGenerationJobs)
      .where(eq(aiGenerationJobs.id, result.jobId))
      .limit(1);

    const [cat] = await this.db
      .select()
      .from(categories)
      .where(
        job
          ? eq(categories.id, job.targetCategoryId)
          : eq(categories.slug, result.suggestedCategorySlug),
      )
      .limit(1);
    const [fallbackCat] = cat
      ? [cat]
      : await this.db.select().from(categories).limit(1);
    if (!fallbackCat) {
      throw new ApiDomainError(422, "NO_CATEGORY", "कोई वैध समाचार श्रेणी उपलब्ध नहीं है।");
    }

    const cmsArticleId = crypto.randomUUID();
    const workflowStatus = submitForReview ? "submitted" : "draft";
    const blocks = result.fullArticleBlocksJson ?? [];
    const contentText = blocks.join("\n\n");
    const wordCount = contentText.split(/\s+/).filter(Boolean).length;
    const readTimeMinutes = Math.max(1, Math.min(15, Math.ceil(wordCount / 180)));

    let extractedThumbnailUrl: string | null = null;
    if (result.originalSourceUrl) {
      try {
        const imgPage = await safeFetchText(result.originalSourceUrl, {
          timeoutMs: 4_000,
          maxBytes: 1024 * 1024,
        });
        if (imgPage.status >= 200 && imgPage.status < 400 && imgPage.text) {
          const remoteOg = extractMetaImageFromHtml(
            imgPage.text,
            imgPage.finalUrl,
          );
          if (remoteOg) {
            const mirrored = await mirrorRemoteImageToLocalStorage({
              remoteUrl: remoteOg,
              altText: result.hindiHeadline,
            });
            extractedThumbnailUrl = mirrored?.publicUrl ?? null;
          }
        }
      } catch {
        // Keep Anmol Sandesh default fallback without leaking external hotlink URLs
      }
    }

    const resultTags = Array.isArray(result.suggestedTagsJson)
      ? result.suggestedTagsJson
          .filter((t): t is string => typeof t === "string")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 12)
      : [];

    await this.db.transaction(async (tx) => {
      await tx.insert(articles).values({
        id: cmsArticleId,
        slug: makeUniqueSlug(result.hindiHeadline),
        title: result.hindiHeadline,
        subheadline: result.hindiSubheadline,
        summary: result.shortSummary,
        contentBlocksJson: blocks,
        contentText,
        primaryCategoryId: fallbackCat.id,
        featuredImageUrl: extractedThumbnailUrl,
        featuredImageAlt: result.hindiHeadline.slice(0, 255),
        featuredImageCaption: result.imageCaption,
        featuredImageAttribution: null,
        workflowStatus,
        sourceType: "ai",
        readTimeMinutes,
        location: result.suggestedLocation,
        supportingNotes: null,
        seoTitle: result.seoTitle,
        seoDescription: result.seoDescription,
        createdBy: actorUserId,
        updatedBy: actorUserId,
      });

      await tx.insert(articleAuthors).values({
        id: crypto.randomUUID(),
        articleId: cmsArticleId,
        userId: actorUserId,
        bylineName: "अनमोल संदेश डेस्क",
        authorRole: "primary_author",
        sortOrder: 0,
      });

      for (const tagLabel of resultTags) {
        const trimmedTag = tagLabel.trim().replace(/^#+/, "").slice(0, 120);
        if (!trimmedTag) continue;
        const slug = toSafeSlug(trimmedTag, "tag");
        const [existingTag] = await tx
          .select({ id: tags.id })
          .from(tags)
          .where(eq(tags.slug, slug))
          .limit(1);
        const tagId = existingTag?.id ?? stableUuid(`tag:${slug}`);
        if (!existingTag) {
          await tx.insert(tags).values({ id: tagId, slug, name: trimmedTag });
        }
        await tx
          .insert(articleTags)
          .values({ articleId: cmsArticleId, tagId })
          .onDuplicateKeyUpdate({ set: { tagId: sql`VALUES(tag_id)` } });
      }

      await tx.insert(articleSources).values({
        id: crypto.randomUUID(),
        articleId: cmsArticleId,
        sourceName: `imported_ref:${result.importedArticleId}`.slice(0, 160),
        sourceType: "ai",
        sourceUrl: null,
        attributionText: null,
      });

      await tx
        .update(aiGenerationResults)
        .set({
          cmsArticleId,
          editorialStatus: "saved_to_draft",
          reviewedBy: actorUserId,
          reviewedAt: new Date(),
        })
        .where(eq(aiGenerationResults.id, resultId));

      await tx.insert(activityLogs).values({
        id: crypto.randomUUID(),
        actorUserId,
        actorName: "AI Newsroom",
        actorRoleSlug: "admin",
        action: "ai_result_saved_to_cms",
        entityType: "news",
        entityId: cmsArticleId,
        entityLabel: result.hindiHeadline.slice(0, 255),
        status: "success",
        details: `AI लेख को CMS ${workflowStatus === "submitted" ? "समीक्षा" : "ड्राफ्ट"} में सहेजा गया`,
      });
    });

    return { cmsArticleId, workflowStatus };
  }

  async getSourceFeedXml(
    sourceId: string,
  ): Promise<{ sourceName: string; xml: string }> {
    const [source] = await this.db
      .select()
      .from(rssSources)
      .where(eq(rssSources.id, sourceId))
      .limit(1);
    if (!source) {
      throw new ApiDomainError(404, "NOT_FOUND", "RSS स्रोत नहीं मिला।");
    }

    const isConverted = isConvertedWebFeedUrl(source.feedUrl);
    const targetUrl = isConverted
      ? stripConverterMarker(source.websiteUrl)
      : source.feedUrl;
    const res = await safeFetchText(targetUrl, {
      maxBytes: isConverted ? 4 * 1024 * 1024 : undefined,
      timeoutMs: 12_000,
    });
    if (res.status < 200 || res.status >= 400 || !res.text.trim()) {
      throw new ApiDomainError(
        503,
        "FEED_UNAVAILABLE",
        `स्रोत फ़ीड प्राप्त नहीं हो सकी (HTTP ${res.status})।`,
      );
    }

    if (isConverted) {
      const converted = convertWebHtmlToRss(res.text, res.finalUrl, {
        titleOverride: source.name,
        maxItems: 30,
      });
      return { sourceName: source.name, xml: converted.rssXml };
    }

    parseRssOrAtomFeed(res.text, res.finalUrl);
    return { sourceName: source.name, xml: res.text };
  }

  async prepareImportedArticleCmsDraft(input: {
    importedArticleId: string;
    targetCategoryId?: string | null;
    actorUserId: string;
    mode: "ai_rewrite" | "manual_draft";
    editorialInstructions?: string | null;
  }): Promise<{
    cmsArticleId: string;
    workflowStatus: "draft" | "submitted";
    redirectUrl: string;
    reusedExisting: boolean;
  }> {
    const [imp] = await this.db
      .select()
      .from(importedArticles)
      .where(eq(importedArticles.id, input.importedArticleId))
      .limit(1);
    if (!imp) {
      throw new ApiDomainError(404, "NOT_FOUND", "आयातित लेख नहीं मिला।");
    }
    if (imp.isExcluded) {
      throw new ApiDomainError(
        422,
        "ARTICLE_EXCLUDED",
        "बहिष्कृत लेख को संपादक में नहीं खोला जा सकता। पहले पुनः बहाल करें।",
      );
    }

    const [source] = await this.db
      .select()
      .from(rssSources)
      .where(eq(rssSources.id, imp.sourceId))
      .limit(1);

    const existingResults = await this.db
      .select({ cmsArticleId: aiGenerationResults.cmsArticleId })
      .from(aiGenerationResults)
      .where(eq(aiGenerationResults.importedArticleId, imp.id))
      .orderBy(desc(aiGenerationResults.createdAt))
      .limit(5);

    for (const candidateResult of existingResults) {
      if (!candidateResult.cmsArticleId) continue;
      const [cmsRow] = await this.db
        .select({ id: articles.id, workflowStatus: articles.workflowStatus })
        .from(articles)
        .where(
          and(
            eq(articles.id, candidateResult.cmsArticleId),
            isNull(articles.deletedAt),
          ),
        )
        .limit(1);
      if (cmsRow && input.mode === "ai_rewrite") {
        return {
          cmsArticleId: cmsRow.id,
          workflowStatus: cmsRow.workflowStatus === "submitted" ? "submitted" : "draft",
          redirectUrl: `/admin/news/${cmsRow.id}/edit`,
          reusedExisting: true,
        };
      }
    }

    if (input.mode === "manual_draft") {
      const [existingSourceArticle] = await this.db
        .select({
          id: articles.id,
          workflowStatus: articles.workflowStatus,
        })
        .from(articleSources)
        .innerJoin(articles, eq(articleSources.articleId, articles.id))
        .where(
          and(
            or(
              eq(articleSources.sourceName, `imported_ref:${imp.id}`),
              eq(articleSources.sourceUrl, imp.originalUrl),
            ),
            isNull(articles.deletedAt),
          ),
        )
        .orderBy(desc(articles.createdAt))
        .limit(1);
      if (existingSourceArticle) {
        return {
          cmsArticleId: existingSourceArticle.id,
          workflowStatus:
            existingSourceArticle.workflowStatus === "submitted" ? "submitted" : "draft",
          redirectUrl: `/admin/news/${existingSourceArticle.id}/edit`,
          reusedExisting: true,
        };
      }
    }

    const preferredSlug = source?.categorySlugsJson?.[0];
    const [cat] = input.targetCategoryId
      ? await this.db
          .select()
          .from(categories)
          .where(eq(categories.id, input.targetCategoryId))
          .limit(1)
      : preferredSlug
        ? await this.db
            .select()
            .from(categories)
            .where(eq(categories.slug, preferredSlug))
            .limit(1)
        : [];
    const [fallbackCat] = cat
      ? [cat]
      : await this.db.select().from(categories).limit(1);
    if (!fallbackCat) {
      throw new ApiDomainError(422, "NO_CATEGORY", "कोई वैध समाचार श्रेणी उपलब्ध नहीं है।");
    }

    if (input.mode === "ai_rewrite") {
      const job = await this.createAiJob(
        {
          importedArticleId: imp.id,
          targetCategoryId: fallbackCat.id,
          editorialInstructions: input.editorialInstructions,
          executeImmediately: true,
        },
        input.actorUserId,
      );

      if (job.status !== "completed") {
        throw new ApiDomainError(
          422,
          "AI_GENERATION_FAILED",
          job.errorMessage ??
            "AI रीराइट पूर्ण नहीं हो सका। आप 'ड्राफ्ट में खोलें' विकल्प से सीधे संपादन कर सकते हैं।",
        );
      }

      const [latestResult] = await this.db
        .select()
        .from(aiGenerationResults)
        .where(eq(aiGenerationResults.jobId, job.id))
        .orderBy(desc(aiGenerationResults.createdAt))
        .limit(1);

      if (!latestResult) {
        throw new ApiDomainError(500, "INTERNAL_ERROR", "AI परिणाम लोड नहीं हो सका।");
      }

      const saved = await this.saveResultToCmsDraft(
        latestResult.id,
        input.actorUserId,
        false,
      );
      return {
        cmsArticleId: saved.cmsArticleId,
        workflowStatus: saved.workflowStatus,
        redirectUrl: `/admin/news/${saved.cmsArticleId}/edit`,
        reusedExisting: false,
      };
    }

    // Manual Editable Draft Mode: prefill Anmol Sandesh editor directly from source text
    const rawBody =
      imp.extractedText?.trim() ||
      imp.originalDescription?.trim() ||
      imp.originalTitle.trim();
    const rawParagraphs = rawBody
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 12)
      .slice(0, 25);
    const contentBlocks = rawParagraphs.length > 0 ? rawParagraphs : [rawBody];
    const contentText = contentBlocks.join("\n\n");
    const rawSummary = (imp.originalDescription?.trim() || contentBlocks[0] || imp.originalTitle)
      .replace(/\s+/g, " ")
      .slice(0, 500);
    const summary =
      rawSummary.length >= 15
        ? rawSummary
        : `${imp.originalTitle} — ${source?.name ?? "स्रोत रिपोर्ट"}`.slice(0, 500);
    const title = imp.originalTitle.trim().slice(0, 255);
    const wordCount = contentText.split(/\s+/).filter(Boolean).length;
    const readTimeMinutes = Math.max(1, Math.min(15, Math.ceil(wordCount / 180)));
    const cmsArticleId = crypto.randomUUID();

    let extractedThumbnailUrl: string | null = null;
    if (imp.originalUrl) {
      try {
        const imgPage = await safeFetchText(imp.originalUrl, {
          timeoutMs: 4_000,
          maxBytes: 1024 * 1024,
        });
        if (imgPage.status >= 200 && imgPage.status < 400 && imgPage.text) {
          const remoteOg = extractMetaImageFromHtml(
            imgPage.text,
            imgPage.finalUrl,
          );
          if (remoteOg) {
            const mirrored = await mirrorRemoteImageToLocalStorage({
              remoteUrl: remoteOg,
              altText: title,
            });
            extractedThumbnailUrl = mirrored?.publicUrl ?? null;
          }
        }
      } catch {
        // Fallback smoothly without external hotlink URLs
      }
    }

    await this.db.transaction(async (tx) => {
      await tx.insert(articles).values({
        id: cmsArticleId,
        slug: makeUniqueSlug(title),
        title,
        summary,
        contentBlocksJson: contentBlocks,
        contentText,
        primaryCategoryId: fallbackCat.id,
        featuredImageUrl: extractedThumbnailUrl,
        featuredImageAlt: title,
        featuredImageAttribution: null,
        supportingNotes: `मूल शीर्षक: ${imp.originalTitle}`,
        workflowStatus: "draft",
        sourceType: "rss",
        readTimeMinutes,
        seoTitle: title.slice(0, 70),
        seoDescription: summary.slice(0, 160),
        createdBy: input.actorUserId,
        updatedBy: input.actorUserId,
      });

      await tx.insert(articleAuthors).values({
        id: crypto.randomUUID(),
        articleId: cmsArticleId,
        userId: input.actorUserId,
        bylineName: "अनमोल संदेश डेस्क",
        authorRole: "primary_author",
        sortOrder: 0,
      });

      await tx.insert(articleSources).values({
        id: crypto.randomUUID(),
        articleId: cmsArticleId,
        sourceName: `imported_ref:${imp.id}`.slice(0, 160),
        sourceType: "rss",
        sourceUrl: null,
        attributionText: null,
      });

      await tx.insert(activityLogs).values({
        id: crypto.randomUUID(),
        actorUserId: input.actorUserId,
        actorName: "AI Newsroom",
        actorRoleSlug: "admin",
        action: "imported_article_opened_in_editor",
        entityType: "news",
        entityId: cmsArticleId,
        entityLabel: title.slice(0, 255),
        status: "success",
        details: "आयातित समाचार को संपादक ड्राफ्ट में खोला गया",
      });
    });

    return {
      cmsArticleId,
      workflowStatus: "draft",
      redirectUrl: `/admin/news/${cmsArticleId}/edit`,
      reusedExisting: false,
    };
  }

  async runDueScheduledWork(): Promise<{
    sourcesAttempted: number;
    aiJobsProcessed: number;
  }> {
    const fetchSummary = await this.fetchAllActiveSources(null, "scheduled", true);

    // Recover stale locked AI jobs (> 5 min)
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
    await this.db
      .update(aiGenerationJobs)
      .set({
        status: "pending",
        lockedAt: null,
        errorMessage: "अवरुद्ध AI जॉब पुनः कतारबद्ध किया गया।",
      })
      .where(
        and(
          eq(aiGenerationJobs.status, "running"),
          lte(aiGenerationJobs.lockedAt, fiveMinAgo),
        ),
      );

    const now = new Date();
    const dueJobs = await this.db
      .select({ id: aiGenerationJobs.id })
      .from(aiGenerationJobs)
      .where(
        and(
          eq(aiGenerationJobs.status, "pending"),
          or(
            isNull(aiGenerationJobs.nextRetryAt),
            lte(aiGenerationJobs.nextRetryAt, now),
          ),
        ),
      )
      .limit(5);

    for (const j of dueJobs) {
      await this.executeAiJob(j.id);
    }

    return {
      sourcesAttempted: fetchSummary.attempted,
      aiJobsProcessed: dueJobs.length,
    };
  }
}

export function resolveNewsroomRepository(): DrizzleNewsroomRepository {
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    throw new AuthConfigurationError(
      "AI Newsroom operations require DATA_SOURCE_MODE=mysql and a configured MySQL connection.",
    );
  }
  const db = getDb();
  if (!db) {
    throw new AuthConfigurationError(
      "Database pool is unavailable. Check DATABASE_URL configuration.",
    );
  }
  return new DrizzleNewsroomRepository(db);
}
