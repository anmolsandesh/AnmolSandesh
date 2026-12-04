import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { articles } from "@/db/schema/news";
import { importedArticles } from "@/db/schema/newsroom";
import { requireAuthenticatedCmsActor } from "@/lib/api/context";
import { apiOk, handleApiFailure } from "@/lib/api/response";
import { hasAnyPermission, hasPermission } from "@/lib/admin/permissions";

export interface AdminNotificationsPayload {
  holdDraftCount: number;
  reporterPendingCount: number;
  newsroomNewCount: number;
  totalNotifications: number;
  updatedAt: string;
}

export async function GET(request: Request) {
  try {
    const { actor } = await requireAuthenticatedCmsActor(request);
    const db = getDb();

    if (!db) {
      return apiOk<AdminNotificationsPayload>({
        holdDraftCount: 0,
        reporterPendingCount: 0,
        newsroomNewCount: 0,
        totalNotifications: 0,
        updatedAt: new Date().toISOString(),
      });
    }

    const canSeeNews = hasPermission(actor.role, "news:view");
    const canSeeReporterDesk = hasAnyPermission(actor.role, [
      "news:review",
      "news:approve",
      "news:reject",
    ]);
    const canSeeNewsroom = hasPermission(actor.role, "newsroom:view");

    const [holdRow, reporterRow, newsroomRow] = await Promise.all([
      canSeeNews
        ? db
            .select({ cnt: count() })
            .from(articles)
            .where(
              and(
                isNull(articles.deletedAt),
                inArray(articles.workflowStatus, ["draft", "approved"]),
              ),
            )
            .limit(1)
        : Promise.resolve([{ cnt: 0 }]),
      canSeeReporterDesk
        ? db
            .select({ cnt: count() })
            .from(articles)
            .where(
              and(
                isNull(articles.deletedAt),
                inArray(articles.workflowStatus, [
                  "submitted",
                  "in_review",
                  "revision_requested",
                ]),
              ),
            )
            .limit(1)
        : Promise.resolve([{ cnt: 0 }]),
      canSeeNewsroom
        ? db
            .select({ cnt: count() })
            .from(importedArticles)
            .where(
              and(
                eq(importedArticles.status, "new"),
                eq(importedArticles.isExcluded, false),
              ),
            )
            .limit(1)
        : Promise.resolve([{ cnt: 0 }]),
    ]);

    const holdDraftCount = Number(holdRow[0]?.cnt ?? 0);
    const reporterPendingCount = Number(reporterRow[0]?.cnt ?? 0);
    const newsroomNewCount = Number(newsroomRow[0]?.cnt ?? 0);
    const totalNotifications =
      holdDraftCount + reporterPendingCount + newsroomNewCount;

    return apiOk<AdminNotificationsPayload>({
      holdDraftCount,
      reporterPendingCount,
      newsroomNewCount,
      totalNotifications,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return handleApiFailure(error);
  }
}
