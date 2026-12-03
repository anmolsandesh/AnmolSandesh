import { handleMediaAssetServe } from "@/lib/storage/serve";

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string[] }> },
) {
  const { key } = await context.params;
  return handleMediaAssetServe(key);
}
