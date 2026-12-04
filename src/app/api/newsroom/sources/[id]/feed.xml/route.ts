import { NextResponse } from "next/server";
import { handleApiFailure } from "@/lib/api/response";
import { requireNewsroomActor } from "@/lib/newsroom/api-auth";
import { resolveNewsroomRepository } from "@/lib/newsroom/repository";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireNewsroomActor(request, "newsroom:view", false);
    const { id } = await context.params;
    const repo = resolveNewsroomRepository();
    const { xml } = await repo.getSourceFeedXml(id);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/rss+xml; charset=utf-8",
        "Cache-Control": "no-store, private",
      },
    });
  } catch (error) {
    return handleApiFailure(error);
  }
}
