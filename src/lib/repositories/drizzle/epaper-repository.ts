import "server-only";

import crypto from "node:crypto";
import { asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  epaperEditions,
  epaperPages,
  epaperPublicationHistory,
  users,
} from "@/db/schema";
import { formatEditionDateHindi } from "@/lib/epaper-service";
import type { EpaperCmsRepository } from "@/types/admin";
import type {
  EPaperAdminRepository,
  EPaperEdition,
  EPaperEditionCreateInput,
  EPaperPage,
  EPaperPageReorderInput,
  EPaperStatus,
} from "@/types/news";

export function createDrizzleEpaperRepository(
  db: AppDatabase,
  actorUserId?: string,
): EpaperCmsRepository & EPaperAdminRepository {
  async function resolveActorId(): Promise<string> {
    if (actorUserId) return actorUserId;
    const [existingActor] = await db
      .select({ id: users.id })
      .from(users)
      .where(isNull(users.deletedAt))
      .limit(1);
    if (!existingActor) {
      throw new Error("No user row exists in `users` for E-Paper attribution.");
    }
    return existingActor.id;
  }

  async function hydrateEditions(
    edRows: Array<typeof epaperEditions.$inferSelect>,
  ): Promise<EPaperEdition[]> {
    if (edRows.length === 0) return [];
    const editionIds = edRows.map((e) => e.id);
    const pageRows = await db
      .select()
      .from(epaperPages)
      .where(inArray(epaperPages.editionId, editionIds))
      .orderBy(asc(epaperPages.pageNumber));

    const pagesByEdition = new Map<string, EPaperPage[]>();
    for (const p of pageRows) {
      const list = pagesByEdition.get(p.editionId) ?? [];
      list.push({
        id: p.id,
        pageNumber: p.pageNumber,
        title: p.title,
        sectionLabel: p.sectionLabel,
        imageUrl: p.imageUrl,
        thumbnailUrl: p.thumbnailUrl,
        width: p.width,
        height: p.height,
      });
      pagesByEdition.set(p.editionId, list);
    }

    return edRows.map((row) => {
      const pages = pagesByEdition.get(row.id) ?? [];
      return {
        id: row.id,
        publicationDate: row.publicationDate,
        editionName: row.editionName,
        editionNumber: row.editionNumber ?? undefined,
        cityEdition: row.cityEdition,
        dateLabel: row.dateLabel,
        pageCount: pages.length || row.pageCount,
        coverUrl: row.coverUrl,
        pdfUrl: row.pdfUrl ?? undefined,
        allowDownload: row.allowDownload,
        status: row.status,
        pages,
        highlights: row.highlightsJson,
        editionsAvailable: row.editionsAvailableJson,
        isSample: row.isSample,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  async function getEditionById(id: string): Promise<EPaperEdition> {
    const [row] = await db
      .select()
      .from(epaperEditions)
      .where(eq(epaperEditions.id, id))
      .limit(1);
    if (!row) {
      throw new Error(`E-Paper edition "${id}" not found.`);
    }
    const [edition] = await hydrateEditions([row]);
    return edition;
  }

  return {
    async listEditions(): Promise<EPaperEdition[]> {
      const rows = await db
        .select()
        .from(epaperEditions)
        .where(isNull(epaperEditions.deletedAt))
        .orderBy(desc(epaperEditions.publicationDate));
      return hydrateEditions(rows);
    },

    async saveEdition(edition: EPaperEdition): Promise<EPaperEdition> {
      const actorId = await resolveActorId();
      const editionId = edition.id || crypto.randomUUID();
      const city = edition.cityEdition ?? "भोपाल";

      await db.transaction(async (tx) => {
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
            coverUrl: edition.coverUrl,
            pdfUrl: edition.pdfUrl ?? null,
            allowDownload: edition.allowDownload ?? true,
            status: edition.status,
            highlightsJson: edition.highlights,
            editionsAvailableJson: edition.editionsAvailable,
            isSample: edition.isSample,
            createdBy: actorId,
            publishedBy: edition.status === "published" ? actorId : null,
            publishedAt: edition.status === "published" ? new Date() : null,
          })
          .onDuplicateKeyUpdate({
            set: {
              editionName: sql`VALUES(edition_name)`,
              editionNumber: sql`VALUES(edition_number)`,
              dateLabel: sql`VALUES(date_label)`,
              pageCount: sql`VALUES(page_count)`,
              coverUrl: sql`VALUES(cover_url)`,
              pdfUrl: sql`VALUES(pdf_url)`,
              allowDownload: sql`VALUES(allow_download)`,
              status: sql`VALUES(status)`,
              highlightsJson: sql`VALUES(highlights_json)`,
              editionsAvailableJson: sql`VALUES(editions_available_json)`,
            },
          });

        await tx.delete(epaperPages).where(eq(epaperPages.editionId, editionId));
        if (edition.pages.length > 0) {
          await tx.insert(epaperPages).values(
            edition.pages.map((pg, idx) => ({
              id: pg.id || crypto.randomUUID(),
              editionId,
              pageNumber: idx + 1,
              title: pg.title,
              sectionLabel: pg.sectionLabel,
              imageUrl: pg.imageUrl,
              thumbnailUrl: pg.thumbnailUrl,
              width: pg.width,
              height: pg.height,
            })),
          );
        }
      });

      return getEditionById(editionId);
    },

    async createEdition(input: EPaperEditionCreateInput): Promise<EPaperEdition> {
      const editionId = crypto.randomUUID();
      const dateText = formatEditionDateHindi(input.publicationDate);
      const edition: EPaperEdition = {
        id: editionId,
        publicationDate: input.publicationDate,
        editionName: input.editionName,
        editionNumber: input.editionNumber,
        cityEdition: input.cityEdition ?? "भोपाल",
        dateLabel: `${dateText} • ${input.pages.length} पृष्ठ`,
        pageCount: input.pages.length,
        coverUrl: input.coverUrl,
        pdfUrl: input.pdfUrl,
        allowDownload: input.allowDownload ?? true,
        status: input.status,
        pages: input.pages.map((p) => ({
          id: crypto.randomUUID(),
          pageNumber: p.pageNumber,
          title: p.title,
          sectionLabel: p.sectionLabel,
          imageUrl: p.imageUrl,
          thumbnailUrl: p.thumbnailUrl ?? p.imageUrl,
          width: p.width ?? 600,
          height: p.height ?? 800,
        })),
        highlights: input.highlights ?? [],
        editionsAvailable: input.editionsAvailable ?? [input.cityEdition ?? "भोपाल"],
        isSample: false,
        createdAt: new Date().toISOString(),
      };
      return this.saveEdition(edition);
    },

    async updateStatus(id: string, status: EPaperStatus): Promise<EPaperEdition> {
      const actorId = await resolveActorId();
      await db.transaction(async (tx) => {
        await tx
          .update(epaperEditions)
          .set({
            status,
            publishedBy: status === "published" ? actorId : null,
            publishedAt: status === "published" ? new Date() : null,
          })
          .where(eq(epaperEditions.id, id));

        await tx.insert(epaperPublicationHistory).values({
          id: crypto.randomUUID(),
          editionId: id,
          action:
            status === "published"
              ? "published"
              : status === "archived"
                ? "archived"
                : "unpublished",
          actorId,
        });
      });

      return getEditionById(id);
    },

    async updateEditionStatus(
      editionId: string,
      status: EPaperStatus,
    ): Promise<EPaperEdition> {
      return this.updateStatus(editionId, status);
    },

    async attachPdf(
      editionId: string,
      pdfUrl: string,
      allowDownload: boolean,
    ): Promise<EPaperEdition> {
      const actorId = await resolveActorId();
      await db.transaction(async (tx) => {
        await tx
          .update(epaperEditions)
          .set({ pdfUrl, allowDownload })
          .where(eq(epaperEditions.id, editionId));

        await tx.insert(epaperPublicationHistory).values({
          id: crypto.randomUUID(),
          editionId,
          action: "pdf_attached",
          actorId,
          detailsJson: { allowDownload },
        });
      });
      return getEditionById(editionId);
    },

    async reorderPages(input: EPaperPageReorderInput): Promise<EPaperPage[]> {
      const actorId = await resolveActorId();

      await db.transaction(async (tx) => {
        const existingPages = await tx
          .select()
          .from(epaperPages)
          .where(eq(epaperPages.editionId, input.editionId));

        if (existingPages.length !== input.orderedPageIds.length) {
          throw new Error("Reordered page IDs do not match edition page count.");
        }

        // Two-pass numbering prevents uq_epaper_page_order collisions mid-update
        const offset = 10000;
        for (let i = 0; i < input.orderedPageIds.length; i++) {
          await tx
            .update(epaperPages)
            .set({ pageNumber: offset + i + 1 })
            .where(eq(epaperPages.id, input.orderedPageIds[i]));
        }

        for (let i = 0; i < input.orderedPageIds.length; i++) {
          await tx
            .update(epaperPages)
            .set({ pageNumber: i + 1 })
            .where(eq(epaperPages.id, input.orderedPageIds[i]));
        }

        await tx.insert(epaperPublicationHistory).values({
          id: crypto.randomUUID(),
          editionId: input.editionId,
          action: "pages_reordered",
          actorId,
        });
      });

      const edition = await getEditionById(input.editionId);
      return edition.pages;
    },
  };
}
