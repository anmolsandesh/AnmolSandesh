import crypto from "node:crypto";
import { INITIAL_ADMIN_ARTICLES, INITIAL_ADMIN_BREAKING, INITIAL_MEDIA_ITEMS, INITIAL_SITE_SETTINGS } from "@/data/admin-mock";
import { MP_DISTRICTS, PRIMARY_CATEGORIES } from "@/data/categories";
import { SAMPLE_EPAPER_EDITIONS } from "@/data/epaper-editions";
import { ALL_SYSTEM_ROLES, ROLE_METADATA, ROLE_PERMISSIONS } from "@/lib/admin/permissions";
import { sql } from "drizzle-orm";
import { closePool, requireDb } from "./client";
import { loadLocalEnvForCli } from "./cli-env";
import { getDatabaseRuntimeConfig } from "./config";
import {
  advertisementSlots,
  articleAuthors,
  articleCategories,
  articles,
  articleStatusHistory,
  articleTags,
  breakingNews,
  breakingNewsSchedule,
  categories,
  epaperEditions,
  epaperPages,
  mediaAssets,
  permissions,
  rolePermissions,
  roles,
  siteSettings,
  subcategories,
  tags,
  users,
} from "./schema";
import { stableUuid, toSafeSlug } from "./utils";

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function getPermissionModule(code: string): string {
  return code.split(":")[0] ?? "system";
}

function inferAssetKind(url: string): "image" | "graphic" | "pdf" {
  const lower = url.toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".svg")) return "graphic";
  return "image";
}

