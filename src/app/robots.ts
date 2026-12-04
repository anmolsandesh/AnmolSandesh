import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getSiteUrl, isStagingNoindexEnabled } from "@/lib/seo";

export default async function robots(): Promise<MetadataRoute.Robots> {
  try {
    await connection();
  } catch {
    // Allow direct invocation inside unit tests outside Next.js request scope
  }

  const siteUrl = getSiteUrl();
  if (isStagingNoindexEnabled()) {
    return {
      rules: [
        {
          userAgent: "*",
          disallow: "/",
        },
      ],
      host: siteUrl,
    };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin/", "/api/", "/reporter/", "/profile"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
