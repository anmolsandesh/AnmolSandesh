import crypto from "node:crypto";

export type AllowedUploadKind = "image" | "epaper_page" | "pdf";

export interface ValidatedBinaryFile {
  ok: true;
  detectedMime: string;
  extension: "jpg" | "png" | "webp" | "avif" | "pdf";
  assetKind: "image" | "pdf";
  sizeBytes: number;
  width: number | null;
  height: number | null;
  checksumSha256: string;
  uuidFilename: string;
}

export interface InvalidBinaryFile {
  ok: false;
  httpStatus: 413 | 422;
  code: string;
  message: string;
}

export const UPLOAD_MAX_BYTES: Record<AllowedUploadKind, number> = {
  image: 10 * 1024 * 1024, // 10 MB
  epaper_page: 15 * 1024 * 1024, // 15 MB
  pdf: 50 * 1024 * 1024, // 50 MB
};

function looksLikeSvgOrXml(bytes: Uint8Array): boolean {
  const head = Buffer.from(bytes.subarray(0, 256))
    .toString("utf8")
    .trimStart()
    .toLowerCase();
  return head.startsWith("<svg") || head.startsWith("<?xml");
}

function detectMagicMime(
  bytes: Uint8Array,
): { mime: string; ext: "jpg" | "png" | "webp" | "avif" | "pdf"; kind: "image" | "pdf" } | null {
  if (bytes.length < 12) return null;

  // Reject SVGs explicitly to prevent stored XSS scripts
  if (looksLikeSvgOrXml(bytes)) {
    return null;
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg", kind: "image" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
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
    return { mime: "image/png", ext: "png", kind: "image" };
  }

  // WebP: RIFF....WEBP
  const riff = Buffer.from(bytes.subarray(0, 4)).toString("ascii");
  const webp = Buffer.from(bytes.subarray(8, 12)).toString("ascii");
  if (riff === "RIFF" && webp === "WEBP") {
    return { mime: "image/webp", ext: "webp", kind: "image" };
  }

  // AVIF: ....ftypavif / ftypavis
  const ftyp = Buffer.from(bytes.subarray(4, 12)).toString("ascii");
  if (ftyp.startsWith("ftypavif") || ftyp.startsWith("ftypavis")) {
    return { mime: "image/avif", ext: "avif", kind: "image" };
  }

  // PDF: %PDF-
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return { mime: "application/pdf", ext: "pdf", kind: "pdf" };
  }

  return null;
}

function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const buf = Buffer.from(bytes);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function parseJpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  let offset = 2;
  const buf = Buffer.from(bytes);
  while (offset + 8 < buf.length) {
    if (buf[offset] !== 0xff) break;
    const marker = buf[offset + 1];
    const len = buf.readUInt16BE(offset + 2);
    // SOF0 (C0), SOF1 (C1), SOF2 (C2)
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (offset + 8 < buf.length) {
        return {
          height: buf.readUInt16BE(offset + 5),
          width: buf.readUInt16BE(offset + 7),
        };
      }
      return null;
    }
    if (len < 2) break;
    offset += 2 + len;
  }
  return null;
}

function extractDimensions(
  bytes: Uint8Array,
  ext: string,
): { width: number | null; height: number | null } {
  try {
    if (ext === "png") {
      const dims = parsePngDimensions(bytes);
      return dims ? dims : { width: null, height: null };
    }
    if (ext === "jpg") {
      const dims = parseJpegDimensions(bytes);
      return dims ? dims : { width: null, height: null };
    }
  } catch {
    // Ignore malformed dimensions
  }
  return { width: null, height: null };
}

/**
 * Validates file upload strictly via binary magic-byte inspection, bans SVG uploads,
 * enforces upload size limits, computes SHA-256 digest, and mints a UUID filename.
 */
export function validateUploadedBinary(
  bytes: Uint8Array,
  originalFilename: string,
  claimedMime: string,
  expectedKind: AllowedUploadKind = "image",
): ValidatedBinaryFile | InvalidBinaryFile {
  const maxBytes = UPLOAD_MAX_BYTES[expectedKind];
  if (bytes.byteLength === 0) {
    return {
      ok: false,
      httpStatus: 422,
      code: "EMPTY_FILE",
      message: "अपलोड की गई फ़ाइल खाली है।",
    };
  }
  if (bytes.byteLength > maxBytes) {
    return {
      ok: false,
      httpStatus: 413,
      code: "FILE_TOO_LARGE",
      message: `फ़ाइल का आकार अधिकतम सीमा (${Math.round(maxBytes / (1024 * 1024))} MB) से अधिक है।`,
    };
  }

  const lowerName = originalFilename.toLowerCase();
  const lowerMime = claimedMime.toLowerCase();
  if (lowerName.endsWith(".svg") || lowerMime.includes("svg") || looksLikeSvgOrXml(bytes)) {
    return {
      ok: false,
      httpStatus: 422,
      code: "SVG_UPLOADS_DISABLED",
      message: "सुरक्षा नीति के कारण CMS में SVG फ़ाइल अपलोड प्रतिबंधित है। PNG, JPEG या WebP का उपयोग करें।",
    };
  }

  const detected = detectMagicMime(bytes);
  if (!detected) {
    return {
      ok: false,
      httpStatus: 422,
      code: "INVALID_FILE_SIGNATURE",
      message: "अमान्य फ़ाइल हस्ताक्षर (Magic Bytes)। केवल सत्यापित JPEG, PNG, WebP, AVIF या PDF अनुमत हैं।",
    };
  }

  if (expectedKind === "pdf" && detected.kind !== "pdf") {
    return {
      ok: false,
      httpStatus: 422,
      code: "PDF_SIGNATURE_REQUIRED",
      message: "अमान्य PDF फ़ाइल। वास्तविक %PDF- हस्ताक्षर वाली PDF अपलोड करें।",
    };
  }
  if (expectedKind !== "pdf" && detected.kind !== "image") {
    return {
      ok: false,
      httpStatus: 422,
      code: "IMAGE_SIGNATURE_REQUIRED",
      message: "अमान्य चित्र फ़ाइल। कृपया JPEG, PNG, WebP या AVIF अपलोड करें।",
    };
  }

  const dims = extractDimensions(bytes, detected.ext);
  const checksumSha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  const uuidFilename = `${crypto.randomUUID()}.${detected.ext}`;

  return {
    ok: true,
    detectedMime: detected.mime,
    extension: detected.ext,
    assetKind: detected.kind,
    sizeBytes: bytes.byteLength,
    width: dims.width,
    height: dims.height,
    checksumSha256,
    uuidFilename,
  };
}
