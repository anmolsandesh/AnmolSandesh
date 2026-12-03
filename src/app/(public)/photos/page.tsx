import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SAMPLE_PHOTOS } from "@/data/mock-news";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "फोटो गैलरी",
  description: "अनमोल संदेश फोटो गैलरी — प्रमुख घटनाओं और सांस्कृतिक आयोजनों की तस्वीरें।",
  path: "/photos",
  imageUrl: "/images/news/photo-heritage.svg",
});

export default function PhotosPage() {
  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-4 py-6 sm:py-8 space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-foreground flex items-center gap-2.5">
          <span className="inline-block w-1.5 h-7 rounded-full bg-accent" aria-hidden="true" />
          फोटो गैलरी (Photo Gallery)
        </h1>
        <p className="mt-1 text-sm text-muted">
          प्रमुख समाचारों और सांस्कृतिक अवसरों के विशेष दृश्य एल्बम (नमूना पूर्वावलोकन)।
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {SAMPLE_PHOTOS.map((album) => (
          <article
            key={album.id}
            className="rounded-xl border border-border bg-surface overflow-hidden shadow-xs"
          >
            <div className="aspect-video relative bg-background">
              <Image
                src={album.coverUrl}
                alt={album.title}
                width={800}
                height={450}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-2.5 right-2.5 rounded bg-black/80 px-2.5 py-1 text-xs font-semibold text-white">
                {album.photoCount} तस्वीरें
              </span>
            </div>
            <div className="p-4">
              <p className="text-xs font-semibold text-accent mb-1">
                {album.categoryName} • {album.publishedTimeLabel}
              </p>
              <h2 className="font-serif text-lg font-bold text-foreground leading-snug">
                {album.title}
              </h2>
            </div>
          </article>
        ))}
      </div>

      <div>
        <Link href="/" className="text-sm font-semibold text-accent hover:underline">
          ← होमपेज पर लौटें
        </Link>
      </div>
    </div>
  );
}
