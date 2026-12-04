import { handleUsersGet, handleUsersPost } from "@/lib/api/handlers/users";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(request: Request) {
  return handleUsersGet(request, await getNextCmsDeps());
}

export async function POST(request: Request) {
  return handleUsersPost(request, await getNextCmsDeps());
}
