import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { resolveConfinedStoragePath } from "./provider";

function detectSafeServedMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  const head = Buffer.from(bytes.subarray(0, 256))
    .toString("utf8")
    .trimStart()
    .toLowerCase();
  if (head.startsWith("<svg") || head.startsWith("<?xml") || head.startsWith("<html")) {
    return null;
  }

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  const riff = Buffer.from(bytes.subarray(0, 4)).toString("ascii");
  const webp = Buffer.from(bytes.subarray(8, 12)).toString("ascii");
  if (riff === "RIFF" && webp === "WEBP") {
    return "image/webp";
  }
  const ftyp = Buffer.from(bytes.subarray(4, 12)).toString("ascii");
  if (ftyp.startsWith("ftypavif") || ftyp.startsWith("ftypavis")) {
    return "image/avif";
  }
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }
  return null;
}

/**
 * Streams uploaded media securely from `MEDIA_STORAGE_ROOT` with strict path traversal
 * confinement, magic-byte MIME enforcement, SVG/HTML block, and `nosniff` headers.
 */
export async function handleMediaAssetServe(
  keySegments: string[],
  rootDir = process.env.MEDIA_STORAGE_ROOT?.trim(),
): Promise<NextResponse> {
  if (!rootDir || keySegments.length === 0) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "X-Content-Type-Options": "nosniff" },
    });
  }

  for (const seg of keySegments) {
    if (!seg || seg === "." || seg === ".." || seg.includes("/") || seg.includes("\\")) {
      return new NextResponse("Not Found", { status: 404 });
    }
    if (seg.toLowerCase().endsWith(".svg")) {
      return new NextResponse("Forbidden", { status: 403 });
    }
  }

  let filePath: string;
  try {
    filePath = resolveConfinedStoragePath(rootDir, keySegments.join("/"));
  } catch {
    return new NextResponse("Not Found", { status: 404 });
  }

  try {
    const fileBuffer = await fs.readFile(filePath);
    const detectedMime = detectSafeServedMime(new Uint8Array(fileBuffer));
    if (!detectedMime) {
      return new NextResponse("Unsupported Media Type", {
        status: 415,
        headers: { "X-Content-Type-Options": "nosniff" },
      });
    }

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": detectedMime,
        "Content-Length": String(fileBuffer.byteLength),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "X-Content-Type-Options": "nosniff" },
    });
  }
}
