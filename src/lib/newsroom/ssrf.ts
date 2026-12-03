import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const val = Number(part);
    if (val < 0 || val > 255) return null;
    num = (num << 8) | val;
  }
  return num >>> 0;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const trimmed = ip.trim().toLowerCase();

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (trimmed.startsWith("::ffff:")) {
    const mapped = trimmed.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIp(mapped);
    }
  }

  if (net.isIPv4(trimmed)) {
    const n = ipv4ToInt(trimmed);
    if (n === null) return true;
    const inRange = (start: string, maskBits: number): boolean => {
      const base = ipv4ToInt(start)!;
      const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
      return (n & mask) === (base & mask);
    };
    return (
      inRange("0.0.0.0", 8) || // "This" network
      inRange("10.0.0.0", 8) || // RFC 1918
      inRange("100.64.0.0", 10) || // CGNAT
      inRange("127.0.0.0", 8) || // Loopback
      inRange("169.254.0.0", 16) || // Link-local & AWS/GCP metadata 169.254.169.254
      inRange("172.16.0.0", 12) || // RFC 1918
      inRange("192.0.0.0", 24) || // IETF protocol assignments
      inRange("192.0.2.0", 24) || // TEST-NET-1
      inRange("192.168.0.0", 16) || // RFC 1918
      inRange("198.18.0.0", 15) || // Benchmark
      inRange("198.51.100.0", 24) || // TEST-NET-2
      inRange("203.0.113.0", 24) || // TEST-NET-3
      inRange("224.0.0.0", 4) || // Multicast
      inRange("240.0.0.0", 4) // Reserved / Broadcast
    );
  }

  if (net.isIPv6(trimmed)) {
    if (
      trimmed === "::" ||
      trimmed === "::1" ||
      trimmed.startsWith("fc") || // ULA fc00::/7
      trimmed.startsWith("fd") ||
      trimmed.startsWith("fe8") || // Link-local fe80::/10
      trimmed.startsWith("fe9") ||
      trimmed.startsWith("fea") ||
      trimmed.startsWith("feb") ||
      trimmed.startsWith("ff") // Multicast
    ) {
      return true;
    }
    return false;
  }

  return true;
}

export interface SsrfValidationOptions {
  dnsLookup?: (hostname: string) => Promise<Array<{ address: string }>>;
}

export async function assertSafeRemoteUrl(
  rawUrl: string,
  options: SsrfValidationOptions = {},
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("अमान्य URL प्रारूप।");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("केवल HTTP और HTTPS प्रोटोकॉल की अनुमति है।");
  }

  if (parsed.username || parsed.password) {
    throw new Error("URL में एम्बेडेड क्रेडेंशियल अनुमत नहीं हैं।");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error("आंतरिक या प्रतिबंधित होस्टनेम की अनुमति नहीं है।");
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error("निजी या रिज़र्व्ड IP पते पर अनुरोध अवरुद्ध है।");
    }
    return parsed;
  }

  const lookup =
    options.dnsLookup ??
    ((host: string) => dns.lookup(host, { all: true, verbatim: true }));

  let records: Array<{ address: string }>;
  try {
    records = await lookup(hostname);
  } catch {
    throw new Error(`DNS रिज़ॉल्यूशन विफल: ${hostname}`);
  }

  if (!records || records.length === 0) {
    throw new Error(`कोई वैध DNS रिकॉर्ड नहीं मिला: ${hostname}`);
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error("निजी या रिज़र्व्ड नेटवर्क IP पर रीडायरेक्ट/कनेक्शन अवरुद्ध है।");
    }
  }

  return parsed;
}

export interface SafeFetchOptions extends SsrfValidationOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  fetchImpl?: typeof fetch;
}

export interface SafeFetchResult {
  status: number;
  finalUrl: string;
  contentType: string;
  etag: string | null;
  lastModified: string | null;
  text: string;
  notModified: boolean;
}

export async function safeFetchText(
  rawUrl: string,
  options: SafeFetchOptions = {},
): Promise<SafeFetchResult> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  const maxRedirects = options.maxRedirects ?? 3;
  const fetchFn = options.fetchImpl ?? fetch;

  let currentUrl = (await assertSafeRemoteUrl(rawUrl, options)).toString();

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const response = await fetchFn(currentUrl, {
      method: "GET",
      headers: {
        "User-Agent": "AnmolSandeshNewsroomBot/1.0 (+https://anmolsandesh.org)",
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.5",
        ...options.headers,
      },
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new Error(`अमान्य रीडायरेक्ट (${response.status})।`);
      }
      if (hop === maxRedirects) {
        throw new Error("अधिकतम रीडायरेक्ट सीमा पार हो गई।");
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = (await assertSafeRemoteUrl(nextUrl, options)).toString();
      continue;
    }

    if (response.status === 304) {
      return {
        status: 304,
        finalUrl: currentUrl,
        contentType: response.headers.get("content-type") ?? "",
        etag: response.headers.get("etag"),
        lastModified: response.headers.get("last-modified"),
        text: "",
        notModified: true,
      };
    }

    const contentLengthHeader = response.headers.get("content-length");
    if (contentLengthHeader && Number(contentLengthHeader) > maxBytes) {
      throw new Error(`प्रतिक्रिया आकार सीमा (${maxBytes} बाइट्स) से अधिक है।`);
    }

    const buf = await response.arrayBuffer();
    if (buf.byteLength > maxBytes) {
      throw new Error(`प्रतिक्रिया आकार सीमा (${maxBytes} बाइट्स) से अधिक है।`);
    }

    const text = new TextDecoder("utf-8", { fatal: false }).decode(buf);

    return {
      status: response.status,
      finalUrl: currentUrl,
      contentType: response.headers.get("content-type") ?? "",
      etag: response.headers.get("etag"),
      lastModified: response.headers.get("last-modified"),
      text,
      notModified: false,
    };
  }

  throw new Error("अधिकतम रीडायरेक्ट सीमा पार हो गई।");
}
