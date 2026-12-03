import { apiOk, handleApiFailure } from "@/lib/api/response";
import { parseJsonBody, requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireNewsroomActor(request, "newsroom:sources", true);
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const repo = resolveNewsroomRepository();

    const source = await repo.updateSource(
      id,
      {
        ...(typeof body.name === "string" ? { name: body.name } : {}),
        ...(typeof body.websiteUrl === "string" ? { websiteUrl: body.websiteUrl } : {}),
        ...(typeof body.feedUrl === "string" ? { feedUrl: body.feedUrl } : {}),
        ...(typeof body.description === "string" ? { description: body.description } : {}),
        ...(typeof body.language === "string" ? { language: body.language } : {}),
        ...(typeof body.geographicCoverage === "string"
          ? { geographicCoverage: body.geographicCoverage }
          : {}),
        ...(Array.isArray(body.categorySlugs)
          ? { categorySlugs: body.categorySlugs.filter((s): s is string => typeof s === "string") }
          : {}),
        ...(typeof body.priority === "number" ? { priority: body.priority } : {}),
        ...(typeof body.fetchIntervalMinutes === "number"
          ? { fetchIntervalMinutes: body.fetchIntervalMinutes }
          : {}),
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
      },
      actor.userId,
    );

    return apiOk({ source });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireNewsroomActor(request, "newsroom:sources", true);
    const { id } = await context.params;
    const repo = resolveNewsroomRepository();
    await repo.deleteSource(id, actor.userId);
    return apiOk({ deleted: true, id });
  } catch (error) {
    return handleApiFailure(error);
  }
}