function inferMimeType(url: string): string {
  const lower = url.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

async function seedDatabase(): Promise<void> {
  loadLocalEnvForCli();
  const config = getDatabaseRuntimeConfig();

  if (!config.configured) {
    console.error(
      "[db:seed] DATABASE_URL is not configured. Copy .env.example to .env.local and configure a local mysql:// connection first.",
    );
    process.exitCode = 1;
    return;
  }

  const db = requireDb();
  const isStagingEnv = process.env.APP_ENV?.trim().toLowerCase() === "staging";
  const isProductionEnv = process.env.NODE_ENV === "production" && !isStagingEnv;

  await db.transaction(async (tx) => {
    // -------------------------------------------------------------------------
    // TIER A: Required Reference Data (Roles, Permissions, Categories, Slots)
    // -------------------------------------------------------------------------
    const roleRankMap = {
      super_admin: 100,
      administrator: 90,
      editor: 80,
      sub_editor: 60,
      epaper_manager: 50,
      reporter: 40,
      content_writer: 30,
      end_user: 10,
    } as const;

    const roleIdBySlug = new Map<string, string>();
    for (const roleSlug of ALL_SYSTEM_ROLES) {
      const meta = ROLE_METADATA[roleSlug];
      const roleId = stableUuid(`role:${roleSlug}`);
      roleIdBySlug.set(roleSlug, roleId);

      await tx
        .insert(roles)
        .values({
          id: roleId,
          slug: roleSlug,
          labelHi: meta.hindiLabel,
          labelEn: meta.label,
          description: meta.description,
          hierarchyRank: roleRankMap[roleSlug],
          isSystem: true,
        })
        .onDuplicateKeyUpdate({
          set: {
            labelHi: sql`VALUES(label_hi)`,
            labelEn: sql`VALUES(label_en)`,
            description: sql`VALUES(description)`,
            hierarchyRank: sql`VALUES(hierarchy_rank)`,
          },
        });
    }

    const allPermissionCodes = Array.from(
      new Set(Object.values(ROLE_PERMISSIONS).flat()),
    );
    const permissionIdByCode = new Map<string, string>();

    for (const permCode of allPermissionCodes) {
      const permId = stableUuid(`permission:${permCode}`);
      permissionIdByCode.set(permCode, permId);
      await tx
        .insert(permissions)
        .values({
          id: permId,
          code: permCode,
          module: getPermissionModule(permCode),
          description: `Permission ${permCode}`,
        })
        .onDuplicateKeyUpdate({
          set: {
            module: sql`VALUES(module)`,
          },
        });
    }

    for (const roleSlug of ALL_SYSTEM_ROLES) {
      const roleId = roleIdBySlug.get(roleSlug)!;
      for (const permCode of ROLE_PERMISSIONS[roleSlug]) {
        const permissionId = permissionIdByCode.get(permCode)!;
        await tx
          .insert(rolePermissions)
          .values({
            roleId,
            permissionId,
          })
          .onDuplicateKeyUpdate({
            set: { roleId: sql`VALUES(role_id)` },
          });
      }
    }

    const categoryIdBySlug = new Map<string, string>();
    for (let idx = 0; idx < PRIMARY_CATEGORIES.length; idx++) {
      const cat = PRIMARY_CATEGORIES[idx];
      const catId = stableUuid(`category:${cat.slug}`);
      categoryIdBySlug.set(cat.slug, catId);

      await tx
        .insert(categories)
        .values({
          id: catId,
          slug: cat.slug,
          nameHi: cat.name,
          nameEn: cat.slug,
          href: cat.href,
          description: cat.description,
          navOrder: idx,
          showInNav: true,
          isEnabled: cat.isEnabled ?? true,
          isSample: false,
        })
        .onDuplicateKeyUpdate({
          set: {
            nameHi: sql`VALUES(name_hi)`,
            href: sql`VALUES(href)`,
            description: sql`VALUES(description)`,
            navOrder: sql`VALUES(nav_order)`,
            isEnabled: sql`VALUES(is_enabled)`,
          },
        });

      const subList = cat.subcategories ?? [];
      for (let sIdx = 0; sIdx < subList.length; sIdx++) {
        const sub = subList[sIdx];
        const kind = cat.slug === "madhya-pradesh" ? "district" : "topic";
        await tx
          .insert(subcategories)
          .values({
            id: stableUuid(`subcategory:${cat.slug}:${sub.slug}`),
            categoryId: catId,
            slug: sub.slug,
            nameHi: sub.name,
            nameEn: sub.slug,
            href: sub.href,
            kind,
            sortOrder: sIdx,
            isEnabled: true,
          })
          .onDuplicateKeyUpdate({
            set: {
              nameHi: sql`VALUES(name_hi)`,
              href: sql`VALUES(href)`,
              kind: sql`VALUES(kind)`,
              sortOrder: sql`VALUES(sort_order)`,
            },
          });
      }
    }

    const mpCatId = categoryIdBySlug.get("madhya-pradesh");
    if (mpCatId) {
      const districts = MP_DISTRICTS.filter((d) => d !== "सभी जिले");
      for (let dIdx = 0; dIdx < districts.length; dIdx++) {
        const district = districts[dIdx];
        const dSlug = toSafeSlug(district, `dist-${dIdx}`);
        await tx
          .insert(subcategories)
          .values({
            id: stableUuid(`subcategory:madhya-pradesh:district:${district}`),
            categoryId: mpCatId,
            slug: `dist-${dSlug}`,
            nameHi: district,
            nameEn: dSlug,
            href: `/category/madhya-pradesh?district=${encodeURIComponent(district)}`,
            kind: "district",
            sortOrder: 100 + dIdx,
            isEnabled: true,
          })
          .onDuplicateKeyUpdate({
            set: {
              nameHi: sql`VALUES(name_hi)`,
              href: sql`VALUES(href)`,
            },
          });
      }
    }

    const defaultAdSlots = [
      { key: "header-leaderboard", name: "Header Leaderboard", placement: "top_banner", width: 728, height: 90 },
      { key: "sidebar-rect", name: "Sidebar Medium Rectangle", placement: "sidebar", width: 300, height: 250 },
      { key: "in-article-banner", name: "In-Article Banner", placement: "article_body", width: 728, height: 90 },
      { key: "epaper-footer", name: "E-Paper Footer Banner", placement: "epaper_footer", width: 728, height: 90 },
    ] as const;

    for (const slot of defaultAdSlots) {
      await tx
        .insert(advertisementSlots)
        .values({
          id: stableUuid(`ad-slot:${slot.key}`),
          slotKey: slot.key,
          name: slot.name,
          placement: slot.placement,
          widthPx: slot.width,
          heightPx: slot.height,
          isEnabled: true,
        })
        .onDuplicateKeyUpdate({
          set: {
            name: sql`VALUES(name)`,
            placement: sql`VALUES(placement)`,
          },
        });
    }

    await tx
      .insert(siteSettings)
      .values({
        id: stableUuid("site-settings:site_general"),
        settingKey: "site_general",
        siteName: INITIAL_SITE_SETTINGS.siteName,
        tagline: INITIAL_SITE_SETTINGS.tagline,
        contactEmail: INITIAL_SITE_SETTINGS.contactEmail,
        editorialDeskPhone: INITIAL_SITE_SETTINGS.contactPhone,
        breakingTickerEnabled: true,
        epaperDownloadDefault: true,
        defaultSeoTitle: INITIAL_SITE_SETTINGS.defaultSeoTitle,
        defaultSeoDescription: INITIAL_SITE_SETTINGS.defaultSeoDescription,
        adSlotsEnabled: true,
        extraConfigJson: {
          englishName: INITIAL_SITE_SETTINGS.englishName,
          logoLabel: INITIAL_SITE_SETTINGS.logoLabel,
          description: INITIAL_SITE_SETTINGS.description,
          officeAddress: INITIAL_SITE_SETTINGS.officeAddress,
          socialLinks: INITIAL_SITE_SETTINGS.socialLinks,
          editorialDeskName: INITIAL_SITE_SETTINGS.editorialDeskName,
          editorialEmail: INITIAL_SITE_SETTINGS.editorialEmail,
        },
      })
      .onDuplicateKeyUpdate({
        set: {
          siteName: sql`VALUES(site_name)`,
          tagline: sql`VALUES(tagline)`,
        },
      });

    console.log("[db:seed] Tier A reference data seeded/updated successfully.");

    // -------------------------------------------------------------------------
    // TIER B: Development Sample Content Only (Never seeded in production,
    // never creates usable login accounts or copies demo users to production)
    // -------------------------------------------------------------------------
    if (isProductionEnv || !config.seedSampleData) {
      console.log(
        "[db:seed] Skipping Tier B sample data (production environment or SEED_SAMPLE_DATA=false).",
      );
      return;
    }

    // Locked non-login attribution user used solely to satisfy sample content FK constraints
    const sampleActorId = stableUuid("system:sample-seed-actor");
    const sampleRoleId = roleIdBySlug.get("reporter")!;
    await tx
      .insert(users)
      .values({
        id: sampleActorId,
        name: "सैंपल कंटेंट अभिलेख (Non-Login)",
        email: "sample-seed-actor@invalid.local",
        passwordHash: "!LOCKED_NO_LOGIN_SAMPLE_SEED_ONLY!",
        primaryRoleId: sampleRoleId,
        designation: "Development Sample Attribution",
        isActive: false,
      })
      .onDuplicateKeyUpdate({
        set: {
          isActive: false,
          passwordHash: "!LOCKED_NO_LOGIN_SAMPLE_SEED_ONLY!",
        },
      });

    // Media assets for existing sample media, news SVGs, and E-Paper pages/PDFs
    const mediaIdByUrl = new Map<string, string>();
    for (const item of INITIAL_MEDIA_ITEMS) {
      const mediaId = stableUuid(`media:${item.url}`);
      mediaIdByUrl.set(item.url, mediaId);
      await tx
        .insert(mediaAssets)
        .values({
          id: mediaId,
          fileName: item.filename,
          storageDriver: "local_disk",
          storageKey: `sample${item.url}`,
          publicUrl: item.url,
          mimeType: inferMimeType(item.url),
          assetKind: item.mediaType,
          sizeBytes: 0,
          checksumSha256: sha256Hex(item.url),
          title: item.filename,
          altText: item.altText,
          caption: item.caption,
          credit: item.attribution,
          uploadedBy: sampleActorId,
          isSample: true,
        })
        .onDuplicateKeyUpdate({
          set: {
            title: sql`VALUES(title)`,
            altText: sql`VALUES(alt_text)`,
            isSample: true,
          },
        });
    }

    const ensureSampleMediaUrl = async (
      url: string,
      title: string,
      altText: string,
    ): Promise<string> => {
      const cached = mediaIdByUrl.get(url);
      if (cached) return cached;
      const mediaId = stableUuid(`media:${url}`);
      mediaIdByUrl.set(url, mediaId);
      const fileName = url.split("/").pop() ?? "sample-asset";
      await tx
        .insert(mediaAssets)
        .values({
          id: mediaId,
          fileName,
          storageDriver: "local_disk",
          storageKey: `sample${url}`,
          publicUrl: url,
          mimeType: inferMimeType(url),
          assetKind: inferAssetKind(url),
          sizeBytes: 0,
          checksumSha256: sha256Hex(url),
          title: title.slice(0, 200),
          altText: altText.slice(0, 255),
          uploadedBy: sampleActorId,
          isSample: true,
        })
        .onDuplicateKeyUpdate({
          set: { isSample: true },
        });
      return mediaId;
    };

    // Articles (`is_sample = true`)
    const articleIdBySlug = new Map<string, string>();
    for (const art of INITIAL_ADMIN_ARTICLES) {
      const primaryCategoryId =
        categoryIdBySlug.get(art.categorySlug) ?? categoryIdBySlug.get("desh")!;
      const featuredMediaId = await ensureSampleMediaUrl(
        art.imageUrl,
        art.title,
        art.imageAlt,
      );
      const articleId = stableUuid(`article:${art.slug}`);
      articleIdBySlug.set(art.slug, articleId);

      const publishedAtDate = art.publishedAt ? new Date(art.publishedAt) : new Date();
      const workflowStatus = art.status ?? "published";

      await tx
        .insert(articles)
        .values({
          id: articleId,
          slug: art.slug,
          title: art.title,
          subheadline: art.subheadline ?? null,
          summary: art.summary,
          contentBlocksJson: art.content,
          contentText: art.content.join("\n\n"),
          primaryCategoryId,
          district: art.district ?? null,
          featuredMediaId,
          featuredImageUrl: art.imageUrl,
          featuredImageAlt: art.imageAlt,
          featuredImageCaption: art.imageCaption ?? null,
          featuredImageAttribution: art.imageAttribution ?? null,
          workflowStatus,
          sourceType: "sample",
          editorialFeedback: art.editorialFeedback ?? null,
          readTimeMinutes: art.readTimeMinutes,
          isLead: Boolean(art.isLead),
          isTopStory: Boolean(art.isTopStory),
          isBreaking: Boolean(art.isBreaking),
          isTrending: Boolean(art.isTrending),
          isSample: true,
          seoTitle: art.seoTitle ?? art.title,
          seoDescription: art.seoDescription ?? art.summary,
          createdBy: sampleActorId,
          publishedBy: workflowStatus === "published" ? sampleActorId : null,
          publishedAt: publishedAtDate,
        })
        .onDuplicateKeyUpdate({
          set: {
            title: sql`VALUES(title)`,
            subheadline: sql`VALUES(subheadline)`,
            summary: sql`VALUES(summary)`,
            contentBlocksJson: sql`VALUES(content_blocks_json)`,
            contentText: sql`VALUES(content_text)`,
            workflowStatus: sql`VALUES(workflow_status)`,
            isSample: true,
          },
        });

      await tx
        .insert(articleAuthors)
        .values({
          id: stableUuid(`article-author:${art.slug}:primary`),
          articleId,
          userId: null,
          bylineName: art.author,
          authorRole: "primary_author",
          sortOrder: 0,
        })
        .onDuplicateKeyUpdate({
          set: { bylineName: sql`VALUES(byline_name)` },
        });

      await tx
        .insert(articleCategories)
        .values({
          articleId,
          categoryId: primaryCategoryId,
          isPrimary: true,
        })
        .onDuplicateKeyUpdate({
          set: { isPrimary: true },
        });

      await tx
        .insert(articleStatusHistory)
        .values({
          id: stableUuid(`article-status:${art.slug}:initial`),
          articleId,
          fromStatus: "draft",
          toStatus: workflowStatus,
          changedBy: sampleActorId,
          reason: "Initial Phase 6A development sample seed",
        })
        .onDuplicateKeyUpdate({
          set: { toStatus: sql`VALUES(to_status)` },
        });

      for (const tagLabel of art.tags) {
        const tagSlug = toSafeSlug(tagLabel, "tag");
        const tagId = stableUuid(`tag:${tagSlug}`);
        await tx
          .insert(tags)
          .values({
            id: tagId,
            slug: tagSlug,
            name: tagLabel,
          })
          .onDuplicateKeyUpdate({
            set: { name: sql`VALUES(name)` },
          });

        await tx
          .insert(articleTags)
          .values({
            articleId,
            tagId,
          })
          .onDuplicateKeyUpdate({
            set: { tagId: sql`VALUES(tag_id)` },
          });
      }
    }

    // Breaking News Ticker (`is_sample = true`)
    for (let bIdx = 0; bIdx < INITIAL_ADMIN_BREAKING.length; bIdx++) {
      const brk = INITIAL_ADMIN_BREAKING[bIdx];
      const brkId = stableUuid(`breaking:${brk.id}`);
      const linkedSlug = brk.href.startsWith("/news/")
        ? brk.href.replace(/^\/news\//, "")
        : null;
      const linkedArticleId = linkedSlug ? (articleIdBySlug.get(linkedSlug) ?? null) : null;

      await tx
        .insert(breakingNews)
        .values({
          id: brkId,
          headline: brk.headline,
          href: brk.href,
          linkedArticleId,
          categoryLabel: brk.categoryLabel,
          priority: brk.priority ?? "normal",
          sortOrder: bIdx + 1,
          isActive: brk.isActive ?? true,
          isSample: true,
          createdBy: sampleActorId,
        })
        .onDuplicateKeyUpdate({
          set: {
            headline: sql`VALUES(headline)`,
            href: sql`VALUES(href)`,
            priority: sql`VALUES(priority)`,
            isActive: sql`VALUES(is_active)`,
          },
        });

      if (brk.startsAt && brk.endsAt) {
        await tx
          .insert(breakingNewsSchedule)
          .values({
            id: stableUuid(`breaking-sched:${brk.id}`),
            breakingNewsId: brkId,
            startsAt: new Date(brk.startsAt),
            endsAt: new Date(brk.endsAt),
            autoExpire: true,
            createdBy: sampleActorId,
          })
          .onDuplicateKeyUpdate({
            set: {
              startsAt: sql`VALUES(starts_at)`,
              endsAt: sql`VALUES(ends_at)`,
            },
          });
      }
    }

    // Sample E-Paper Editions & Ordered Pages (`is_sample = true`)
    for (const edition of SAMPLE_EPAPER_EDITIONS) {
      const city = edition.cityEdition ?? "भोपाल";
      const editionId = stableUuid(`epaper:${edition.publicationDate}:${city}`);
      const coverMediaId = await ensureSampleMediaUrl(
        edition.coverUrl,
        `${edition.editionName} (${edition.publicationDate})`,
        `${edition.editionName} मुखपृष्ठ`,
      );
      const pdfMediaId = edition.pdfUrl
        ? await ensureSampleMediaUrl(
            edition.pdfUrl,
            `${edition.editionName} PDF`,
            `${edition.editionName} PDF`,
          )
        : null;

      await tx
        .insert(epaperEditions)
        .values({
          id: editionId,
          publicationDate: edition.publicationDate,
          cityEdition: city,
          editionName: edition.editionName,
          editionNumber: edition.editionNumber ?? null,
          dateLabel: edition.dateLabel,
          pageCount: edition.pages.length,
          coverMediaId,
          coverUrl: edition.coverUrl,
          pdfMediaId,
          pdfUrl: edition.pdfUrl ?? null,
          allowDownload: edition.allowDownload ?? true,
          status: edition.status,
          highlightsJson: edition.highlights,
          editionsAvailableJson: edition.editionsAvailable,
          isSample: true,
          createdBy: sampleActorId,
          publishedBy: edition.status === "published" ? sampleActorId : null,
          publishedAt: edition.status === "published" ? new Date(edition.createdAt) : null,
        })
        .onDuplicateKeyUpdate({
          set: {
            editionName: sql`VALUES(edition_name)`,
            pageCount: sql`VALUES(page_count)`,
            coverUrl: sql`VALUES(cover_url)`,
            pdfUrl: sql`VALUES(pdf_url)`,
            allowDownload: sql`VALUES(allow_download)`,
            status: sql`VALUES(status)`,
          },
        });

      for (const pg of edition.pages) {
        const pageMediaId = await ensureSampleMediaUrl(
          pg.imageUrl,
          pg.title,
          `${edition.editionName} पृष्ठ ${pg.pageNumber}`,
        );
        await tx
          .insert(epaperPages)
          .values({
            id: stableUuid(`epaper-page:${edition.publicationDate}:${city}:${pg.pageNumber}`),
            editionId,
            pageNumber: pg.pageNumber,
            title: pg.title,
            sectionLabel: pg.sectionLabel,
            imageMediaId: pageMediaId,
            thumbnailMediaId: pageMediaId,
            imageUrl: pg.imageUrl,
            thumbnailUrl: pg.thumbnailUrl,
            width: pg.width,
            height: pg.height,
          })
          .onDuplicateKeyUpdate({
            set: {
              title: sql`VALUES(title)`,
              sectionLabel: sql`VALUES(section_label)`,
              imageUrl: sql`VALUES(image_url)`,
              thumbnailUrl: sql`VALUES(thumbnail_url)`,
            },
          });
      }
    }

    console.log(
      `[db:seed] Tier B sample data seeded cleanly (${INITIAL_ADMIN_ARTICLES.length} articles, ${INITIAL_ADMIN_BREAKING.length} breaking items, ${SAMPLE_EPAPER_EDITIONS.length} E-Paper editions; is_sample=true).`,
    );
  });
}

seedDatabase()
  .catch((error: unknown) => {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "UNKNOWN";
    console.error(`[db:seed] Seed failed cleanly (code: ${code}).`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
