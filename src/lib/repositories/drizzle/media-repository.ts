import "server-only";

import crypto from "node:crypto";
import { desc, eq, isNull, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { mediaAssets, users } from "@/db/schema";
import { formatHindiRelativeOrDate } from "@/db/utils";
import type { MediaRepository } from "@/types/admin";
import type { MediaItem } from "@/types/admin";

function formatBytesLabel(bytes: number): string {
  if (bytes <= 0) return "स्थानीय संपत्ति";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function mapMediaRow(row: typeof mediaAssets.$inferSelect): MediaItem {
  const mediaType: MediaItem["mediaType"] =
    row.assetKind === "pdf"
      ? "pdf"
      : row.assetKind === "graphic"
        ? "graphic"
        : "image";

  const dimensions =
    row.width && row.height
      ? `${row.width} × ${row.height}`
      : mediaType === "pdf"
        ? "PDF दस्तावेज़"
        : "प्रिव्यू मीडिया";

  return {
    id: row.id,
    filename: row.fileName,
    url: row.publicUrl,
    mediaType,
    dimensions,
    sizeLabel: formatBytesLabel(row.sizeBytes),
    altText: row.altText,
    caption: row.caption ?? "",
    attribution: row.credit ?? "",
    uploadedAtLabel: formatHindiRelativeOrDate(row.createdAt),
    isLocalPreviewOnly: row.isSample,
  };
}

export function createDrizzleMediaRepository(
  db: AppDatabase,
  actorUserId?: string,
): MediaRepository {
  async function resolveActorId(): Promise<string> {
    if (actorUserId) return actorUserId;
    const [existingActor] = await db
      .select({ id: users.id })
      .from(users)
      .where(isNull(users.deletedAt))
      .limit(1);
    if (!existingActor) {
      throw new Error("No user row exists in `users` for media attribution.");
    }
    return existingActor.id;
  }

  return {
    async listMedia(): Promise<MediaItem[]> {
      const rows = await db
        .select()
        .from(mediaAssets)
        .where(isNull(mediaAssets.deletedAt))
        .orderBy(desc(mediaAssets.createdAt));
      return rows.map(mapMediaRow);
    },

    async saveMediaMetadata(item: MediaItem): Promise<MediaItem> {
      const actorId = await resolveActorId();
      const id = item.id || crypto.randomUUID();
      const storageKey = `cms/${id}/${item.filename}`;
      const checksum = crypto
        .createHash("sha256")
        .update(`${item.url}:${item.filename}`)
        .digest("hex");

      await db
        .insert(mediaAssets)
        .values({
          id,
          fileName: item.filename,
          storageDriver: "local_disk",
          storageKey,
          publicUrl: item.url,
          mimeType:
            item.mediaType === "pdf"
              ? "application/pdf"
              : item.mediaType === "graphic"
                ? "image/svg+xml"
                : "image/webp",
          assetKind: item.mediaType,
          sizeBytes: 0,
          checksumSha256: checksum,
          title: item.filename,
          altText: item.altText,
          caption: item.caption || null,
          credit: item.attribution || null,
          uploadedBy: actorId,
          isSample: item.isLocalPreviewOnly,
        })
        .onDuplicateKeyUpdate({
          set: {
            altText: sql`VALUES(alt_text)`,
            caption: sql`VALUES(caption)`,
            credit: sql`VALUES(credit)`,
          },
        });

      const [saved] = await db
        .select()
        .from(mediaAssets)
        .where(eq(mediaAssets.id, id))
        .limit(1);

      return mapMediaRow(saved);
    },
  };
}
