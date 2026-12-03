import type { Metadata } from "next";

const DEFAULT_PROD_URL = "https://anmolsandesh.org";

export function isStagingNoindexEnabled(): boolean {
  return (
    process.env.SITE_NOINDEX?.trim().toLowerCase() === "true" ||
    process.env.APP_ENV?.trim().toLowerCase() === "staging"
  );
}

export function getSiteUrl(): string {
  const configured = process.env.APP_ORIGIN?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fallback safely to default canonical origin
    }
  }
  return DEFAULT_PROD_URL;
}

export const SITE_URL = DEFAULT_PROD_URL;
export const SITE_NAME = "अनमोल संदेश (Anmol Sandesh)";
export const DEFAULT_OG_IMAGE = "/images/news/lead-digital-india.svg";

interface PageMetadataInput {
  title: string;
  description: string;
  path: string;
  imageUrl?: string;
  imageAlt?: string;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
}

export function buildCanonicalUrl(path: string): string {
  const baseUrl = getSiteUrl();
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return normalized === "/" ? baseUrl : `${baseUrl}${normalized}`;
}

export function buildPageMetadata({
  title,
  description,
  path,
  imageUrl = DEFAULT_OG_IMAGE,
  imageAlt = SITE_NAME,
  type = "website",
  publishedTime,
  modifiedTime,
}: PageMetadataInput): Metadata {
  const canonicalUrl = buildCanonicalUrl(path);
  const noindex = isStagingNoindexEnabled();

  return {
    title,
    description,
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "Anmol Sandesh",
      locale: "hi_IN",
      type,
      ...(publishedTime ? { publishedTime } : {}),
      ...(modifiedTime ? { modifiedTime } : {}),
      images: [
        {
          url: imageUrl,
          width: 800,
          height: 450,
          alt: imageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: buildCanonicalUrl(item.path),
    })),
  };
}
