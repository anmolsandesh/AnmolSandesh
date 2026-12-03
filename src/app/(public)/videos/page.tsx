import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SAMPLE_VIDEOS } from "@/data/mock-news";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "वीडियो समाचार",
  description: "अनमोल संदेश वीडियो बुलेटिन, ग्राउंड रिपोर्ट और विशेष चर्चा देखें।",
  path: "/videos",
  imageUrl: "/images/news/video-studio.svg",
});

export default function VideosPage() {
  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-4 py-6 sm:py-8 space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-foreground flex items-center gap-2.5">
          <span className="inline-block w-1.5 h-7 rounded-full bg-accent" aria-hidden="true" />
          वीडियो समाचार (Video News)
        </h1>
        <p className="mt-1 text-sm text-muted">
          अनमोल संदेश वीडियो डेस्क — ग्राउंड रिपोर्ट, समाचार बुलेटिन और विशेष चर्चा (नमूना पूर्वावलोकन)।
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {SAMPLE_VIDEOS.map((video) => (
          <article
            key={video.id}
            className="rounded-xl border border-border bg-surface overflow-hidden shadow-xs"
          >
            <div className="aspect-video relative bg-black">
              <Image
                src={video.thumbnailUrl}
                alt={video.title}
                width={800}
                height={450}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-2.5 right-2.5 rounded bg-black/80 px-2 py-0.5 text-xs font-semibold text-white">
                {video.duration}
              </span>
            </div>
            <div className="p-4">
              <div className="flex items-center justify-between text-xs text-muted mb-1.5">
                <span className="font-semibold text-accent">{video.categoryName}</span>
                <span>{video.publishedTimeLabel}</span>
              </div>
              <h2 className="font-serif text-lg font-bold text-foreground leading-snug">
                {video.title}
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
