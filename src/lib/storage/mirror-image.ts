import path from "node:path";
import type { CmsBackend, ActorContext } from "@/lib/repositories/cms-backend";
import { assertSafeRemoteUrl } from "@/lib/newsroom/ssrf";
import { createLocalDiskStorageProvider } from "@/lib/storage/provider";
import { validateUploadedBinary } from "@/lib/storage/validation";
import type { MediaItem } from "@/types/admin";

function guessFilenameFromUrl(urlStr: string, contentType: string): string {
  try {
    const pathname = new URL(urlStr).pathname;
    const base = path.posix.basename(pathname);
    if (base && /\.(jpe?g|png|webp)$/i.test(base)) {
      return base;
    }
  } catch {
    // Ignore URL filename parse error
  }
  if (contentType.includes("png")) return "thumbnail.png";
  if (contentType.includes("webp")) return "thumbnail.webp";
  return "thumbnail.jpg";
}

/**
 * Downloads an external article image safely (SSRF-checked + magic-byte validated)
 * and persists it into Anmol Sandesh local media storage so public/SEO pages
 * never expose third-party channel hotlink URLs.
 */
export async function mirrorRemoteImageToLocalStorage(params: {
  remoteUrl: string;
  altText: string;
  actor?: ActorContext;
  cmsBackend?: CmsBackend | null;
}): Promise<{ publicUrl: string; mediaItem?: MediaItem } | null> {
  const trimmed = params.remoteUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return { publicUrl: trimmed };
  }

  const storage = createLocalDiskStorageProvider();
  if (!storage.isConfigured()) {
    return null;
  }

  try {
    await assertSafeRemoteUrl(trimmed);
    const res = await fetch(trimmed, {
      method: "GET",
      headers: {
        "User-Agent": "AnmolSandesh-MediaMirror/1.0 (+https://anmolsandesh.org)",
        Accept: "image/webp,image/png,image/jpeg,image/*;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(6_000),
    });

    if (!res.ok) return null;
    if (res.url && res.url !== trimmed) {
      await assertSafeRemoteUrl(res.url);
    }

    const contentType = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0].trim();
    const contentLength = Number(res.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > 8 * 1024 * 1024) {
      return null;
    }

    const arrBuf = await res.arrayBuffer();
    if (arrBuf.byteLength === 0 || arrBuf.byteLength > 8 * 1024 * 1024) {
      return null;
    }

    const bytes = new Uint8Array(arrBuf);
    const filename = guessFilenameFromUrl(res.url || trimmed, contentType);
    const check = validateUploadedBinary(bytes, filename, contentType, "image");
    if (!check.ok) {
      return null;
    }

    const now = new Date();
    const yyyy = now.getUTCFullYear();
    const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
    const storageKey = `news/${yyyy}/${mm}/${check.uuidFilename}`;
    const receipt = await storage.putObject(storageKey, bytes);

    if (params.cmsBackend && params.actor) {
      const saved = await params.cmsBackend.createMedia(
        {
          filename: check.uuidFilename,
          publicUrl: receipt.publicUrl,
          storageKey: receipt.storageKey,
          assetKind: check.assetKind,
          mimeType: check.detectedMime,
          sizeBytes: check.sizeBytes,
          width: check.width,
          height: check.height,
          checksumSha256: check.checksumSha256,
          altText: params.altText.trim().slice(0, 255) || "अनमोल संदेश समाचार चित्र",
          caption: "",
          attribution: "",
          isSample: false,
        },
        params.actor,
      );
      return { publicUrl: receipt.publicUrl, mediaItem: saved };
    }

    return { publicUrl: receipt.publicUrl };
  } catch {
    return null;
  }
}
